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
      DATABASE_URL: "postgres://jkordy@localhost:5432/jobtrack_test",
      SESSION_SECRET: "test-secret-not-for-production",
    },
  },
});
