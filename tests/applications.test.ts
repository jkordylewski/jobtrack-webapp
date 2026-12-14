import { describe, it, expect } from "vitest";
import request from "supertest";
import { app } from "../src/app.js";
import { createAuthenticatedAgent } from "./helpers.js";

const SAMPLE_APPLICATION = {
  company: "Acme",
  job_title: "Backend Engineer",
  job_url: "https://example.com/jobs/123",
};

const SAMPLE_APPLICATION_2 = {
  company: "Bolt",
  job_title: "Bolt Engineer",
  job_url: "https://example.com/bolt/123",
};

describe("POST /applications", () => {
  it("creates an application for the logged-in user", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post("/applications").send(SAMPLE_APPLICATION);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      company: "Acme",
      job_title: "Backend Engineer",
      status: "considering",
    });
  });

  it("rejects applications with missing required fields", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent
      .post("/applications")
      .send({ ...SAMPLE_APPLICATION, company: undefined });

    expect(response.status).toBe(400);
  });
  it("rejects applications with an invalid job_url", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent
      .post("/applications")
      .send({ ...SAMPLE_APPLICATION, job_url: "not-a-url" });

    expect(response.status).toBe(400);
  });
  it("rejects applications with no session", async () => {
    const response = await request(app)
      .post("/applications")
      .send(SAMPLE_APPLICATION);

    expect(response.status).toBe(401);
  });

  it("accepts an optional job_description", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post("/applications").send({
      ...SAMPLE_APPLICATION,
      job_description: "We need a senior engineer.",
    });

    expect(response.status).toBe(201);
    expect(response.body.job_description).toBe("We need a senior engineer.");
  });

  it("defaults job_description to null when omitted", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post("/applications").send(SAMPLE_APPLICATION);

    expect(response.status).toBe(201);
    expect(response.body.job_description).toBeNull();
  });

  it("rejects a job_description over 20,000 characters", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.post("/applications").send({
      ...SAMPLE_APPLICATION,
      job_description: "x".repeat(20001),
    });

    expect(response.status).toBe(400);
  });
});

describe("GET /applications", () => {
  it("lists only the logged-in user's own applications", async () => {
    const agent = await createAuthenticatedAgent();
    await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent.get("/applications");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({ company: "Acme" });
  });

  it("never lists another user's applications", async () => {
    const agent = await createAuthenticatedAgent();
    await agent.post("/applications").send(SAMPLE_APPLICATION);

    const agent2 = await createAuthenticatedAgent({
      email: "other-user@example.com",
    });
    await agent2.post("/applications").send(SAMPLE_APPLICATION_2);

    const response = await agent2.get("/applications");

    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0]).toMatchObject({ company: "Bolt" });
  });

  it("rejects listing applications with no session", async () => {
    const response = await request(app).get("/applications");

    expect(response.status).toBe(401);
  });
});

describe("GET /applications/:id", () => {
  it("fetches a single application by id", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent.get(`/applications/${created.body.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ company: "Acme" });
  });

  it("returns a 404 for a malformed id", async () => {
    const agent = await createAuthenticatedAgent();
    await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent.get("/applications/invalid-id");

    expect(response.status).toBe(404);
  });

  it("returns a 404 for a numeric id", async () => {
    const agent = await createAuthenticatedAgent();
    await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent.get("/applications/12345");

    expect(response.status).toBe(404);
  });

  it("returns 404 for a nonexistent id", async () => {
    const agent = await createAuthenticatedAgent();

    const response = await agent.get(
      `/applications/00000000-0000-0000-0000-000000000000`,
    );

    expect(response.status).toBe(404);
  });
  it("rejects fetching another user's application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const agent2 = await createAuthenticatedAgent({
      email: "other-user@example.com",
    });
    const response = await agent2.get(`/applications/${created.body.id}`);

    expect(response.status).toBe(404);
  });

  it("rejects fetching an application with no session", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await request(app).get(`/applications/${created.body.id}`);

    expect(response.status).toBe(401);
  });
});

describe("PUT /applications/:id", () => {
  it("updates an application's fields and status", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent
      .put(`/applications/${created.body.id}`)
      .send({ ...SAMPLE_APPLICATION, status: "interviewing", analyzed: false });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "interviewing" });
  });

  it("updates job_description", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent.put(`/applications/${created.body.id}`).send({
      ...SAMPLE_APPLICATION,
      status: "applied",
      analyzed: false,
      job_description: "Updated JD text",
    });

    expect(response.status).toBe(200);
    expect(response.body.job_description).toBe("Updated JD text");
  });

  it("updates the analyzed flag", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);
    expect(created.body.analyzed).toBe(false);

    const response = await agent
      .put(`/applications/${created.body.id}`)
      .send({ ...SAMPLE_APPLICATION, status: "applied", analyzed: true });

    expect(response.status).toBe(200);
    expect(response.body.analyzed).toBe(true);
  });

  it("rejects an invalid status value", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent
      .put(`/applications/${created.body.id}`)
      .send({ ...SAMPLE_APPLICATION, status: "not-a-real-status" });

    expect(response.status).toBe(400);
  });

  it("rejects updates with missing required fields", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await agent
      .put(`/applications/${created.body.id}`)
      .send({ ...SAMPLE_APPLICATION, company: undefined, status: "applied" });

    expect(response.status).toBe(400);
  });

  it("rejects updating another user's application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const agent2 = await createAuthenticatedAgent({
      email: "other-user@example.com",
    });
    const response = await agent2
      .put(`/applications/${created.body.id}`)
      .send({ ...SAMPLE_APPLICATION, status: "interviewing", analyzed: false });

    expect(response.status).toBe(404);
  });

  it("rejects updating an application with no session", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const response = await request(app)
      .put(`/applications/${created.body.id}`)
      .send({ ...SAMPLE_APPLICATION, status: "interviewing" });

    expect(response.status).toBe(401);
  });
});

describe("DELETE /applications/:id", () => {
  it("deletes an application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const deleteResponse = await agent.delete(
      `/applications/${created.body.id}`,
    );
    expect(deleteResponse.status).toBe(200);

    const getResponse = await agent.get(`/applications/${created.body.id}`);
    expect(getResponse.status).toBe(404);
  });

  it("rejects deleting a nonexistent id", async () => {
    const agent = await createAuthenticatedAgent();
    const deleteResponse = await agent.delete(
      `/applications/00000000-0000-0000-0000-000000000000`,
    );
    expect(deleteResponse.status).toBe(404);
  });

  it("rejects deleting another user's application", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);
    const agent2 = await createAuthenticatedAgent({
      email: "other-user@example.com",
    });
    const deleteResponse = await agent2.delete(
      `/applications/${created.body.id}`,
    );
    expect(deleteResponse.status).toBe(404);
  });

  it("rejects deleting an application with no session", async () => {
    const agent = await createAuthenticatedAgent();
    const created = await agent.post("/applications").send(SAMPLE_APPLICATION);

    const deleteResponse = await request(app).delete(
      `/applications/${created.body.id}`,
    );

    expect(deleteResponse.status).toBe(401);
  });
});
