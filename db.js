// การเชื่อมต่อฐานข้อมูล PostgreSQL (Supabase ให้ connection string มาแบบนี้อยู่แล้ว)
const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
  console.warn(
    "[คำเตือน] ไม่พบ DATABASE_URL ใน environment variables — ตั้งค่าใน .env หรือใน Render Dashboard ก่อนรันจริง"
  );
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Supabase ต้องต่อผ่าน SSL เสมอ
  ssl: { rejectUnauthorized: false },
});

pool.on("error", (err) => {
  console.error("Postgres pool error:", err);
});

module.exports = pool;
