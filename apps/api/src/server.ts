import { createApp } from './app';
import { env, logger } from './config/env';
import { closeQueues } from './queues/client';

const app = createApp();

const server = app.listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Pulse WhatsApp API started');
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down API gracefully...');
  server.close(async () => {
    await closeQueues();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
