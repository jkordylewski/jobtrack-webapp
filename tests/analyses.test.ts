import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { createAuthenticatedAgent } from "./helpers.js";
import { DAILY_ANALYSIS_LIMIT } from "../src/limits.js";

const SAMPLE_APPLICATION = {
  company: "Acme",
  job_title: "Backend Engineer",
  job_url: "https://example.com/jobs/123",
};

// The worker (src/worker.ts) is only started by server.ts, not imported by
// app.ts/tests, so jobs enqueued here are never actually processed within
// a test run. These tests cover the API's own behavior (the row gets
// created, ownership is enforced) -- actual job completion is verified
// manually against the real dev server, same as every other feature here.

describe("POST /applications/:id/analyze", () => {
  it("creates a pending analysis for the logged-in user's application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent.post(
      `/applications/${created.body.id}/analyze`,
    );

    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({
      application_id: created.body.id,
      status: "pending",
    });
  });

  it("rejects analyzing a nonexistent application", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post(
      `/applications/00000000-0000-0000-0000-000000000000/analyze`,
    );

    expect(response.status).toBe(404);
  });

  it("rejects analyzing another user's application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const agent2 = await createAuthenticatedAgent({
      email: "other-user@example.com",
    });
    const response = await agent2.post(
      `/applications/${created.body.id}/analyze`,
    );

    expect(response.status).toBe(404);
  });

  it("rejects analyzing with no session", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await request(app).post(
      `/applications/${created.body.id}/analyze`,
    );

    expect(response.status).toBe(401);
  });

  it("enforces the daily analysis limit per user", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    for (let i = 0; i < DAILY_ANALYSIS_LIMIT; i++) {
      const response = await agent.post(
        `/applications/${created.body.id}/analyze`,
      );
      expect(response.status).toBe(202);
    }

    const overLimitResponse = await agent.post(
      `/applications/${created.body.id}/analyze`,
    );

    expect(overLimitResponse.status).toBe(429);
  });
});

describe("GET /applications/:id/analyses", () => {
  it("lists analyses for the logged-in user's application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);
    await agent.post(`/applications/${created.body.id}/analyze`);

    const response = await agent.get(
      `/applications/${created.body.id}/analyses`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({ status: "pending" });
  });

  it("never lists another user's analyses", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);
    await agent.post(`/applications/${created.body.id}/analyze`);

    const agent2 = await createAuthenticatedAgent({
      email: "other-user@example.com",
    });
    const response = await agent2.get(
      `/applications/${created.body.id}/analyses`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });

  it("rejects listing analyses with no session", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await request(app).get(
      `/applications/${created.body.id}/analyses`,
    );

    expect(response.status).toBe(401);
  });
});
