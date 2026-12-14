import * as Sentry from "@sentry/node";

// If SENTRY_DSN isn't set (e.g. local dev without it configured, or tests),
// the SDK just becomes a no-op -- nothing gets sent anywhere.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV ?? "development",
});
