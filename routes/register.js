const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../db");
const { sendOtpEmail } = require("../lib/mailer");

const router = express.Router();

const OTP_TTL_MS = 10 * 60 * 1000; // OTP มีอายุ 10 นาที
const MAX_OTP_ATTEMPTS = 5;

const EDU_STATUS_VALUES = ["studying_bachelor", "studying_master", "studying_doctoral", "graduated"];

function genOtp() {
  return String(Math.floor(100000 + Math.random() * 900000)); // เลข 6 หลัก
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ""));
}

/* POST /api/register/start
   body: ข้อมูลฟอร์มทั้งหมด + password + email
   หน้าที่: เช็คว่ามีสิทธิ์ลงทะเบียนไหม (whitelist) -> ถ้าผ่าน สร้าง OTP + ส่งอีเมล */
router.post("/start", async (req, res) => {
  const d = req.body || {};

  if (!d.batch || !d.firstName || !d.lastName || !d.university) {
    return res.status(400).json({ error: "กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบถ้วน" });
  }
  if (!isValidEmail(d.email)) {
    return res.status(400).json({ error: "กรุณากรอกอีเมลให้ถูกต้อง (ใช้รับ OTP)" });
  }
  if (!d.password || String(d.password).length < 6) {
    return res.status(400).json({ error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" });
  }
  if (d.educationStatus && !EDU_STATUS_VALUES.includes(d.educationStatus)) {
    return res.status(400).json({ error: "สถานะการศึกษาไม่ถูกต้อง" });
  }

  try {
    // 1) เช็ครายชื่อในทำเนียบสิทธิ์ (whitelist) — ต้องตรงทั้งชื่อ, นามสกุล และรุ่น
    const elig = await pool.query(
      `select id, used from eligible_students
       where lower(trim(first_name)) = lower(trim($1))
         and lower(trim(last_name)) = lower(trim($2))
         and batch = $3`,
      [d.firstName, d.lastName, d.batch]
    );
    if (elig.rows.length === 0) {
      return res.status(403).json({
        error: "ไม่พบชื่อ-นามสกุลนี้ในรุ่นที่เลือกในรายชื่อผู้มีสิทธิ์ลงทะเบียน กรุณาตรวจสอบรุ่น/ชื่อ-สกุล หรือติดต่อผู้ดูแลรุ่นของคุณ",
      });
    }
    if (elig.rows.some((r) => r.used)) {
      return res.status(409).json({ error: "ชื่อ-นามสกุลนี้เคยลงทะเบียนไปแล้ว" });
    }

    // 2) เช็คอีเมลซ้ำในทำเนียบรุ่นจริง
    const dup = await pool.query(`select 1 from students where lower(email) = lower($1)`, [d.email]);
    if (dup.rows.length > 0) {
      return res.status(409).json({ error: "อีเมลนี้ถูกใช้ลงทะเบียนไปแล้ว" });
    }

    // 3) เช็คตำแหน่งประธานซ้ำ (เช็คไว้ก่อนล่วงหน้า จะเช็คซ้ำอีกทีตอนยืนยัน OTP)
    if (d.position === "president") {
      const conflict = await pool.query(
        `select 1 from students where batch=$1 and position='president'`,
        [d.batch]
      );
      if (conflict.rows.length > 0) {
        return res.status(409).json({ error: "รุ่นนี้มีประธานรุ่นแล้ว กรุณาเลือกตำแหน่งอื่น" });
      }
    }

    // 4) เตรียมข้อมูลไว้รอยืนยัน (hash รหัสผ่านไว้เลย ไม่เก็บ plaintext)
    const passwordHash = bcrypt.hashSync(String(d.password), 10);
    const formData = {
      batch: d.batch,
      title: (d.title || "").trim(),
      firstName: String(d.firstName).trim(),
      lastName: String(d.lastName).trim(),
      nickname: (d.nickname || "").trim(),
      university: String(d.university).trim(),
      major: (d.major || "").trim(),
      position: d.position || "",
      educationStatus: d.educationStatus || "",
      phone: (d.phone || "").trim(),
      facebook: (d.facebook || "").trim(),
      line: (d.line || "").trim(),
      ig: (d.ig || "").trim(),
      email: String(d.email).trim(),
      photo: d.photo || "",
      passwordHash,
      eligibleId: elig.rows[0].id,
    };

    const otp = genOtp();
    const otpHash = bcrypt.hashSync(otp, 10);
    const id = "reg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    const expiresAt = Date.now() + OTP_TTL_MS;

    await pool.query(
      `insert into pending_registrations (id, email, otp_hash, form_data, attempts, expires_at, created_at)
       values ($1,$2,$3,$4,0,$5,$6)`,
      [id, formData.email, otpHash, JSON.stringify(formData), expiresAt, Date.now()]
    );

    await sendOtpEmail(formData.email, otp, formData.firstName);

    res.status(201).json({ pendingId: id, email: formData.email });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "เริ่มลงทะเบียนไม่สำเร็จ: " + e.message });
  }
});

/* POST /api/register/verify-otp
   body: { pendingId, otp }
   หน้าที่: เช็ค OTP -> ถ้าถูกต้อง insert เข้า students จริง */
router.post("/verify-otp", async (req, res) => {
  const { pendingId, otp } = req.body || {};
  if (!pendingId || !otp) return res.status(400).json({ error: "ข้อมูลไม่ครบ" });

  try {
    const { rows } = await pool.query(`select * from pending_registrations where id=$1`, [pendingId]);
    if (!rows[0]) return res.status(404).json({ error: "ไม่พบรายการลงทะเบียนนี้ กรุณาลงทะเบียนใหม่" });
    const pending = rows[0];

    if (Number(pending.expires_at) < Date.now()) {
      await pool.query(`delete from pending_registrations where id=$1`, [pendingId]);
      return res.status(410).json({ error: "รหัส OTP หมดอายุแล้ว กรุณาลงทะเบียนใหม่อีกครั้ง" });
    }
    if (pending.attempts >= MAX_OTP_ATTEMPTS) {
      await pool.query(`delete from pending_registrations where id=$1`, [pendingId]);
      return res.status(429).json({ error: "กรอกรหัสผิดเกินกำหนด กรุณาลงทะเบียนใหม่อีกครั้ง" });
    }

    const valid = bcrypt.compareSync(String(otp), pending.otp_hash);
    if (!valid) {
      await pool.query(`update pending_registrations set attempts = attempts + 1 where id=$1`, [pendingId]);
      return res.status(400).json({ error: "รหัส OTP ไม่ถูกต้อง กรุณาลองใหม่" });
    }

    const d = pending.form_data;

    // เช็คตำแหน่งประธานซ้ำอีกครั้ง (กัน race condition ระหว่างรอ OTP)
    if (d.position === "president") {
      const conflict = await pool.query(
        `select 1 from students where batch=$1 and position='president'`,
        [d.batch]
      );
      if (conflict.rows.length > 0) {
        await pool.query(`delete from pending_registrations where id=$1`, [pendingId]);
        return res.status(409).json({ error: "รุ่นนี้มีประธานรุ่นแล้ว กรุณาลงทะเบียนใหม่และเลือกตำแหน่งอื่น" });
      }
    }

    const studentId = "std_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    const createdAt = Date.now();

    await pool.query(
      `insert into students
       (id,batch,title,first_name,last_name,nickname,university,major,position,education_status,
        phone,facebook,line,ig,email,photo,password_hash,created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
      [
        studentId, d.batch, d.title, d.firstName, d.lastName, d.nickname, d.university, d.major,
        d.position, d.educationStatus, d.phone, d.facebook, d.line, d.ig, d.email, d.photo,
        d.passwordHash, createdAt,
      ]
    );

    await pool.query(
      `update eligible_students set used=true, used_by_student_id=$1 where id=$2`,
      [studentId, d.eligibleId]
    );

    await pool.query(`delete from pending_registrations where id=$1`, [pendingId]);

    res.status(201).json({ id: studentId, batch: d.batch });
  } catch (e) {
    console.error(e);
    if (e.code === "23505") {
      return res.status(409).json({ error: "รุ่นนี้มีประธานรุ่นแล้ว กรุณาลงทะเบียนใหม่และเลือกตำแหน่งอื่น" });
    }
    res.status(500).json({ error: "ยืนยัน OTP ไม่สำเร็จ: " + e.message });
  }
});

/* POST /api/register/resend-otp  body: { pendingId } */
router.post("/resend-otp", async (req, res) => {
  const { pendingId } = req.body || {};
  if (!pendingId) return res.status(400).json({ error: "ข้อมูลไม่ครบ" });
  try {
    const { rows } = await pool.query(`select * from pending_registrations where id=$1`, [pendingId]);
    if (!rows[0]) return res.status(404).json({ error: "ไม่พบรายการลงทะเบียนนี้ กรุณาลงทะเบียนใหม่" });

    const otp = genOtp();
    const otpHash = bcrypt.hashSync(otp, 10);
    const expiresAt = Date.now() + OTP_TTL_MS;
    await pool.query(
      `update pending_registrations set otp_hash=$1, expires_at=$2, attempts=0 where id=$3`,
      [otpHash, expiresAt, pendingId]
    );
    await sendOtpEmail(rows[0].email, otp, rows[0].form_data.firstName);
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "ส่ง OTP ใหม่ไม่สำเร็จ: " + e.message });
  }
});

module.exports = router;