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

describe("PUT /me", () => {
  it("updates career_facts and never returns the password hash", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent
      .put("/me")
      .send({ career_facts: "Senior engineer, 8 years React experience." });

    expect(response.status).toBe(200);
    expect(response.body.career_facts).toBe(
      "Senior engineer, 8 years React experience.",
    );
    expect(response.body.password_hash).toBeUndefined();
  });

  it("is unauthorized with no session", async () => {
    const response = await request(app)
      .put("/me")
      .send({ career_facts: "anything" });

    expect(response.status).toBe(401);
  });

  it("rejects career_facts over 50,000 characters", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent
      .put("/me")
      .send({ career_facts: "x".repeat(50001) });

    expect(response.status).toBe(400);
  });

  it("updates name without touching career_facts", async () => {
    const agent = await createAuthenticatedAgent();
    await agent
      .put("/me")
      .send({ career_facts: "Senior engineer, 8 years React experience." });

    const response = await agent.put("/me").send({ name: "New Name" });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe("New Name");
    expect(response.body.career_facts).toBe(
      "Senior engineer, 8 years React experience.",
    );
  });

  it("rejects an empty name", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.put("/me").send({ name: "" });

    expect(response.status).toBe(400);
  });
});
