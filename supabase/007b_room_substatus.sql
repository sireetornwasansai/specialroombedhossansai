-- 007b: สถานะย่อยของ "เตรียมห้อง" (รอทำความสะอาด / รอซ่อม), สถานะ "อยู่ระหว่างปรับปรุง" และ "ปิดการใช้งาน"
-- และการยืนยัน "ทำความสะอาดแล้ว · พร้อมใช้งาน" ก่อนกลับเป็นว่าง  (ต้องรัน 007a ก่อน)
alter table rooms add column if not exists sub  text;
alter table rooms add column if not exists note text;
alter table rooms drop constraint if exists rooms_sub_chk;
alter table rooms add constraint rooms_sub_chk check (sub is null or sub in ('wait_clean','wait_repair'));
alter table rooms drop constraint if exists rooms_note_chk;
alter table rooms add constraint rooms_note_chk check (note is null or char_length(note) <= 200);

-- ห้องที่ปิดใช้งาน/ปรับปรุง ไม่นับเป็นเตียงทั้งหมดในอัตราครองเตียง
create or replace function log_occupancy() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into occupancy_log(total, occupied, is_demo)
  select count(*) filter (where status not in ('maintenance','disabled')), count(*) filter (where status='occupied'), _demo() from rooms;
  return null; end $$;

create or replace function staff_move_room_v3(p_room text, p_to room_status, p_phone text default null, p_staff boolean default false,
  p_patient text default null, p_hn text default null, p_sub text default null, p_note text default null) returns text
language plpgsql security definer set search_path=public as $$
declare r rooms; res text := 'ok'; n text := left(nullif(trim(coalesce(p_note,'')),''),200); s text := nullif(p_sub,'');
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if s is not null and s not in ('wait_clean','wait_repair') then raise exception 'bad sub'; end if;
  select * into r from rooms where id=p_room for update;
  if not found then raise exception 'not found'; end if;

  -- เปลี่ยนเฉพาะสถานะย่อย/หมายเหตุของ "เตรียมห้อง"
  if r.status='cleaning' and p_to='cleaning' then
    update rooms set sub=coalesce(s,sub,'wait_clean'), note=n where id=p_room;
    perform log_event('อัปเดตสถานะเตรียมห้อง', coalesce(s,r.sub,'wait_clean')||coalesce(' · '||n,''), 'room', p_room); return 'ok';
  end if;
  if r.status = p_to then return 'same'; end if;

  if p_to in ('maintenance','disabled') then
    if r.status not in ('free','cleaning','maintenance','disabled') then raise exception 'bad transition'; end if;
    update rooms set status=p_to, since=now(), sub=null, note=n where id=p_room;
  elsif r.status in ('maintenance','disabled') then
    if p_to='free' then update rooms set status='free', since=now(), sub=null, note=null where id=p_room;
    elsif p_to='cleaning' then update rooms set status='cleaning', since=now(), sub=coalesce(s,'wait_clean'), note=n where id=p_room;
    else raise exception 'bad transition'; end if;
  elsif p_to='cleaning' and r.status in ('free','occupied') then
    res := staff_move_room_v2(p_room, p_to, p_phone, p_staff, p_patient, p_hn);
    if res='ok' then update rooms set sub=coalesce(s,'wait_clean'), note=n where id=p_room; end if;
    return res;
  elsif r.status='cleaning' and p_to='free' then
    res := staff_move_room_v2(p_room, p_to, p_phone, p_staff, p_patient, p_hn);
    if res='ok' then update rooms set sub=null, note=null where id=p_room;
      perform log_event('ยืนยันทำความสะอาดแล้ว · พร้อมใช้งาน', coalesce('ก่อนหน้า: '||r.sub,''), 'room', p_room); end if;
    return res;
  else
    return staff_move_room_v2(p_room, p_to, p_phone, p_staff, p_patient, p_hn);
  end if;
  perform log_event('ย้ายสถานะเตียง', r.status||' → '||p_to||coalesce(' · '||n,''), 'room', p_room);
  return res; end $$;
grant execute on function staff_move_room_v3(text, room_status, text, boolean, text, text, text, text) to authenticated;

-- ย้ายการจองในปฏิทิน: ห้ามย้ายเข้าห้องที่ปิดใช้งาน/อยู่ระหว่างปรับปรุง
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
    if nr.status in ('maintenance','disabled') then raise exception 'room closed'; end if;
    if nr.status = 'occupied' then raise exception 'room busy'; end if;
    if nr.status = 'reserved' and not exists (select 1 from bookings where room_id=p_room and status='assigned' and code<>p_code) then raise exception 'room busy'; end if;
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
