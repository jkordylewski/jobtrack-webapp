import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { pool } from "../src/db.js";
import { TEST_USER } from "./helpers.js";

describe("POST /login", () => {
  it("logs in with the correct email and password", async () => {
    await request(app).post("/signup").send(TEST_USER);
    await pool.query(
      "UPDATE users SET email_verified_at = now() WHERE email = $1",
      [TEST_USER.email],
    );

    const response = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email, password: TEST_USER.password });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ email: TEST_USER.email });
  });

  it("rejects login for an unverified email", async () => {
    await request(app).post("/signup").send(TEST_USER);

    const response = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email, password: TEST_USER.password });

    expect(response.status).toBe(403);
  });

  it("rejects wrong password", async () => {
    await request(app).post("/signup").send(TEST_USER);

    const response = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email, password: "wrongpassword" });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: "invalid email or password" });
  });
  it("rejects unknown email", async () => {
    const response = await request(app)
      .post("/login")
      .send({ email: "unknown@example.com", password: "anypassword" });

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: "invalid email or password" });
  });

  it("rejects a login missing a required field", async () => {
    const response = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email });

    expect(response.status).toBe(400);
  });
});
