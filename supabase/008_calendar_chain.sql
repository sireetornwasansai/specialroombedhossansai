-- 008: ปฏิทินห้อง — พักต่อแบบโบกี้ (chain) · ย้ายวัน/ห้องโดยตรวจห้องซ้อนเป็นรายวัน · ต่อวันพักก่อนรับเข้าพัก
-- รันหลัง 006/007 — รันซ้ำได้ ไม่ลบข้อมูลเดิม
-- ต้องรันก่อน deploy หน้าเว็บเวอร์ชันนี้ (ปฏิทิน/หน้าต่างพักต่อเรียก staff_chain_booking, staff_extend_booking และ staff_reschedule_booking ตัวใหม่)
-- กติกา "ช่วงที่รายการจองครองห้อง" ต้องตรงกับ src/lib/stay.ts:
--   เริ่ม = วันรับเข้าพักจริง (เวลาไทย) ถ้ามี ไม่เช่นนั้นวันนัด · ยาว = los_days หรือ 3 คืน (LOS_DEFAULT)
--   ผู้ป่วยที่พักอยู่โดยไม่ระบุจำนวนคืน ครองห้องถึงอย่างน้อยพรุ่งนี้ · ช่วงเป็นแบบ [เริ่ม, จบ) คืนสุดท้ายคือ จบ-1

-- ===== 1) สายพักต่อ (โบกี้): รายการนี้ต่อจากรายการไหน =====
alter table bookings add column if not exists chain_prev text;
create index if not exists bookings_chain_prev_idx on bookings(chain_prev) where chain_prev is not null;

-- ===== 2) ฟังก์ชันช่วย: ช่วงครองห้อง และตรวจห้องซ้อน =====
create or replace function _bk_start(b bookings) returns date language sql stable as $$
  select coalesce((b.admitted_at at time zone 'Asia/Bangkok')::date, b.expected_date) $$;

create or replace function _bk_end(b bookings) returns date language sql stable as $$
  select case
    when b.status::text = 'admitted' and b.los_days is null
      then greatest(_bk_start(b) + 3, current_date + 1)
    else _bk_start(b) + coalesce(b.los_days, 3)
  end $$;

-- คืนรหัสรายการแรกที่ครองห้อง p_room ซ้อนกับช่วง [p_s, p_e) (เฉพาะจัดห้องแล้ว/กำลังพัก) ไม่มี = null
create or replace function _room_clash(p_room text, p_s date, p_e date, p_except text default null) returns text
language sql stable security definer set search_path=public as $$
  select x.code from bookings x
  where x.room_id = p_room and x.status::text in ('assigned','admitted')
    and (p_except is null or x.code <> p_except)
    and _bk_start(x) < p_e and p_s < _bk_end(x)
  order by _bk_start(x) limit 1 $$;

-- ===== 3) ย้ายการจองในปฏิทิน (เปลี่ยนวัน และ/หรือ ห้อง) — ตรวจซ้อนเป็นรายวัน =====
-- เดิมปฏิเสธเมื่อห้องปลายทาง "มีผู้พักอยู่ตอนนี้" ตอนนี้ปฏิเสธเฉพาะเมื่อช่วงวันที่ทับกับรายการอื่น
-- คืน ok | stale ; ข้อผิดพลาด: forbidden, bad date, not found, not approved, room busy:<รหัสที่ทับ>
create or replace function staff_reschedule_booking(p_code text, p_date date default null, p_room text default null) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; nr rooms; orm text; d date; len int; clash text;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status::text not in ('pending','approved','assigned') then return 'stale'; end if;
  d := coalesce(p_date, b.expected_date);
  if d < current_date or d > current_date + 365 then raise exception 'bad date'; end if;
  orm := b.room_id; len := coalesce(b.los_days, 3);

  if p_room is not null and p_room is distinct from orm then
    if b.status::text = 'pending' then raise exception 'not approved'; end if;
    select * into nr from rooms where id=p_room for update;
    if not found then raise exception 'not found'; end if;
    clash := _room_clash(p_room, d, d + len, p_code);
    if clash is not null then raise exception 'room busy:%', clash; end if;
    update bookings set room_id=p_room, room_type=nr.type, expected_date=d, status='assigned',
      assigned_at=coalesce(assigned_at, now()), approved_at=coalesce(approved_at, now()) where code=p_code;
    -- ห้องเปลี่ยนเป็น "จองไว้" ก็ต่อเมื่อวันเข้าพักคือวันนี้/พรุ่งนี้ และตอนนี้ว่างอยู่
    if nr.status::text = 'free' and d <= current_date + 1 then update rooms set status='reserved', since=now() where id=p_room; end if;
    if orm is not null and not exists (select 1 from bookings where room_id=orm and status::text='assigned' and code<>p_code)
       and exists (select 1 from rooms where id=orm and status::text='reserved') then
      update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id=orm;
    end if;
  else
    if orm is not null then
      clash := _room_clash(orm, d, d + len, p_code);
      if clash is not null then raise exception 'room busy:%', clash; end if;
    end if;
    update bookings set expected_date=d where code=p_code;
  end if;
  perform log_event('ย้ายการจองในปฏิทิน', coalesce(p_room, orm, '-')||' · '||d::text, 'booking', p_code);
  return 'ok'; end $$;
grant execute on function staff_reschedule_booking(text, date, text) to authenticated;

-- ===== 4) ต่อวันพักของรายการที่ยังไม่รับเข้าพัก (อนุมัติแล้ว/จัดห้องแล้ว) =====
-- รายการที่กำลังพักใช้ staff_extend_stay เดิม  คืน ok | stale ; ข้อผิดพลาด: forbidden, not found, bad days, room busy:<รหัส>
create or replace function staff_extend_booking(p_code text, p_days int) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; base int; clash text;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then raise exception 'bad days'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status::text not in ('approved','assigned') then return 'stale'; end if;
  base := coalesce(b.los_days, 3);
  if base + p_days > 90 then raise exception 'bad days'; end if;
  if b.room_id is not null then
    clash := _room_clash(b.room_id, _bk_start(b), _bk_start(b) + base + p_days, p_code);
    if clash is not null then raise exception 'room busy:%', clash; end if;
  end if;
  update bookings set los_days = base + p_days where code=p_code;
  perform log_event('ต่อวันพัก', base||' → '||(base+p_days)||' คืน', 'booking', p_code);
  return 'ok'; end $$;
grant execute on function staff_extend_booking(text, int) to authenticated;

-- ===== 5) พ่วงโบกี้: สร้างการจองต่อท้ายให้ผู้ป่วยคนเดิม เริ่มวันที่รายการเดิมสิ้นสุด =====
-- p_room = null → ยังไม่จัดห้อง (สถานะ อนุมัติแล้ว ไปรอจัดห้องในคิว) · คืนรหัสการจองใหม่
-- ผู้ป่วยที่พักอยู่โดยไม่ระบุจำนวนคืน: ตรึงจำนวนคืนของรายการเดิมไว้ให้จบตรงรอยต่อกับโบกี้ใหม่
create or replace function staff_chain_booking(p_code text, p_room text default null, p_days int default 1) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; nr rooms; s date; e date; clash text; c text; ty text;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then raise exception 'bad days'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status::text not in ('approved','assigned','admitted') then raise exception 'stale'; end if;
  s := _bk_end(b); e := s + p_days; ty := b.room_type;
  if s + p_days > current_date + 365 then raise exception 'bad date'; end if;
  if p_room is not null then
    select * into nr from rooms where id=p_room for update;
    if not found then raise exception 'not found'; end if;
    clash := _room_clash(p_room, s, e, p_code);
    if clash is not null then raise exception 'room busy:%', clash; end if;
    ty := nr.type;
  end if;
  if b.los_days is distinct from (s - _bk_start(b)) then update bookings set los_days = s - _bk_start(b) where code=p_code; end if;
  insert into bookings(patient,phone,room_type,expected_date,reason,title,insurance,ward,booker_name,booker_smc,los_days,source,
                       created_by,consent_version,consent_at,hn,chain_prev,status,room_id,approved_at,assigned_at)
  values (b.patient,b.phone,ty,s,'พักต่อจาก '||b.code,b.title,b.insurance,b.ward,b.booker_name,b.booker_smc,p_days,'staff',
          auth.uid(),b.consent_version,b.consent_at,b.hn,b.code,
          case when p_room is null then 'approved' else 'assigned' end::booking_status,
          p_room, now(), case when p_room is null then null else now() end)
  returning code into c;
  if p_room is not null and nr.status::text = 'free' and s <= current_date + 1 then
    update rooms set status='reserved', since=now() where id=p_room;
  end if;
  perform log_event('พักต่อแบบโบกี้', b.code||' → '||c||' · '||coalesce(p_room,'ยังไม่จัดห้อง'), 'booking', c);
  return c; end $$;
grant execute on function staff_chain_booking(text, text, int) to authenticated;
