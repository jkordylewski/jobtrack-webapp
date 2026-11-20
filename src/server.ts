import express from "express";

const app = express();
const PORT = process.env.PORT ?? 3000;

app.get("/", (req, res) => {
  res.status(200).json({ message: "jobtrack-webapp is alive" });
});

app.get("/health", (req, res) => {
  res.status(200).json({ message: "health check passed" });
});

app.get("/applications/:id", (req, res) => {
  const { id } = req.params;
  res.status(200).json({ id });
});

app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});

app.listen(PORT, () => {
  console.log(`listening on http://localhost:${PORT}`);
});
