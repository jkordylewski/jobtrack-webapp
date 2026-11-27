import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import session from "express-session";
import cors from "cors";
import { z } from "zod";
import { pool } from "./db.js";
import bcrypt from "bcrypt";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_PATH = path.join(__dirname, "..", "client", "dist");

declare module "express-session" {
  interface SessionData {
    userId: number;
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

const APPLICATION_STATUSES = [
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

const signupSchema = z.object({
  name: z.string().min(1, "name is required"),
  email: z.string().email("email must be a valid email address"),
  password: z.string().min(1, "password is required"),
});

const loginSchema = z.object({
  email: z.string().min(1, "email is required"),
  password: z.string().min(1, "password is required"),
});

const createApplicationSchema = z.object({
  company: z.string().min(1, "company is required"),
  job_title: z.string().min(1, "job title is required"),
  job_url: z
    .string()
    .transform(normalizeHttpUrl)
    .refine((url) => url !== null, "job_url must be a valid HTTP or HTTPS URL"),
});

const updateApplicationSchema = createApplicationSchema.extend({
  status: z.enum(APPLICATION_STATUSES),
});

app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  }),
);
app.use(express.json());
// Railway (and most hosts) terminate HTTPS at a proxy in front of this app,
// so the app itself only ever sees plain HTTP. Trusting the proxy lets
// Express read the original protocol from X-Forwarded-Proto, which
// cookie: { secure: "auto" } below relies on.
app.set("trust proxy", 1);
app.use(
  session({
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
    "SELECT email, name FROM users WHERE id = $1",
    [userId],
  );

  res.status(200).json({
    id: userId,
    email: result.rows[0].email,
    name: result.rows[0].name,
  });
});

app.get("/applications", requireAuth, async (req, res) => {
  const userId = req.session.userId;
  const result = await pool.query(
    "SELECT * FROM applications WHERE  user_id = $1",
    [userId],
  );

  res.status(200).json(result.rows);
});

app.get("/applications/:id", requireAuth, async (req, res) => {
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
});

app.put(
  "/applications/:id",
  requireAuth,
  validateBody(updateApplicationSchema),
  async (req, res) => {
    const { id } = req.params;
    const userId = req.session.userId;
    const { company, job_title, job_url, status } = req.body;
    const result = await pool.query(
      "UPDATE applications SET company = $1, job_title = $2, job_url = $3, status = $4 WHERE id = $5 AND user_id = $6 RETURNING *",
      [company, job_title, job_url, status, id, userId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "application not found" });
    }

    res.status(200).json(result.rows[0]);
  },
);

app.delete("/applications/:id", requireAuth, async (req, res) => {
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
});

app.post(
  "/applications",
  requireAuth,
  validateBody(createApplicationSchema),
  async (req, res) => {
    const userId = req.session.userId;
    const { company, job_title, job_url } = req.body;

    const result = await pool.query(
      "INSERT INTO applications (user_id, company, job_title, job_url) VALUES ($1, $2, $3, $4) RETURNING *",
      [userId, company, job_title, job_url],
    );

    const newApp = result.rows[0];
    res.status(201).json(newApp);
  },
);

app.post("/login", validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const result = await pool.query(
    "SELECT id, password_hash FROM users WHERE email = $1",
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

app.post("/signup", validateBody(signupSchema), async (req, res) => {
  const { name, email, password } = req.body;
  const hash = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id, name, email",
      [name, email, hash],
    );

    const newUser = result.rows[0];
    req.session.userId = newUser.id;
    res.status(201).json(newUser);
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
});

app.use(express.static(CLIENT_DIST_PATH));

app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});
