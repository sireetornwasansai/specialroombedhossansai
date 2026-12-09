-- 024_i18n_en.sql — ข้อความภาษาอังกฤษสำหรับหน้าผู้ป่วย/ญาติ (เมนู TH/EN)
-- รันใน Supabase SQL Editor ได้ทั้งไฟล์ (รันซ้ำได้ ไม่ทับข้อมูลที่แอดมินแก้เอง)
-- ผลลัพธ์: ชื่อ/รายละเอียดห้องและชื่อโรงพยาบาลเป็นภาษาอังกฤษเมื่อผู้ใช้กด EN
--   ถ้าช่อง *_en ว่าง ระบบจะแสดงข้อความภาษาไทยแทน (ไม่พัง)

begin;

-- 1) คอลัมน์ภาษาอังกฤษของประเภทห้อง
alter table public.room_types
  add column if not exists name_en   text,
  add column if not exists detail_en text;

-- 2) ค่าตั้งต้น (เติมเฉพาะช่องที่ยังว่าง จึงไม่ทับสิ่งที่แอดมินพิมพ์เอง)
update public.room_types set name_en = 'Shared special room' where code = 'shared'  and name_en is null;
update public.room_types set name_en = 'Special room'        where code = 'special' and name_en is null;
update public.room_types set name_en = 'VIP room'            where code = 'vip'     and name_en is null;

-- รายละเอียดห้องพิเศษ: แปลจากข้อความไทยใน 018_wards_rates_reserve.sql (คั่นแต่ละข้อด้วย " · " เหมือนฉบับไทย)
update public.room_types set detail_en =
  'Universal Coverage (gold card) / Social Security: 1,000 baht per day · Civil servants / state enterprise (direct billing): 200 baht per day · Village health volunteers (VHV): no room charge · VHV family members: 50% discount · Foreign nationals: 5,000 baht per day'
where code = 'special' and detail_en is null and detail is not null;

-- 3) ชื่อโรงพยาบาลภาษาอังกฤษ (หน้าอ่านจาก app_settings ซึ่งเปิดให้อ่านสาธารณะอยู่แล้ว)
insert into public.app_settings(key, value) values ('hospital_name_en', 'Sansai Hospital')
on conflict (key) do nothing;

-- 4) สิทธิ์อ่านคอลัมน์ใหม่ (ตารางนี้ให้ select ระดับตารางอยู่แล้ว คำสั่งนี้เพื่อความชัวร์ ไม่เปลี่ยนนโยบาย RLS)
grant select on public.room_types to anon, authenticated;

commit;

-- 5) ให้ API (PostgREST) เห็นคอลัมน์ใหม่ทันที โดยไม่ต้องรีสตาร์ตโปรเจกต์
notify pgrst, 'reload schema';

-- ตรวจผล (ควรได้ 1 แถวสำหรับ special พร้อมชื่อ/รายละเอียดอังกฤษ)
select code, name, name_en, left(detail_en, 60) as detail_en_preview from public.room_types order by sort;
