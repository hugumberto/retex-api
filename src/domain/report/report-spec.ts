/**
 * Formato dos relatórios gerados pelo agente.
 *
 * O modelo devolve um `ReportSpec`: escolhe o que mostrar e aponta para os
 * resultados das ferramentas (`DataRef`). Os valores nunca vêm do modelo — o
 * servidor resolve cada referência sobre os datasets reais e produz o
 * `ResolvedReport`, que é o que o portal desenha.
 */

/** Referência a um valor de um dataset: `{ dataset: 'd1', path: 'byStatus' }`. */
export interface DataRef {
  dataset: string;
  path: string;
}

export type ReportUnit = 'kg' | 'L' | 'un' | '%';
export type ReportChartKind = 'line' | 'bar' | 'pie';

export type ReportBlockSpec =
  | {
      type: 'kpi';
      label: string;
      ref: DataRef;
      unit?: ReportUnit;
      /** Valor de comparação (ex.: o mesmo indicador no período anterior). */
      compareTo?: DataRef;
    }
  | {
      type: 'chart';
      chart: ReportChartKind;
      title: string;
      ref: DataRef;
      /** Campo das linhas usado no eixo X (ou nas fatias). */
      x: string;
      /** Campos numéricos desenhados. */
      y: string[];
    }
  | {
      type: 'table';
      title: string;
      ref: DataRef;
      columns: { key: string; label: string }[];
      limit?: number;
    }
  | { type: 'text'; markdown: string };

/** `answer` = resposta curta em texto (só título e `summary`); omisso = relatório. */
export type ReportKind = 'report' | 'answer';

export interface ReportSpec {
  kind?: ReportKind;
  title: string;
  period: { from: string | null; to: string | null; label: string };
  summary: string;
  blocks: ReportBlockSpec[];
  notes?: string[];
}

export type ReportRow = Record<string, string | number | null>;

export type ResolvedReportBlock =
  | {
      type: 'kpi';
      label: string;
      unit?: ReportUnit;
      value: number;
      compareValue?: number;
      /** Variação percentual face a `compareValue`; ausente se este for 0. */
      changePct?: number;
    }
  | {
      type: 'chart';
      chart: ReportChartKind;
      title: string;
      x: string;
      y: string[];
      rows: ReportRow[];
    }
  | {
      type: 'table';
      title: string;
      columns: { key: string; label: string }[];
      rows: ReportRow[];
    }
  | { type: 'text'; markdown: string };

export interface ResolvedReport {
  kind?: ReportKind;
  title: string;
  period: { from: string | null; to: string | null; label: string };
  summary: string;
  blocks: ResolvedReportBlock[];
  notes: string[];
}
