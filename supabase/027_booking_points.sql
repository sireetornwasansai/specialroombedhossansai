-- 027_booking_points.sql — บทบาท “จุดจอง” (booker) + ผู้จัดการเตียง (F6 = role staff เดิม)
-- รันทั้งไฟล์ใน Supabase SQL Editor ได้ (รันซ้ำได้) · ต้องรันก่อนอัปเดตหน้าเว็บ
--
-- แนวคิด
--   จุดจอง (booker)        จองได้อย่างเดียว · ดูสถานะ/เตียงว่างได้ · จัดห้อง/อนุมัติไม่ได้
--                          แก้ไข/ลบ “เฉพาะรายการที่ตนเองจอง” (ลบต้องใส่รหัสผ่านของบัญชีตนเอง)
--                          เห็นรายการจองเฉพาะที่ตนเองจอง (ไม่เห็นรายชื่อผู้ป่วยของจุดอื่น)
--   ผู้จัดการเตียง (F6)    = role staff เดิม จัดการได้ทุกรายการ เลือกหอ/เตียงได้เอง (ไม่เปลี่ยนสิทธิ์เดิม)
--   แอดมิน/ผู้บริหาร       เหมือนเดิม

begin;

-- 1) บทบาทใหม่ ------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('admin','director','staff','booker'));

-- 2) ข้อมูลการจอง: การวินิจฉัยโรค + ไม่บังคับเบอร์โทร (จองผ่านจุดจองไม่ต้องใช้เบอร์) ---------
alter table public.bookings add column if not exists diagnosis text;
alter table public.bookings drop constraint if exists bookings_diagnosis_len;
alter table public.bookings add constraint bookings_diagnosis_len check (diagnosis is null or length(diagnosis) <= 300);
alter table public.bookings alter column phone drop not null;
alter table public.bookings drop constraint if exists bookings_phone_check;
alter table public.bookings add constraint bookings_phone_check check (phone is null or phone ~ '^[0-9]{10}$');

-- 3) จุดจองเห็นเฉพาะรายการจองของตนเอง (บทบาทอื่นเห็นทั้งหมดเหมือนเดิม) -----------------
drop policy if exists "staff read bookings" on public.bookings;
create policy "staff read bookings" on public.bookings for select to authenticated
  using ( app_role() in ('admin','director','staff') or (app_role() = 'booker' and created_by = auth.uid()) );

-- 4) จองใหม่ (admin / staff / booker) — ไม่รับประเภทห้อง/เบอร์โทร/ประมาณการพัก -------------
create or replace function public.staff_create_booking_v4(
  p_title text, p_fname text, p_lname text, p_insurance text, p_point text, p_date date,
  p_diagnosis text default null, p_reason text default null, p_approve boolean default false,
  p_hn text default null, p_ptype text default null, p_doctor text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(app_role(), ''); uid uuid := auth.uid(); c text; typ text; nm text; me text;
  h  text := nullif(trim(coalesce(p_hn, '')), '');
  pt text := left(nullif(trim(coalesce(p_point, '')), ''), 80);
  dx text := left(nullif(trim(coalesce(p_diagnosis, '')), ''), 300);
  ty text := left(nullif(trim(coalesce(p_ptype, '')), ''), 60);
  dr text := left(nullif(trim(coalesce(p_doctor, '')), ''), 120);
begin
  if r not in ('admin', 'staff', 'booker') then raise exception 'forbidden'; end if;
  if p_date is null or p_date < current_date or p_date > current_date + 365 then raise exception 'bad date'; end if;
  if length(trim(coalesce(p_fname, ''))) < 1 or length(trim(coalesce(p_lname, ''))) < 1 then raise exception 'bad name'; end if;
  if h is not null and h !~ '^[0-9A-Za-z/-]{1,20}$' then raise exception 'bad hn'; end if;
  if pt is null then raise exception 'bad point'; end if;
  select code into typ from room_types where active and code <> 'doctor' order by sort, code limit 1;
  typ := coalesce(typ, 'special');
  nm  := left(trim(coalesce(p_title, '') || ' ' || p_fname || ' ' || p_lname), 120);
  select coalesce(name, username) into me from profiles where id = uid;
  insert into bookings(patient, phone, room_type, expected_date, reason, title, insurance, ward, booker_name, booker_smc, los_days,
                       source, created_by, consent_version, consent_at, hn, patient_type, doctor, diagnosis)
  values (nm, null, typ, p_date, coalesce(nullif(left(p_reason, 200), ''), 'จองผ่านเจ้าหน้าที่'), nullif(p_title, ''), p_insurance, pt,
          case when r = 'booker' then left(coalesce(me, nm), 120) else nm end, false, null,
          case when r = 'booker' then 'point' else 'staff' end, uid, 'staff-verbal-1', now(), h, ty, dr, dx)
  returning code into c;
  perform log_event(case when r = 'booker' then 'จุดจอง:สร้างการจอง' else 'staff:create_booking' end, pt, 'booking', c);
  if p_approve and r in ('admin', 'staff') then perform _do('approve', c); end if;
  return c;
end $$;
revoke execute on function public.staff_create_booking_v4(text,text,text,text,text,date,text,text,boolean,text,text,text) from public, anon;
grant  execute on function public.staff_create_booking_v4(text,text,text,text,text,date,text,text,boolean,text,text,text) to authenticated;

-- 5) แก้ไขการจอง: admin/staff แก้ได้ทุกรายการ · booker แก้ได้เฉพาะของตนเอง ก่อนเข้าพัก -------
create or replace function public.booking_update_v4(
  p_code text, p_patient text, p_insurance text, p_point text, p_date date, p_diagnosis text, p_reason text,
  p_hn text default null, p_ptype text default null, p_doctor text default null,
  p_phone text default null, p_los integer default null, p_booker text default null) returns text
language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(app_role(), ''); b bookings;
  h  text := nullif(trim(coalesce(p_hn, '')), '');
  ph text := nullif(trim(coalesce(p_phone, '')), '');
begin
  if r not in ('admin', 'staff', 'booker') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_patient, ''))) < 1 then raise exception 'bad name'; end if;
  if h is not null and h !~ '^[0-9A-Za-z/-]{1,20}$' then raise exception 'bad hn'; end if;
  if r <> 'booker' and ph is not null and ph !~ '^[0-9]{10}$' then raise exception 'check constraint phone'; end if;
  select * into b from bookings where code = p_code for update;
  if not found then return 'stale'; end if;
  if r = 'booker' and b.created_by is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if r = 'booker' then
    if b.status::text not in ('pending', 'approved', 'assigned') then return 'stale'; end if;
  elsif b.status::text not in ('pending', 'approved', 'assigned', 'admitted') then
    return 'stale';
  end if;
  if p_date is distinct from b.expected_date and (p_date is null or p_date < current_date or p_date > current_date + 365) then raise exception 'bad date'; end if;
  if nullif(trim(coalesce(p_point, '')), '') is null then raise exception 'bad point'; end if;
  update bookings set
    patient      = left(trim(p_patient), 120),
    insurance    = left(p_insurance, 80),
    ward         = left(trim(p_point), 80),
    expected_date = p_date,
    diagnosis    = left(nullif(trim(coalesce(p_diagnosis, '')), ''), 300),
    reason       = left(p_reason, 200),
    hn           = h,
    patient_type = left(nullif(trim(coalesce(p_ptype, '')), ''), 60),
    doctor       = left(nullif(trim(coalesce(p_doctor, '')), ''), 120),
    phone        = case when r = 'booker' then phone else ph end,
    los_days     = case when r = 'booker' then los_days else p_los end,
    booker_name  = case when r = 'booker' then booker_name else left(p_booker, 120) end
  where code = p_code;
  perform log_event(case when r = 'booker' then 'จุดจอง:แก้ไขการจอง' else 'staff:update_booking' end, left(trim(p_point), 80), 'booking', p_code);
  return 'ok';
end $$;
revoke execute on function public.booking_update_v4(text,text,text,text,date,text,text,text,text,text,text,integer,text) from public, anon;
grant  execute on function public.booking_update_v4(text,text,text,text,date,text,text,text,text,text,text,integer,text) to authenticated;

-- 6) ลบการจอง: ต้องใส่รหัสผ่านของบัญชีที่ล็อกอินอยู่ · ลบได้เฉพาะก่อนเข้าพัก ------------------
--    booker ลบได้เฉพาะของตนเอง · admin/staff ลบได้ทุกรายการ · ใส่รหัสผิดเกิน 5 ครั้ง/10 นาที ถูกล็อกชั่วคราว
create or replace function public.booking_delete_v4(p_code text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare r text := coalesce(app_role(), ''); uid uuid := auth.uid(); b bookings; h text; fails int;
begin
  if uid is null or r not in ('admin', 'staff', 'booker') then raise exception 'forbidden'; end if;
  select * into b from bookings where code = p_code for update;
  if not found then return 'stale'; end if;
  if r = 'booker' and b.created_by is distinct from uid then raise exception 'forbidden'; end if;
  select count(*) into fails from audit_log where actor_id = uid and action = 'ลบการจอง:รหัสผ่านไม่ถูกต้อง' and at > now() - interval '10 minutes';
  if fails >= 5 then raise exception 'too many attempts'; end if;
  select encrypted_password into h from auth.users where id = uid;
  if h is null or h = '' or coalesce(p_password, '') = '' or h <> crypt(p_password, h) then
    perform log_event('ลบการจอง:รหัสผ่านไม่ถูกต้อง', p_code, 'booking', p_code);
    return 'bad_password';
  end if;
  if b.status::text not in ('pending', 'approved', 'assigned') then return 'stale'; end if;
  if b.status::text = 'assigned' then perform _release_room(b); end if;
  update bookings set chain_prev = null where chain_prev = p_code;
  delete from bookings where code = p_code;
  perform log_event('ลบการจอง', left(coalesce(b.patient, '') || ' · HN ' || coalesce(b.hn, '-') || ' · นัด ' || b.expected_date::text || ' · ' || b.status::text, 480), 'booking', p_code);
  return 'ok';
end $$;
revoke execute on function public.booking_delete_v4(text, text) from public, anon;
grant  execute on function public.booking_delete_v4(text, text) to authenticated;

-- 7) เคสผ่าตัดล่วงหน้า: จุดจองบันทึกข้อมูลผ่าตัดของรายการที่ตนเองจองได้ ---------------------
create or replace function public.staff_set_elective(p_code text, p_surgery text, p_mode text, p_surgery_at timestamptz, p_age integer, p_phone2 text, p_fee boolean, p_override boolean default false)
returns text language plpgsql security definer set search_path to 'public' as $$
declare b bookings; me text; days int;
begin
  if coalesce(app_role(), '') not in ('admin', 'staff', 'booker') then raise exception 'forbidden'; end if;
  select * into b from bookings where code = p_code for update;
  if not found then raise exception 'not found'; end if;
  if app_role() = 'booker' and b.created_by is distinct from auth.uid() then raise exception 'forbidden'; end if;
  if b.status in ('cancelled', 'discharged') then return 'stale'; end if;
  if nullif(trim(coalesce(p_surgery, '')), '') is null then raise exception 'surgery required'; end if;
  if p_mode is null or p_mode not in ('preop', 'postop', 'both') then raise exception 'bad stay mode'; end if;
  days := b.expected_date - (now() at time zone 'Asia/Bangkok')::date;
  if b.confirm_status is null and (days < 3 or days > 7) and not coalesce(p_override, false) then raise exception 'elective window'; end if;
  select coalesce(name, username) into me from profiles where id = auth.uid();
  update bookings set surgery_name = left(trim(p_surgery), 160), stay_mode = p_mode, surgery_at = p_surgery_at,
    patient_age = case when p_age between 0 and 130 then p_age else null end,
    phone2 = nullif(left(trim(coalesce(p_phone2, '')), 20), ''),
    fee_informed_at = case when p_fee then coalesce(fee_informed_at, now()) else null end,
    fee_informed_by = case when p_fee then coalesce(fee_informed_by, me) else null end,
    elective_override = elective_override or (confirm_status is null and (days < 3 or days > 7)),
    confirm_status = coalesce(confirm_status, 'pending')
  where code = p_code;
  perform log_event('บันทึกข้อมูลเคสผ่าตัด', left(trim(p_surgery), 100), 'booking', p_code);
  return 'ok'; end $$;

-- 8) แอดมินกำหนดบทบาท “จุดจอง” ให้ผู้ใช้ได้ (หน้า ผู้ใช้งาน / อนุมัติผู้สมัคร) ---------------
create or replace function public.admin_update_profile_full(p_id uuid, p_name text, p_role text, p_active boolean, p_title text default null, p_position text default null, p_dept text default null, p_usage text default null, p_email text default null, p_photo text default null, p_clear_photo boolean default false)
returns text language plpgsql security definer set search_path to 'public' as $$
declare nm text := trim(coalesce(p_name, '')); em text := lower(trim(coalesce(p_email, '')));
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if p_role not in ('admin', 'director', 'staff', 'booker') then raise exception 'bad role'; end if;
  if p_id = auth.uid() and (p_role <> 'admin' or coalesce(p_active, true) = false) then raise exception 'cannot demote self'; end if;
  if length(nm) < 2 or length(nm) > 120 then raise exception 'bad name'; end if;
  if length(trim(coalesce(p_title, ''))) > 30 or length(trim(coalesce(p_position, ''))) > 160 or length(trim(coalesce(p_dept, ''))) > 160 then raise exception 'bad position'; end if;
  if length(trim(coalesce(p_usage, ''))) > 600 then raise exception 'bad usage'; end if;
  if em <> '' and (em !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or length(em) > 254) then raise exception 'bad email'; end if;
  if p_photo is not null and p_photo not like p_id::text || '/%' then raise exception 'bad photo'; end if;
  update profiles set
    name = nm, role = p_role, active = coalesce(p_active, true),
    title = nullif(left(trim(coalesce(p_title, '')), 30), ''),
    position = nullif(left(trim(coalesce(p_position, '')), 160), ''),
    department = nullif(left(trim(coalesce(p_dept, '')), 160), ''),
    usage_note = case when p_usage is null then usage_note else nullif(left(trim(p_usage), 600), '') end,
    contact_email = case when p_email is null then contact_email else nullif(em, '') end,
    photo_path = case when p_clear_photo then null else coalesce(p_photo, photo_path) end
  where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform log_event('แก้ไขข้อมูลผู้ใช้', p_role || ' active=' || coalesce(p_active, true) || case when p_photo is not null then ' · เปลี่ยนรูป' else '' end, 'profile', p_id::text);
  return 'ok';
end $$;

create or replace function public.admin_review_signup(p_id bigint, p_approve boolean, p_role text default 'staff', p_note text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare r signup_requests; role_ text := coalesce(nullif(p_role, ''), 'staff');
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  select * into r from signup_requests where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if r.status = 'approved' then return 'stale'; end if;
  if p_approve then
    if role_ not in ('admin', 'staff', 'director', 'booker') then raise exception 'bad role'; end if;
    insert into profiles(id, role, name, username, active, title, position, department, usage_note, photo_path, contact_email)
    values (r.user_id, role_, trim(coalesce(r.title, '') || r.first_name || ' ' || r.last_name), r.username, true, r.title, r.position, r.department, r.usage_note, r.photo_path, r.contact_email)
    on conflict (id) do update set role = excluded.role, name = excluded.name, username = excluded.username, active = true, title = excluded.title,
      position = excluded.position, department = excluded.department, usage_note = excluded.usage_note, photo_path = excluded.photo_path, contact_email = coalesce(excluded.contact_email, profiles.contact_email);
    update signup_requests set status = 'approved', review_note = left(p_note, 300), reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
    perform log_event('อนุมัติผู้สมัครใช้งาน', r.username || ' → ' || role_, 'user', r.user_id::text);
  else
    update signup_requests set status = 'rejected', review_note = left(p_note, 300), reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
    perform log_event('ปฏิเสธผู้สมัครใช้งาน', r.username, 'user', r.user_id::text);
  end if;
  return 'ok'; end $$;

commit;

notify pgrst, 'reload schema';
