-- 005: PDPA consent log · ติดตามด้วยเบอร์โทร · จองโดยเจ้าหน้าที่ · แก้ไขรายการจอง · ข้อมูลสำหรับปฏิทิน
-- รันหลัง 004_admin_rooms.sql

-- ===== 1) คอลัมน์เพิ่มใน bookings =====
alter table bookings add column if not exists los_days int check (los_days is null or los_days between 1 and 90);
alter table bookings add column if not exists source text not null default 'online';
alter table bookings add column if not exists created_by uuid;
alter table bookings add column if not exists consent_version text;
alter table bookings add column if not exists consent_at timestamptz;

-- ===== 2) บันทึกการให้ความยินยอม (คุกกี้ / ข้อมูลส่วนบุคคล) =====
create table if not exists consent_log(
  id bigserial primary key, at timestamptz not null default now(),
  kind text not null check (kind in ('cookie','privacy')), version text not null, choices jsonb not null default '{}'::jsonb, ref text);
alter table consent_log enable row level security;
drop policy if exists "admin read consent" on consent_log;
create policy "admin read consent" on consent_log for select to authenticated using (app_role() = 'admin');
grant select on consent_log to authenticated;
create or replace function log_consent(p_kind text, p_version text, p_choices jsonb, p_ref text default null) returns void
language plpgsql security definer set search_path=public as $$
begin
  if p_kind not in ('cookie','privacy') then raise exception 'bad kind'; end if;
  insert into consent_log(kind,version,choices,ref) values (p_kind,left(p_version,20),coalesce(p_choices,'{}'::jsonb),left(p_ref,40));
end $$;
grant execute on function log_consent(text,text,jsonb,text) to anon, authenticated;

-- ===== 3) จองออนไลน์ (v3) — บันทึกเวอร์ชันความยินยอมพร้อมการจอง =====
create or replace function create_booking_v3(p_title text,p_fname text,p_lname text,p_insurance text,p_ward text,p_date date,
  p_type text,p_bname text,p_smc boolean,p_phone text,p_consent text) returns text language plpgsql security definer set search_path=public as $$
declare c text;
begin
  if coalesce(p_consent,'') = '' then raise exception 'consent required'; end if;
  c := create_booking_v2(p_title,p_fname,p_lname,p_insurance,p_ward,p_date,p_type,p_bname,p_smc,p_phone);
  update bookings set consent_version=left(p_consent,20), consent_at=now() where code=c;
  return c; end $$;
grant execute on function create_booking_v3 to anon, authenticated;

-- ===== 4) ติดตามสถานะด้วยเบอร์โทรอย่างเดียว (ไม่คืนชื่อ/รหัส เพื่อลดข้อมูลส่วนบุคคลที่เปิดเผย) =====
create or replace function track_by_phone(p_phone text)
returns table(status booking_status, room_type text, expected_date date, created_at timestamptz, approved_at timestamptz, assigned_at timestamptz, admitted_at timestamptz, ahead int)
language sql security definer set search_path=public as $$
  select b.status,b.room_type,b.expected_date,b.created_at,b.approved_at,b.assigned_at,b.admitted_at,
    (select count(*)::int from bookings x where x.room_type=b.room_type and x.status in ('pending','approved') and x.created_at<b.created_at)
  from bookings b
  where p_phone ~ '^[0-9]{10}$' and b.phone=p_phone and b.status<>'cancelled'
  order by b.created_at desc limit 5 $$;
grant execute on function track_by_phone(text) to anon, authenticated;

-- ===== 5) เจ้าหน้าที่จองให้ผู้ป่วย (ผู้ป่วยติดต่อผ่านเจ้าหน้าที่) =====
create or replace function staff_create_booking(p_title text,p_fname text,p_lname text,p_insurance text,p_ward text,p_date date,
  p_type text,p_bname text,p_phone text,p_los int default null,p_reason text default null,p_approve boolean default false) returns text
language plpgsql security definer set search_path=public as $$
declare c text; uid uuid := auth.uid();
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_date < current_date or p_date > current_date + 365 then raise exception 'bad date'; end if;
  if length(trim(p_fname))<1 or length(trim(p_lname))<1 then raise exception 'bad name'; end if;
  if p_phone !~ '^[0-9]{10}$' then raise exception 'check constraint phone'; end if;
  if p_type <> 'doctor' and not exists (select 1 from room_types where code=p_type) then raise exception 'bad type'; end if;
  insert into bookings(patient,phone,room_type,expected_date,reason,title,insurance,ward,booker_name,booker_smc,los_days,source,created_by,consent_version,consent_at)
  values (left(trim(p_title||' '||p_fname||' '||p_lname),120),p_phone,p_type,p_date,coalesce(nullif(left(p_reason,200),''),'จองผ่านเจ้าหน้าที่'),p_title,p_insurance,p_ward,
          left(coalesce(nullif(p_bname,''),p_title||' '||p_fname||' '||p_lname),120),false,p_los,'staff',uid,'staff-verbal-1',now())
  returning code into c;
  perform log_event('staff:create_booking','', 'booking', c);
  if p_approve and p_type <> 'doctor' then perform _do('approve', c); end if;
  return c; end $$;
grant execute on function staff_create_booking(text,text,text,text,text,date,text,text,text,int,text,boolean) to authenticated;

-- ===== 6) แก้ไขรายละเอียดรายการจอง =====
create or replace function staff_update_booking(p_code text,p_patient text,p_phone text,p_insurance text,p_ward text,p_date date,p_los int,p_reason text,p_booker text) returns text
language plpgsql security definer set search_path=public as $$
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_patient,'')))<1 then raise exception 'bad name'; end if;
  if p_phone !~ '^[0-9]{10}$' then raise exception 'check constraint phone'; end if;
  update bookings set patient=left(trim(p_patient),120), phone=p_phone, insurance=left(p_insurance,80), ward=left(p_ward,80),
    expected_date=p_date, los_days=p_los, reason=left(p_reason,200), booker_name=left(p_booker,120)
  where code=p_code and status in ('pending','approved','assigned','admitted');
  if not found then return 'stale'; end if;
  perform log_event('staff:update_booking','', 'booking', p_code); return 'ok'; end $$;
grant execute on function staff_update_booking(text,text,text,text,text,date,int,text,text) to authenticated;

-- ===== 7) เปลี่ยนประเภทห้อง (เฉพาะแอดมิน และเฉพาะห้องว่าง) =====
create or replace function admin_set_room_type(p_id text,p_type text) returns text
language plpgsql security definer set search_path=public as $$
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if not exists (select 1 from room_types where code=p_type) then raise exception 'bad type'; end if;
  update rooms set type=p_type where id=p_id and status='free';
  if not found then raise exception 'room in use'; end if;
  perform log_event('แก้ประเภทห้อง', p_type, 'room', p_id); return 'ok'; end $$;
grant execute on function admin_set_room_type(text,text) to authenticated;
