-- 009: ผู้ป่วยออก (จำหน่าย) · ขยายวันเข้าพัก · แก้ล้างข้อมูลจำลองเก่า (UPDATE requires a WHERE clause)
-- (รันบนฐานข้อมูลจริงแล้ว — ไฟล์นี้เก็บไว้เพื่อติดตั้งซ้ำ) รันหลัง 008_calendar_chain.sql
alter type booking_status add value if not exists 'discharged';
-- (หมายเหตุ: ถ้ารันใหม่ทั้งชุด ให้รันสองบรรทัดบนแยกเป็นคำสั่งก่อน แล้วค่อยรันส่วนที่เหลือ)
alter table bookings add column if not exists discharged_at timestamptz;

create or replace function public.admin_clear_demo_v2() returns text
language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; real_exists boolean := false; rms text[];
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  perform set_config('app.demo','true',true);
  select count(*) into n from bookings where is_demo;
  select exists(select 1 from bookings where not coalesce(is_demo,false)) into real_exists;
  select coalesce(array_agg(distinct room_id), '{}') into rms from bookings where is_demo and room_id is not null;
  delete from bookings where is_demo;
  delete from prep_log where is_demo;
  delete from occupancy_log where is_demo;
  if real_exists then
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id = any(rms);
  else
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id is not null;
  end if;
  insert into occupancy_log(total,occupied,is_demo) select count(*), count(*) filter (where status='occupied'), false from rooms;
  return 'ok:'||n; end $$;

-- ผู้ป่วยออกจากรายการจอง: ปิดรายการเป็น "จำหน่ายแล้ว" + ห้องเข้าสถานะเตรียมห้อง
create or replace function public.staff_discharge_booking(p_code text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare b bookings;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code = p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status <> 'admitted' then return 'stale'; end if;
  update bookings set status='discharged', discharged_at=now(), los_days=greatest(1, (current_date - coalesce(admitted_at, now())::date)::int) where code = p_code;
  if b.room_id is not null then update rooms set status='cleaning', since=now() where id = b.room_id and status='occupied'; end if;
  perform log_event('จำหน่ายผู้ป่วย (ออกจากห้อง)', coalesce(b.room_id,'-'), 'booking', p_code);
  return 'ok'; end $$;
grant execute on function public.staff_discharge_booking(text) to authenticated;

-- ขยายวันเข้าพัก (นอนต่อ) ทีละ N คืน — ถ้ามีผู้จองต่อในห้องเดียวกันซ้อนช่วงที่ขยาย คืน 'conflict:<รหัส>' เว้นแต่ p_force = true
create or replace function public.staff_extend_stay(p_code text, p_days int, p_force boolean default false) returns text
language plpgsql security definer set search_path to 'public' as $$
declare b bookings; base int; newl int; endd date; c text;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then raise exception 'bad days'; end if;
  select * into b from bookings where code = p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status <> 'admitted' then return 'stale'; end if;
  base := coalesce(b.los_days, greatest(3, (current_date - coalesce(b.admitted_at, now())::date)::int + 1));
  newl := base + p_days; if newl > 365 then raise exception 'bad days'; end if;
  endd := coalesce(b.admitted_at, now())::date + newl;
  if not coalesce(p_force,false) and b.room_id is not null then
    select code into c from bookings where room_id = b.room_id and status = 'assigned' and code <> p_code and expected_date < endd order by expected_date limit 1;
    if c is not null then return 'conflict:' || c; end if;
  end if;
  update bookings set los_days = newl where code = p_code;
  perform log_event('ขยายวันเข้าพัก', base::text || ' → ' || newl::text || ' คืน', 'booking', p_code);
  return 'ok'; end $$;
grant execute on function public.staff_extend_stay(text, int, boolean) to authenticated;
-- หมายเหตุ: _do('out') และ staff_move_room_v2 ถูกปรับให้ปิดรายการจองเป็น "จำหน่ายแล้ว" เมื่อผู้ป่วยออก (ดูฟังก์ชันในฐานข้อมูลจริง)
