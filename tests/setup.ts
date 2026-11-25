import { beforeEach, afterAll } from "vitest";
import { pool } from "../src/db.js";

beforeEach(async () => {
  await pool.query(
    "TRUNCATE TABLE applications, users RESTART IDENTITY CASCADE",
  );
});

afterAll(async () => {
  await pool.end();
});
