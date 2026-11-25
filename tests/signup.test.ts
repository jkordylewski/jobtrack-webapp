import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";

describe("POST /signup", () => {
  it("creates a new user and never returns the password hash", async () => {
    const response = await request(app).post("/signup").send({
      name: "Test User",
      email: "signup-test@example.com",
      password: "testpass123",
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      name: "Test User",
      email: "signup-test@example.com",
    });
    expect(response.body.password_hash).toBeUndefined();
  });

  it("rejects duplicate email signups", async () => {
    await request(app).post("/signup").send({
      name: "Test User",
      email: "signup-test@example.com",
      password: "testpass123",
    });

    const response = await request(app).post("/signup").send({
      name: "Test User",
      email: "signup-test@example.com",
      password: "testpass123",
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      error: "email already exists",
    });
  });
});
