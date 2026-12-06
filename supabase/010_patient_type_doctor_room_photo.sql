-- 010: ประเภทผู้ป่วย + แพทย์เจ้าของไข้ (ไม่บังคับ) · รูปประจำห้อง/เตียง
-- รันซ้ำได้ (idempotent) — รันหลัง 009 ใน Supabase SQL Editor
-- หมายเหตุ: ฟังก์ชันใหม่ห่อฟังก์ชันเดิม (v4/v2) จึงไม่กระทบตรรกะการจองที่ใช้อยู่

alter table bookings add column if not exists patient_type text;
alter table bookings add column if not exists doctor text;
alter table rooms add column if not exists image_url text;

-- ผู้ป่วยจองออนไลน์ (v5 = v4 + ประเภทผู้ป่วย + แพทย์เจ้าของไข้)
create or replace function public.create_booking_v5(p_title text, p_fname text, p_lname text, p_insurance text, p_ward text, p_date date, p_type text, p_bname text, p_smc boolean, p_phone text, p_consent text, p_hn text default null, p_ptype text default null, p_doctor text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare c text; t text := left(nullif(trim(coalesce(p_ptype,'')),''),60); d text := left(nullif(trim(coalesce(p_doctor,'')),''),120);
begin
  c := create_booking_v4(p_title,p_fname,p_lname,p_insurance,p_ward,p_date,p_type,p_bname,p_smc,p_phone,p_consent,p_hn);
  if t is not null or d is not null then update bookings set patient_type=t, doctor=d where code=c; end if;
  return c; end $$;
grant execute on function public.create_booking_v5(text,text,text,text,text,date,text,text,boolean,text,text,text,text,text) to anon, authenticated;

-- เจ้าหน้าที่จองให้ (v3 = v2 + ประเภทผู้ป่วย + แพทย์เจ้าของไข้)
create or replace function public.staff_create_booking_v3(p_title text, p_fname text, p_lname text, p_insurance text, p_ward text, p_date date, p_type text, p_bname text, p_phone text, p_los integer default null, p_reason text default null, p_approve boolean default false, p_hn text default null, p_ptype text default null, p_doctor text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare c text; t text := left(nullif(trim(coalesce(p_ptype,'')),''),60); d text := left(nullif(trim(coalesce(p_doctor,'')),''),120);
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  c := staff_create_booking_v2(p_title,p_fname,p_lname,p_insurance,p_ward,p_date,p_type,p_bname,p_phone,p_los,p_reason,p_approve,p_hn);
  if t is not null or d is not null then update bookings set patient_type=t, doctor=d where code=c; end if;
  return c; end $$;
grant execute on function public.staff_create_booking_v3(text,text,text,text,text,date,text,text,text,integer,text,boolean,text,text,text) to authenticated;

-- แก้ไขรายการจอง (v3 = v2 + ประเภทผู้ป่วย + แพทย์เจ้าของไข้)
create or replace function public.staff_update_booking_v3(p_code text, p_patient text, p_phone text, p_insurance text, p_ward text, p_date date, p_los integer, p_reason text, p_booker text, p_hn text default null, p_ptype text default null, p_doctor text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare r text;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  r := staff_update_booking_v2(p_code,p_patient,p_phone,p_insurance,p_ward,p_date,p_los,p_reason,p_booker,p_hn);
  if r = 'ok' then update bookings set patient_type=left(nullif(trim(coalesce(p_ptype,'')),''),60), doctor=left(nullif(trim(coalesce(p_doctor,'')),''),120) where code=p_code; end if;
  return r; end $$;
grant execute on function public.staff_update_booking_v3(text,text,text,text,text,date,integer,text,text,text,text,text) to authenticated;

-- รูปประจำห้อง/เตียง: เจ้าหน้าที่และแอดมินอัปโหลดได้ (เก็บในบักเก็ต room-images โฟลเดอร์ beds/)
create or replace function public.staff_set_room_image(p_room text, p_url text) returns text
language plpgsql security definer set search_path to 'public' as $$
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_url is not null and p_url !~ '^https://' then raise exception 'bad url'; end if;
  update rooms set image_url = nullif(p_url,'') where id = p_room;
  if not found then raise exception 'not found'; end if;
  perform log_event('อัปเดตรูปห้อง', coalesce(p_url,'(ลบรูป)'), 'room', p_room);
  return 'ok'; end $$;
grant execute on function public.staff_set_room_image(text,text) to authenticated;

drop policy if exists "staff upload bed images" on storage.objects;
create policy "staff upload bed images" on storage.objects for insert to authenticated
  with check (bucket_id='room-images' and name like 'beds/%' and app_role() in ('admin','staff'));
drop policy if exists "staff update bed images" on storage.objects;
create policy "staff update bed images" on storage.objects for update to authenticated
  using (bucket_id='room-images' and name like 'beds/%' and app_role() in ('admin','staff'));
