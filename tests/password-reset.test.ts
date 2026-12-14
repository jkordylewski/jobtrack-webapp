import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { createResetToken, createVerifiedToken } from "./helpers.js";
import { TEST_USER } from "./helpers.js";

describe("POST /forgot-password", () => {
  it("sends a password reset email", async () => {
    const response = await request(app)
      .post("/forgot-password")
      .send({ email: TEST_USER.email });

    expect(response.status).toBe(200);
  });

  it("returns a 400 error for an invalid email", async () => {
    const response = await request(app)
      .post("/forgot-password")
      .send({ email: "invalid-email" });

    expect(response.status).toBe(400);
  });

  it("returns a 200 status for a non-existent email", async () => {
    const response = await request(app)
      .post("/forgot-password")
      .send({ email: "non-existent@example.com" });

    expect(response.status).toBe(200);
  });
});

describe("POST /reset-password", () => {
  it("resets the user's password", async () => {
    const token = await createResetToken();

    const response = await request(app)
      .post("/reset-password")
      .send({ token, newPassword: "newpassword123" });

    expect(response.status).toBe(200);

    const loginResponse = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email, password: "newpassword123" });

    expect(loginResponse.status).toBe(200);
  });

  it("returns a 400 error for an invalid token", async () => {
    const response = await request(app)
      .post("/reset-password")
      .send({ token: "invalid-token", newPassword: "newpassword123" });

    expect(response.status).toBe(400);
  });

  it("returns a 400 error for an already-used token", async () => {
    const token = await createResetToken();
    const response1 = await request(app)
      .post("/reset-password")
      .send({ token, newPassword: "newpassword123" });
    const response2 = await request(app)
      .post("/reset-password")
      .send({ token, newPassword: "newpassword123" });

    expect(response2.status).toBe(400);
  });

  it("returns a 400 error for a missing token", async () => {
    const response = await request(app).post("/reset-password").send({});

    expect(response.status).toBe(400);
  });
});
