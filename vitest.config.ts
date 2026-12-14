import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // All test files share one real Postgres database (jobtrack_test), and
    // the setup file truncates its tables before every test. Running files
    // in parallel lets one file's truncation wipe rows another file's test
    // is still relying on -- so files must run one at a time.
    fileParallelism: false,
    setupFiles: ["./tests/setup.ts"],
    env: {
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgres://jkordy@localhost:5432/jobtrack_v2_test",
      SESSION_SECRET: "test-secret-not-for-production",
      LOCAL_DEV_KEY: "test",
      // Separate logical Redis database (index 1) from local dev's default
      // (index 0), same reasoning as the separate Postgres test database --
      // tests shouldn't read/write the same session/rate-limit state dev does.
      REDIS_URL: process.env.REDIS_URL ?? "redis://localhost:6379/1",
      CORS_URL:
        process.env.CORS_URL ?? "http://localhost:5173,http://127.0.0.1:5173",
    },
  },
});
