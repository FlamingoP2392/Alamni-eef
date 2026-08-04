const pool = require("../db");

const TOTAL_BATCHES = 8;

// GET /api/stats -> { total, perBatch: { "1": {count, presidentName}, ... } }
module.exports = async function statsHandler(req, res) {
  try {
    const { rows } = await pool.query(`
      select batch, count(*)::int as count,
        max(case when position='president' then first_name || ' ' || last_name end) as president_name
      from students
      group by batch
    `);

    const perBatch = {};
    for (let b = 1; b <= TOTAL_BATCHES; b++) {
      perBatch[b] = { count: 0, presidentName: null };
    }
    let total = 0;
    rows.forEach((r) => {
      perBatch[r.batch] = { count: r.count, presidentName: r.president_name || null };
      total += r.count;
    });

    res.json({ total, perBatch });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "อ่านสถิติไม่สำเร็จ" });
  }
};
