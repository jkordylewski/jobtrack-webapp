export type AuthScreen = "signin" | "signup" | "forgot-password";
export type Page =
  | "checking"
  | "auth"
  | "dashboard"
  | "profile"
  | "account"
  | "analysis"
  | "verify-email"
  | "reset-password";

export const APPLICATION_STATUSES = [
  "considering",
  "applied",
  "screening",
  "interviewing",
  "offer",
  "rejected",
  "withdrawn",
  "passed",
  "closed",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type User = {
  id: string;
  name: string | null;
  email: string;
  career_facts: string | null;
};

export type Application = {
  id: string;
  company: string;
  job_title: string;
  job_url: string;
  job_description?: string;
  status: ApplicationStatus;
  analyzed: boolean;
};

export type AnalysisStatus = "pending" | "completed" | "failed";
export type FitTag = "strong_fit" | "moderate_fit" | "weak_fit" | "mismatch";
export type CoverageRow = {
  requirement: string;
  evidence: string;
  strength: "strong" | "weak" | "absent";
};

export type Analysis = {
  id: string;
  application_id: string;
  status: AnalysisStatus;
  fit_tag: FitTag | null;
  coverage_table: CoverageRow[] | null;
  coverage_pct: number | null;
  gap_summary: string | null;
  talking_points: string[] | null;
  extracted_keywords: string[] | null;
  ats_matched: string[] | null;
  ats_missing: string[] | null;
  ats_pct: number | null;
  error_message: string | null;
  requested_at: string;
  completed_at: string | null;
};
