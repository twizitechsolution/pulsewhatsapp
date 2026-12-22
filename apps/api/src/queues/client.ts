import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { env, logger } from '../config/env';

export const QUEUE_NAMES = {
  ABANDONMENT: 'cart-abandonment',
  MESSAGE_SEND: 'message-send',
  CART_PULL: 'cart-pull',
  AI_REPLY: 'ai-reply',
} as const;

let redisConnection: IORedis | null = null;
let abandonmentQueue: Queue | null = null;
let messageSendQueue: Queue | null = null;
let cartPullQueue: Queue | null = null;
let aiReplyQueue: Queue | null = null;

export function getRedisConnection(): IORedis {
  if (!redisConnection) {
    redisConnection = new IORedis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    redisConnection.on('error', (err) => {
      logger.error({ err: err.message }, 'Redis connection error');
    });
    redisConnection.on('connect', () => {
      logger.info('Connected to Redis');
    });
  }
  return redisConnection;
}

export function getQueues() {
  const connection = getRedisConnection();
  if (!abandonmentQueue) {
    abandonmentQueue = new Queue(QUEUE_NAMES.ABANDONMENT, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
  }
  if (!messageSendQueue) {
    messageSendQueue = new Queue(QUEUE_NAMES.MESSAGE_SEND, {
      connection,
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: 'exponential', delay: 10000 },
        removeOnComplete: 1000,
        removeOnFail: 2000,
      },
    });
  }
  if (!cartPullQueue) {
    cartPullQueue = new Queue(QUEUE_NAMES.CART_PULL, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 15000 },
        removeOnComplete: 200,
        removeOnFail: 500,
      },
    });
  }
  if (!aiReplyQueue) {
    aiReplyQueue = new Queue(QUEUE_NAMES.AI_REPLY, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
  }
  return { abandonmentQueue, messageSendQueue, cartPullQueue, aiReplyQueue };
}

export async function closeQueues(): Promise<void> {
  await Promise.allSettled([
    abandonmentQueue?.close(),
    messageSendQueue?.close(),
    cartPullQueue?.close(),
    aiReplyQueue?.close(),
    redisConnection?.quit(),
  ]);
}
