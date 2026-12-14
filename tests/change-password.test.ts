import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { createAuthenticatedAgent, TEST_USER } from "./helpers.js";

describe("POST /change-password", () => {
  it("changes the password when the current password is correct", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post("/change-password").send({
      currentPassword: TEST_USER.password,
      newPassword: "newpassword123",
    });

    expect(response.status).toBe(200);

    const loginResponse = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email, password: "newpassword123" });

    expect(loginResponse.status).toBe(200);
  });

  it("rejects an incorrect current password", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post("/change-password").send({
      currentPassword: "wrong-password",
      newPassword: "newpassword123",
    });

    expect(response.status).toBe(401);

    const loginResponse = await request(app)
      .post("/login")
      .send({ email: TEST_USER.email, password: TEST_USER.password });

    expect(loginResponse.status).toBe(200);
  });

  it("is unauthorized with no session", async () => {
    const response = await request(app).post("/change-password").send({
      currentPassword: TEST_USER.password,
      newPassword: "newpassword123",
    });

    expect(response.status).toBe(401);
  });

  it("returns a 400 error for a missing newPassword", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent
      .post("/change-password")
      .send({ currentPassword: TEST_USER.password });

    expect(response.status).toBe(400);
  });
});
