-- 016: แอดมินแก้ไขข้อมูลผู้ใช้ได้ครบเหมือนตอนสมัคร (คำนำหน้า ชื่อ-สกุล ตำแหน่ง แผนก รายละเอียดการใช้งาน อีเมล รูป) + บทบาท/สถานะ
-- ชื่อผู้ใช้ (username) ไม่ให้แก้ เพราะผูกกับอีเมลล็อกอิน · เฉพาะแอดมิน · ตรวจสิทธิ์ที่ฝั่งฐานข้อมูล · รันซ้ำได้
create or replace function public.admin_update_profile_full(
  p_id uuid, p_name text, p_role text, p_active boolean,
  p_title text default null, p_position text default null, p_dept text default null, p_usage text default null,
  p_email text default null, p_photo text default null, p_clear_photo boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare nm text := trim(coalesce(p_name,'')); em text := lower(trim(coalesce(p_email,'')));
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if p_role not in ('admin','director','staff') then raise exception 'bad role'; end if;
  if p_id = auth.uid() and (p_role <> 'admin' or coalesce(p_active, true) = false) then raise exception 'cannot demote self'; end if;
  if length(nm) < 2 or length(nm) > 120 then raise exception 'bad name'; end if;
  if length(trim(coalesce(p_title,''))) > 30 or length(trim(coalesce(p_position,''))) > 160 or length(trim(coalesce(p_dept,''))) > 160 then raise exception 'bad position'; end if;
  if length(trim(coalesce(p_usage,''))) > 600 then raise exception 'bad usage'; end if;
  if em <> '' and (em !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or length(em) > 254) then raise exception 'bad email'; end if;
  if p_photo is not null and p_photo not like p_id::text || '/%' then raise exception 'bad photo'; end if;
  update profiles set
    name = nm, role = p_role, active = coalesce(p_active, true),
    title = nullif(left(trim(coalesce(p_title,'')),30),''),
    position = nullif(left(trim(coalesce(p_position,'')),160),''),
    department = nullif(left(trim(coalesce(p_dept,'')),160),''),
    usage_note = case when p_usage is null then usage_note else nullif(left(trim(p_usage),600),'') end,
    contact_email = case when p_email is null then contact_email else nullif(em,'') end,
    photo_path = case when p_clear_photo then null else coalesce(p_photo, photo_path) end
  where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform log_event('แก้ไขข้อมูลผู้ใช้', p_role || ' active=' || coalesce(p_active,true) || case when p_photo is not null then ' · เปลี่ยนรูป' else '' end, 'profile', p_id::text);
  return 'ok';
end $$;
revoke all on function public.admin_update_profile_full(uuid,text,text,boolean,text,text,text,text,text,text,boolean) from public, anon;
grant execute on function public.admin_update_profile_full(uuid,text,text,boolean,text,text,text,text,text,text,boolean) to authenticated;
