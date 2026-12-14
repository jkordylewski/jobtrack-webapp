import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { createVerifiedToken } from "./helpers.js";

describe("POST /verify-email", () => {
  it("verifies the email and logs the user in", async () => {
    const token = await createVerifiedToken();

    const response = await request(app).post("/verify-email").send({ token });

    expect(response.status).toBe(200);
    expect(response.headers["set-cookie"]).toBeDefined();
  });

  it("returns a 400 error for an invalid token", async () => {
    const response = await request(app)
      .post("/verify-email")
      .send({ token: "invalid-token" });

    expect(response.status).toBe(400);
  });

  it("returns a 400 error for an already-used token", async () => {
    const token = await createVerifiedToken();
    const response1 = await request(app).post("/verify-email").send({ token });
    const response2 = await request(app).post("/verify-email").send({ token });

    expect(response2.status).toBe(400);
  });

  it("returns a 400 error for a missing token", async () => {
    const response = await request(app).post("/verify-email").send({});

    expect(response.status).toBe(400);
  });
});
