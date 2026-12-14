import { z } from "zod";

const APPLICATION_STATUSES = [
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

function normalizeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      !url.hostname ||
      url.username ||
      url.password
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

export const signupSchema = z.object({
  name: z.string().min(1, "name is required"),
  email: z.string().email("email must be a valid email address"),
  password: z.string().min(1, "password is required"),
});

export const loginSchema = z.object({
  email: z.string().min(1, "email is required"),
  password: z.string().min(1, "password is required"),
});

export const createApplicationSchema = z.object({
  company: z.string().min(1, "company is required"),
  job_title: z.string().min(1, "job title is required"),
  job_url: z
    .string()
    .transform(normalizeHttpUrl)
    .refine((url) => url !== null, "job_url must be a valid HTTP or HTTPS URL"),
  job_description: z
    .string()
    .max(20000, "job_description must be 20,000 characters or fewer")
    .optional(),
});

export const updateApplicationSchema = createApplicationSchema.extend({
  status: z.enum(APPLICATION_STATUSES),
  analyzed: z.boolean(),
});

export const verifyEmailSchema = z.object({ token: z.string().min(1) });

export const forgotPasswordSchema = z.object({
  email: z.string().email("email must be a valid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(1),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "current password is required"),
  newPassword: z.string().min(1, "new password is required"),
});

// Both fields optional: the career-facts page only ever sends
// career_facts, the account page only ever sends name, and the route
// updates whichever one is actually present.
export const updateProfileSchema = z.object({
  career_facts: z
    .string()
    .max(50000, "career_facts must be 50,000 characters or fewer")
    .optional(),
  name: z.string().min(1, "name is required").optional(),
});
