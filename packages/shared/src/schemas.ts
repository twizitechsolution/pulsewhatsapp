import { z } from 'zod';

export const cartItemSchema = z.object({
  externalProductId: z.string().optional(),
  name: z.string().min(1).max(300),
  quantity: z.number().int().min(1).max(999).default(1),
  price: z.number().min(0).max(10_000_000),
  imageUrl: z.string().url().optional().or(z.literal('')).transform((v) => v || undefined),
  productUrl: z.string().url().optional().or(z.literal('')).transform((v) => v || undefined),
});

export const upsertCartSchema = z.object({
  externalCartId: z.string().min(1).max(200),
  customerName: z.string().max(200).optional().default(''),
  phone: z.string().min(6).max(40),
  email: z.string().email().optional().or(z.literal('')).transform((v) => v || undefined),
  items: z.array(cartItemSchema).min(1).max(100),
  cartTotal: z.number().min(0).max(100_000_000),
  currency: z.string().min(3).max(5).default('INR'),
  recoveryUrl: z.string().url().optional().or(z.literal('')).transform((v) => v || undefined),
  whatsappConsent: z.boolean().default(false),
  metadata: z.record(z.unknown()).optional(),
});

export const completeOrderSchema = z.object({
  externalCartId: z.string().min(1).max(200).optional(),
  externalOrderId: z.string().min(1).max(200).optional(),
  phone: z.string().min(6).max(40).optional(),
  orderTotal: z.number().min(0).max(100_000_000).optional(),
  currency: z.string().min(3).max(5).optional(),
}).refine((d) => Boolean(d.externalCartId || d.phone), {
  message: 'Either externalCartId or phone must be provided',
});

export const createSiteSchema = z.object({
  name: z.string().min(2).max(120),
  domain: z.string().min(3).max(200),
  integrationMode: z.enum(['push', 'pull']).default('push'),
  abandonmentMinutes: z.number().int().min(1).max(1440).default(30),
  allowedStartHour: z.number().int().min(0).max(23).default(9),
  allowedEndHour: z.number().int().min(1).max(24).default(21),
  timezone: z.string().min(2).max(64).default('Asia/Kolkata'),
  defaultCountryCode: z.string().min(1).max(5).default('91'),
  maxDiscountPercent: z.number().min(0).max(100).default(10),
  allowFreeDelivery: z.boolean().default(true),
  sandboxMode: z.boolean().default(true),
  sandboxTestPhone: z.string().max(40).optional().nullable(),
  whatsappAccountId: z.string().uuid().optional().nullable(),
  pullApiUrl: z.string().url().optional().nullable().or(z.literal('')).transform((v) => v || null),
  pullAuthHeader: z.string().max(500).optional().nullable(),
  pullIntervalMinutes: z.number().int().min(1).max(1440).default(10),
  pullFieldMapping: z.record(z.string()).optional().nullable(),
  brandVoice: z.string().max(5000).optional().default(''),
  productSummary: z.string().max(10000).optional().default(''),
  deliveryPolicy: z.string().max(5000).optional().default(''),
  returnPolicy: z.string().max(5000).optional().default(''),
  paymentPolicy: z.string().max(5000).optional().default(''),
  faqContent: z.string().max(10000).optional().default(''),
  knowledgeBase: z.string().max(100000).optional().default(''),
});

export const updateSiteSchema = createSiteSchema.partial().extend({
  status: z.enum(['active', 'paused']).optional(),
});

export const createAccountSchema = z.object({
  name: z.string().min(2).max(120),
  provider: z.enum(['evolution', 'cloud_api']),
  phoneNumber: z.string().max(40).optional().nullable(),
  evolutionInstanceName: z.string().min(2).max(100).optional().nullable(),
  evolutionApiUrl: z.string().url().optional().nullable(),
  evolutionApiKey: z.string().max(500).optional().nullable(),
  metaPhoneNumberId: z.string().max(100).optional().nullable(),
  metaWabaId: z.string().max(100).optional().nullable(),
  metaAccessToken: z.string().max(1000).optional().nullable(),
  metaWebhookVerifyToken: z.string().max(200).optional().nullable(),
  dailyCap: z.number().int().min(1).max(100_000).default(200),
  minDelaySeconds: z.number().int().min(1).max(300).default(8),
  maxDelaySeconds: z.number().int().min(1).max(600).default(25),
  errorPauseThreshold: z.number().int().min(1).max(100).default(5),
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  status: z.enum(['active', 'paused', 'disconnected']).optional(),
});

export const sequenceStepInputSchema = z.object({
  stepOrder: z.number().int().min(1).max(20),
  name: z.string().min(1).max(120),
  delayMinutes: z.number().int().min(1).max(43200),
  variants: z.array(z.string().min(1).max(2000)).min(1).max(10),
  imageUrl: z.string().url().optional().nullable().or(z.literal('')).transform((v) => v || null),
  discountCode: z.string().max(60).optional().nullable(),
  discountPercent: z.number().min(0).max(100).optional().nullable(),
  freeDelivery: z.boolean().default(false),
  templateName: z.string().max(120).optional().nullable(),
  templateLanguage: z.string().max(20).default('en'),
  templateParams: z.array(z.string()).default(['customer_name', 'product_name', 'recovery_url']),
  isActive: z.boolean().default(true),
});

export const updateSequenceSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  isActive: z.boolean().optional(),
  steps: z.array(sequenceStepInputSchema).min(1).max(10),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
});

export const createUserSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'agent']).default('agent'),
});

export const updateSettingsSchema = z.object({
  aiProvider: z.enum(['openai', 'anthropic', 'gemini']).optional(),
  aiModel: z.string().min(2).max(120).optional(),
  openaiApiKey: z.string().max(500).optional(),
  anthropicApiKey: z.string().max(500).optional(),
  geminiApiKey: z.string().max(500).optional(),
  teamAlertPhone: z.string().max(40).optional().nullable(),
  optOutKeywords: z.array(z.string().min(1).max(80)).optional(),
  handoffKeywords: z.array(z.string().min(1).max(80)).optional(),
  estimatedCostEvolution: z.number().min(0).max(100).optional(),
  estimatedCostCloudApi: z.number().min(0).max(100).optional(),
});

export const replyMessageSchema = z.object({
  body: z.string().min(1).max(4000),
});

export const testMessageSchema = z.object({
  phone: z.string().min(6).max(40),
  message: z.string().min(1).max(2000).optional(),
});
