export type AIProviderName = 'openai' | 'anthropic' | 'gemini';

export interface AIModelConfig {
  provider: AIProviderName;
  model: string;
  apiKey: string;
}

export interface AICartItem {
  name: string;
  quantity: number;
  price: number;
  productUrl?: string | null;
}

export interface AIConversationTurn {
  role: 'customer' | 'assistant';
  body: string;
  timestamp?: string;
}

export interface AIContext {
  siteName: string;
  knowledgeBase?: string;
  brandVoice: string;
  productSummary: string;
  deliveryPolicy: string;
  returnPolicy: string;
  paymentPolicy: string;
  faqContent: string;
  customerName: string;
  cartTotal?: number;
  currency?: string;
  recoveryUrl?: string | null;
  cartItems: AICartItem[];
  maxDiscountPercent: number;
  allowFreeDelivery: boolean;
  history: AIConversationTurn[];
  latestCustomerMessage: string;
  optOutKeywords: string[];
  handoffKeywords: string[];
}

export interface AIReplyResult {
  action: 'reply' | 'handoff' | 'opt_out';
  replyText: string;
  confidence: number;
  shouldHandoff: boolean;
  handoffReason?: string;
  handoffTriggerType?: 'keyword' | 'complaint' | 'low_confidence' | 'unknown_info' | 'customer_request';
  optOutKeyword?: string;
  offeredDiscountPercent?: number | null;
  provider: AIProviderName | 'rules';
  model: string;
  systemPrompt: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
  raw?: unknown;
  error?: string;
}

export interface LLMCallResult {
  text: string;
  inputTokens?: number;
  outputTokens?: number;
  raw?: unknown;
}

export interface AIProviderClient {
  readonly providerName: AIProviderName;
  generateReply(
    systemPrompt: string,
    userMessage: string,
    history: AIConversationTurn[],
    options?: { maxTokens?: number }
  ): Promise<LLMCallResult>;
}
