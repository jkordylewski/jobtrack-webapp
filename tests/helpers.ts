import request from "supertest";
import { app } from "../src/app.js";

export const TEST_USER = {
  name: "Test User",
  email: "test-user@example.com",
  password: "testpass123",
};

export async function createAuthenticatedAgent(
  overrides: Partial<typeof TEST_USER> = {},
) {
  const agent = request.agent(app);
  await agent.post("/signup").send({ ...TEST_USER, ...overrides });
  return agent;
}
