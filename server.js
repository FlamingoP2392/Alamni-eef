require("dotenv").config();
const express = require("express");
const path = require("path");

const studentsRouter = require("./routes/students");
const uploadRouter = require("./routes/upload");
const registerRouter = require("./routes/register");
const authRouter = require("./routes/auth");
const statsHandler = require("./routes/stats");

const app = express();

app.use(express.json({ limit: "1mb" }));

// ---------- API ----------
app.use("/api/students", studentsRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/register", registerRouter);
app.use("/api/auth", authRouter);
app.get("/api/stats", statsHandler);

// ---------- Frontend (static files) ----------
app.use(express.static(path.join(__dirname, "public")));

// route ที่ไม่รู้จักใต้ /api -> ตอบ JSON 404 (กันไม่ให้ไปโดน static fallback)
app.use("/api", (req, res) => res.status(404).json({ error: "ไม่พบ endpoint นี้" }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Alams 9 EEF Family server กำลังทำงานที่ port ${PORT}`);
});
