import request from "supertest";
import { app } from "../src/app.js";
import { pool } from "../src/db.js";
import { generateToken, hashToken } from "../src/tokens.js";

export const TEST_USER = {
  name: "Test User",
  email: "test-user@example.com",
  password: "testpass123",
};

export async function createAuthenticatedAgent(
  overrides: Partial<typeof TEST_USER> = {},
) {
  const user = { ...TEST_USER, ...overrides };
  const agent = request.agent(app);
  await agent.post("/signup").send(user);
  // Signup no longer logs in automatically -- login requires a verified
  // email, and there's no real inbox to click a link from in a test. Mark
  // the user verified directly (bypassing the actual email flow, which is
  // mocked anyway) so tests can get a real session through the real
  // /login endpoint, rather than faking the session itself.
  await pool.query(
    "UPDATE users SET email_verified_at = now() WHERE email = $1",
    [user.email],
  );
  await agent
    .post("/login")
    .send({ email: user.email, password: user.password });
  return agent;
}

export async function createVerifiedToken() {
  const signupResponse = await request(app).post("/signup").send(TEST_USER);
  const userId = signupResponse.body.id;

  const token = generateToken();
  await pool.query(
    "INSERT INTO tokens (user_id, token_hash, purpose, expires_at) VALUES ($1, $2, 'verify_email', $3)",
    [userId, hashToken(token), new Date(Date.now() + 60 * 60 * 1000)],
  );

  return token;
}

export async function createResetToken() {
  const signupResponse = await request(app).post("/signup").send(TEST_USER);
  const userId = signupResponse.body.id;

  const token = generateToken();
  await pool.query(
    "INSERT INTO tokens (user_id, token_hash, purpose, expires_at) VALUES ($1, $2, 'reset_password', $3)",
    [userId, hashToken(token), new Date(Date.now() + 60 * 60 * 1000)],
  );

  await pool.query(
    "UPDATE users SET email_verified_at = now() WHERE email = $1",
    [TEST_USER.email],
  );

  return token;
}
