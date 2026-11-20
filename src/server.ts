import express from "express";
import { pool } from "./db.js";
import bcrypt from "bcrypt";

const app = express();
const PORT = process.env.PORT ?? 3000;

app.use(express.json());

app.get("/", (req, res) => {
  res.status(200).json({ message: "jobtrack-webapp is alive bob" });
});

app.get("/health", (req, res) => {
  res.status(200).json({ message: "health check passed" });
});

app.get("/applications/:id", (req, res) => {
  const { id } = req.params;
  res.status(200).json({ id });
});

app.post("/applications", async (req, res) => {
  if (!req.body) {
    return res.status(400).json({ error: "request body is required" });
  }
  const { company, job_title, job_url } = req.body;
  if (!company || !job_title || !job_url) {
    return res
      .status(400)
      .json({ error: "company, job_title, and job_url are required" });
  }

  const result = await pool.query(
    "INSERT INTO applications (user_id, company, job_title, job_url) VALUES ($1, $2, $3, $4) RETURNING *",
    [1, company, job_title, job_url],
  );

  const newApp = result.rows[0];
  res.status(201).json(newApp);
  //res.status(201).json({ company, job_title });
});

app.post("/signup", async (req, res) => {
  if (!req.body) {
    return res.status(400).json({ error: "request body is required" });
  }
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "email and password are required" });
  }

  const hash = await bcrypt.hash(password, 10);

  try {
    const result = await pool.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email",
      [email, hash],
    );

    const newUser = result.rows[0];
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
