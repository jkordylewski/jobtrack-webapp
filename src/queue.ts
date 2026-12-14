import { Queue } from "bullmq";
import { Redis } from "ioredis";

// BullMQ needs its own ioredis connection -- it can't reuse the `redis`
// package client already used for sessions/rate-limiting, those are two
// separate, incompatible Redis client libraries.
export const bullRedisConnection = new Redis(
  process.env.REDIS_URL ?? "redis://localhost:6379",
  {
    maxRetriesPerRequest: null,
  },
);

export const analysisQueue = new Queue("analysis", {
  connection: bullRedisConnection,
});
