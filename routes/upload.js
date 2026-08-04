const express = require("express");
const multer = require("multer");
const { createClient } = require("@supabase/supabase-js");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

const BUCKET = "photos";

let supabase = null;
function getSupabase() {
  if (!supabase) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_KEY) {
      throw new Error("ไม่พบ SUPABASE_URL หรือ SUPABASE_SERVICE_KEY ใน environment variables");
    }
    supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
  }
  return supabase;
}

// POST /api/upload  (multipart/form-data, field name: "photo")
router.post("/", upload.single("photo"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: "ไม่พบไฟล์รูปภาพ" });

    const client = getSupabase();
    const filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;

    const { error } = await client.storage.from(BUCKET).upload(filename, req.file.buffer, {
      contentType: req.file.mimetype || "image/jpeg",
      upsert: false,
    });
    if (error) throw error;

    const { data } = client.storage.from(BUCKET).getPublicUrl(filename);
    res.json({ url: data.publicUrl });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "อัปโหลดรูปไม่สำเร็จ: " + e.message });
  }
});

module.exports = router;
