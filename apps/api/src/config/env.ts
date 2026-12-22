import { createLogger } from '@pulse/shared';

export const logger = createLogger('pulse-api');

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number(process.env.PORT || 4000),
  APP_BASE_URL: process.env.APP_BASE_URL || 'http://localhost:4000',
  WEB_BASE_URL: process.env.WEB_BASE_URL || 'http://localhost:5173',
  DATABASE_URL: process.env.DATABASE_URL || '',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  JWT_SECRET: process.env.JWT_SECRET || 'dev_insecure_jwt_secret_change_in_production',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  EVOLUTION_API_URL: process.env.EVOLUTION_API_URL || 'http://localhost:8080',
  EVOLUTION_API_KEY: process.env.EVOLUTION_API_KEY || '',
  EVOLUTION_WEBHOOK_SECRET: process.env.EVOLUTION_WEBHOOK_SECRET || '',
  META_GRAPH_API_VERSION: process.env.META_GRAPH_API_VERSION || 'v21.0',
  META_WEBHOOK_VERIFY_TOKEN: process.env.META_WEBHOOK_VERIFY_TOKEN || '',
  META_APP_SECRET: process.env.META_APP_SECRET || '',
  AI_PROVIDER: (
    process.env.AI_PROVIDER === 'openai' || process.env.AI_PROVIDER === 'gemini'
      ? process.env.AI_PROVIDER
      : 'anthropic'
  ) as 'openai' | 'anthropic' | 'gemini',
  AI_MODEL: process.env.AI_MODEL || 'claude-3-5-haiku-latest',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
  ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  TEAM_ALERT_PHONE: process.env.TEAM_ALERT_PHONE || '',
  RATE_LIMIT_WINDOW_MS: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  RATE_LIMIT_MAX_PUBLIC: Number(process.env.RATE_LIMIT_MAX_PUBLIC || 120),
  RATE_LIMIT_MAX_AUTH: Number(process.env.RATE_LIMIT_MAX_AUTH || 20),
};
