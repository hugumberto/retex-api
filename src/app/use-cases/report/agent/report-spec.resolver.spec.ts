import { ReportSpec } from '../../../../domain/report/report-spec';
import {
  findUnresolvedRefs,
  parseReportSpec,
  resolveReport,
} from './report-spec.resolver';

const datasets = {
  d1: {
    co2AvoidedKg: 360,
    trend: [
      { period: '2026-01', weightKg: 40, count: 2 },
      { period: '2026-02', weightKg: 60, count: 3 },
    ],
  },
  d2: { co2AvoidedKg: 300 },
  d3: { byMember: [{ label: 'Ana Silva', count: 3, weightKg: 12.5 }] },
};

const baseSpec = (blocks: ReportSpec['blocks']): ReportSpec => ({
  title: 'Impacto do trimestre',
  period: {
    from: '2026-01-01',
    to: '2026-03-31',
    label: '1.º trimestre de 2026',
  },
  summary: 'O CO2e evitado subiu face ao trimestre anterior.',
  blocks,
});

describe('report spec resolver', () => {
  it('preenche KPIs com os valores dos datasets e calcula a variação', () => {
    const report = resolveReport(
      baseSpec([
        {
          type: 'kpi',
          label: 'CO2e evitado',
          unit: 'kg',
          ref: { dataset: 'd1', path: 'co2AvoidedKg' },
          compareTo: { dataset: 'd2', path: 'co2AvoidedKg' },
        },
      ]),
      datasets,
    );
    expect(report.blocks).toEqual([
      {
        type: 'kpi',
        label: 'CO2e evitado',
        unit: 'kg',
        value: 360,
        compareValue: 300,
        changePct: 20,
      },
    ]);
  });

  it('devolve só as colunas pedidas em gráficos e tabelas, com os nomes reais', () => {
    const report = resolveReport(
      baseSpec([
        {
          type: 'chart',
          chart: 'line',
          title: 'Peso por mês',
          ref: { dataset: 'd1', path: 'trend' },
          x: 'period',
          y: ['weightKg'],
        },
        {
          type: 'table',
          title: 'Por membro',
          ref: { dataset: 'd3', path: 'byMember' },
          columns: [
            { key: 'label', label: 'Membro' },
            { key: 'weightKg', label: 'Peso (kg)' },
          ],
        },
      ]),
      datasets,
    );
    expect(report.blocks[0]).toMatchObject({
      rows: [
        { period: '2026-01', weightKg: 40 },
        { period: '2026-02', weightKg: 60 },
      ],
    });
    expect(report.blocks[1]).toMatchObject({
      rows: [{ label: 'Ana Silva', weightKg: 12.5 }],
    });
  });

  it('omite o bloco cuja referência não resolve e deixa uma nota', () => {
    const spec = baseSpec([
      {
        type: 'kpi',
        label: 'Inventado',
        ref: { dataset: 'd9', path: 'total' },
      },
      {
        type: 'kpi',
        label: 'Não numérico',
        ref: { dataset: 'd1', path: 'trend' },
      },
      { type: 'text', markdown: 'Texto livre' },
    ]);
    const report = resolveReport(spec, datasets);
    expect(report.blocks).toEqual([{ type: 'text', markdown: 'Texto livre' }]);
    expect(report.notes).toHaveLength(2);
    expect(findUnresolvedRefs(spec, datasets)).toEqual([
      expect.stringContaining('blocks.0'),
      expect.stringContaining('blocks.1'),
    ]);
  });

  it('não segue caminhos herdados do protótipo', () => {
    const spec = baseSpec([
      {
        type: 'kpi',
        label: 'x',
        ref: { dataset: 'd1', path: 'constructor.name' },
      },
    ]);
    expect(findUnresolvedRefs(spec, datasets)).toHaveLength(1);
  });

  it('valida a estrutura devolvida pelo modelo', () => {
    expect('error' in parseReportSpec({ title: 'x' })).toBe(true);
    const ok = parseReportSpec(baseSpec([{ type: 'text', markdown: 'ok' }]));
    expect('spec' in ok).toBe(true);
  });
});
