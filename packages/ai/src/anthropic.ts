import type { AIConversationTurn, AIProviderClient, LLMCallResult } from './types';

/**
 * Anthropic Messages API client (supports Claude Haiku default & Claude Sonnet).
 */
export class AnthropicClient implements AIProviderClient {
  readonly providerName = 'anthropic' as const;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'claude-3-5-haiku-latest') {
    this.apiKey = apiKey;
    this.model = model;
  }

  async generateReply(
    systemPrompt: string,
    userMessage: string,
    history: AIConversationTurn[],
    options?: { maxTokens?: number }
  ): Promise<LLMCallResult> {
    if (!this.apiKey) {
      throw new Error('ANTHROPIC_API_KEY is not configured');
    }

    const messages = [
      ...history.slice(-10).map((turn) => ({
        role: turn.role === 'customer' ? 'user' : 'assistant',
        content: turn.body,
      })),
      { role: 'user', content: userMessage },
    ];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: options?.maxTokens ?? 550,
          temperature: 0.6,
          system: systemPrompt,
          messages,
        }),
        signal: controller.signal,
      });

      const data: any = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          `Anthropic API error (${res.status}): ${data?.error?.message || JSON.stringify(data)}`
        );
      }

      const text = (data?.content || [])
        .filter((b: any) => b?.type === 'text')
        .map((b: any) => b.text)
        .join('\n')
        .trim();

      return {
        text,
        inputTokens: data?.usage?.input_tokens,
        outputTokens: data?.usage?.output_tokens,
        raw: data,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
