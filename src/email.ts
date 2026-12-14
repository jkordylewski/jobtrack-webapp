import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

// Resend's sandbox sender -- works without verifying a custom domain, fine
// for development. Swap for a real verified domain address before this
// app has real users.
const FROM_ADDRESS = "onboarding@resend.dev";

// The Resend SDK doesn't throw on a failed send -- it resolves to
// { data, error } -- so callers have to check `error` themselves or a
// failure (e.g. the sandbox sender's "only your own address" restriction)
// disappears silently instead of surfacing as a failed request.
function throwIfFailed({ error }: { error: { message: string } | null }) {
  if (error) {
    throw new Error(`Resend failed to send email: ${error.message}`);
  }
}

export async function sendVerificationEmail(email: string, token: string) {
  const link = `${process.env.APP_URL}/verify-email?token=${token}`;
  throwIfFailed(
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: email,
      subject: "Verify your email",
      html: `<p>Click the link below to verify your email address:</p><p><a href="${link}">${link}</a></p>`,
    }),
  );
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const link = `${process.env.APP_URL}/reset-password?token=${token}`;
  throwIfFailed(
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: email,
      subject: "Reset your password",
      html: `<p>Click the link below to reset your password:</p><p><a href="${link}">${link}</a></p>`,
    }),
  );
}

export async function sendNewUserNotification(name: string, email: string) {
  if (!process.env.ADMIN_EMAIL) {
    return;
  }
  throwIfFailed(
    await resend.emails.send({
      from: FROM_ADDRESS,
      to: process.env.ADMIN_EMAIL,
      subject: "New user signup",
      html: `<p>${name} (${email}) just signed up.</p>`,
    }),
  );
}
