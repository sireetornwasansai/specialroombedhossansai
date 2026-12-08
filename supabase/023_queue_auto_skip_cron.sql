-- 023: ตั้งเวลาให้ฐานข้อมูลตรวจข้ามคิวอัตโนมัติทุก 5 นาที (ต้องเปิดใช้ pg_cron ใน Supabase)
create extension if not exists pg_cron;
select cron.schedule('queue-auto-skip', '*/5 * * * *', 'select public._auto_skip()');
