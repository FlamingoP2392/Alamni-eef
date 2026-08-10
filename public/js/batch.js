document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  let batch = parseInt(params.get("batch"), 10);
  if (!batch || batch < 1 || batch > TOTAL_BATCHES) batch = 1;

  await renderHeader(batch);
  await renderMembers(batch);
});

async function renderHeader(batch) {
  document.getElementById("hero-batch-num").textContent = batch;
  document.getElementById("batch-title").textContent = `นักศึกษาทุนรุ่น ${batch}`;

  const countText = document.getElementById("batch-count-text");
  try {
    const count = await getBatchCount(batch);
    countText.textContent =
      count > 0 ? `มีสมาชิกลงทะเบียนแล้วทั้งหมด ${count} คน` : "ยังไม่มีสมาชิกลงทะเบียนในรุ่นนี้";
  } catch (e) {
    countText.textContent = "โหลดข้อมูลไม่สำเร็จ";
  }

  // update dropdown active state / nav-links
  document.querySelectorAll(".dropdown a").forEach((a) => {
    if (a.getAttribute("href") === `batch.html?batch=${batch}`) a.classList.add("active");
  });
}

async function renderMembers(batch) {
  const presidentSlot = document.getElementById("president-slot");
  const grid = document.getElementById("members-grid");
  const empty = document.getElementById("empty-state");

  let members;
  try {
    members = await getStudentsByBatch(batch);
  } catch (e) {
    grid.innerHTML = `<p class="hint error">โหลดข้อมูลไม่สำเร็จ: ${e.message}</p>`;
    return;
  }

  if (members.length === 0) {
    presidentSlot.innerHTML = "";
    grid.innerHTML = "";
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  const president = members.find((m) => m.position === "president");
  const rest = members.filter((m) => m.position !== "president");

  presidentSlot.innerHTML = president ? memberCardHTML(president, true) : "";
  grid.innerHTML = rest.map((m) => memberCardHTML(m, false)).join("");

  bindCardActions(batch);
}

function memberCardHTML(m, isPresident) {
  const posLabel = POSITION_LABEL[m.position || ""];
  const avatar = m.photo
    ? `<img class="avatar" src="${m.photo}" alt="${escapeAttr(m.firstName)}" />`
    : `<div class="avatar">${initials(m.firstName, m.lastName)}</div>`;

  const rows = [
    ["📞", escapeHtml(m.phone || "-")],
    ["📘", escapeHtml(m.facebook || "-")],
    ["💬", escapeHtml(m.line || "-")],
    ["📷", escapeHtml(m.ig || "-")],
    ["✉", escapeHtml(m.email || "-")],
  ];

  return `
  <div class="member-card ${isPresident ? "president" : ""}">
    <div class="badge-stack">
      ${
        m.educationStatus
          ? `<span class="edu-badge">${escapeHtml(EDU_STATUS_LABEL[m.educationStatus] || "")}</span>`
          : ""
      }
      ${
        (m.position === "vice" || m.position === "secretary" || isPresident)
          ? `<span class="position-badge">${isPresident ? "👑 " : ""}${posLabel}</span>`
          : ""
      }
    </div>
    ${avatar}
    <div class="member-name">${m.title ? escapeHtml(m.title) + " " : ""}${escapeHtml(m.firstName)} ${escapeHtml(m.lastName)}</div>
    <div class="member-nick">"${escapeHtml(m.nickname || "-")}"</div>
    <div class="member-edu">${escapeHtml(m.university || "ไม่ระบุมหาวิทยาลัย")}${m.major ? " · " + escapeHtml(m.major) : ""}</div>
    <div class="contact-list">
      ${rows
        .map(([ico, val]) => `<div class="contact-row"><span class="ico">${ico}</span><span>${val}</span></div>`)
        .join("")}
    </div>
    <div class="card-actions">
      <a class="card-action edit" href="register.html?edit=${m.id}">✎ แก้ไข</a>
      <button type="button" class="card-action delete" data-id="${m.id}" data-name="${escapeAttr(m.firstName + " " + m.lastName)}">🗑 ลบ</button>
    </div>
  </div>`;
}

function bindCardActions(batch) {
  document.querySelectorAll(".card-action.delete").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      const name = btn.dataset.name;
      openConfirmModal({
        title: "ยืนยันการลบข้อมูล",
        message: `กรอกรหัสผ่านของ "${name}" เพื่อยืนยันการลบออกจากทำเนียบรุ่น`,
        showPinInput: true,
        inputPlaceholder: "รหัสผ่านของคุณ",
        confirmLabel: "ลบข้อมูล",
        danger: true,
        onConfirm: async (password) => {
          const ok = await verifyPassword(id, password);
          if (!ok) return false;
          await deleteStudent(id, password);
          await renderHeader(batch);
          await renderMembers(batch);
          return true;
        },
      });
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
