export type UserRole = 'admin' | 'agent';
export type SiteStatus = 'active' | 'paused';
export type IntegrationMode = 'push' | 'pull';
export type WhatsAppProviderType = 'evolution' | 'cloud_api';
export type AccountStatus = 'active' | 'paused' | 'disconnected';
export type CartStatus = 'active' | 'abandoned' | 'recovering' | 'recovered' | 'lost' | 'opted_out';
export type ScheduledMessageStatus = 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled' | 'held_disconnected' | 'sandbox';
export type ConversationOwner = 'ai' | 'human';
export type MessageDirection = 'inbound' | 'outbound';
export type MessageSenderType = 'customer' | 'system' | 'ai' | 'human';
export type AIProviderType = 'openai' | 'anthropic' | 'gemini';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface PullFieldMapping {
  externalCartId?: string;
  customerName?: string;
  phone?: string;
  email?: string;
  items?: string;
  itemName?: string;
  itemQuantity?: string;
  itemPrice?: string;
  itemImageUrl?: string;
  itemProductUrl?: string;
  cartTotal?: string;
  currency?: string;
  recoveryUrl?: string;
  whatsappConsent?: string;
  status?: string;
  completedValue?: string;
}

export const DEFAULT_PULL_FIELD_MAPPING: PullFieldMapping = {
  externalCartId: 'id',
  customerName: 'customer_name',
  phone: 'phone',
  email: 'email',
  items: 'items',
  itemName: 'name',
  itemQuantity: 'quantity',
  itemPrice: 'price',
  itemImageUrl: 'image_url',
  itemProductUrl: 'product_url',
  cartTotal: 'total',
  currency: 'currency',
  recoveryUrl: 'recovery_url',
  whatsappConsent: 'whatsapp_consent',
  status: 'status',
  completedValue: 'completed',
};

export const DEFAULT_OPT_OUT_KEYWORDS = [
  'stop',
  'unsubscribe',
  'cancel',
  'opt out',
  'optout',
  'no more',
  'band karo',
  'mat bhejo',
  'ruko',
  'nahi chahiye',
  'बंद करो',
  'मत भेजो',
];

export const DEFAULT_HANDOFF_KEYWORDS = [
  'human',
  'agent',
  'person',
  'support',
  'manager',
  'complaint',
  'refund',
  'fraud',
  'scam',
  'angry',
  'worst',
  'terrible',
  'cheat',
  'insaan',
  'kisi se baat',
  'call me',
  'talk to someone',
  'speak to someone',
];

export const DEFAULT_SEQUENCE_STEPS = [
  {
    stepOrder: 1,
    name: 'Friendly Reminder',
    delayMinutes: 60,
    variants: [
      'Hi {{first_name}}! You left *{{product_name}}* in your cart ({{cart_total}}). Ready to complete your order? {{recovery_url}}',
      'Hey {{first_name}}, your *{{product_name}}* is still waiting for you! Complete checkout easily here: {{recovery_url}}',
      'Hello {{first_name}}! Just a quick reminder that your cart ({{cart_total}}) on {{site_name}} is saved. Pick up where you left off: {{recovery_url}}',
    ],
    freeDelivery: false,
    templateName: 'abandoned_cart_reminder_1',
    templateLanguage: 'en',
  },
  {
    stepOrder: 2,
    name: 'Trust & Reassurance',
    delayMinutes: 1440,
    variants: [
      'Hi {{first_name}}! Thousands of happy customers love our *{{product_name}}*. Fast delivery, easy returns, and secure checkout guaranteed. Finish your order here: {{recovery_url}}',
      'Still thinking about *{{product_name}}*, {{first_name}}? We offer reliable doorstep delivery and hassle-free returns. Reply here if you have any questions, or checkout now: {{recovery_url}}',
    ],
    freeDelivery: false,
    templateName: 'abandoned_cart_trust_2',
    templateLanguage: 'en',
  },
  {
    stepOrder: 3,
    name: 'Final Incentive',
    delayMinutes: 2880,
    variants: [
      'Hi {{first_name}}, we really don\'t want you to miss out on *{{product_name}}*! Enjoy a special saving with code *{{discount_code}}* before your cart expires: {{recovery_url}}',
      'Last chance, {{first_name}}! Complete your order for *{{product_name}}* today with free delivery / code *{{discount_code}}*: {{recovery_url}}',
    ],
    freeDelivery: true,
    discountCode: 'SAVE5',
    discountPercent: 5,
    templateName: 'abandoned_cart_offer_3',
    templateLanguage: 'en',
  },
];
