// ส่งอีเมล OTP ผ่าน Brevo HTTP API (ใช้ HTTPS พอร์ต 443 ธรรมดา ไม่ผ่าน SMTP port
// ที่ Render free tier บล็อกไว้) สมัครฟรีที่ https://www.brevo.com (300 อีเมล/วัน ฟรี)

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

async function sendOtpEmail(to, otp, name) {
  if (!process.env.BREVO_API_KEY) {
    throw new Error("ไม่พบ BREVO_API_KEY ใน environment variables");
  }
  if (!process.env.MAIL_FROM_EMAIL) {
    throw new Error("ไม่พบ MAIL_FROM_EMAIL ใน environment variables");
  }

  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color:#123524;">Alams 9 EEF Family</h2>
      <p>สวัสดีคุณ ${escapeHtml(name || "")},</p>
      <p>รหัสยืนยันสำหรับลงทะเบียนเข้าทำเนียบรุ่นของคุณคือ:</p>
      <p style="font-size:32px; font-weight:800; letter-spacing:8px; color:#123524;">${otp}</p>
      <p style="color:#666; font-size:14px;">รหัสนี้จะหมดอายุภายใน 10 นาที หากคุณไม่ได้เป็นผู้ทำรายการนี้ กรุณาเพิกเฉยต่ออีเมลฉบับนี้</p>
    </div>`;

  const res = await fetch(BREVO_ENDPOINT, {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: {
        name: process.env.MAIL_FROM_NAME || "Alams 9 EEF Family",
        email: process.env.MAIL_FROM_EMAIL,
      },
      to: [{ email: to, name: name || "" }],
      subject: `รหัสยืนยัน OTP: ${otp} — Alams 9 EEF Family`,
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`ส่งอีเมลไม่สำเร็จ (Brevo ${res.status}): ${text}`);
  }
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

module.exports = { sendOtpEmail };