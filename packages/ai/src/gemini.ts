import type { AIConversationTurn, AIProviderClient, LLMCallResult } from './types';

/**
 * Google Gemini REST API client (supports Gemini Flash models).
 */
export class GeminiClient implements AIProviderClient {
  readonly providerName = 'gemini' as const;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'gemini-2.0-flash') {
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
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const contents = [
      ...history.slice(-10).map((turn) => ({
        role: turn.role === 'customer' ? 'user' : 'model',
        parts: [{ text: turn.body }],
      })),
      { role: 'user', parts: [{ text: userMessage }] },
    ];

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      this.model
    )}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.6,
            maxOutputTokens: options?.maxTokens ?? 550,
            responseMimeType: 'application/json',
          },
        }),
        signal: controller.signal,
      });

      const data: any = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          `Gemini API error (${res.status}): ${data?.error?.message || JSON.stringify(data)}`
        );
      }

      const text =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p.text || '')
          .join('\n')
          .trim() || '';

      return {
        text,
        inputTokens: data?.usageMetadata?.promptTokenCount,
        outputTokens: data?.usageMetadata?.candidatesTokenCount,
        raw: data,
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
