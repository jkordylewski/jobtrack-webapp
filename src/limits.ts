// Cost control for the AI analysis feature. A real per-user business rule
// tied directly to actual paid-API-call rows, rather than an IP-keyed
// express-rate-limit instance (that pattern protects pre-auth routes like
// /login from abuse -- this is a post-auth cap on a specific expensive
// action, better expressed as "how many have you actually requested
// today" than an arbitrary rolling window).
export const DAILY_ANALYSIS_LIMIT = 10;
