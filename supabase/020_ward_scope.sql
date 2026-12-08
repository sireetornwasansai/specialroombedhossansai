-- 020: ตัวกรองหอ (MB6/MB7/F6/F7) — ใช้กับฐานข้อมูลแล้ว (migration ward_scope) ไฟล์นี้เก็บไว้ให้ตรงกับ repo และรันซ้ำได้
alter table profiles add column if not exists unit text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='profiles'::regclass and pg_get_constraintdef(oid) ilike '%unit%') then
    alter table profiles add constraint profiles_unit_check check (unit in ('MB6','MB7','F6','F7'));
  end if;
end $$;
alter table occupancy_log add column if not exists by_ward jsonb;

-- แก้โปรไฟล์ผ่านฟังก์ชันเท่านั้น (กันผู้ใช้เปลี่ยนหอของตัวเอง)
revoke update on profiles from anon, authenticated;

create or replace function admin_set_user_unit(p_id uuid, p_unit text) returns text
language plpgsql security definer set search_path=public as $$
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  update profiles set unit = nullif(p_unit,'') where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform log_event('กำหนดหอประจำผู้ใช้', coalesce(nullif(p_unit,''),'ส่วนกลาง'), 'profile', p_id::text);
  return 'ok'; end $$;
revoke execute on function admin_set_user_unit(uuid, text) from public, anon;
grant execute on function admin_set_user_unit(uuid, text) to authenticated;

create or replace function staff_assign_in_ward(p_code text, p_ward text) returns text
language plpgsql security definer set search_path=public as $$
declare b bookings; r rooms;
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into b from bookings where code = p_code for update;
  if not found then raise exception 'not found'; end if;
  if b.status <> 'approved' then return 'stale'; end if;
  select * into r from rooms where type = b.room_type and status = 'free' and ward = p_ward and _room_fits(rooms, b)
    order by coalesce(reserve='monk' and b.title='พระ', false) desc, coalesce(reserve='gov' and b.insurance like 'ข้าราชการ%', false) desc, (reserve is not null), id
    limit 1 for update skip locked;
  if not found then return 'no_room'; end if;
  update rooms set status='reserved', since=now() where id = r.id;
  update bookings set status='assigned', room_id=r.id, assigned_at=now() where code = p_code;
  perform log_event('staff:assign', r.id, 'booking', p_code);
  return 'ok'; end $$;
revoke execute on function staff_assign_in_ward(text, text) from public, anon;
grant execute on function staff_assign_in_ward(text, text) to authenticated;

create or replace function log_occupancy() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into occupancy_log(total, occupied, is_demo, by_ward)
  select count(*) filter (where status not in ('maintenance','disabled')), count(*) filter (where status='occupied'), _demo(),
    (select jsonb_object_agg(ward, jsonb_build_array(t, o)) from (
       select ward, count(*) filter (where status not in ('maintenance','disabled')) t, count(*) filter (where status='occupied') o
       from rooms where ward is not null group by ward) w)
  from rooms;
  return null; end $$;
