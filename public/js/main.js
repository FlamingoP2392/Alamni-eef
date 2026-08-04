/* ============================================================
   Alams 9 EEF Family — Shared UI behavior (ทุกหน้า)
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  initNav();
  initReveal();
});

function initNav() {
  const nav = document.querySelector(".nav");
  const burger = document.querySelector(".burger");
  const dropTrigger = document.querySelector(".nav-drop-trigger");
  const dropItem = document.querySelector(".nav-item-drop");

  if (burger && nav) {
    burger.addEventListener("click", () => {
      nav.classList.toggle("menu-open");
    });
  }

  if (dropTrigger && dropItem) {
    dropTrigger.addEventListener("click", (e) => {
      // บนมือถือ: กดหัวข้อ "ทำเนียบรุ่น" ครั้งแรกให้กางดรอปดาวน์ก่อน
      // (คลิกที่ลิงก์จริงจะพาไปหน้าทำเนียบรุ่นตามปกติ)
      if (window.innerWidth <= 900) {
        e.preventDefault();
        dropItem.classList.toggle("open");
      }
    });

    // เดสก์ท็อป: hover เปิด/ปิด, และคลิกนอกพื้นที่ให้ปิด
    dropItem.addEventListener("mouseenter", () => {
      if (window.innerWidth > 900) dropItem.classList.add("open");
    });
    dropItem.addEventListener("mouseleave", () => {
      if (window.innerWidth > 900) dropItem.classList.remove("open");
    });
    document.addEventListener("click", (e) => {
      if (!dropItem.contains(e.target)) dropItem.classList.remove("open");
    });
  }
}

function initReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window) || items.length === 0) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  items.forEach((el) => obs.observe(el));
}

/* ============================================================
   Reusable confirm / password modal
   ใช้ตอนลบข้อมูล หรือกรณีอื่นที่ต้องให้ผู้ใช้ยืนยันตัวตนด้วยรหัสผ่าน
   onConfirm(passwordValue) ต้อง return true/false (false = รหัสผิด ให้ modal ค้างไว้)
   ============================================================ */
function openConfirmModal({
  title,
  message,
  showPinInput = false,
  inputPlaceholder = "รหัสผ่านของคุณ",
  confirmLabel = "ยืนยัน",
  danger = false,
  onConfirm,
}) {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal-card">
      <h3>${title}</h3>
      <p>${message}</p>
      ${
        showPinInput
          ? `<div class="field">
               <input type="password" placeholder="${inputPlaceholder}" class="modal-pin-input" autocomplete="off" />
             </div>
             <p class="hint error modal-error" hidden>รหัสไม่ถูกต้อง กรุณาลองใหม่</p>`
          : ""
      }
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost modal-cancel">ยกเลิก</button>
        <button type="button" class="btn ${danger ? "btn-danger" : "btn-primary"} modal-confirm">${confirmLabel}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("show"));

  const pinInput = overlay.querySelector(".modal-pin-input");
  if (pinInput) setTimeout(() => pinInput.focus(), 200);

  const close = () => {
    overlay.classList.remove("show");
    setTimeout(() => overlay.remove(), 200);
  };

  overlay.querySelector(".modal-cancel").addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });

  const attemptConfirm = async () => {
    const pinVal = pinInput ? pinInput.value.trim() : null;
    const confirmBtn = overlay.querySelector(".modal-confirm");
    const errorEl = overlay.querySelector(".modal-error");
    confirmBtn.disabled = true;
    const originalLabel = confirmBtn.textContent;
    confirmBtn.textContent = "กำลังดำเนินการ…";
    try {
      const result = await onConfirm(pinVal); // onConfirm อาจเป็น async function ที่เรียก API
      if (result === false) {
        if (pinInput) {
          errorEl.hidden = false;
          errorEl.textContent = "รหัสไม่ถูกต้อง กรุณาลองใหม่";
          pinInput.value = "";
          pinInput.focus();
        }
      } else {
        close();
      }
    } catch (e) {
      // เช่น เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ หรือ error อื่นจาก API
      if (pinInput && errorEl) {
        errorEl.hidden = false;
        errorEl.textContent = e.message || "เกิดข้อผิดพลาด กรุณาลองใหม่";
      } else {
        alert(e.message || "เกิดข้อผิดพลาด กรุณาลองใหม่");
      }
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = originalLabel;
    }
  };

  overlay.querySelector(".modal-confirm").addEventListener("click", attemptConfirm);
  if (pinInput) {
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") attemptConfirm();
    });
  }
}
