-- ============================================================
-- Migration v2: ระบบลงทะเบียน + ยืนยัน OTP ทางอีเมล + login
-- รันไฟล์นี้ต่อจาก schema.sql เดิม (ใน Supabase > SQL Editor)
-- ============================================================

-- 1) รายชื่อนักศึกษาทุนที่ "มีสิทธิ์" ลงทะเบียน (คุณเพิ่มเองด้วยมือ)
--    ระบบจะเช็คชื่อ-นามสกุล + รุ่น ที่กรอกตอนลงทะเบียนกับตารางนี้ก่อนเสมอ
create table if not exists eligible_students (
  id serial primary key,
  first_name text not null,
  last_name text not null,
  batch integer not null,      -- บังคับใส่ เพราะใช้เช็คสิทธิ์คู่กับชื่อ-นามสกุล
  used boolean default false,  -- true = มีคนใช้ชื่อนี้ลงทะเบียนสำเร็จไปแล้ว (กันลงทะเบียนซ้ำ)
  used_by_student_id text
);
create index if not exists idx_eligible_name_batch
  on eligible_students (lower(first_name), lower(last_name), batch);

-- ถ้าคุณเคยรัน migration เวอร์ชันก่อนหน้านี้ไปแล้ว (ตอนที่ batch ยังไม่บังคับกรอก)
-- ให้รันคำสั่งนี้เพิ่มเพื่ออัปเดตให้ตรงกัน (ต้องเติม batch ให้ครบทุกแถวก่อน ไม่งั้นจะ error):
-- alter table eligible_students alter column batch set not null;

-- ตัวอย่างการเพิ่มรายชื่อ (แก้ชื่อ-นามสกุล-รุ่นเป็นของจริงแล้วรันเอง):
-- insert into eligible_students (first_name, last_name, batch) values
--   ('สมชาย', 'ใจดี', 1),
--   ('สมหญิง', 'รักเรียน', 2);

-- 2) ข้อมูลลงทะเบียนที่ "รอยืนยัน OTP" (ยังไม่ใช่สมาชิกจริง)
create table if not exists pending_registrations (
  id text primary key,
  email text not null,
  otp_hash text not null,
  form_data jsonb not null,   -- ข้อมูลฟอร์มทั้งหมด (รวม password ที่ hash แล้ว) รอ insert ตอนยืนยันสำเร็จ
  attempts integer default 0, -- กันคนสุ่ม OTP มั่ว (ล็อกหลังพยายามผิดเกินกำหนด)
  expires_at bigint not null,
  created_at bigint not null
);

-- 3) เพิ่มคอลัมน์ใหม่ในตาราง students เดิม
alter table students add column if not exists education_status text default '';
alter table students add column if not exists password_hash text;

-- ย้ายจากระบบ PIN เดิมมาเป็นรหัสผ่าน (ถ้ามีข้อมูลเก่าอยู่แล้วและยอมรับให้ใช้ pin เดิมเป็นรหัสผ่านชั่วคราวได้):
-- update students set password_hash = pin_hash where password_hash is null;
-- alter table students drop column pin_hash;
-- (ถ้าเป็นฐานข้อมูลทดสอบ ยังไม่มีข้อมูลจริง แนะนำให้ลบตารางเก่าแล้วเริ่มใหม่จะสะอาดกว่า)
