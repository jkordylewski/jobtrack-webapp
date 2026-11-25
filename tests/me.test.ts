import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { createAuthenticatedAgent, TEST_USER } from "./helpers.js";

describe("GET /me", () => {
  it("returns the logged-in user's own info", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.get("/me");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      name: TEST_USER.name,
      email: TEST_USER.email,
    });
  });

  it("is unauthorized with no session", async () => {
    const response = await request(app).get("/me");

    expect(response.status).toBe(401);
  });
});
