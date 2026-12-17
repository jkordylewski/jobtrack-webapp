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
      // Falls back to Jan's local Postgres user for local `npm test` runs;
      // CI sets its own DATABASE_URL for the service container it starts.
      DATABASE_URL:
        process.env.DATABASE_URL ??
        "postgres://jkordy@localhost:5432/jobtrack_test",
      SESSION_SECRET: process.env.SESSION_SECRET ?? "test-secret-not-for-production",
    },
  },
});
