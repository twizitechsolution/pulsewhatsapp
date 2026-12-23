import type { AIConversationTurn, AIProviderClient, LLMCallResult } from './types';

/**
 * OpenAI Chat Completions API client (supports GPT-4o mini default & GPT-4o).
 */
export class OpenAIClient implements AIProviderClient {
  readonly providerName = 'openai' as const;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'gpt-4o-mini') {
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
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const messages = [
      { role: 'system', content: systemPrompt },
      ...history.slice(-10).map((turn) => ({
        role: turn.role === 'customer' ? 'user' : 'assistant',
        content: turn.body,
      })),
      { role: 'user', content: userMessage },
    ];

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.65,
          max_tokens: options?.maxTokens ?? 550,
          messages,
        }),
        signal: controller.signal,
      });

      const data: any = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          `OpenAI API error (${res.status}): ${data?.error?.message || JSON.stringify(data)}`
        );
      }

      const text = String(data?.choices?.[0]?.message?.content || '').trim();
      return {
        text,
        inputTokens: data?.usage?.prompt_tokens,
        outputTokens: data?.usage?.completion_tokens,
        raw: data,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
