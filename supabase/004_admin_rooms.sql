-- เพิ่ม/ลบห้องจากหน้า "ข้อมูลหลัก / ตั้งค่าระบบ" (เฉพาะแอดมิน) — รันหลัง 003_admin_features.sql
create or replace function admin_add_room(p_id text, p_type text) returns text language plpgsql security definer set search_path=public as $$
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if p_id !~ '^[A-Z0-9_-]{1,12}$' then raise exception 'bad id'; end if;
  if not exists (select 1 from room_types where code = p_type) then raise exception 'bad type'; end if;
  insert into rooms(id, type, status, since) values (p_id, p_type, 'free', now());
  perform log_event('เพิ่มห้อง', p_type, 'room', p_id); return 'ok';
exception when unique_violation then raise exception 'bad id'; end $$;
grant execute on function admin_add_room(text, text) to authenticated;

create or replace function admin_delete_room(p_id text) returns text language plpgsql security definer set search_path=public as $$
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if exists (select 1 from rooms where id = p_id and status <> 'free')
     or exists (select 1 from bookings where room_id = p_id) then raise exception 'room in use'; end if;
  delete from rooms where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform log_event('ลบห้อง', '', 'room', p_id); return 'ok'; end $$;
grant execute on function admin_delete_room(text) to authenticated;
