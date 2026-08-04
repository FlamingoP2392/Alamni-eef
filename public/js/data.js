/* ============================================================
   Alams 9 EEF Family — Data Layer (v3: OTP registration + login)
   ============================================================ */

const API_BASE = "/api";
const TOTAL_BATCHES = 8;

const POSITION_LABEL = {
  president: "ประธานรุ่น",
  vice: "รองประธานรุ่น",
  secretary: "เลขารุ่น",
  "": "สมาชิกรุ่น",
};

const EDU_STATUS_LABEL = {
  studying_bachelor: "กำลังศึกษา ป.ตรี",
  studying_master: "กำลังศึกษา ป.โท",
  studying_doctoral: "กำลังศึกษา ป.เอก",
  graduated: "เรียนจบแล้ว",
  "": "",
};

/* ---------- helper: เรียก API ---------- */

async function apiGet(path) {
  const r = await fetch(API_BASE + path);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ");
  return data;
}

async function apiSend(path, method, body) {
  const r = await fetch(API_BASE + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "เกิดข้อผิดพลาด กรุณาลองใหม่");
  return data;
}

/* ---------- queries ---------- */

async function getStudentsByBatch(batch) {
  return apiGet(`/students?batch=${encodeURIComponent(batch)}`);
}

async function getStudentById(id) {
  try {
    return await apiGet(`/students/${encodeURIComponent(id)}`);
  } catch (e) {
    return null;
  }
}

async function getStats() {
  return apiGet("/stats");
}

async function getBatchCount(batch) {
  const stats = await getStats();
  return (stats.perBatch[batch] && stats.perBatch[batch].count) || 0;
}

async function getPresidentName(batch) {
  const stats = await getStats();
  return (stats.perBatch[batch] && stats.perBatch[batch].presidentName) || null;
}

async function isPresidentTaken(batch, excludeId) {
  const q = excludeId ? `&excludeId=${encodeURIComponent(excludeId)}` : "";
  const r = await apiGet(`/students/president-taken?batch=${encodeURIComponent(batch)}${q}`);
  return r.taken;
}

/* ---------- registration (OTP flow) ---------- */

// ขั้นที่ 1: ส่งข้อมูลฟอร์ม -> เช็ครายชื่อสิทธิ์ -> ระบบส่ง OTP ไปอีเมล
// คืนค่า { pendingId, email }
async function startRegistration(payload) {
  return apiSend("/register/start", "POST", payload);
}

// ขั้นที่ 2: ยืนยัน OTP -> ถ้าถูกต้อง สร้างสมาชิกจริง คืนค่า { id, batch }
async function verifyRegistrationOtp(pendingId, otp) {
  return apiSend("/register/verify-otp", "POST", { pendingId, otp });
}

async function resendRegistrationOtp(pendingId) {
  return apiSend("/register/resend-otp", "POST", { pendingId });
}

/* ---------- login ---------- */

// คืนค่า { id, batch, firstName, lastName } ถ้าอีเมล/รหัสผ่านถูกต้อง
async function loginStudent(email, password) {
  return apiSend("/auth/login", "POST", { email, password });
}

/* ---------- mutations (แก้ไข/ลบ ต้องยืนยันรหัสผ่าน) ---------- */

async function updateStudent(id, payload) {
  return apiSend(`/students/${encodeURIComponent(id)}`, "PUT", payload);
}

async function deleteStudent(id, password) {
  return apiSend(`/students/${encodeURIComponent(id)}`, "DELETE", { password });
}

async function verifyPassword(id, password) {
  const r = await apiSend(`/students/${encodeURIComponent(id)}/verify-password`, "POST", { password });
  return r.valid;
}

// อัปโหลดรูป (ไฟล์/blob) ไปเก็บที่ Supabase Storage แล้วคืน URL สาธารณะกลับมา
async function uploadPhoto(blobOrFile) {
  const fd = new FormData();
  fd.append("photo", blobOrFile, "photo.jpg");
  const r = await fetch(API_BASE + "/upload", { method: "POST", body: fd });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "อัปโหลดรูปไม่สำเร็จ");
  return data.url;
}

/* ---------- utils ---------- */

function initials(firstName, lastName) {
  const a = (firstName || "").trim().charAt(0);
  const b = (lastName || "").trim().charAt(0);
  return (a + b).toUpperCase() || "EEF";
}

function batchList() {
  return Array.from({ length: TOTAL_BATCHES }, (_, i) => i + 1);
}
