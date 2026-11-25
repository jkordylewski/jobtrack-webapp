import { describe, it, expect } from "vitest";
import { createAuthenticatedAgent } from "./helpers.js";

describe("POST /logout", () => {
  it("ends the session so a later request is unauthorized", async () => {
    const agent = await createAuthenticatedAgent();

    const logoutResponse = await agent.post("/logout");
    expect(logoutResponse.status).toBe(200);

    const meResponse = await agent.get("/me");
    expect(meResponse.status).toBe(401);
  });

  it("succeeds even if there is no session", async () => {
    const agent = await createAuthenticatedAgent();

    // First, log out to remove the session
    await agent.post("/logout");

    // Now, call /logout again with no session
    const logoutResponse = await agent.post("/logout");
    expect(logoutResponse.status).toBe(200);
  });
});
