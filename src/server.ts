// Must be the very first import -- Sentry needs to patch Node's internals
// before anything else imports/uses them.
import "./instrument.js";
import { app } from "./app.js";
import { logger } from "./logger.js";
// Starting the worker in-process, in the same server, for now -- a
// deliberate simplification (per the plan) rather than standing up a
// second deployable service immediately. Just importing it starts it,
// since worker.ts calls `new Worker(...)` at module load time.
import "./worker.js";

if (!process.env.LOCAL_DEV_KEY) {
  logger.error("Local environment isn't fully set up -- see the README.");
  process.exit(1);
}

const PORT = process.env.PORT ?? 3000;

app.listen(PORT, () => {
  logger.info(`listening on http://localhost:${PORT}`);
});
