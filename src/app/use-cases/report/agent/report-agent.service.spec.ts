import type Anthropic from '@anthropic-ai/sdk';
import { mock } from 'jest-mock-extended';
import { Role } from '../../../../domain/user/user-roles.entity';
import { IReportModelClient } from '../../../services/interfaces/report-model.interface';
import { buildReportAgentContext } from './report-agent-context';
import {
  MAX_DATA_TOOL_CALLS,
  ReportAgentService,
} from './report-agent.service';
import { ReportTool, ReportToolRegistry } from './report-tools';

type Block = Anthropic.Beta.BetaContentBlock;

const message = (
  content: Block[],
  stop_reason: Anthropic.Beta.BetaMessage['stop_reason'] = 'tool_use',
): Anthropic.Beta.BetaMessage =>
  ({
    id: 'msg',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content,
    stop_reason,
    usage: {
      input_tokens: 100,
      output_tokens: 50,
      cache_read_input_tokens: 10,
      cache_creation_input_tokens: 5,
    },
  }) as unknown as Anthropic.Beta.BetaMessage;

const toolUse = (id: string, name: string, input: unknown): Block =>
  ({ type: 'tool_use', id, name, input }) as unknown as Block;

const text = (value: string): Block =>
  ({ type: 'text', text: value }) as unknown as Block;

const validReport = (dataset = 'd1') => ({
  title: 'Impacto ambiental',
  period: {
    from: '2026-07-01',
    to: '2026-09-30',
    label: '3.º trimestre de 2026',
  },
  summary: 'Foram evitados 360 kg de CO2e.',
  blocks: [
    {
      type: 'kpi',
      label: 'CO2e evitado',
      unit: 'kg',
      ref: { dataset, path: 'co2AvoidedKg' },
    },
  ],
  notes: ['Os valores ambientais são estimativas.'],
});

describe('ReportAgentService', () => {
  const ctx = buildReportAgentContext(
    { sub: 'admin-1', roles: [Role.ADMIN] },
    null,
  );
  const modelClient = mock<IReportModelClient>();
  const registry = mock<ReportToolRegistry>();
  const impactTool: ReportTool = {
    name: 'get_environmental_impact',
    description: 'impacto',
    isAvailable: () => true,
    inputSchema: () => ({
      type: 'object',
      properties: {},
      required: [],
      additionalProperties: false,
    }),
    label: () => 'Impacto ambiental',
    execute: jest.fn(async () => ({
      data: { co2AvoidedKg: 360 },
      appliedInput: { from: '2026-07-01', to: '2026-09-30' },
    })),
  };
  let service: ReportAgentService;

  beforeEach(() => {
    jest.clearAllMocks();
    modelClient.createMessage.mockReset();
    registry.forContext.mockReturnValue([impactTool]);
    registry.find.mockImplementation((_ctx, name) =>
      name === impactTool.name ? impactTool : undefined,
    );
    service = new ReportAgentService(modelClient, registry);
  });

  it('chama as ferramentas, resolve o relatório e soma o uso de tokens', async () => {
    modelClient.createMessage
      .mockResolvedValueOnce(
        message([
          toolUse('t1', 'get_environmental_impact', {
            from: '2026-07-01',
            to: '2026-09-30',
          }),
        ]),
      )
      .mockResolvedValueOnce(
        message([toolUse('t2', 'render_report', validReport())]),
      );
    const events = [];

    const outcome = await service.run(ctx, 'Impacto do 3.º trimestre', {
      onEvent: (event) => events.push(event),
    });

    expect(outcome.status).toBe('DONE');
    expect(outcome.report.blocks).toEqual([
      { type: 'kpi', label: 'CO2e evitado', unit: 'kg', value: 360 },
    ]);
    expect(outcome.toolCalls).toEqual([
      {
        name: 'get_environmental_impact',
        input: { from: '2026-07-01', to: '2026-09-30' },
        dataset: 'd1',
      },
    ]);
    expect(outcome.usage).toEqual({
      inputTokens: 210,
      outputTokens: 100,
      cacheReadTokens: 20,
    });
    expect(events).toContainEqual({
      type: 'tool',
      name: 'get_environmental_impact',
      label: 'Impacto ambiental',
    });

    // A segunda volta leva o histórico completo e o resultado da ferramenta.
    // (O array é o mesmo objeto que o ciclo continua a preencher, daí os índices.)
    const second = modelClient.createMessage.mock.calls[1][0];
    expect(second.messages.slice(0, 3).map((m) => m.role)).toEqual([
      'user',
      'assistant',
      'user',
    ]);
    const toolResult = (
      second.messages[2].content as Anthropic.Beta.BetaToolResultBlockParam[]
    )[0];
    expect(JSON.parse(toolResult.content as string)).toEqual({
      dataset: 'd1',
      data: { co2AvoidedKg: 360 },
    });
    // Só a resposta curta vai com strict. As ferramentas de dados vão sem ele
    // (no modo estrito os filtros opcionais saem pela ordem do schema e o
    // modelo perdia as datas ao começar por `city`); o render_report, por o
    // schema ser grande demais para a gramática. Ambos validados no servidor.
    expect(second.tools.map((tool) => tool.name)).toEqual([
      'get_environmental_impact',
      'render_report',
      'answer_question',
    ]);
    expect(second.tools.map((tool) => tool.strict)).toEqual([
      undefined,
      undefined,
      true,
    ]);
  });

  it('devolve o erro ao modelo quando o relatório aponta para dados que não existem', async () => {
    modelClient.createMessage
      .mockResolvedValueOnce(
        message([toolUse('t1', 'get_environmental_impact', {})]),
      )
      .mockResolvedValueOnce(
        message([toolUse('t2', 'render_report', validReport('d7'))]),
      )
      .mockResolvedValueOnce(
        message([toolUse('t3', 'render_report', validReport('d1'))]),
      );

    const outcome = await service.run(ctx, 'Impacto');

    expect(outcome.status).toBe('DONE');
    const third = modelClient.createMessage.mock.calls[2][0];
    const error = (
      third.messages[4].content as Anthropic.Beta.BetaToolResultBlockParam[]
    )[0];
    expect(error).toMatchObject({ tool_use_id: 't2', is_error: true });
    expect(error.content).toContain('d7');
  });

  it('marca como recusado quando o modelo responde sem ferramentas', async () => {
    modelClient.createMessage.mockResolvedValueOnce(
      message(
        [text('Só consigo fazer relatórios sobre recolhas e triagem.')],
        'end_turn',
      ),
    );
    const outcome = await service.run(ctx, 'Qual é a capital de França?');
    expect(outcome).toMatchObject({
      status: 'REJECTED',
      message: 'Só consigo fazer relatórios sobre recolhas e triagem.',
    });
  });

  it('entrega uma resposta curta em texto com answer_question', async () => {
    modelClient.createMessage
      .mockResolvedValueOnce(
        message([toolUse('t1', 'get_environmental_impact', {})]),
      )
      .mockResolvedValueOnce(
        message([
          toolUse('t2', 'answer_question', {
            title: '  Impacto  ',
            answer: '',
          }),
        ]),
      )
      .mockResolvedValueOnce(
        message([
          toolUse('t3', 'answer_question', {
            title: 'CO2e evitado',
            answer: 'Foram evitados **360 kg** de CO2e (estimativa).',
          }),
        ]),
      );

    const outcome = await service.run(ctx, 'Quanto CO2e evitámos?');

    expect(outcome.status).toBe('DONE');
    expect(outcome.report).toEqual({
      kind: 'answer',
      title: 'CO2e evitado',
      period: { from: null, to: null, label: '' },
      summary: 'Foram evitados **360 kg** de CO2e (estimativa).',
      blocks: [],
      notes: [],
    });
    // A resposta vazia volta ao modelo como erro, para ele corrigir.
    const third = modelClient.createMessage.mock.calls[2][0];
    const error = (
      third.messages[4].content as Anthropic.Beta.BetaToolResultBlockParam[]
    )[0];
    expect(error).toMatchObject({ tool_use_id: 't2', is_error: true });
    expect(outcome.toolCalls).toHaveLength(1);
  });

  it('aceita como resposta o texto final depois de consultar ferramentas', async () => {
    modelClient.createMessage
      .mockResolvedValueOnce(
        message([toolUse('t1', 'get_environmental_impact', {})]),
      )
      .mockResolvedValueOnce(
        message([text('Foram evitados 360 kg de CO2e.')], 'end_turn'),
      );

    const outcome = await service.run(ctx, 'quanto CO2e evitámos?');

    expect(outcome.status).toBe('DONE');
    expect(outcome.report).toMatchObject({
      kind: 'answer',
      title: 'Quanto CO2e evitámos?',
      summary: 'Foram evitados 360 kg de CO2e.',
    });
  });

  it('trata uma recusa de segurança sem expor detalhes', async () => {
    modelClient.createMessage.mockResolvedValueOnce(message([], 'refusal'));
    const outcome = await service.run(ctx, 'pedido');
    expect(outcome.status).toBe('REJECTED');
  });

  it('não executa mais do que o limite de chamadas de dados', async () => {
    const calls = Array.from({ length: MAX_DATA_TOOL_CALLS + 2 }, (_, index) =>
      toolUse(`t${index}`, 'get_environmental_impact', {}),
    );
    modelClient.createMessage
      .mockResolvedValueOnce(message(calls))
      .mockResolvedValueOnce(
        message([toolUse('r', 'render_report', validReport())]),
      );

    const outcome = await service.run(ctx, 'muitos dados');

    expect(impactTool.execute).toHaveBeenCalledTimes(MAX_DATA_TOOL_CALLS);
    expect(outcome.status).toBe('DONE');
    const results = modelClient.createMessage.mock.calls[1][0].messages[2]
      .content as Anthropic.Beta.BetaToolResultBlockParam[];
    expect(results.filter((result) => result.is_error)).toHaveLength(2);
  });

  it('não chama ferramentas que não estão disponíveis para o utilizador', async () => {
    modelClient.createMessage
      .mockResolvedValueOnce(
        message([toolUse('t1', 'find_company', { query: 'x' })]),
      )
      .mockResolvedValueOnce(
        message([text('Não tenho esses dados.')], 'end_turn'),
      );
    await service.run(ctx, 'empresa x');
    const result = (
      modelClient.createMessage.mock.calls[1][0].messages[2]
        .content as Anthropic.Beta.BetaToolResultBlockParam[]
    )[0];
    expect(result).toMatchObject({ is_error: true });
  });

  it('pára quando o pedido é cancelado', async () => {
    const controller = new AbortController();
    controller.abort();
    const outcome = await service.run(ctx, 'pedido', {
      signal: controller.signal,
    });
    expect(outcome).toMatchObject({
      status: 'FAILED',
      error: 'Pedido cancelado',
    });
    expect(modelClient.createMessage).not.toHaveBeenCalled();
  });
});
