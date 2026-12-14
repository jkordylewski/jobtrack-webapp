// Ported from jobsearch's template/fit-score.mjs: case-insensitive
// substring matching, nothing fancier. Deliberately kept dumb and
// deterministic -- this is the "mechanical half" of the analysis, run
// against the model's own extracted_keywords but never trusting the
// model's judgment about whether they're actually present.

export type AtsScoreResult = {
  matched: string[];
  missing: string[];
  pct: number;
};

export function computeAtsScore(
  keywords: string[],
  text: string,
): AtsScoreResult {
  const normalizedText = text.toLowerCase();
  const matched: string[] = [];
  const missing: string[] = [];

  for (const keyword of keywords) {
    if (normalizedText.includes(keyword.toLowerCase())) {
      matched.push(keyword);
    } else {
      missing.push(keyword);
    }
  }

  const pct =
    keywords.length === 0
      ? 0
      : Math.round((matched.length / keywords.length) * 100);

  return { matched, missing, pct };
}
