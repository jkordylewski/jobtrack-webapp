import { beforeEach, afterAll, vi } from "vitest";
import { pool } from "../src/db.js";
import { redisClient } from "../src/redis.js";
import { analysisQueue, bullRedisConnection } from "../src/queue.js";

// Replaces src/email.ts with no-op mocks for every test file. Tests
// shouldn't make real calls to Resend's API -- slow, costs real API calls,
// and would fail outright anyway since no RESEND_API_KEY is set for tests.
vi.mock("../src/email.js", () => ({
  sendVerificationEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  // Called as sendNewUserNotification(...).catch(...) rather than awaited,
  // so the mock needs to actually return a Promise -- a plain vi.fn()
  // returns undefined, and undefined.catch(...) would throw.
  sendNewUserNotification: vi.fn().mockResolvedValue(undefined),
}));

beforeEach(async () => {
  // RESTART IDENTITY no longer applies -- ids are UUIDs (gen_random_uuid()),
  // not SERIAL sequences, so there's nothing to restart.
  await pool.query("TRUNCATE TABLE applications, users CASCADE");
  // Sessions and rate-limit counters live in Redis now too -- same isolation
  // reasoning as the Postgres truncate above. Without this, authLimiter's
  // counter accumulates across the whole test run (far more than 5 signups
  // happen in total) and starts rejecting legitimate test signups partway
  // through.
  await redisClient.flushDb();
});

afterAll(async () => {
  await pool.end();
  await redisClient.quit();
  // The worker (src/worker.ts) is only started by server.ts, not imported
  // here, so jobs enqueued during tests are never actually processed --
  // fine for testing the API's behavior, but still need to close this
  // connection or the test process hangs on an open handle.
  await analysisQueue.close();
  bullRedisConnection.disconnect();
});
