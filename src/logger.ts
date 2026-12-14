import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  // Raw JSON output is what production wants (parseable by a real log
  // platform). Locally, nobody's reading raw JSON off a terminal, so
  // pino-pretty reformats it -- but only when NODE_ENV isn't "production".
  transport:
    process.env.NODE_ENV === "production"
      ? undefined
      : { target: "pino-pretty" },
});
