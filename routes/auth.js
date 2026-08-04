const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db");

const router = express.Router();

/* POST /api/auth/login  body: { email, password } */
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "กรุณากรอกอีเมลและรหัสผ่าน" });

  try {
    const { rows } = await pool.query(`select * from students where lower(email) = lower($1)`, [email]);
    if (!rows[0] || !rows[0].password_hash) {
      return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
    }
    const ok = bcrypt.compareSync(String(password), rows[0].password_hash);
    if (!ok) return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });

    const s = rows[0];
    res.json({
      id: s.id,
      batch: s.batch,
      firstName: s.first_name,
      lastName: s.last_name,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "เข้าสู่ระบบไม่สำเร็จ: " + e.message });
  }
});

module.exports = router;
