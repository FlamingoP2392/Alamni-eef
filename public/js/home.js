document.addEventListener("DOMContentLoaded", async () => {
  try {
    const stats = await getStats();
    renderMiniBatchGrid(stats);
    renderTotalStat(stats);
  } catch (e) {
    console.error(e);
    const grid = document.getElementById("mini-batch-grid");
    if (grid) grid.innerHTML = `<p class="hint error">โหลดข้อมูลไม่สำเร็จ: ${e.message}</p>`;
  }
});

function renderMiniBatchGrid(stats) {
  const grid = document.getElementById("mini-batch-grid");
  if (!grid) return;
  grid.innerHTML = batchList()
    .map((b) => {
      const info = stats.perBatch[b] || { count: 0 };
      return `
      <a class="mini-batch-card" href="batch.html?batch=${b}">
        <div class="seal"><span class="seal-num">${b}</span><span class="seal-label">รุ่น</span></div>
        <strong>รุ่น ${b}</strong>
        <span>${info.count} คน</span>
      </a>`;
    })
    .join("");
}

function renderTotalStat(stats) {
  const el = document.getElementById("stat-total");
  if (el) el.textContent = stats.total;
}
