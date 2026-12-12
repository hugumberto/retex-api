import { z } from 'zod';
import {
  DataRef,
  ReportBlockSpec,
  ReportRow,
  ReportSpec,
  ResolvedReport,
  ResolvedReportBlock,
} from '../../../../domain/report/report-spec';
import { DATE_ONLY_PATTERN } from '../../../../domain/dashboard/date-range';
import { ToolInputSchema } from './report-tools';

export const RENDER_REPORT_TOOL_NAME = 'render_report';

const MAX_BLOCKS = 12;
const MAX_CHART_ROWS = 60;
const DEFAULT_TABLE_ROWS = 20;
const MAX_TABLE_ROWS = 100;

// ---------------------------------------------------------------------------
// Schema enviado ao modelo (compatível com strict) e validação no servidor.

const dataRefJson = {
  type: 'object',
  description:
    'Referência a um valor de um dataset devolvido por uma ferramenta.',
  properties: {
    dataset: { type: 'string', description: 'Id do dataset, ex.: "d1".' },
    path: {
      type: 'string',
      description:
        'Caminho com pontos dentro do dataset, ex.: "totalWeightKg", "byStatus", "byMember". Índices de listas com números: "trend.0.weightKg".',
    },
  },
  required: ['dataset', 'path'],
  additionalProperties: false,
};

export const RENDER_REPORT_INPUT_SCHEMA: ToolInputSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Título curto do relatório.' },
    period: {
      type: 'object',
      properties: {
        from: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
        to: { anyOf: [{ type: 'string', format: 'date' }, { type: 'null' }] },
        label: {
          type: 'string',
          description: 'Período legível, ex.: "3.º trimestre de 2026".',
        },
      },
      required: ['from', 'to', 'label'],
      additionalProperties: false,
    },
    summary: {
      type: 'string',
      description:
        'Síntese em PT-PT, 2 a 5 frases. Só números que vieram das ferramentas.',
    },
    blocks: {
      type: 'array',
      description: `Até ${MAX_BLOCKS} blocos, pela ordem em que aparecem.`,
      items: {
        anyOf: [
          {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['kpi'] },
              label: { type: 'string' },
              ref: {
                ...dataRefJson,
                description: 'Tem de apontar para um número.',
              },
              unit: { type: 'string', enum: ['kg', 'L', 'un', '%'] },
              compareTo: {
                ...dataRefJson,
                description:
                  'Número de comparação, ex.: o mesmo indicador no período anterior.',
              },
            },
            required: ['type', 'label', 'ref'],
            additionalProperties: false,
          },
          {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['chart'] },
              chart: { type: 'string', enum: ['line', 'bar', 'pie'] },
              title: { type: 'string' },
              ref: {
                ...dataRefJson,
                description: 'Tem de apontar para uma lista de objetos.',
              },
              x: {
                type: 'string',
                description: 'Campo das linhas para o eixo X (ou fatias).',
              },
              y: {
                type: 'array',
                items: { type: 'string' },
                description: 'Campos numéricos a desenhar.',
              },
            },
            required: ['type', 'chart', 'title', 'ref', 'x', 'y'],
            additionalProperties: false,
          },
          {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['table'] },
              title: { type: 'string' },
              ref: {
                ...dataRefJson,
                description: 'Tem de apontar para uma lista de objetos.',
              },
              columns: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    key: { type: 'string' },
                    label: { type: 'string' },
                  },
                  required: ['key', 'label'],
                  additionalProperties: false,
                },
              },
              limit: {
                type: 'integer',
                description: `Máximo de linhas (por omissão ${DEFAULT_TABLE_ROWS}).`,
              },
            },
            required: ['type', 'title', 'ref', 'columns'],
            additionalProperties: false,
          },
          {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['text'] },
              markdown: {
                type: 'string',
                description: 'Texto curto em markdown simples.',
              },
            },
            required: ['type', 'markdown'],
            additionalProperties: false,
          },
        ],
      },
    },
    notes: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Notas de rodapé, ex.: "Os valores ambientais são estimativas."',
    },
  },
  required: ['title', 'period', 'summary', 'blocks'],
  additionalProperties: false,
};

const dataRefSchema = z.object({
  dataset: z.string().min(1),
  path: z.string().min(1),
});
const nullableDate = z.string().regex(DATE_ONLY_PATTERN).nullable();

const blockSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('kpi'),
    label: z.string().min(1).max(120),
    ref: dataRefSchema,
    unit: z.enum(['kg', 'L', 'un', '%']).optional(),
    compareTo: dataRefSchema.optional(),
  }),
  z.object({
    type: z.literal('chart'),
    chart: z.enum(['line', 'bar', 'pie']),
    title: z.string().min(1).max(160),
    ref: dataRefSchema,
    x: z.string().min(1),
    y: z.array(z.string().min(1)).min(1).max(4),
  }),
  z.object({
    type: z.literal('table'),
    title: z.string().min(1).max(160),
    ref: dataRefSchema,
    columns: z
      .array(z.object({ key: z.string().min(1), label: z.string().min(1) }))
      .min(1)
      .max(8),
    limit: z.number().int().min(1).max(MAX_TABLE_ROWS).optional(),
  }),
  z.object({ type: z.literal('text'), markdown: z.string().min(1).max(4000) }),
]);

export const reportSpecSchema = z.object({
  title: z.string().min(1).max(200),
  period: z.object({
    from: nullableDate,
    to: nullableDate,
    label: z.string().min(1).max(120),
  }),
  summary: z.string().min(1).max(2000),
  blocks: z.array(blockSchema).min(1).max(MAX_BLOCKS),
  notes: z.array(z.string().max(300)).max(10).optional(),
});

export const parseReportSpec = (
  raw: unknown,
): { ok: true; spec: ReportSpec } | { ok: false; error: string } => {
  const parsed = reportSpecSchema.safeParse(raw);
  if (parsed.success) {
    return { ok: true, spec: parsed.data as ReportSpec };
  }
  return {
    ok: false,
    error: parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
      .join('; '),
  };
};

// ---------------------------------------------------------------------------
// Resolução das referências sobre os datasets reais.

class UnresolvedRefError extends Error {}

const readPath = (datasets: Record<string, unknown>, ref: DataRef): unknown => {
  if (!Object.prototype.hasOwnProperty.call(datasets, ref.dataset)) {
    throw new UnresolvedRefError(`o dataset ${ref.dataset} não existe`);
  }
  let current: unknown = datasets[ref.dataset];
  for (const segment of ref.path.split('.').filter(Boolean)) {
    if (
      current === null ||
      current === undefined ||
      typeof current !== 'object'
    ) {
      throw new UnresolvedRefError(
        `"${ref.path}" não existe em ${ref.dataset}`,
      );
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      throw new UnresolvedRefError(
        `"${ref.path}" não existe em ${ref.dataset}`,
      );
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
};

const readNumber = (
  datasets: Record<string, unknown>,
  ref: DataRef,
): number => {
  const value = readPath(datasets, ref);
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new UnresolvedRefError(
      `"${ref.path}" em ${ref.dataset} não é um número`,
    );
  }
  return value;
};

const toCell = (value: unknown): string | number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  return JSON.stringify(value);
};

const readRows = (
  datasets: Record<string, unknown>,
  ref: DataRef,
  keys: string[],
  limit: number,
): ReportRow[] => {
  const value = readPath(datasets, ref);
  if (!Array.isArray(value)) {
    throw new UnresolvedRefError(
      `"${ref.path}" em ${ref.dataset} não é uma lista`,
    );
  }
  const rows = value.filter(
    (row): row is Record<string, unknown> =>
      row !== null && typeof row === 'object',
  );
  const missing = keys.filter(
    (key) => rows.length && !rows.some((row) => key in row),
  );
  if (missing.length) {
    throw new UnresolvedRefError(
      `campos inexistentes em ${ref.dataset}.${ref.path}: ${missing.join(', ')}`,
    );
  }
  return rows
    .slice(0, limit)
    .map((row) =>
      Object.fromEntries(keys.map((key) => [key, toCell(row[key])])),
    );
};

const blockName = (block: ReportBlockSpec): string =>
  block.type === 'text'
    ? 'texto'
    : `"${block.type === 'kpi' ? block.label : block.title}"`;

const resolveBlock = (
  block: ReportBlockSpec,
  datasets: Record<string, unknown>,
): ResolvedReportBlock => {
  switch (block.type) {
    case 'kpi': {
      const value = readNumber(datasets, block.ref);
      const resolved: ResolvedReportBlock = {
        type: 'kpi',
        label: block.label,
        value,
      };
      if (block.unit) resolved.unit = block.unit;
      if (block.compareTo) {
        const compareValue = readNumber(datasets, block.compareTo);
        resolved.compareValue = compareValue;
        if (compareValue !== 0) {
          resolved.changePct =
            Math.round(
              ((value - compareValue) / Math.abs(compareValue)) * 1000,
            ) / 10;
        }
      }
      return resolved;
    }
    case 'chart':
      return {
        type: 'chart',
        chart: block.chart,
        title: block.title,
        x: block.x,
        y: block.y,
        rows: readRows(
          datasets,
          block.ref,
          [block.x, ...block.y],
          MAX_CHART_ROWS,
        ),
      };
    case 'table':
      return {
        type: 'table',
        title: block.title,
        columns: block.columns,
        rows: readRows(
          datasets,
          block.ref,
          block.columns.map((column) => column.key),
          block.limit ?? DEFAULT_TABLE_ROWS,
        ),
      };
    case 'text':
      return { type: 'text', markdown: block.markdown };
  }
};

/**
 * Preenche o relatório com os valores reais. Um bloco cuja referência não
 * resolve é descartado e fica uma nota — preferível a mostrar um número que
 * não veio dos dados.
 */
export const resolveReport = (
  spec: ReportSpec,
  datasets: Record<string, unknown>,
): ResolvedReport => {
  const notes = [...(spec.notes ?? [])];
  const blocks: ResolvedReportBlock[] = [];
  for (const block of spec.blocks) {
    try {
      blocks.push(resolveBlock(block, datasets));
    } catch (error) {
      if (!(error instanceof UnresolvedRefError)) throw error;
      notes.push(`Bloco ${blockName(block)} omitido: ${error.message}.`);
    }
  }
  return {
    title: spec.title,
    period: spec.period,
    summary: spec.summary,
    blocks,
    notes,
  };
};

/** Referências que não resolvem — para devolver ao modelo e ele corrigir. */
export const findUnresolvedRefs = (
  spec: ReportSpec,
  datasets: Record<string, unknown>,
): string[] => {
  const problems: string[] = [];
  spec.blocks.forEach((block, index) => {
    try {
      resolveBlock(block, datasets);
    } catch (error) {
      if (!(error instanceof UnresolvedRefError)) throw error;
      problems.push(`blocks.${index} (${blockName(block)}): ${error.message}`);
    }
  });
  return problems;
};
