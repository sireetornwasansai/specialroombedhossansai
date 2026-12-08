-- 022: เคสผ่าตัดล่วงหน้า · การโทรเรียกคิว/ข้ามคิวอัตโนมัติ · เตียงกลางหลัง 15.00 น.
alter table bookings
  add column if not exists surgery_name text,
  add column if not exists stay_mode text,
  add column if not exists surgery_at timestamptz,
  add column if not exists patient_age smallint,
  add column if not exists phone2 text,
  add column if not exists fee_informed_at timestamptz,
  add column if not exists fee_informed_by text,
  add column if not exists elective_override boolean not null default false,
  add column if not exists confirm_status text,
  add column if not exists confirmed_at timestamptz,
  add column if not exists first_call_at timestamptz,
  add column if not exists last_call_at timestamptz,
  add column if not exists call_count smallint not null default 0,
  add column if not exists responded_at timestamptz,
  add column if not exists skip_count smallint not null default 0,
  add column if not exists skipped_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='bookings_stay_mode_check') then
    alter table bookings add constraint bookings_stay_mode_check check (stay_mode in ('preop','postop','both'));
  end if;
  if not exists (select 1 from pg_constraint where conname='bookings_confirm_status_check') then
    alter table bookings add constraint bookings_confirm_status_check check (confirm_status in ('pending','confirmed','postponed','cancelled'));
  end if;
end $$;

-- ปล่อยห้องที่จัดไว้ให้ผู้ป่วย แล้วคืนรายการเป็น "อนุมัติแล้ว รอจัดห้อง"
create or replace function _release_room(b bookings) returns void
language plpgsql security definer set search_path=public as $$
begin
  if b.room_id is not null and not exists (select 1 from bookings x where x.room_id=b.room_id and x.status='assigned' and x.code<>b.code) then
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id=b.room_id and status='reserved';
  end if;
  update bookings set status='approved', room_id=null, assigned_at=null where code=b.code and status='assigned';
end $$;
revoke execute on function _release_room(bookings) from public, anon, authenticated;

-- ข้ามคิวอัตโนมัติ: โทรครบ 2 ครั้ง (ห่างกัน >= 15 นาที) และพ้น 2 ชม. นับจากการโทรครั้งแรก โดยยังไม่ตอบรับ
create or replace function _auto_skip() returns int
language plpgsql security definer set search_path=public as $$
declare b bookings; n int := 0;
begin
  for b in select * from bookings where status='assigned' and responded_at is null and call_count>=2
      and first_call_at is not null and first_call_at < now() - interval '2 hours' for update skip locked loop
    perform _release_room(b);
    update bookings set skip_count=skip_count+1, skipped_at=now(), call_count=0, first_call_at=null, last_call_at=null, responded_at=null where code=b.code;
    begin
      insert into audit_log(actor_name,actor_role,action,entity,entity_id,detail)
      values ('ระบบอัตโนมัติ','system','ข้ามคิวอัตโนมัติ','booking',b.code,'ไม่ตอบรับใน 2 ชม. ปล่อยห้อง '||coalesce(b.room_id,'-'));
    exception when others then null; end;
    n := n + 1;
  end loop;
  return n; end $$;
revoke execute on function _auto_skip() from public, anon, authenticated;

create or replace function run_queue_rules() returns int
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  return _auto_skip(); end $$;
revoke execute on function run_queue_rules() from public, anon;
grant execute on function run_queue_rules() to authenticated;

create or replace function staff_log_call(p_code text) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings;
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status not in ('approved','assigned') then return 'stale'; end if;
  if b.last_call_at is not null and b.last_call_at > now() - interval '15 minutes' then return 'too_soon'; end if;
  update bookings set call_count=least(call_count+1,9), last_call_at=now(), first_call_at=coalesce(first_call_at,now()) where code=p_code;
  perform log_event('บันทึกการโทรเรียกคิว', 'ครั้งที่ '||(b.call_count+1), 'booking', p_code);
  return 'ok'; end $$;
revoke execute on function staff_log_call(text) from public, anon;
grant execute on function staff_log_call(text) to authenticated;

create or replace function staff_mark_responded(p_code text, p_ok boolean) returns text
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  update bookings set responded_at = case when p_ok then now() else null end where code=p_code and status in ('approved','assigned');
  if not found then return 'stale'; end if;
  perform log_event(case when p_ok then 'ผู้ป่วยตอบรับเข้าพัก' else 'ยกเลิกการตอบรับ' end, '', 'booking', p_code);
  return 'ok'; end $$;
revoke execute on function staff_mark_responded(text, boolean) from public, anon;
grant execute on function staff_mark_responded(text, boolean) to authenticated;

-- ข้อมูลเคสผ่าตัดล่วงหน้า (Elective Surgery): จองได้ 3-7 วันก่อนวันเข้าพัก นอกกรอบต้องระบุว่าได้รับอนุญาต
create or replace function staff_set_elective(p_code text, p_surgery text, p_mode text, p_surgery_at timestamptz, p_age int, p_phone2 text, p_fee boolean, p_override boolean default false) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; me text; days int;
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status in ('cancelled','discharged') then return 'stale'; end if;
  if nullif(trim(coalesce(p_surgery,'')),'') is null then raise exception 'surgery required'; end if;
  if p_mode is null or p_mode not in ('preop','postop','both') then raise exception 'bad stay mode'; end if;
  days := b.expected_date - (now() at time zone 'Asia/Bangkok')::date;
  if b.confirm_status is null and (days < 3 or days > 7) and not coalesce(p_override,false) then raise exception 'elective window'; end if;
  select coalesce(name,username) into me from profiles where id=auth.uid();
  update bookings set surgery_name=left(trim(p_surgery),160), stay_mode=p_mode, surgery_at=p_surgery_at,
    patient_age = case when p_age between 0 and 130 then p_age else null end,
    phone2 = nullif(left(trim(coalesce(p_phone2,'')),20),''),
    fee_informed_at = case when p_fee then coalesce(fee_informed_at, now()) else null end,
    fee_informed_by = case when p_fee then coalesce(fee_informed_by, me) else null end,
    elective_override = elective_override or (confirm_status is null and (days < 3 or days > 7)),
    confirm_status = coalesce(confirm_status,'pending')
  where code=p_code;
  perform log_event('บันทึกข้อมูลเคสผ่าตัด', left(trim(p_surgery),100), 'booking', p_code);
  return 'ok'; end $$;
revoke execute on function staff_set_elective(text, text, text, timestamptz, int, text, boolean, boolean) from public, anon;
grant execute on function staff_set_elective(text, text, text, timestamptz, int, text, boolean, boolean) to authenticated;

-- สถานะยืนยันเคสผ่าตัด: pending / confirmed / postponed (ปล่อยห้อง + เลื่อนวัน) / cancelled (ปล่อยห้อง + ยกเลิกคิว)
create or replace function staff_elective_status(p_code text, p_status text, p_date date default null) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings;
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code=p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.confirm_status is null then raise exception 'not elective'; end if;
  if p_status not in ('pending','confirmed','postponed','cancelled') then raise exception 'bad status'; end if;
  if p_status in ('postponed','cancelled') and b.status not in ('pending','approved','assigned') then return 'stale'; end if;
  if p_status = 'confirmed' then
    update bookings set confirm_status='confirmed', confirmed_at=now() where code=p_code;
  elsif p_status = 'pending' then
    update bookings set confirm_status='pending', confirmed_at=null where code=p_code;
  elsif p_status = 'postponed' then
    if p_date is not null and (p_date < (now() at time zone 'Asia/Bangkok')::date or p_date > current_date + 365) then raise exception 'bad date'; end if;
    perform _release_room(b);
    update bookings set confirm_status='postponed', confirmed_at=null, expected_date=coalesce(p_date, expected_date),
      call_count=0, first_call_at=null, last_call_at=null, responded_at=null where code=p_code;
  else
    perform _do('cancel', p_code);
    update bookings set confirm_status='cancelled' where code=p_code;
  end if;
  perform log_event('สถานะเคสผ่าตัด: '||p_status, coalesce(p_date::text,''), 'booking', p_code);
  return 'ok'; end $$;
revoke execute on function staff_elective_status(text, text, date) from public, anon;
grant execute on function staff_elective_status(text, text, date) to authenticated;

-- เตียงกลาง: หลัง 15.00 น. (ถึง 08.00 น.) หอที่ไม่มีคิวรอของสาขาตนเอง รับผู้ป่วยต่างสาขาได้ (ตรวจจริงทุกครั้งที่จัดห้อง)
create or replace function _central_open(p_ward text, p_at timestamptz default now()) returns boolean
language sql stable set search_path=public as $$
  select (extract(hour from p_at at time zone 'Asia/Bangkok') >= 15 or extract(hour from p_at at time zone 'Asia/Bangkok') < 8)
    and not exists (
      select 1 from bookings q where q.status in ('pending','approved') and q.room_id is null
        and coalesce(q.patient_type,'อื่น ๆ') <> 'อื่น ๆ'
        and ((p_ward like 'MB%' and q.patient_type = 'อายุรกรรม') or (p_ward like 'F%' and q.patient_type <> 'อายุรกรรม'))) $$;

create or replace function _dept_rank(r rooms, b bookings) returns int
language sql immutable set search_path=public as $$
  select case when r.ward is null or coalesce(b.patient_type,'อื่น ๆ') = 'อื่น ๆ' then 0
              when b.patient_type = 'อายุรกรรม' then (case when r.ward like 'MB%' then 0 else 1 end)
              else (case when r.ward like 'F%' then 0 else 1 end) end $$;

create or replace function _room_fits(r rooms, b bookings, p_at timestamptz default now()) returns boolean
language sql stable set search_path=public as $$
  select case
    when r.reserve = 'extra' then false
    when r.reserve = 'monk' then coalesce(b.title = 'พระ', false)
    else (r.reserve is null
          or coalesce(b.insurance like 'ข้าราชการ%', false)
          or extract(hour from p_at at time zone 'Asia/Bangkok') >= 22
          or extract(hour from p_at at time zone 'Asia/Bangkok') < 8)
     and case
          when r.ward is null or coalesce(b.patient_type, 'อื่น ๆ') = 'อื่น ๆ' then true
          when b.patient_type = 'อายุรกรรม' then r.ward like 'MB%' or _central_open(r.ward, p_at)
          else r.ward like 'F%' or _central_open(r.ward, p_at) end
  end $$;

-- จัดห้องอัตโนมัติ: เลือกห้องของสาขาตนเองก่อน เตียงกลางเป็นตัวเลือกสุดท้าย
create or replace function _do(p_action text, p_id text) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; r rooms; ok boolean := false; begin
  if p_action in ('approve','assign','admit','cancel') then
    select * into b from bookings where code=p_id for update;
    if not found then raise exception 'not found'; end if;
    if p_action='approve' and b.status='pending' then
      update bookings set status='approved',approved_at=now() where code=p_id; ok:=true;
    elsif p_action='assign' and b.status='approved' then
      select * into r from rooms where type=b.room_type and status='free' and _room_fits(rooms, b)
        order by coalesce(reserve='monk' and b.title='พระ', false) desc, coalesce(reserve='gov' and b.insurance like 'ข้าราชการ%', false) desc, _dept_rank(rooms, b), (reserve is not null), id limit 1 for update skip locked;
      if not found then return 'no_room'; end if;
      update rooms set status='reserved',since=now() where id=r.id;
      update bookings set status='assigned',room_id=r.id,assigned_at=now() where code=p_id; ok:=true;
    elsif p_action='admit' and b.status='assigned' then
      update rooms set status='occupied',since=now() where id=b.room_id;
      update bookings set status='admitted',admitted_at=now() where code=p_id; ok:=true;
    elsif p_action='cancel' and b.status in ('pending','approved','assigned') then
      if b.room_id is not null then update rooms set status='free',since=now() where id=b.room_id and status='reserved'; end if;
      update bookings set status='cancelled' where code=p_id; ok:=true;
    end if;
  elsif p_action='out' then
    update rooms set status='cleaning',since=now() where id=p_id and status='occupied'; ok:=found;
    if ok then
      update bookings set status='discharged', discharged_at=now(), los_days=greatest(1, (current_date - admitted_at::date)::int)
        where room_id=p_id and status='admitted';
    end if;
  elsif p_action='ready' then
    select * into r from rooms where id=p_id and status='cleaning' for update;
    if found then
      insert into prep_log(room_id,minutes,is_demo) values (p_id, extract(epoch from now()-r.since)/60, _demo());
      update rooms set status='free',since=now() where id=p_id; ok:=true;
    end if;
  end if;
  return case when ok then 'ok' else 'stale' end; end $$;
