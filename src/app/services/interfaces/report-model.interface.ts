import type Anthropic from '@anthropic-ai/sdk';

export interface ReportModelRequest {
  system: Anthropic.Beta.BetaTextBlockParam[];
  tools: Anthropic.Beta.BetaTool[];
  messages: Anthropic.Beta.BetaMessageParam[];
  signal?: AbortSignal;
}

/**
 * Cliente do modelo usado pelo agente de relatórios.
 *
 * Fica atrás de uma interface, como o email e o geocoding, para os testes não
 * chamarem a API e para a configuração (modelo, chave, fallbacks) viver na
 * infraestrutura.
 */
export interface IReportModelClient {
  /** Id do modelo, para o registo da execução. */
  readonly model: string;
  /** `false` sem chave da API ou com o agente desligado por configuração. */
  isConfigured(): boolean;
  createMessage(request: ReportModelRequest): Promise<Anthropic.Beta.BetaMessage>;
}
