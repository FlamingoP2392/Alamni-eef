const nodemailer = require("nodemailer");

let transporter = null;
function getTransporter() {
  if (!transporter) {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
      throw new Error("ไม่พบ SMTP_USER หรือ SMTP_PASS ใน environment variables");
    }
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || "smtp.gmail.com",
      port: Number(process.env.SMTP_PORT || 465),
      secure: true, // 465 ใช้ SSL
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS, // Gmail: ต้องเป็น "App Password" ไม่ใช่รหัสผ่านบัญชีจริง
      },
    });
  }
  return transporter;
}

async function sendOtpEmail(to, otp, name) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER;
  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
      <h2 style="color:#123524;">Alams 9 EEF Family</h2>
      <p>สวัสดีคุณ ${escapeHtml(name || "")},</p>
      <p>รหัสยืนยันสำหรับลงทะเบียนเข้าทำเนียบรุ่นของคุณคือ:</p>
      <p style="font-size:32px; font-weight:800; letter-spacing:8px; color:#123524;">${otp}</p>
      <p style="color:#666; font-size:14px;">รหัสนี้จะหมดอายุภายใน 10 นาที หากคุณไม่ได้เป็นผู้ทำรายการนี้ กรุณาเพิกเฉยต่ออีเมลฉบับนี้</p>
    </div>`;
  await getTransporter().sendMail({
    from,
    to,
    subject: `รหัสยืนยัน OTP: ${otp} — Alams 9 EEF Family`,
    html,
  });
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

module.exports = { sendOtpEmail };
