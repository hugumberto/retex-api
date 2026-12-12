import { z } from 'zod';
import {
  ReportSpec,
  ResolvedReport,
} from '../../../../domain/report/report-spec';
import { ToolInputSchema } from './report-tools';

/**
 * Resposta curta em texto: dúvidas sobre o portal e a operação, ou perguntas
 * diretas sobre os dados que não pedem um relatório. Fica guardada como um
 * relatório do tipo `answer`, só com título e texto, no mesmo histórico.
 */
export const ANSWER_TOOL_NAME = 'answer_question';

export const MAX_ANSWER_LENGTH = 4000;

export const ANSWER_INPUT_SCHEMA: ToolInputSchema = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description:
        'Título curto da resposta (a pergunta resumida), ex.: "Como pedir uma recolha".',
    },
    answer: {
      type: 'string',
      description:
        'Resposta em PT-PT, em markdown simples (parágrafos, listas com "-", **negrito**). Números só os que vieram das ferramentas.',
    },
  },
  required: ['title', 'answer'],
  additionalProperties: false,
};

const answerSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    answer: z.string().trim().min(1).max(MAX_ANSWER_LENGTH),
  })
  .strip();

export const parseAnswer = (
  raw: unknown,
): { spec: ReportSpec; report: ResolvedReport } | { error: string } => {
  const parsed = answerSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return {
      error: parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'input'}: ${issue.message}`)
        .join('; '),
    };
  }
  const { title, answer } = parsed.data;
  const period = { from: null, to: null, label: '' };
  return {
    spec: {
      kind: 'answer',
      title,
      period,
      summary: answer,
      blocks: [],
      notes: [],
    },
    report: {
      kind: 'answer',
      title,
      period,
      summary: answer,
      blocks: [],
      notes: [],
    },
  };
};

/** Título a partir do pedido, quando o modelo responde sem dar um. */
export const answerTitle = (prompt: string): string => {
  const text = prompt.trim().replace(/\s+/g, ' ');
  const short = text.length > 120 ? `${text.slice(0, 117).trimEnd()}…` : text;
  return short.charAt(0).toUpperCase() + short.slice(1);
};
