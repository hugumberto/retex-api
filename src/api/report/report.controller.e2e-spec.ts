import { HttpStatus, INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../app.module';
import { ICryptoService } from '../../app/services/interfaces/crypto.interface';
import {
  IReportModelClient,
  ReportModelRequest,
} from '../../app/services/interfaces/report-model.interface';
import { SERVICE_TOKENS } from '../../app/services/tokens';
import { IReportRunRepository } from '../../domain/report/report-run.repository';
import { DOMAIN_TOKENS } from '../../domain/tokens';
import { Role } from '../../domain/user/user-roles.entity';
import { UserStatus } from '../../domain/user/user-status.enum';
import { UserType } from '../../domain/user/user-type.enum';
import { IUserRoleRepository } from '../../domain/user/user-role.repository';
import { IUserRepository } from '../../domain/user/user.repository';

/**
 * Modelo falso: na primeira volta pede o impacto ambiental, na segunda entrega
 * um relatório que aponta para esse dataset. Corre tudo o resto a sério —
 * controller, SSE, ferramentas sobre a BD de teste e gravação do report_run.
 */
class ScriptedModelClient implements IReportModelClient {
  readonly model = 'fake-model';
  configured = true;
  requests: ReportModelRequest[] = [];

  isConfigured() {
    return this.configured;
  }

  async createMessage(req: ReportModelRequest) {
    this.requests.push(req);
    const turn = req.messages.filter((m) => m.role === 'assistant').length;
    const usage = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    const content =
      turn === 0
        ? [{ type: 'tool_use', id: 't1', name: 'get_environmental_impact', input: { from: '2026-01-01' } }]
        : [
            {
              type: 'tool_use',
              id: 't2',
              name: 'render_report',
              input: {
                title: 'Impacto ambiental de 2026',
                period: { from: '2026-01-01', to: null, label: '2026' },
                summary: 'Resumo.',
                blocks: [
                  { type: 'kpi', label: 'Kg desviados', unit: 'kg', ref: { dataset: 'd1', path: 'landfillDivertedKg' } },
                ],
              },
            },
          ];
    return { id: `m${turn}`, type: 'message', role: 'assistant', content, stop_reason: 'tool_use', usage } as never;
  }
}

describe('ReportController (e2e)', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const model = new ScriptedModelClient();
  let adminToken: string;
  let userToken: string;
  let adminId: string;
  const stamp = Date.now();

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule.register()],
    })
      .overrideProvider(SERVICE_TOKENS.REPORT_MODEL_CLIENT)
      .useValue(model)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    server = app.getHttpServer();

    const userRepo = app.get<IUserRepository>(DOMAIN_TOKENS.USER_REPOSITORY);
    const roleRepo = app.get<IUserRoleRepository>(DOMAIN_TOKENS.USER_ROLE_REPOSITORY);
    const crypto = app.get<ICryptoService>(SERVICE_TOKENS.CRYPTO_SERVICE);
    const password = 'Report123!';

    const seed = async (email: string, role: Role) => {
      const user = await userRepo.create({
        firstName: 'Report',
        lastName: 'E2E',
        email,
        contactPhone: '1',
        password: await crypto.hashPassword(password),
        status: UserStatus.ACTIVE,
        userType: UserType.PERSON,
      });
      await roleRepo.create({ user, role });
      const login = await request(server).post('/auth/login').send({ email, password }).expect(HttpStatus.OK);
      return { id: user.id, token: login.body.access_token as string };
    };

    const admin = await seed(`report-admin-${stamp}@e2e.pt`, Role.ADMIN);
    adminToken = admin.token;
    adminId = admin.id;
    userToken = (await seed(`report-user-${stamp}@e2e.pt`, Role.USER)).token;
  });

  afterAll(async () => {
    await app.close();
  });

  it('recusa clientes na fase 1', async () => {
    await request(server)
      .post('/reports/agent')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ prompt: 'impacto deste ano' })
      .expect(HttpStatus.FORBIDDEN);
    await request(server).get('/reports').set('Authorization', `Bearer ${userToken}`).expect(HttpStatus.FORBIDDEN);
  });

  it('responde 503 com o agente desligado, antes de abrir o stream', async () => {
    model.configured = false;
    const res = await request(server)
      .post('/reports/agent')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ prompt: 'impacto deste ano' })
      .expect(HttpStatus.SERVICE_UNAVAILABLE);
    expect(res.headers['content-type']).toContain('application/json');
    model.configured = true;
  });

  it('gera o relatório em streaming e grava-o no histórico', async () => {
    const res = await request(server)
      .post('/reports/agent')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ prompt: 'Impacto ambiental de 2026' })
      .buffer(true)
      .parse((response, callback) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => callback(null, body));
      })
      .expect(HttpStatus.OK);

    expect(res.headers['content-type']).toContain('text/event-stream');
    const events = (res.body as string)
      .split('\n\n')
      .filter(Boolean)
      .map((chunk) => ({
        event: /event: (.*)/.exec(chunk)?.[1],
        data: JSON.parse(/data: (.*)/.exec(chunk)?.[1] ?? 'null'),
      }));
    expect(events.map((e) => e.event)).toEqual(['status', 'tool', 'status', 'report', 'done']);

    const report = events.find((e) => e.event === 'report').data;
    expect(report.status).toBe('DONE');
    expect(report.report.blocks[0]).toMatchObject({ type: 'kpi', label: 'Kg desviados' });
    expect(typeof report.report.blocks[0].value).toBe('number');

    // O que o modelo viu: o resultado da ferramenta como dataset d1.
    const toolResult = (model.requests.at(-1).messages[2].content as { content: string }[])[0];
    expect(JSON.parse(toolResult.content).dataset).toBe('d1');

    const list = await request(server)
      .get('/reports')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(HttpStatus.OK);
    expect(list.body.data[0]).toMatchObject({ id: report.id, title: 'Impacto ambiental de 2026', status: 'DONE' });

    const detail = await request(server)
      .get(`/reports/${report.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(HttpStatus.OK);
    expect(detail.body.report.title).toBe('Impacto ambiental de 2026');

    const repo = app.get<IReportRunRepository>(DOMAIN_TOKENS.REPORT_RUN_REPOSITORY);
    const stored = await repo.findOne({ id: report.id });
    expect(stored).toMatchObject({
      userId: adminId,
      model: 'fake-model',
      inputTokens: 20,
      outputTokens: 10,
      toolCalls: [{ name: 'get_environmental_impact', input: { from: '2026-01-01' }, dataset: 'd1' }],
    });
    expect(await repo.countByUserSince(adminId, new Date(Date.now() - 60_000))).toBe(1);
  });
});
