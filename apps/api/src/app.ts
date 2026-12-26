import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env, logger } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { accountsRouter } from './routes/accounts';
import { analyticsRouter } from './routes/analytics';
import { authRouter } from './routes/auth';
import { cartsRouter } from './routes/carts';
import { conversationsRouter } from './routes/conversations';
import { eventsRouter } from './routes/events';
import { healthRouter } from './routes/health';
import { ingestRouter } from './routes/ingest';
import { mediaRouter } from './routes/media';
import { sequencesRouter } from './routes/sequences';
import { settingsRouter } from './routes/settings';
import { sitesRouter } from './routes/sites';
import { webhooksRouter } from './routes/webhooks';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin: env.NODE_ENV === 'production' ? [env.WEB_BASE_URL, env.APP_BASE_URL] : true,
      credentials: true,
    })
  );

  // Capture raw body for HMAC webhook signature verification
  app.use(
    express.json({
      limit: '22mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  // Lightweight structured request logging
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      if (req.path === '/api/v1/health') return;
      logger.info(
        {
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
        },
        'http_request'
      );
    });
    next();
  });

  // Public & health routes
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/ingest', ingestRouter);
  app.use('/api/v1/webhooks', webhooksRouter);
  app.use('/api/v1/media', mediaRouter);

  // Authenticated admin dashboard routes
  app.use('/api/v1/sites', sitesRouter);
  app.use('/api/v1/accounts', accountsRouter);
  app.use('/api/v1/carts', cartsRouter);
  app.use('/api/v1/sequences', sequencesRouter);
  app.use('/api/v1/conversations', conversationsRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/settings', settingsRouter);
  app.use('/api/v1/events', eventsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  app.use(errorHandler);
  return app;
}
