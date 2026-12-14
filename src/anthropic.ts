import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Mirrors jobsearch's actual /scout rubric: a strength per requirement
// (never softened), a gap writeup, talking points, and extracted keywords
// for the separate deterministic ATS score (Stage 3). Deliberately does
// NOT ask the model for a coverage percentage -- that's computed
// server-side from this table (same "mechanical vs. judgment" split
// jobsearch itself keeps between fit.md and fit-score.mjs).
export const analysisResultSchema = z.object({
  fit_tag: z.enum(["strong_fit", "moderate_fit", "weak_fit", "mismatch"]),
  coverage_table: z.array(
    z.object({
      requirement: z.string(),
      evidence: z.string(),
      strength: z.enum(["strong", "weak", "absent"]),
    }),
  ),
  gap_summary: z.string(),
  talking_points: z.array(z.string()),
  extracted_keywords: z.array(z.string()),
});

export type AnalysisResult = z.infer<typeof analysisResultSchema>;

const ANALYSIS_TOOL = {
  name: "submit_analysis",
  description:
    "Submit the structured gap-analysis result comparing a candidate's career facts against a job description.",
  input_schema: {
    type: "object" as const,
    properties: {
      fit_tag: {
        type: "string",
        enum: ["strong_fit", "moderate_fit", "weak_fit", "mismatch"],
        description:
          "strong_fit: core required skills solidly evidenced. moderate_fit: solid overlap, specific real gaps. weak_fit: same job function, real stretch on core stack/domain. mismatch: different job function entirely -- tailoring can't fix it.",
      },
      coverage_table: {
        type: "array",
        description:
          "One row per requirement extracted from the job description (required and preferred).",
        items: {
          type: "object",
          properties: {
            requirement: { type: "string" },
            evidence: {
              type: "string",
              description:
                "The specific evidence from career_facts supporting this, or a brief note on why it's absent.",
            },
            strength: {
              type: "string",
              enum: ["strong", "weak", "absent"],
              description:
                "strong: a specific achievement/role directly supports it. weak: present only as a skill mention, no demonstrated achievement. absent: no evidence at all -- report plainly, never soften this.",
            },
          },
          required: ["requirement", "evidence", "strength"],
        },
      },
      gap_summary: {
        type: "string",
        description:
          "Prose: every absent requirement, plus any non-resume risk (e.g. location, clearance, degree requirements).",
      },
      talking_points: {
        type: "array",
        items: { type: "string" },
        description:
          "2-3 talking points for an interview, grounded in real strengths.",
      },
      extracted_keywords: {
        type: "array",
        items: { type: "string" },
        description:
          "15-30 short phrases (1-4 words) pulled from the job description's required/preferred/tech vocabulary.",
      },
    },
    required: [
      "fit_tag",
      "coverage_table",
      "gap_summary",
      "talking_points",
      "extracted_keywords",
    ],
  },
};

export async function analyzeApplication({
  company,
  jobTitle,
  jobDescription,
  careerFacts,
}: {
  company: string;
  jobTitle: string;
  jobDescription: string;
  careerFacts: string;
}): Promise<{
  result: AnalysisResult;
  inputTokens: number;
  outputTokens: number;
}> {
  const response = await anthropic.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 4096,
    system:
      "You are doing an evidence-based gap analysis between a candidate's career facts and a job posting, in the spirit of an honest pre-screen. Never soften or invent evidence that isn't literally present in the career facts -- if something is absent, mark it absent. Call the submit_analysis tool with your results.",
    tools: [ANALYSIS_TOOL],
    tool_choice: { type: "tool", name: "submit_analysis" },
    messages: [
      {
        role: "user",
        content: `Job title: ${jobTitle}\nCompany: ${company}\n\nJob description:\n${jobDescription}\n\nCandidate's career facts:\n${careerFacts}`,
      },
    ],
  });

  const toolUseBlock = response.content.find(
    (block) => block.type === "tool_use",
  );
  if (!toolUseBlock || toolUseBlock.type !== "tool_use") {
    throw new Error("Claude did not return a tool_use block");
  }

  const parsed = analysisResultSchema.safeParse(toolUseBlock.input);
  if (!parsed.success) {
    throw new Error(
      `Claude's response did not match the expected shape: ${parsed.error.message}`,
    );
  }

  return {
    result: parsed.data,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  };
}
