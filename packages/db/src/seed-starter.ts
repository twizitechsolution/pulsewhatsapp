import { prisma } from './index';
import { encryptSecret, generateApiKey, generateWebhookSecret } from '@pulse/shared';

const STARTER_KB = `# PLIX — Complete WhatsApp AI Knowledge Base & Conversion Guide

## 1. Brand & Platform Overview
- Brand Name: PLIX (The Plant Fix)
- Website / App URL: https://plix-lklnsgaklhme.shop
- Registration Link: https://plix-lklnsgaklhme.shop/register
- Login Link: https://plix-lklnsgaklhme.shop/login
- Brand Positioning: India's plant-based, clean-label nutrition & skincare brand (signature Pomegranate Skincare Line: Collagen Bounce Dewy Serum, Youth Renewal Night Cream, Juicy Cleanser, Plump Lips Mask).
- Partner Model: Users choose PLIX partner plans with daily automated credits (12:00 AM IST), withdrawals, referral commissions, check-in rewards, and team missions.

## 2. Wallet System
1. Recharge Wallet (total_recharge): Used only to buy plans. Funded via UPI / Paytm automatic gateway recharge.
2. Withdrawable Balance (balance): Receives Daily Plan Income (12:00 AM IST), Referral Commissions, Daily Check-in Rewards, and Team Mission Rewards. Withdrawable to linked bank account.

## 3. Investment Plans & Buying Rules
- Mandatory First-Plan Rule: Every new user must buy the Recommended Plan (Plix Offer Plan Daily Withdrawal — ₹1,000) first before buying any Daily or VIP plan.
- Starter / Recommended Plan: Plix Offer Plan Daily Withdrawal — ₹1,000 (Must be bought first)
- Daily Income Plans: ₹300, ₹1,700, ₹5,000, ₹7,500, ₹10,000
- VIP Plans: VIP PLAN A (₹800), VIP PLAN B (₹1,500), VIP PLAN C (₹2,000)

## 4. Recharge / Deposit Process & Rules
- Minimum Recharge: ₹300 (starter plan requires ₹1,000)
- Quick Recharge Buttons: ₹1,000, ₹300, ₹1,700, ₹5,000, ₹7,500, ₹10,000
- Payment Method: Automated WatchPay Gateway (Paytm / UPI QR / UPI ID)
- Instant Approval: Go to Recharge (/app/recharge) -> select amount (e.g. ₹1,000) -> Submit -> Pay via UPI/Paytm -> auto-verified.
- Pending Order Rules: Max 5 pending orders in 60 minutes; max 8 unpaid/failed orders per hour. Unpaid orders expire after 1 hour.
- If user says "Payment ho gaya par balance nahi aaya": Ask for registered mobile number, Order No / UTR, and payment screenshot.

## 5. Withdrawal Rules & Eligibility
- Minimum Withdrawal: ₹250
- Maximum Withdrawal: ₹50,000
- Withdrawal Fee: 10%
- Withdrawal Timing: 07:00 AM to 06:00 PM IST
- Daily Limit: 1 withdrawal per day per user
- Bank Binding: Real Name, Bank Account Number, and 11-character IFSC Code under Bank Settings (/app/add).
- Referral Commission & Admin-Credited Bonus can be withdrawn directly without any VIP plan.

## 6. Referral Commission, Check-in & Team Missions
- Level 1 Referral Commission: 50% instant commission on every referred member's approved deposit (withdrawable directly).
- Daily Check-in Code (/app/check): Redeem daily code from official Telegram channel.
- Team Missions (/app/tass): Daily rewards for new active Level-1 members today: 3=₹50, 5=₹120, 10=₹300, 20=₹700, 35=₹1,500, 50=₹3,000, 100=₹7,000.

## 7. AI Agent Instructions & Tone
- Language: Natural, polite Hinglish (or English if user writes in English).
- Keep messages short (2-4 lines max).
- Guide confused leads clearly step by step toward completing checkout/recharge.
- Never invent facts or promise guarantees outside this knowledge base.`;

const STARTER_STEPS = [
  {
    stepOrder: 1,
    name: 'Friendly Reminder (30 min)',
    delayMinutes: 30,
    variants: [
      'Hi {{first_name}}! Aapne *{{site_name}}* par apna {{product_name}} ({{cart_total}}) start kiya tha par complete nahi hua. Koi doubt ya payment issue aaya kya? Direct link: {{recovery_url}}',
      'Hey {{first_name}}, aapka {{product_name}} ({{cart_total}}) pending hai. UPI/Paytm se turant complete kar sakte hain: {{recovery_url}} — kisi bhi help ke liye yahin reply karein!',
    ],
    freeDelivery: false,
    templateName: 'cart_reminder_step_1',
    templateLanguage: 'en',
  },
  {
    stepOrder: 2,
    name: 'Trust & Process Clarity (24 hr)',
    delayMinutes: 1440,
    variants: [
      'Hi {{first_name}}! Agar pehle deposit ya withdrawal timing ko lekar koi confusion hai toh bas reply karein. Daily 7:00 AM–6:00 PM IST direct bank withdrawal available hai. Complete here: {{recovery_url}}',
      'Hello {{first_name}}, bas ek quick reminder! *{{site_name}}* par aapka {{product_name}} saved hai. Automatic UPI verification 2 second mein complete hota hai: {{recovery_url}}',
    ],
    freeDelivery: false,
    templateName: 'cart_trust_step_2',
    templateLanguage: 'en',
  },
  {
    stepOrder: 3,
    name: 'Final Help Check-in (48 hr)',
    delayMinutes: 2880,
    variants: [
      'Hi {{first_name}}, aapke *{{site_name}}* order ({{cart_total}}) mein agar koi help chahiye toh humari team yahin available hai. Link: {{recovery_url}}',
    ],
    freeDelivery: false,
    templateName: 'cart_final_step_3',
    templateLanguage: 'en',
  },
];

async function main() {
  console.log('Setting up production starter company (PLIX)...');

  // 1. Ensure an Evolution WhatsApp account exists
  let account = await prisma.whatsAppAccount.findFirst({
    where: { evolutionInstanceName: 'pulse-main' },
  });
  if (!account) {
    account = await prisma.whatsAppAccount.create({
      data: {
        name: 'Main WhatsApp (Evolution)',
        provider: 'evolution',
        status: 'disconnected',
        evolutionInstanceName: 'pulse-main',
        evolutionApiUrl: process.env.EVOLUTION_API_URL || 'http://evolution-api:8080',
        dailyCap: 200,
        minDelaySeconds: 8,
        maxDelaySeconds: 25,
        errorPauseThreshold: 5,
      },
    });
    console.log(`Created WhatsApp account: ${account.name} (instance: pulse-main)`);
  } else {
    console.log(`Using existing WhatsApp account: ${account.name}`);
  }

  // 2. Ensure starter site exists
  const domain = 'plix-lklnsgaklhme.shop';
  const existing = await prisma.site.findUnique({ where: { domain } });
  if (existing) {
    await prisma.site.update({
      where: { id: existing.id },
      data: { knowledgeBase: STARTER_KB },
    });
    console.log(`Updated Knowledge Base on existing site: ${existing.name}`);
    return;
  }

  const { apiKey, keyHash, keyPrefix } = generateApiKey('pw_live');
  const webhookSecret = generateWebhookSecret();
  const webhookSecretEnc = encryptSecret(webhookSecret);

  const site = await prisma.site.create({
    data: {
      name: 'PLIX',
      domain,
      status: 'active',
      integrationMode: 'push',
      apiKeyHash: keyHash,
      apiKeyPrefix: keyPrefix,
      webhookSecretEnc,
      abandonmentMinutes: 30,
      allowedStartHour: 9,
      allowedEndHour: 21,
      timezone: 'Asia/Kolkata',
      defaultCountryCode: '91',
      maxDiscountPercent: 0,
      allowFreeDelivery: false,
      sandboxMode: true,
      knowledgeBase: STARTER_KB,
      brandVoice: 'Natural, polite Hinglish (or English if customer writes in English). Keep replies short (2-4 lines).',
      productSummary: 'Starter Plan: Plix Offer Plan Daily Withdrawal (₹1,000, mandatory first plan). Daily Plans: ₹300, ₹1,700, ₹5,000, ₹7,500, ₹10,000. VIP Plans: A (₹800), B (₹1,500), C (₹2,000).',
      deliveryPolicy: 'Daily plan income auto-credited at 12:00 AM IST. Withdrawals: 07:00 AM to 06:00 PM IST, 1/day, min ₹250, max ₹50,000, 10% fee.',
      returnPolicy: 'Max 5 pending orders in 60 min; max 8 unpaid/failed orders/hr. Unpaid orders expire after 1 hr.',
      paymentPolicy: 'Automated WatchPay Gateway (Paytm / UPI QR / UPI ID). Min recharge ₹300; starter plan requires ₹1,000.',
      faqContent: '50% Level-1 instant referral commission on approved deposit (withdrawable directly without VIP plan).',
      accountMapping: {
        create: { whatsappAccountId: account.id },
      },
    },
  });

  const seq = await prisma.sequence.create({
    data: { siteId: site.id, name: 'Default Recovery Sequence', isActive: true },
  });
  for (const s of STARTER_STEPS) {
    await prisma.sequenceStep.create({
      data: {
        siteId: site.id,
        sequenceId: seq.id,
        stepOrder: s.stepOrder,
        name: s.name,
        delayMinutes: s.delayMinutes,
        variants: s.variants,
        freeDelivery: s.freeDelivery,
        templateName: s.templateName,
        templateLanguage: s.templateLanguage,
        templateParams: ['customer_name', 'product_name', 'recovery_url'],
        isActive: true,
      },
    });
  }

  console.log(`Created site: ${site.name} (${domain})`);
  console.log(`  X-API-Key (save now): ${apiKey}`);
  console.log(`  Webhook Secret: ${webhookSecret}`);
  console.log('Starter setup complete! Sandbox mode is ON by default.');
}

main()
  .catch((e) => {
    console.error('Starter setup failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
