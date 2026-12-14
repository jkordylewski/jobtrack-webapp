// One-time local setup, run manually (not wired into npm scripts): generates
// a per-checkout LOCAL_DEV_KEY and appends it to .env. The server checks for
// this key on startup and won't boot without it -- see README "Setup".
import fs from "node:fs";
import crypto from "node:crypto";

const ENV_PATH = ".env";
const KEY_NAME = "LOCAL_DEV_KEY";

const existing = fs.existsSync(ENV_PATH)
  ? fs.readFileSync(ENV_PATH, "utf8")
  : "";

if (existing.includes(`${KEY_NAME}=`)) {
  console.log(`${KEY_NAME} is already set in ${ENV_PATH}.`);
  process.exit(0);
}

const key = crypto.randomBytes(16).toString("hex");
const needsLeadingNewline = existing.length > 0 && !existing.endsWith("\n");

fs.appendFileSync(ENV_PATH, `${needsLeadingNewline ? "\n" : ""}${KEY_NAME}=${key}\n`);
console.log(`Added ${KEY_NAME} to ${ENV_PATH}.`);
