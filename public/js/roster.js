document.addEventListener("DOMContentLoaded", renderBatchGrid);

async function renderBatchGrid() {
  const grid = document.getElementById("batch-grid");
  if (!grid) return;

  try {
    const stats = await getStats();
    grid.innerHTML = batchList()
      .map((b, i) => {
        const info = stats.perBatch[b] || { count: 0, presidentName: null };
        return `
        <a href="batch.html?batch=${b}" class="batch-card reveal" style="transition-delay:${i * 0.05}s">
          <div class="seal"><span class="seal-num">${b}</span></div>
          <h3>นักศึกษาทุนรุ่น ${b}</h3>
          <span class="count">จำนวน ${info.count} คน</span>
          <span class="president-note">${
            info.presidentName ? "ประธานรุ่น: " + escapeHtml(info.presidentName) : "ยังไม่มีประธานรุ่น"
          }</span>
          <span class="go">ดูทำเนียบรุ่น →</span>
        </a>`;
      })
      .join("");

    // trigger reveal check again since cards were injected after initReveal ran
    document.querySelectorAll(".batch-card.reveal").forEach((el) => {
      requestAnimationFrame(() => el.classList.add("in"));
    });
  } catch (e) {
    console.error(e);
    grid.innerHTML = `<p class="hint error">โหลดข้อมูลไม่สำเร็จ: ${e.message}</p>`;
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
