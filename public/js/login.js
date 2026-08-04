document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("login-form");
  const msg = document.getElementById("login-msg");
  const btn = document.getElementById("login-btn");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.textContent = "";
    msg.className = "submit-msg";

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    btn.disabled = true;
    try {
      const student = await loginStudent(email, password);
      // เก็บรหัสผ่านที่ผ่านการยืนยันแล้วไว้ชั่วคราว (เฉพาะแท็บนี้) เพื่อข้ามหน้าปลดล็อกซ้ำ
      sessionStorage.setItem(
        "alams9_session",
        JSON.stringify({ id: student.id, password, at: Date.now() })
      );
      msg.textContent = `ยินดีต้อนรับคุณ ${student.firstName} กำลังพาไปหน้าแก้ไขข้อมูล…`;
      msg.classList.add("success");
      setTimeout(() => {
        window.location.href = `register.html?edit=${student.id}`;
      }, 700);
    } catch (err) {
      msg.textContent = err.message || "เข้าสู่ระบบไม่สำเร็จ";
      msg.classList.add("error");
    } finally {
      btn.disabled = false;
    }
  });
});
