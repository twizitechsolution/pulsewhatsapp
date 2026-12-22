import bcrypt from 'bcryptjs';
import { prisma } from './index';
import {
  DEFAULT_HANDOFF_KEYWORDS,
  DEFAULT_OPT_OUT_KEYWORDS,
  DEFAULT_SEQUENCE_STEPS,
  encryptSecret,
  generateApiKey,
  generateWebhookSecret,
} from '@pulse/shared';

async function main() {
  const isProd = process.env.NODE_ENV === 'production';
  const seedDemoData = process.env.SEED_DEMO_DATA === 'true';

  console.log(`Seeding Pulse WhatsApp database (mode=${isProd ? 'production' : 'development'}, demo=${seedDemoData})...`);

  // 1. Seed initial admin user (requires explicit strong env vars in production)
  const adminEmail = process.env.SEED_ADMIN_EMAIL || (isProd ? '' : 'admin@pulsewhatsapp.local');
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'ChangeMe123!');
  const adminName = process.env.SEED_ADMIN_NAME || 'Admin';

  if (!adminEmail || !adminPassword) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env before running seed in production.');
  }

  if (isProd && (adminPassword === 'ChangeMe123!' || adminPassword.length < 10)) {
    throw new Error('Refusing to seed production with a weak/default SEED_ADMIN_PASSWORD (min 10 chars required).');
  }

  const normalizedEmail = adminEmail.toLowerCase().trim();
  const existingAdmin = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: adminName,
        passwordHash,
        role: 'admin',
      },
    });
    console.log(`Created admin user: ${normalizedEmail}`);
  } else {
    console.log(`Admin user already exists: ${normalizedEmail}`);
  }

  // 2. Seed singleton app settings (never overwrite existing customized settings)
  await prisma.appSetting.upsert({
    where: { id: 'default' },
    create: {
      id: 'default',
      aiProvider: process.env.AI_PROVIDER || 'anthropic',
      aiModel: process.env.AI_MODEL || 'claude-3-5-haiku-latest',
      teamAlertPhone: process.env.TEAM_ALERT_PHONE || null,
      optOutKeywords: DEFAULT_OPT_OUT_KEYWORDS,
      handoffKeywords: DEFAULT_HANDOFF_KEYWORDS,
      estimatedCostEvolution: Number(process.env.ESTIMATED_COST_PER_MSG_EVOLUTION || 0),
      estimatedCostCloudApi: Number(process.env.ESTIMATED_COST_PER_MSG_CLOUD_API || 0.8),
    },
    update: {},
  });

  // 3. Optional demo tenant & account — ONLY when SEED_DEMO_DATA=true
  if (!seedDemoData) {
    console.log('Skipping demo site/account (SEED_DEMO_DATA is not true). Seed complete.');
    return;
  }

  let demoAccount = await prisma.whatsAppAccount.findFirst({
    where: { evolutionInstanceName: 'pulse-demo' },
  });
  if (!demoAccount) {
    demoAccount = await prisma.whatsAppAccount.create({
      data: {
        name: 'Demo Evolution Account',
        provider: 'evolution',
        status: 'disconnected',
        evolutionInstanceName: 'pulse-demo',
        evolutionApiUrl: process.env.EVOLUTION_API_URL || 'http://evolution-api:8080',
        dailyCap: 150,
        minDelaySeconds: 8,
        maxDelaySeconds: 25,
        errorPauseThreshold: 5,
      },
    });
    console.log(`Created demo WhatsApp account: ${demoAccount.name}`);
  }

  const demoDomain = 'demo-store.pulsewhatsapp.local';
  const existingSite = await prisma.site.findUnique({ where: { domain: demoDomain } });
  if (!existingSite) {
    const { apiKey, keyHash, keyPrefix } = generateApiKey('pw_demo');
    const webhookSecret = generateWebhookSecret();
    const encryptedSecret = encryptSecret(webhookSecret);

    const site = await prisma.site.create({
      data: {
        name: 'Demo Store (Sandbox)',
        domain: demoDomain,
        status: 'active',
        integrationMode: 'push',
        apiKeyHash: keyHash,
        apiKeyPrefix: keyPrefix,
        webhookSecretEnc: encryptedSecret,
        abandonmentMinutes: 30,
        allowedStartHour: 9,
        allowedEndHour: 21,
        timezone: 'Asia/Kolkata',
        defaultCountryCode: '91',
        maxDiscountPercent: 10,
        allowFreeDelivery: true,
        sandboxMode: true,
        brandVoice:
          'Friendly, warm, concise, and helpful Indian D2C brand. Match the customer language (English, Hindi, or Hinglish).',
        productSummary:
          'Configure your real products and pricing in Brand & Knowledge.',
        deliveryPolicy:
          'Configure your dispatch and delivery timelines.',
        returnPolicy:
          'Configure your return and exchange policy.',
        paymentPolicy:
          'Configure supported payment methods (UPI, Cards, COD).',
        faqContent: '',
        accountMapping: {
          create: {
            whatsappAccountId: demoAccount.id,
          },
        },
      },
    });

    const seq = await prisma.sequence.create({
      data: {
        siteId: site.id,
        name: 'Default Cart Recovery',
        isActive: true,
      },
    });

    for (const s of DEFAULT_SEQUENCE_STEPS) {
      await prisma.sequenceStep.create({
        data: {
          siteId: site.id,
          sequenceId: seq.id,
          stepOrder: s.stepOrder,
          name: s.name,
          delayMinutes: s.delayMinutes,
          variants: s.variants,
          discountCode: s.discountCode || null,
          discountPercent: s.discountPercent || null,
          freeDelivery: s.freeDelivery,
          templateName: s.templateName,
          templateLanguage: s.templateLanguage,
          templateParams: ['customer_name', 'product_name', 'recovery_url'],
          isActive: true,
        },
      });
    }

    console.log(`Created demo site: ${site.name}`);
    console.log(`  API Key (save now, shown once): ${apiKey}`);
    console.log(`  Webhook Secret: ${webhookSecret}`);
  }

  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
