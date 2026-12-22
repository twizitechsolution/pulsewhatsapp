import pino from 'pino';

export function createLogger(service: string) {
  return pino({
    name: service,
    level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers["x-api-key"]',
        'req.headers["x-signature"]',
        '*.password',
        '*.passwordHash',
        '*.apiKey',
        '*.webhookSecret',
        '*.accessToken',
        '*.anthropicApiKey',
        '*.geminiApiKey',
        '*.evolutionApiKey',
        'password',
        'apiKey',
        'secret',
        'token',
      ],
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export type Logger = ReturnType<typeof createLogger>;
