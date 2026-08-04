create table if not exists students (
  id text primary key,
  batch integer not null,
  first_name text not null,
  last_name text not null,
  nickname text default '',
  university text not null,
  major text default '',
  position text default '',        -- '', 'president', 'vice', 'secretary'
  phone text default '',
  facebook text default '',
  line text default '',
  ig text default '',
  email text default '',
  photo text default '',           -- เก็บ "URL" ของรูป (ไฟล์อยู่ใน Supabase Storage) ไม่ใช่ base64
  pin_hash text not null,          -- เก็บ bcrypt hash ของรหัส 6 หลัก ไม่เก็บรหัสจริง
  created_at bigint not null
);

create index if not exists idx_students_batch on students(batch);

-- กันไม่ให้รุ่นเดียวกันมีประธานรุ่นซ้ำสอง (กันไว้อีกชั้นที่ระดับฐานข้อมูล)
create unique index if not exists uq_one_president_per_batch
  on students(batch)
  where position = 'president';
