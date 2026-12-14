import rateLimit from "express-rate-limit";
import { RedisStore as RateLimitRedisStore } from "rate-limit-redis";
import { redisClient } from "./redis.js";

// Without a `message`, express-rate-limit's default 429 body is plain
// text, not JSON -- every caller here (and the frontend) expects a JSON
// { error } body like every other route returns, so this sets one
// explicitly instead of letting clients fail trying to parse it as JSON.
const TOO_MANY_REQUESTS = { error: "too many requests, please try again later" };

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: TOO_MANY_REQUESTS,
  store: new RateLimitRedisStore({
    prefix: "rl:api:",
    sendCommand: (...args: string[]) => redisClient.sendCommand(args),
  }),
});

export const authLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: TOO_MANY_REQUESTS,
  store: new RateLimitRedisStore({
    prefix: "rl:auth:",
    sendCommand: (...args: string[]) => redisClient.sendCommand(args),
  }),
});
