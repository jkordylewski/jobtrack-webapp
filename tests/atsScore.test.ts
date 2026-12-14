import { describe, it, expect } from "vitest";
import { computeAtsScore } from "../src/atsScore.js";

// A pure function, unlike everything else tested so far -- no database,
// no HTTP, no createAuthenticatedAgent(). Just input in, value out.

describe("computeAtsScore", () => {
  it("matches keywords case-insensitively", () => {
    const result = computeAtsScore(
      ["React", "TypeScript"],
      "I have 5 years of react and TYPESCRIPT experience.",
    );

    expect(result.matched).toEqual(["React", "TypeScript"]);
    expect(result.missing).toEqual([]);
    expect(result.pct).toBe(100);
  });

  it("reports keywords not present in the text as missing", () => {
    const result = computeAtsScore(
      ["React", "Kubernetes", "Go"],
      "I have experience with React.",
    );

    expect(result.matched).toEqual(["React"]);
    expect(result.missing).toEqual(["Kubernetes", "Go"]);
    expect(result.pct).toBe(33);
  });

  it("returns 0% for an empty keyword list without dividing by zero", () => {
    const result = computeAtsScore([], "any text at all");

    expect(result.matched).toEqual([]);
    expect(result.missing).toEqual([]);
    expect(result.pct).toBe(0);
  });

  it("matches a multi-word phrase only as a whole substring", () => {
    const result = computeAtsScore(
      ["5+ years experience"],
      "I have 5 years experience, not 5+ years experience... wait, actually I do.",
    );

    expect(result.matched).toEqual(["5+ years experience"]);
    expect(result.pct).toBe(100);
  });
});
