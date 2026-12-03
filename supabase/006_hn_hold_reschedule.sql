-- 006: HN ผู้ป่วย · ผู้ขอจองห้อง (เบอร์โทร/เจ้าหน้าที่รับประสาน) ตอนย้ายเตียงไป "จองไว้" · ย้ายการจองในปฏิทิน (วัน/ห้อง)
-- รันหลัง 005_consent_calendar_staffbook.sql — รันซ้ำได้ ไม่ลบข้อมูลเดิม
-- ต้องรันไฟล์นี้ก่อน deploy หน้าเว็บเวอร์ชันใหม่ (ฟอร์มจอง/จัดการเตียง/ปฏิทินเรียกฟังก์ชันชุดใหม่ในไฟล์นี้)

-- ===== 1) HN ผู้ป่วยในรายการจอง =====
alter table bookings add column if not exists hn text;
alter table bookings drop constraint if exists bookings_hn_check;
alter table bookings add constraint bookings_hn_check check (hn is null or hn ~ '^[0-9A-Za-z/-]{1,20}$');

-- ===== 2) ข้อมูลผู้ขอจอง เมื่อย้ายเตียงว่างไปสถานะ "จองไว้" โดยตรง =====
alter table rooms add column if not exists hold_phone text;
alter table rooms add column if not exists hold_staff boolean not null default false;
alter table rooms add column if not exists hold_patient text;
alter table rooms add column if not exists hold_hn text;
alter table rooms add column if not exists hold_at timestamptz;

-- ===== 3) จองออนไลน์ (v4) — เพิ่ม HN =====
create or replace function create_booking_v4(p_title text,p_fname text,p_lname text,p_insurance text,p_ward text,p_date date,
  p_type text,p_bname text,p_smc boolean,p_phone text,p_consent text,p_hn text default null) returns text
language plpgsql security definer set search_path=public as $$
declare c text; h text := nullif(trim(coalesce(p_hn,'')),'');
begin
  if h is not null and h !~ '^[0-9A-Za-z/-]{1,20}$' then raise exception 'bad hn'; end if;
  c := create_booking_v3(p_title,p_fname,p_lname,p_insurance,p_ward,p_date,p_type,p_bname,p_smc,p_phone,p_consent);
  if h is not null then update bookings set hn=h where code=c; end if;
  return c; end $$;
grant execute on function create_booking_v4 to anon, authenticated;

-- ===== 4) เจ้าหน้าที่จองให้ผู้ป่วย (v2) — เพิ่ม HN =====
create or replace function staff_create_booking_v2(p_title text,p_fname text,p_lname text,p_insurance text,p_ward text,p_date date,
  p_type text,p_bname text,p_phone text,p_los int default null,p_reason text default null,p_approve boolean default false,p_hn text default null) returns text
language plpgsql security definer set search_path=public as $$
declare c text; h text := nullif(trim(coalesce(p_hn,'')),'');
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if h is not null and h !~ '^[0-9A-Za-z/-]{1,20}$' then raise exception 'bad hn'; end if;
  c := staff_create_booking(p_title,p_fname,p_lname,p_insurance,p_ward,p_date,p_type,p_bname,p_phone,p_los,p_reason,p_approve);
  if h is not null then update bookings set hn=h where code=c; end if;
  return c; end $$;
grant execute on function staff_create_booking_v2(text,text,text,text,text,date,text,text,text,int,text,boolean,text) to authenticated;

-- ===== 5) แก้ไขรายละเอียดการจอง (v2) — เพิ่ม HN =====
create or replace function staff_update_booking_v2(p_code text,p_patient text,p_phone text,p_insurance text,p_ward text,p_date date,p_los int,p_reason text,p_booker text,p_hn text default null) returns text
language plpgsql security definer set search_path=public as $$
declare r text; h text := nullif(trim(coalesce(p_hn,'')),'');
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if h is not null and h !~ '^[0-9A-Za-z/-]{1,20}$' then raise exception 'bad hn'; end if;
  r := staff_update_booking(p_code,p_patient,p_phone,p_insurance,p_ward,p_date,p_los,p_reason,p_booker);
  if r = 'ok' then update bookings set hn=h where code=p_code; end if;
  return r; end $$;
grant execute on function staff_update_booking_v2(text,text,text,text,text,date,int,text,text,text) to authenticated;

-- ===== 6) ย้ายสถานะเตียง (v2) — ย้ายไป "จองไว้" ต้องมีเบอร์โทรผู้ขอ หรือติ๊กว่าเจ้าหน้าที่รับประสาน =====
create or replace function staff_move_room_v2(p_room text, p_to room_status, p_phone text default null, p_staff boolean default false,
  p_patient text default null, p_hn text default null) returns text
language plpgsql security definer set search_path=public as $$
declare r rooms; b bookings; res text := 'ok'; h text := nullif(trim(coalesce(p_hn,'')),'');
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into r from rooms where id=p_room for update;
  if not found then raise exception 'not found'; end if;
  if r.status = p_to then return 'same'; end if;

  if r.status='free' and p_to='reserved' then
    if not coalesce(p_staff,false) and coalesce(p_phone,'') !~ '^[0-9]{10}$' then raise exception 'hold contact required'; end if;
    if h is not null and h !~ '^[0-9A-Za-z/-]{1,20}$' then raise exception 'bad hn'; end if;
    update rooms set status='reserved', since=now(), hold_phone=nullif(p_phone,''), hold_staff=coalesce(p_staff,false),
      hold_patient=left(nullif(trim(coalesce(p_patient,'')),''),120), hold_hn=h, hold_at=now() where id=p_room;
  elsif r.status='occupied' and p_to='cleaning' then
    res := _do('out', p_room);
    update rooms set hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id=p_room;
  elsif r.status='cleaning' and p_to='free' then res := _do('ready', p_room);
  elsif r.status='free' and p_to in ('cleaning','occupied') then
    update rooms set status=p_to, since=now() where id=p_room;
  elsif r.status='reserved' and p_to='occupied' then
    select * into b from bookings where room_id=p_room and status='assigned' limit 1;
    if found then res := _do('admit', b.code); else update rooms set status='occupied', since=now() where id=p_room; end if;
  elsif r.status='reserved' and p_to='free' then
    update bookings set status='approved', room_id=null, assigned_at=null where room_id=p_room and status='assigned';
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id=p_room;
  elsif r.status='occupied' and p_to='free' then
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id=p_room;
  else raise exception 'bad transition';
  end if;
  if res='ok' then
    perform log_event('ย้ายสถานะเตียง', r.status||' → '||p_to||case when p_to='reserved' then
      case when coalesce(p_staff,false) then ' (เจ้าหน้าที่รับประสาน)' else ' (โทร '||coalesce(p_phone,'-')||')' end else '' end, 'room', p_room);
  end if;
  return res; end $$;
grant execute on function staff_move_room_v2(text, room_status, text, boolean, text, text) to authenticated;

-- ===== 7) ย้ายการจองในปฏิทิน: เปลี่ยนวัน และ/หรือ เปลี่ยนห้อง =====
-- คืน ok | stale | no_room; ข้อผิดพลาด: forbidden, bad date, not found, room busy, not approved
create or replace function staff_reschedule_booking(p_code text, p_date date default null, p_room text default null) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; nr rooms; orm text; d date;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status not in ('pending','approved','assigned') then return 'stale'; end if;
  d := coalesce(p_date, b.expected_date);
  if d < current_date or d > current_date + 365 then raise exception 'bad date'; end if;
  orm := b.room_id;

  if p_room is not null and p_room is distinct from orm then
    if b.status = 'pending' then raise exception 'not approved'; end if;
    select * into nr from rooms where id=p_room for update;
    if not found then raise exception 'not found'; end if;
    if nr.status = 'occupied' then raise exception 'room busy'; end if;
    update bookings set room_id=p_room, room_type=nr.type, expected_date=d, status='assigned',
      assigned_at=coalesce(assigned_at, now()), approved_at=coalesce(approved_at, now()) where code=p_code;
    if nr.status = 'free' then update rooms set status='reserved', since=now() where id=p_room; end if;
    if orm is not null and not exists (select 1 from bookings where room_id=orm and status='assigned' and code<>p_code)
       and exists (select 1 from rooms where id=orm and status='reserved') then
      update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id=orm;
    end if;
  else
    update bookings set expected_date=d where code=p_code;
  end if;
  perform log_event('ย้ายการจองในปฏิทิน', coalesce(p_room, orm, '-')||' · '||d::text, 'booking', p_code);
  return 'ok'; end $$;
grant execute on function staff_reschedule_booking(text, date, text) to authenticated;
