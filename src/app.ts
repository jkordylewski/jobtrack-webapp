import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Sentry from "@sentry/node";
import express from "express";
import session from "express-session";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { logger } from "./logger.js";
import { z } from "zod";
import { pool } from "./db.js";
import bcrypt from "bcrypt";
import { RedisStore } from "connect-redis";
import { redisClient } from "./redis.js";
import { apiLimiter, authLimiter } from "./rateLimiters.js";
import { generateToken, hashToken } from "./tokens.js";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendNewUserNotification,
} from "./email.js";
import { validateUuidParam } from "./utils.js";
import { analysisQueue } from "./queue.js";
import { DAILY_ANALYSIS_LIMIT } from "./limits.js";
import {
  signupSchema,
  loginSchema,
  createApplicationSchema,
  updateApplicationSchema,
  verifyEmailSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
} from "./schemas.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_PATH = path.join(__dirname, "..", "client", "dist");

declare module "express-session" {
  interface SessionData {
    userId: string;
  }
}

export const app = express();

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  if (!req.session.userId) {
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}

function validateBody<T extends z.ZodType>(schema: T) {
  return (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: result.error.issues[0].message });
    }
    req.body = result.data;
    next();
  };
}

app.use(pinoHttp({ logger }));
app.use(helmet());
app.use(
  cors({
    origin: process.env.CORS_URL?.split(",") ?? [
      "http://localhost:5173",
      "http://127.0.0.1:5173",
    ],
    credentials: true,
  }),
);
app.use(express.json());
// Most hosts terminate HTTPS at a proxy in front of this app, so the app
// itself only ever sees plain HTTP. Trusting the proxy lets Express read
// the original protocol from X-Forwarded-Proto (needed for
// cookie: { secure: "auto" } below) and the real client IP from
// X-Forwarded-For (needed for apiLimiter/authLimiter to rate-limit by
// actual client, not by the proxy's own IP).
app.set("trust proxy", 1);
app.use(apiLimiter);
app.use(
  session({
    store: new RedisStore({ client: redisClient }),
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: "auto",
    },
  }),
);

app.get("/health", (req, res) => {
  res.status(200).json({ message: "health check passed" });
});

app.get("/me", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const result = await pool.query(
    "SELECT email, name, career_facts FROM users WHERE id = $1",
    [userId],
  );

  res.status(200).json({
    id: userId,
    email: result.rows[0].email,
    name: result.rows[0].name,
    career_facts: result.rows[0].career_facts,
  });
});

app.put(
  "/me",
  requireAuth,
  validateBody(updateProfileSchema),
  async (req, res) => {
    const userId = req.session.userId;
    // Both optional on the schema -- COALESCE only replaces a column when
    // its matching value is actually null, so whichever field the caller
    // didn't send keeps its current value instead of being wiped out.
    const career_facts = req.body.career_facts ?? null;
    const name = req.body.name ?? null;

    const result = await pool.query(
      "UPDATE users SET career_facts = COALESCE($1, career_facts), name = COALESCE($2, name) WHERE id = $3 RETURNING id, email, name, career_facts",
      [career_facts, name, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "user not found" });
    }

    res.status(200).json(result.rows[0]);
  },
);

app.post(
  "/change-password",
  requireAuth,
  authLimiter,
  validateBody(changePasswordSchema),
  async (req, res) => {
    const userId = req.session.userId;
    const { currentPassword, newPassword } = req.body;

    const result = await pool.query(
      "SELECT password_hash FROM users WHERE id = $1",
      [userId],
    );
    const user = result.rows[0];

    const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ error: "current password is incorrect" });
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
      newHash,
      userId,
    ]);

    res.status(200).json({ message: "password changed successfully" });
  },
);

app.get("/applications", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const result = await pool.query(
    "SELECT * FROM applications WHERE  user_id = $1",
    [userId],
  );

  res.status(200).json(result.rows);
});

app.get(
  "/applications/:id",
  requireAuth,
  validateUuidParam("id"),
  async (req, res) => {
    const { id } = req.params;
    const userId = req.session.userId;
    const result = await pool.query(
      "SELECT * FROM applications WHERE id = $1 AND user_id = $2",
      [id, userId],
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "application not found" });
    }

    res.status(200).json(result.rows[0]);
  },
);

app.put(
  "/applications/:id",
  requireAuth,
  validateBody(updateApplicationSchema),
  validateUuidParam("id"),
  async (req, res) => {
    const { id } = req.params;
    const userId = req.session.userId;
    const { company, job_title, job_url, status, job_description, analyzed } =
      req.body;
    const result = await pool.query(
      "UPDATE applications SET company = $1, job_title = $2, job_url = $3, status = $4, job_description = $5, analyzed = $6 WHERE id = $7 AND user_id = $8 RETURNING *",
      [company, job_title, job_url, status, job_description, analyzed, id, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "application not found" });
    }

    res.status(200).json(result.rows[0]);
  },
);

app.delete(
  "/applications/:id",
  requireAuth,
  validateUuidParam("id"),
  async (req, res) => {
    const { id } = req.params;
    const userId = req.session.userId;

    const result = await pool.query(
      "DELETE FROM applications WHERE id = $1 AND user_id = $2 RETURNING *",
      [id, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "application not found" });
    }

    res.status(200).json({ id });
  },
);

app.post(
  "/applications/:id/analyze",
  requireAuth,
  validateUuidParam("id"),
  async (req, res) => {
    const { id } = req.params;
    const userId = req.session.userId;

    const ownershipCheck = await pool.query(
      "SELECT id FROM applications WHERE id = $1 AND user_id = $2",
      [id, userId],
    );
    if (ownershipCheck.rows.length === 0) {
      return res.status(404).json({ error: "application not found" });
    }

    const usageResult = await pool.query(
      `SELECT count(*) FROM application_analyses aa
       JOIN applications a ON aa.application_id = a.id
       WHERE a.user_id = $1 AND aa.requested_at >= now() - interval '24 hours'`,
      [userId],
    );
    const analysesToday = Number(usageResult.rows[0].count);
    if (analysesToday >= DAILY_ANALYSIS_LIMIT) {
      return res.status(429).json({
        error: `You've reached the daily limit of ${DAILY_ANALYSIS_LIMIT} analyses. Try again tomorrow.`,
      });
    }

    const insertResult = await pool.query(
      "INSERT INTO application_analyses (application_id) VALUES ($1) RETURNING *",
      [id],
    );
    const analysis = insertResult.rows[0];

    await analysisQueue.add("analyze", { analysisId: analysis.id });

    res.status(202).json(analysis);
  },
);

app.get(
  "/applications/:id/analyses",
  requireAuth,
  validateUuidParam("id"),
  async (req, res) => {
    const { id } = req.params;
    const userId = req.session.userId;

    // Scoped through a join to applications rather than a separate
    // ownership check -- application_analyses has no user_id of its own,
    // ownership flows through application_id, same multi-tenant pattern
    // as everywhere else, one level deeper.
    const result = await pool.query(
      `SELECT aa.* FROM application_analyses aa
       JOIN applications a ON aa.application_id = a.id
       WHERE a.id = $1 AND a.user_id = $2
       ORDER BY aa.requested_at DESC`,
      [id, userId],
    );

    res.status(200).json(result.rows);
  },
);

app.post(
  "/applications",
  requireAuth,
  validateBody(createApplicationSchema),
  async (req, res) => {
    const userId = req.session.userId;
    const { company, job_title, job_url, job_description } = req.body;

    const result = await pool.query(
      "INSERT INTO applications (user_id, company, job_title, job_url, job_description) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [userId, company, job_title, job_url, job_description],
    );

    const newApp = result.rows[0];
    res.status(201).json(newApp);
  },
);

app.post("/login", authLimiter, validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const result = await pool.query(
    "SELECT id, password_hash, email_verified_at FROM users WHERE email = $1",
    [email],
  );

  const user = result.rows[0];
  if (!user) {
    return res.status(401).json({ error: "invalid email or password" });
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    return res.status(401).json({ error: "invalid email or password" });
  }
  if (!user.email_verified_at) {
    return res
      .status(403)
      .json({ error: "please verify your email before logging in" });
  }
  req.session.userId = user.id;
  res.status(200).json({ id: user.id, email: email });
});

app.post("/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: "could not log out" });
    }
    res.clearCookie("connect.sid");
    res.status(200).json({ message: "logged out" });
  });
});

app.post(
  "/signup",
  authLimiter,
  validateBody(signupSchema),
  async (req, res) => {
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 10);

    // A dedicated client, not pool.query() -- pool.query() can hand out a
    // different connection per call, and BEGIN/COMMIT only apply to the
    // connection that issued them. Everything that should roll back
    // together has to run on this one checked-out client.
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const result = await client.query(
        "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
        [name, email, hash],
      );

      const newUser = result.rows[0];
      //req.session.userId = newUser.id;
      const token = generateToken();
      const tokenHash = hashToken(token);

      await client.query(
        "INSERT INTO tokens (user_id, token_hash, purpose, expires_at) VALUES ($1, $2, 'verify_email', $3)",
        [newUser.id, tokenHash, new Date(Date.now() + 24 * 60 * 60 * 1000)],
      );

      // If this throws, the catch block rolls back the user/token inserts
      // too -- a failed verification email should never leave behind a
      // permanently stuck, unverifiable account.
      await sendVerificationEmail(email, token);

      await client.query("COMMIT");

      // Deliberately not awaited into the main flow's error handling, and
      // deliberately outside the transaction -- it's not data that needs
      // to roll back with it, and a failed admin notification should
      // never turn a successful signup into an error response for the
      // actual user.
      sendNewUserNotification(name, email).catch((err) => {
        logger.error(err, "failed to send new-user admin notification");
      });

      res.status(201).json(newUser);
    } catch (error) {
      await client.query("ROLLBACK");

      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        return res.status(409).json({ error: "email already exists" });
      }
      throw error;
    } finally {
      client.release();
    }
  },
);

app.post(
  "/verify-email",
  authLimiter,
  validateBody(verifyEmailSchema),
  async (req, res) => {
    const { token } = req.body;
    const tokenHash = hashToken(token);

    try {
      const result = await pool.query(
        "SELECT user_id FROM tokens WHERE token_hash = $1 AND purpose = 'verify_email' AND expires_at > now() AND used_at IS NULL",
        [tokenHash],
      );

      if (result.rows.length === 0) {
        return res.status(400).json({ error: "invalid or expired token" });
      }

      const user = result.rows[0];

      const updateTokenResult = await pool.query(
        "UPDATE tokens SET used_at = now() WHERE token_hash = $1 AND purpose = 'verify_email'",
        [tokenHash],
      );

      const updateUserResult = await pool.query(
        "UPDATE users SET email_verified_at = now() WHERE id = $1",
        [user.user_id],
      );

      req.session.userId = user.user_id;

      res
        .status(200)
        .json({ message: "email verified successfully", userId: user.user_id });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      ) {
        return res.status(409).json({ error: "email already exists" });
      }
      throw error;
    }
  },
);

app.post(
  "/forgot-password",
  authLimiter,
  validateBody(forgotPasswordSchema),
  async (req, res) => {
    const { email } = req.body;

    const result = await pool.query("SELECT id FROM users WHERE email = $1", [
      email,
    ]);

    const newUser = result.rows[0];

    if (newUser) {
      try {
        const token = generateToken();
        const tokenHash = hashToken(token);

        await pool.query(
          "INSERT INTO tokens (user_id, token_hash, purpose, expires_at) VALUES ($1, $2, 'reset_password', $3)",
          [newUser.id, tokenHash, new Date(Date.now() + 24 * 60 * 60 * 1000)],
        );

        await sendPasswordResetEmail(email, token);
      } catch (error) {
        // Deliberately caught and only logged, not rethrown: this route's
        // response has to stay identical whether or not the email exists
        // (so it can't be used to discover which emails are registered),
        // and unlike signup, a failed reset email doesn't lock anyone out
        // of an account they can already still log into.
        logger.error(error, "failed to send password reset email");
      }
    }

    res
      .status(200)
      .json({ message: "if that email exists, a reset link has been sent" });
  },
);

app.post(
  "/reset-password",
  authLimiter,
  validateBody(resetPasswordSchema),
  async (req, res) => {
    const { token, newPassword } = req.body;
    const tokenHash = hashToken(token);

    const result = await pool.query(
      "SELECT user_id FROM tokens WHERE token_hash = $1 AND purpose = 'reset_password' AND used_at IS NULL AND expires_at > now()",
      [tokenHash],
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: "invalid or expired token" });
    }

    const user = result.rows[0];
    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    const updateUserResult = await pool.query(
      "UPDATE users SET password_hash = $1 WHERE id = $2",
      [newPasswordHash, user.user_id],
    );

    const updateTokenResult = await pool.query(
      "UPDATE tokens SET used_at = now() WHERE token_hash = $1 AND purpose = 'reset_password'",
      [tokenHash],
    );
    res.status(200).json({ message: "password reset successfully" });
  },
);

// Must come after all routes, so it actually sees errors they throw --
// and before any other error-handling middleware.
Sentry.setupExpressErrorHandler(app);

app.use(express.static(CLIENT_DIST_PATH));

// The verification/reset emails link straight to these paths, but they're
// handled client-side (reading the token from the query string) -- there's
// no server route for them, so without this they'd fall through to the
// catch-all JSON 404 below instead of loading the app.
app.get(["/verify-email", "/reset-password"], (req, res) => {
  res.sendFile(path.join(CLIENT_DIST_PATH, "index.html"));
});

app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});

app.use(
  (
    err: Error,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    logger.error(err, "unhandled error");
    res.status(500).json({ error: "internal server error" });
  },
);
