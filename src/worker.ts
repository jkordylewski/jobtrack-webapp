import { Worker, type Job } from "bullmq";
import { bullRedisConnection } from "./queue.js";
import { pool } from "./db.js";
import { logger } from "./logger.js";
import { analyzeApplication, type AnalysisResult } from "./anthropic.js";
import { computeAtsScore } from "./atsScore.js";

type AnalysisJobData = {
  analysisId: string;
};

function computeCoveragePct(table: AnalysisResult["coverage_table"]): number {
  if (table.length === 0) {
    return 0;
  }
  const covered = table.filter((row) => row.strength !== "absent").length;
  return Math.round((covered / table.length) * 100);
}

export const analysisWorker = new Worker<AnalysisJobData>(
  "analysis",
  async (job: Job<AnalysisJobData>) => {
    const { analysisId } = job.data;
    logger.info({ analysisId }, "processing analysis job");

    const analysisRow = await pool.query(
      "SELECT application_id FROM application_analyses WHERE id = $1",
      [analysisId],
    );
    const applicationId = analysisRow.rows[0]?.application_id;
    if (!applicationId) {
      logger.error({ analysisId }, "analysis row not found, skipping");
      return;
    }

    // Caught here (rather than left to throw out of the processor) so the
    // row always ends up in a terminal state, and deliberately not
    // rethrown -- BullMQ would otherwise retry a failed job automatically,
    // and an API call that failed once (bad input, a transient error) is
    // likely to fail again, needlessly repeating a paid call. The user
    // can always just hit "analyze" again themselves.
    try {
      const contextResult = await pool.query(
        `SELECT a.company, a.job_title, a.job_description, u.career_facts
         FROM applications a
         JOIN users u ON a.user_id = u.id
         WHERE a.id = $1`,
        [applicationId],
      );
      const context = contextResult.rows[0];

      if (!context?.job_description || !context?.career_facts) {
        throw new Error(
          "Both a job description and career facts are required before analyzing.",
        );
      }

      const { result, inputTokens, outputTokens } = await analyzeApplication({
        company: context.company,
        jobTitle: context.job_title,
        jobDescription: context.job_description,
        careerFacts: context.career_facts,
      });

      const coveragePct = computeCoveragePct(result.coverage_table);
      // Deterministic, computed here rather than trusted from the model --
      // same reasoning as jobsearch keeping fit-score.mjs's keyword
      // matching entirely separate from fit.md's judgment-based table.
      const atsScore = computeAtsScore(
        result.extracted_keywords,
        context.career_facts,
      );

      await pool.query(
        `UPDATE application_analyses
         SET status = 'completed',
             fit_tag = $1,
             coverage_table = $2,
             coverage_pct = $3,
             gap_summary = $4,
             talking_points = $5,
             extracted_keywords = $6,
             ats_matched = $7,
             ats_missing = $8,
             ats_pct = $9,
             input_tokens = $10,
             output_tokens = $11,
             completed_at = now()
         WHERE id = $12`,
        [
          result.fit_tag,
          JSON.stringify(result.coverage_table),
          coveragePct,
          result.gap_summary,
          JSON.stringify(result.talking_points),
          JSON.stringify(result.extracted_keywords),
          JSON.stringify(atsScore.matched),
          JSON.stringify(atsScore.missing),
          atsScore.pct,
          inputTokens,
          outputTokens,
          analysisId,
        ],
      );

      await pool.query(
        "UPDATE applications SET analyzed = true WHERE id = $1",
        [applicationId],
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error({ analysisId, err: error }, "analysis failed");
      await pool.query(
        `UPDATE application_analyses
         SET status = 'failed', error_message = $1, completed_at = now()
         WHERE id = $2`,
        [message, analysisId],
      );
    }
  },
  { connection: bullRedisConnection },
);

analysisWorker.on("failed", (job, err) => {
  logger.error({ jobId: job?.id, err }, "analysis job failed");
});
