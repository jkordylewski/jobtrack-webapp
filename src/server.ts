import express from "express";
import session from "express-session";
import cors from "cors";
import { pool } from "./db.js";
import bcrypt from "bcrypt";

declare module "express-session" {
  interface SessionData {
    userId: number;
  }
}

const app = express();
const PORT = process.env.PORT ?? 3000;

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

app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  }),
);
app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET!,
    resave: false,
    saveUninitialized: false,
  }),
);

app.get("/", (req, res) => {
  res.status(200).json({ message: "jobtrack-webapp is alive bob" });
});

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

app.put("/applications/:id", requireAuth, async (req, res) => {
  if (!req.body) {
    return res.status(400).json({ error: "request body is required" });
  }
  const { id } = req.params;
  const userId = req.session.userId;
  const { company, job_title, job_url, status } = req.body;
  if (!company || !job_title || !job_url || !status) {
    return res.status(400).json({ error: "all fields are required" });
  }
  const normalizedJobUrl = normalizeHttpUrl(job_url);
  if (!normalizedJobUrl) {
    return res
      .status(400)
      .json({ error: "job_url must be a valid HTTP or HTTPS URL" });
  }
  if (!APPLICATION_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `status must be one of: ${APPLICATION_STATUSES.join(", ")}`,
    });
  }

  const result = await pool.query(
    "UPDATE applications SET company = $1, job_title = $2, job_url = $3, status = $4 WHERE id = $5 AND user_id = $6 RETURNING *",
    [company, job_title, normalizedJobUrl, status, id, userId],
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: "application not found" });
  }

  res.status(200).json(result.rows[0]);
});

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

app.post("/applications", requireAuth, async (req, res) => {
  if (!req.body) {
    return res.status(400).json({ error: "request body is required" });
  }
  const userId = req.session.userId;
  const { company, job_title, job_url } = req.body;
  if (!company || !job_title || !job_url) {
    return res
      .status(400)
      .json({ error: "company, job_title, and job_url are required" });
  }
  const normalizedJobUrl = normalizeHttpUrl(job_url);
  if (!normalizedJobUrl) {
    return res
      .status(400)
      .json({ error: "job_url must be a valid HTTP or HTTPS URL" });
  }

  const result = await pool.query(
    "INSERT INTO applications (user_id, company, job_title, job_url) VALUES ($1, $2, $3, $4) RETURNING *",
    [userId, company, job_title, normalizedJobUrl],
  );

  const newApp = result.rows[0];
  res.status(201).json(newApp);
  //res.status(201).json({ company, job_title });
});

app.post("/login", async (req, res) => {
  if (!req.body) {
    return res.status(400).json({ error: "request body is required" });
  }
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required" });
  }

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

app.post("/signup", async (req, res) => {
  if (!req.body) {
    return res.status(400).json({ error: "request body is required" });
  }
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res
      .status(400)
      .json({ error: "name, email, and password are required" });
  }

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

app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});

app.listen(PORT, () => {
  console.log(`listening on http://localhost:${PORT}`);
});
