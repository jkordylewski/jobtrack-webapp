import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./tests/setup.ts"],
    env: {
      DATABASE_URL: "postgres://jkordy@localhost:5432/jobtrack_test",
      SESSION_SECRET: "test-secret-not-for-production",
    },
  },
});
