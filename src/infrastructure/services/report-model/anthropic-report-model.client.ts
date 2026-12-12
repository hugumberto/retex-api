import Anthropic from '@anthropic-ai/sdk';
import { Injectable } from '@nestjs/common';
import {
  IReportModelClient,
  ReportModelRequest,
} from '../../../app/services/interfaces/report-model.interface';

const DEFAULT_MODEL = 'claude-opus-5-5';
const MAX_TOKENS = 16000;
// Por pedido ao modelo; o agente tem o seu próprio limite para a execução inteira.
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * Claude API através do SDK oficial.
 *
 * - `fallbacks: "default"`: se o modelo recusar um pedido por política, a API
 *   repete-o noutro modelo na mesma chamada, em vez de devolver a recusa.
 *   O Haiku não suporta fallbacks do lado do servidor, por isso fica sem eles.
 * - `cache_control` no topo: guarda em cache o prefixo estável (ferramentas e
 *   prompt de sistema) entre as voltas do ciclo de ferramentas.
 */
@Injectable()
export class AnthropicReportModelClient implements IReportModelClient {
  readonly model = process.env.REPORT_AGENT_MODEL || DEFAULT_MODEL;
  private readonly client: Anthropic | null = process.env.ANTHROPIC_API_KEY
    ? new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
        timeout: REQUEST_TIMEOUT_MS,
        maxRetries: 2,
      })
    : null;

  isConfigured(): boolean {
    return Boolean(this.client) && process.env.REPORT_AGENT_ENABLED !== 'false';
  }

  async createMessage({
    system,
    tools,
    messages,
    signal,
  }: ReportModelRequest): Promise<Anthropic.Beta.BetaMessage> {
    if (!this.client) {
      throw new Error('ANTHROPIC_API_KEY não está definida');
    }
    const supportsFallbacks = !this.model.startsWith('claude-haiku');
    return this.client.beta.messages.create(
      {
        model: this.model,
        max_tokens: MAX_TOKENS,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        system,
        tools,
        messages,
        ...(supportsFallbacks
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
      },
      { signal },
    );
  }
}
