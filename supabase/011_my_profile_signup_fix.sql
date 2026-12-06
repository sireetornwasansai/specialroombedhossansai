-- 011: (1) แก้สมัครใช้งานไม่ได้ (POST create_signup_account → 400)
--      สาเหตุ: trigger เก่า on_auth_user_created เขียนคอลัมน์ profiles.full_name ซึ่งไม่มีแล้ว → insert auth.users ล้มทุกครั้ง
--      โปรไฟล์ต้องถูกสร้างตอนแอดมินอนุมัติ (admin_review_signup) เท่านั้น จึงลบ trigger นี้ทิ้ง
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

-- (2) ให้ทุกบทบาท (admin / director / staff) แก้ข้อมูลและรูปของตัวเองได้
--     แก้ได้เฉพาะ ชื่อที่แสดง คำนำหน้า ตำแหน่ง แผนก และรูป — ชื่อผู้ใช้/บทบาท/สถานะ ต้องให้แอดมินเป็นผู้แก้
--     รูปเก็บใน bucket private "signup-photos" ที่โฟลเดอร์ <uid>/ (policy เดิมอนุญาตเจ้าของโฟลเดอร์อยู่แล้ว)
create or replace function public.update_my_profile(p_name text, p_title text, p_position text, p_dept text, p_photo text default null, p_clear_photo boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); nm text := trim(coalesce(p_name,''));
begin
  if u is null then raise exception 'login required'; end if;
  if not exists (select 1 from profiles where id = u and active is not false) then raise exception 'forbidden'; end if;
  if length(nm) < 2 or length(nm) > 120 then raise exception 'bad name'; end if;
  if length(trim(coalesce(p_position,''))) > 160 or length(trim(coalesce(p_dept,''))) > 160 or length(trim(coalesce(p_title,''))) > 30 then raise exception 'bad position'; end if;
  if p_photo is not null and p_photo not like u::text || '/%' then raise exception 'bad photo'; end if;
  update profiles set name = nm, title = nullif(left(trim(coalesce(p_title,'')),30),''), position = nullif(left(trim(coalesce(p_position,'')),160),''),
    department = nullif(left(trim(coalesce(p_dept,'')),160),''),
    photo_path = case when p_clear_photo then null else coalesce(p_photo, photo_path) end
  where id = u;
  perform log_event('แก้ไขโปรไฟล์ของตนเอง', case when p_photo is not null then 'เปลี่ยนรูป' else '' end, 'profile', u::text);
  return 'ok';
end $$;
revoke all on function public.update_my_profile(text,text,text,text,text,boolean) from public, anon;
grant execute on function public.update_my_profile(text,text,text,text,text,boolean) to authenticated;
