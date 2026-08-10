let photoUrl = "";
let editId = null;
let verifiedPassword = null; // รหัสผ่านที่ยืนยันแล้ว (ใช้ตอน update/delete ในโหมดแก้ไข)
let pendingRegId = null;     // id ของรายการที่รอยืนยัน OTP (โหมดลงทะเบียนใหม่)

document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  editId = params.get("edit");

  populateBatchSelect();
  bindPositionLock();
  bindPhotoPreview();
  bindSubmit();
  bindDeleteButton();
  bindOtpGate();

  if (editId) {
    await setupEditMode(editId);
  } else {
    const preselect = params.get("batch");
    if (preselect) {
      const sel = document.getElementById("batch");
      sel.value = preselect;
      sel.dispatchEvent(new Event("change"));
    }
  }
});

function populateBatchSelect() {
  const sel = document.getElementById("batch");
  batchList().forEach((b) => {
    const opt = document.createElement("option");
    opt.value = b;
    opt.textContent = `นักศึกษาทุนรุ่น ${b}`;
    sel.appendChild(opt);
  });
}

function bindPositionLock() {
  const batchSel = document.getElementById("batch");
  const posSel = document.getElementById("position");
  const hint = document.getElementById("president-hint");
  const presidentOpt = posSel.querySelector('option[value="president"]');

  batchSel.addEventListener("change", async () => {
    const batch = batchSel.value;
    if (!batch) return;
    let taken = false;
    try {
      taken = await isPresidentTaken(batch, editId);
    } catch (e) {
      console.error(e);
    }
    presidentOpt.disabled = !!taken;
    hint.hidden = !taken;
    if (taken && posSel.value === "president") posSel.value = "";
  });
}

function bindPhotoPreview() {
  const input = document.getElementById("photo");
  const preview = document.getElementById("photo-preview");

  input.addEventListener("change", async () => {
    const file = input.files[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alert("กรุณาเลือกไฟล์รูปภาพเท่านั้น");
      input.value = "";
      return;
    }

    preview.innerHTML = "กำลังอัปโหลด…";
    try {
      const resizedBlob = await resizeImageToBlob(file, 320, 0.82);
      const url = await uploadPhoto(resizedBlob);
      photoUrl = url;
      preview.innerHTML = `<img src="${url}" alt="ตัวอย่างรูปภาพ" />`;
    } catch (e) {
      console.error(e);
      preview.innerHTML = "เลือกรูป";
      alert("อัปโหลดรูปไม่สำเร็จ: " + e.message);
      input.value = "";
    }
  });
}

function resizeImageToBlob(file, maxSize, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxSize) {
          height = Math.round((height * maxSize) / width);
          width = maxSize;
        } else if (height > maxSize) {
          width = Math.round((width * maxSize) / height);
          height = maxSize;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("แปลงรูปไม่สำเร็จ"))),
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => reject(new Error("อ่านไฟล์รูปไม่สำเร็จ"));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error("อ่านไฟล์ไม่สำเร็จ"));
    reader.readAsDataURL(file);
  });
}

/* ---------------- Edit mode (login-gated) ---------------- */

async function setupEditMode(id) {
  const form = document.getElementById("register-form");
  const gate = document.getElementById("edit-gate");

  const student = await getStudentById(id);
  if (!student) {
    alert("ไม่พบข้อมูลนี้ อาจถูกลบไปแล้ว");
    window.location.href = "roster.html";
    return;
  }

  document.getElementById("page-eyebrow").textContent = "แก้ไขข้อมูล";
  document.getElementById("page-title").textContent = "แก้ไขข้อมูลของคุณ";
  document.getElementById("page-sub").textContent = `เข้าสู่ระบบเพื่อแก้ไขข้อมูลของ ${student.firstName} ${student.lastName}`;

  // ถ้าเพิ่ง login มาหมาดๆ (จาก login.html) ในเซสชันนี้ และเป็นคนเดียวกัน ข้ามหน้ากรอกรหัสไปเลย
  const session = readSession();
  if (session && session.id === id) {
    try {
      const ok = await verifyPassword(id, session.password);
      if (ok) {
        verifiedPassword = session.password;
        gate.hidden = true;
        form.hidden = false;
        await fillFormForEdit(student);
        return;
      }
    } catch (e) {
      console.error(e);
    }
    clearSession();
  }

  form.hidden = true;
  gate.hidden = false;

  document.getElementById("gate-submit").addEventListener("click", () => unlockEdit(student));
  ["gate-email", "gate-password"].forEach((elId) => {
    document.getElementById(elId).addEventListener("keydown", (e) => {
      if (e.key === "Enter") unlockEdit(student);
    });
  });
}

async function unlockEdit(student) {
  const emailInput = document.getElementById("gate-email");
  const pwInput = document.getElementById("gate-password");
  const gateSubmit = document.getElementById("gate-submit");
  const email = emailInput.value.trim();
  const password = pwInput.value;

  gateSubmit.disabled = true;
  try {
    const result = await loginStudent(email, password);
    if (result.id !== student.id) {
      document.getElementById("gate-error").hidden = false;
      document.getElementById("gate-error").textContent = "อีเมลนี้ไม่ตรงกับข้อมูลนี้ กรุณาใช้บัญชีของคุณเอง";
      pwInput.value = "";
      return;
    }
    verifiedPassword = password;
    saveSession(student.id, password);
    document.getElementById("edit-gate").hidden = true;
    const form = document.getElementById("register-form");
    form.hidden = false;
    await fillFormForEdit(student);
  } catch (e) {
    document.getElementById("gate-error").hidden = false;
    document.getElementById("gate-error").textContent = e.message || "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
    pwInput.value = "";
    pwInput.focus();
  } finally {
    gateSubmit.disabled = false;
  }
}

async function fillFormForEdit(s) {
  const form = document.getElementById("register-form");
  form.batch.value = s.batch;
  form.batch.dispatchEvent(new Event("change"));
  form.title.value = s.title || "";
  form.firstName.value = s.firstName || "";
  form.lastName.value = s.lastName || "";
  form.nickname.value = s.nickname || "";
  form.university.value = s.university || "";
  form.major.value = s.major || "";
  form.position.value = s.position || "";
  form.educationStatus.value = s.educationStatus || "";
  form.phone.value = s.phone || "";
  form.facebook.value = s.facebook || "";
  form.line.value = s.line || "";
  form.ig.value = s.ig || "";
  form.email.value = s.email || "";

  photoUrl = s.photo || "";
  if (s.photo) {
    document.getElementById("photo-preview").innerHTML = `<img src="${s.photo}" alt="รูปเดิม" />`;
  }

  // ในโหมดแก้ไข ไม่บังคับตั้งรหัสผ่านใหม่ (เว้นว่างไว้ = ใช้รหัสเดิม)
  document.getElementById("password").required = false;
  document.getElementById("password-hint").textContent =
    "เว้นว่างไว้ถ้าไม่ต้องการเปลี่ยนรหัสผ่าน หรือกรอกใหม่ (อย่างน้อย 6 ตัวอักษร) หากต้องการเปลี่ยน";

  document.getElementById("submit-btn").textContent = "บันทึกการแก้ไข";
  document.getElementById("delete-btn").hidden = false;
}

function bindDeleteButton() {
  const btn = document.getElementById("delete-btn");
  btn.addEventListener("click", () => {
    if (!editId) return;

    openConfirmModal({
      title: "ยืนยันการลบข้อมูล",
      message: "ต้องการลบข้อมูลนี้ออกจากทำเนียบรุ่นใช่หรือไม่?",
      confirmLabel: "ลบข้อมูล",
      danger: true,
      onConfirm: async () => {
        const batchVal = document.getElementById("batch").value;
        await deleteStudent(editId, verifiedPassword);
        clearSession();
        window.location.href = `batch.html?batch=${batchVal}`;
        return true;
      },
    });
  });
}

/* ---------------- session helper (จำไว้เฉพาะแท็บนี้ ตอน login มา) ---------------- */

function saveSession(id, password) {
  sessionStorage.setItem("alams9_session", JSON.stringify({ id, password, at: Date.now() }));
}
function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem("alams9_session") || "null");
  } catch (e) {
    return null;
  }
}
function clearSession() {
  sessionStorage.removeItem("alams9_session");
}

/* ---------------- Submit: ลงทะเบียนใหม่ (เริ่ม OTP) หรือ บันทึกการแก้ไข ---------------- */

function bindSubmit() {
  const form = document.getElementById("register-form");
  const msg = document.getElementById("submit-msg");
  const submitBtn = document.getElementById("submit-btn");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.textContent = "";
    msg.className = "submit-msg";

    const data = Object.fromEntries(new FormData(form).entries());

    if (!data.batch || !data.firstName || !data.lastName || !data.university || !data.educationStatus) {
      msg.textContent = "กรุณากรอกข้อมูลที่มีเครื่องหมาย * ให้ครบถ้วน";
      msg.classList.add("error");
      return;
    }
    if (!editId && (!data.email || !data.password || data.password.length < 6)) {
      msg.textContent = "กรุณากรอกอีเมลและตั้งรหัสผ่านอย่างน้อย 6 ตัวอักษร";
      msg.classList.add("error");
      return;
    }
    if (editId && data.password && data.password.length < 6) {
      msg.textContent = "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร หรือเว้นว่างไว้ถ้าไม่เปลี่ยน";
      msg.classList.add("error");
      return;
    }

    const payload = {
      batch: data.batch,
      title: (data.title || "").trim(),
      firstName: data.firstName.trim(),
      lastName: data.lastName.trim(),
      nickname: (data.nickname || "").trim(),
      university: (data.university || "").trim(),
      major: (data.major || "").trim(),
      position: data.position || "",
      educationStatus: data.educationStatus || "",
      phone: (data.phone || "").trim(),
      facebook: (data.facebook || "").trim(),
      line: (data.line || "").trim(),
      ig: (data.ig || "").trim(),
      email: (data.email || "").trim(),
      photo: photoUrl || "",
    };

    submitBtn.disabled = true;
    try {
      if (editId) {
        payload.authPassword = verifiedPassword;
        if (data.password) payload.newPassword = data.password;
        await updateStudent(editId, payload);
        if (data.password) {
          verifiedPassword = data.password;
          saveSession(editId, data.password);
        }
        msg.textContent = "บันทึกการแก้ไขสำเร็จ! กำลังพาไปที่ทำเนียบรุ่น…";
        msg.classList.add("success");
        setTimeout(() => {
          window.location.href = `batch.html?batch=${payload.batch}`;
        }, 900);
      } else {
        // โหมดลงทะเบียนใหม่: เช็คสิทธิ์ + ส่ง OTP ก่อน ยังไม่สร้างสมาชิกจริง
        payload.password = data.password;
        const result = await startRegistration(payload);
        pendingRegId = result.pendingId;
        showOtpGate(result.email);
      }
    } catch (err) {
      msg.textContent = err.message || "เกิดข้อผิดพลาด กรุณาลองใหม่";
      msg.classList.add("error");
      if (payload.position === "president") document.getElementById("position").value = "";
    } finally {
      submitBtn.disabled = false;
    }
  });
}

/* ---------------- OTP gate (หลังกรอกฟอร์มลงทะเบียนใหม่) ---------------- */

function showOtpGate(email) {
  document.getElementById("register-form").hidden = true;
  const otpGate = document.getElementById("otp-gate");
  otpGate.hidden = false;
  document.getElementById("otp-sub").textContent = `เราส่งรหัส OTP 6 หลักไปที่ ${email} แล้ว กรุณากรอกเพื่อยืนยันตัวตน`;
  document.getElementById("otp-input").focus();
}

function bindOtpGate() {
  const otpInput = document.getElementById("otp-input");
  const submitBtn = document.getElementById("otp-submit");
  const resendBtn = document.getElementById("otp-resend");
  const errorEl = document.getElementById("otp-error");
  const successEl = document.getElementById("otp-success");

  const doVerify = async () => {
    const otp = otpInput.value.trim();
    errorEl.hidden = true;
    successEl.hidden = true;
    if (!/^\d{6}$/.test(otp)) {
      errorEl.hidden = false;
      errorEl.textContent = "กรุณากรอกรหัส OTP 6 หลัก";
      return;
    }
    submitBtn.disabled = true;
    try {
      const created = await verifyRegistrationOtp(pendingRegId, otp);
      successEl.hidden = false;
      successEl.textContent = "ยืนยันสำเร็จ! กำลังพาไปที่ทำเนียบรุ่น…";
      setTimeout(() => {
        window.location.href = `batch.html?batch=${created.batch}`;
      }, 700);
    } catch (e) {
      errorEl.hidden = false;
      errorEl.textContent = e.message || "รหัส OTP ไม่ถูกต้อง";
      otpInput.value = "";
      otpInput.focus();
    } finally {
      submitBtn.disabled = false;
    }
  };

  submitBtn.addEventListener("click", doVerify);
  otpInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") doVerify();
  });

  resendBtn.addEventListener("click", async () => {
    errorEl.hidden = true;
    resendBtn.disabled = true;
    try {
      await resendRegistrationOtp(pendingRegId);
      successEl.hidden = false;
      successEl.textContent = "ส่งรหัส OTP ใหม่แล้ว กรุณาตรวจสอบอีเมล";
    } catch (e) {
      errorEl.hidden = false;
      errorEl.textContent = e.message || "ส่ง OTP ใหม่ไม่สำเร็จ";
    } finally {
      resendBtn.disabled = false;
    }
  });
}
