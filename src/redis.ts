import { createClient } from "redis";
import { logger } from "./logger.js";

export const redisClient = createClient({
  url: process.env.REDIS_URL ?? "redis://localhost:6379",
});

redisClient.connect().catch((err) => {
  logger.error(err, "Redis connection error");
});
