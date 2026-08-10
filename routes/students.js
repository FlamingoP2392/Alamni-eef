const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db");

const router = express.Router();

function rowToStudent(r) {
  return {
    id: r.id,
    batch: r.batch,
    title: r.title || "",
    firstName: r.first_name,
    lastName: r.last_name,
    nickname: r.nickname,
    university: r.university,
    major: r.major,
    position: r.position,
    educationStatus: r.education_status || "",
    phone: r.phone,
    facebook: r.facebook,
    line: r.line,
    ig: r.ig,
    email: r.email,
    photo: r.photo,
    createdAt: Number(r.created_at),
  };
  // หมายเหตุ: ไม่ส่ง password_hash กลับไปฝั่ง client เด็ดขาด
}

/* GET /api/students?batch=1 -> รายชื่อสมาชิกในรุ่น (ประธานมาก่อนเสมอ) */
router.get("/", async (req, res) => {
  const batch = parseInt(req.query.batch, 10);
  if (!batch) return res.status(400).json({ error: "ต้องระบุ batch" });
  try {
    const { rows } = await pool.query(
      `select * from students where batch=$1
       order by (position='president') desc, created_at asc`,
      [batch]
    );
    res.json(rows.map(rowToStudent));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "อ่านข้อมูลไม่สำเร็จ" });
  }
});

/* GET /api/students/president-taken?batch=1&excludeId=xxx */
router.get("/president-taken", async (req, res) => {
  const batch = parseInt(req.query.batch, 10);
  const excludeId = req.query.excludeId || "";
  if (!batch) return res.status(400).json({ error: "ต้องระบุ batch" });
  try {
    const { rows } = await pool.query(
      `select 1 from students where batch=$1 and position='president' and id != $2`,
      [batch, excludeId]
    );
    res.json({ taken: rows.length > 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "ตรวจสอบไม่สำเร็จ" });
  }
});

/* GET /api/students/:id -> ข้อมูลสาธารณะของคนคนเดียว (ไม่มีรหัสผ่าน) */
router.get("/:id", async (req, res) => {
  try {
    const { rows } = await pool.query(`select * from students where id=$1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "ไม่พบข้อมูล" });
    res.json(rowToStudent(rows[0]));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "อ่านข้อมูลไม่สำเร็จ" });
  }
});

/* POST /api/students/:id/verify-password -> ตรวจรหัสผ่านก่อนแก้ไข/ลบ */
router.post("/:id/verify-password", async (req, res) => {
  try {
    const { rows } = await pool.query(`select password_hash from students where id=$1`, [req.params.id]);
    if (!rows[0]) return res.json({ valid: false });
    const valid = bcrypt.compareSync(String((req.body && req.body.password) || ""), rows[0].password_hash);
    res.json({ valid });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "ตรวจสอบรหัสผ่านไม่สำเร็จ" });
  }
});

/* PUT /api/students/:id -> แก้ไขข้อมูล (ต้องแนบ authPassword ของเดิม, newPassword ถ้าจะเปลี่ยนรหัส) */
router.put("/:id", async (req, res) => {
  const d = req.body || {};
  try {
    const { rows } = await pool.query(`select * from students where id=$1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "ไม่พบข้อมูล" });
    const student = rows[0];

    if (!bcrypt.compareSync(String(d.authPassword || ""), student.password_hash)) {
      return res.status(403).json({ error: "รหัสผ่านไม่ถูกต้อง" });
    }
    if (d.newPassword && String(d.newPassword).length < 6) {
      return res.status(400).json({ error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" });
    }
    if (d.position === "president") {
      const conflict = await pool.query(
        `select 1 from students where batch=$1 and position='president' and id != $2`,
        [d.batch, req.params.id]
      );
      if (conflict.rows.length > 0) {
        return res.status(409).json({ error: "รุ่นนี้มีประธานรุ่นแล้ว กรุณาเลือกตำแหน่งอื่น" });
      }
    }

    const passwordHash = d.newPassword ? bcrypt.hashSync(String(d.newPassword), 10) : student.password_hash;

    await pool.query(
      `update students set
        batch=$1, title=$2, first_name=$3, last_name=$4, nickname=$5, university=$6, major=$7,
        position=$8, education_status=$9, phone=$10, facebook=$11, line=$12, ig=$13,
        email=$14, photo=$15, password_hash=$16
       where id=$17`,
      [
        d.batch,
        (d.title || "").trim(),
        String(d.firstName).trim(),
        String(d.lastName).trim(),
        (d.nickname || "").trim(),
        String(d.university).trim(),
        (d.major || "").trim(),
        d.position || "",
        d.educationStatus || "",
        (d.phone || "").trim(),
        (d.facebook || "").trim(),
        (d.line || "").trim(),
        (d.ig || "").trim(),
        (d.email || "").trim(),
        d.photo || "",
        passwordHash,
        req.params.id,
      ]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    if (e.code === "23505") {
      return res.status(409).json({ error: "รุ่นนี้มีประธานรุ่นแล้ว กรุณาเลือกตำแหน่งอื่น" });
    }
    res.status(500).json({ error: "บันทึกการแก้ไขไม่สำเร็จ" });
  }
});

/* DELETE /api/students/:id -> ต้องแนบ password ใน body */
router.delete("/:id", async (req, res) => {
  try {
    const { rows } = await pool.query(`select password_hash from students where id=$1`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: "ไม่พบข้อมูล" });
    if (!bcrypt.compareSync(String((req.body && req.body.password) || ""), rows[0].password_hash)) {
      return res.status(403).json({ error: "รหัสผ่านไม่ถูกต้อง" });
    }
    await pool.query(`delete from students where id=$1`, [req.params.id]);
    // ปลดล็อกชื่อนี้ในรายชื่อผู้มีสิทธิ์ ให้กลับไปลงทะเบียนใหม่ได้อีกครั้ง
    await pool.query(
      `update eligible_students set used=false, used_by_student_id=null where used_by_student_id=$1`,
      [req.params.id]
    );
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "ลบข้อมูลไม่สำเร็จ" });
  }
});

module.exports = router;