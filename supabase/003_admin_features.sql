-- 003_admin_features.sql  (idempotent: รันซ้ำได้ ไม่ลบข้อมูลเดิม)
-- รวม 002 + ส่วนที่ระบบแอดมินใหม่ต้องใช้: audit log, ตั้งค่าระบบ, ลากย้ายสถานะเตียง, จัดการผู้ใช้, ระงับบัญชี

-- ===== 1) ข้อมูลการจองเพิ่มเติม + ประเภท "ให้แพทย์พิจารณา" =====
alter table bookings add column if not exists title text, add column if not exists insurance text,
  add column if not exists ward text, add column if not exists booker_name text, add column if not exists booker_smc boolean;
alter table bookings drop constraint if exists bookings_room_type_check;
alter table bookings add constraint bookings_room_type_check check (room_type = any (array['shared','special','vip','doctor']));

-- ===== 2) ประเภทห้อง + รูป =====
create table if not exists room_types(code text primary key, name text not null, price int not null default 0,
  detail text, image_url text, sort int default 0, active boolean default true);
insert into room_types(code,name,price,sort) values('shared','ห้องพิเศษรวม',800,1),('special','ห้องพิเศษ',1600,2),('vip','ห้อง VIP',2400,3) on conflict do nothing;
alter table room_types enable row level security;
drop policy if exists "public read room_types" on room_types;
create policy "public read room_types" on room_types for select to anon, authenticated using (active or app_role()='admin');
drop policy if exists "admin write room_types" on room_types;
create policy "admin write room_types" on room_types for all to authenticated using (app_role()='admin') with check (app_role()='admin');
grant select on room_types to anon, authenticated; grant insert, update, delete on room_types to authenticated;

insert into storage.buckets(id,name,public) values('room-images','room-images',true) on conflict do nothing;
drop policy if exists "public read room images" on storage.objects;
create policy "public read room images" on storage.objects for select using (bucket_id='room-images');
drop policy if exists "admin upload room images" on storage.objects;
create policy "admin upload room images" on storage.objects for insert to authenticated with check (bucket_id='room-images' and app_role()='admin');
drop policy if exists "admin update room images" on storage.objects;
create policy "admin update room images" on storage.objects for update to authenticated using (bucket_id='room-images' and app_role()='admin');
drop policy if exists "admin delete room images" on storage.objects;
create policy "admin delete room images" on storage.objects for delete to authenticated using (bucket_id='room-images' and app_role()='admin');

-- ===== 3) บัญชีผู้ใช้: ระงับได้ + บทบาทเช็กจาก active =====
alter table profiles add column if not exists active boolean not null default true;
alter table profiles add column if not exists created_at timestamptz default now();
create or replace function app_role() returns text language sql stable security definer set search_path=public as
$$ select role from profiles where id = auth.uid() and coalesce(active,true) $$;

-- ===== 4) ตั้งค่าระบบ =====
create table if not exists app_settings(key text primary key, value text not null default '', updated_at timestamptz default now());
insert into app_settings(key,value) values ('booking_window_days','7'),('booking_open','true'),('hotline',''),('hospital_name','โรงพยาบาลสันทราย'),('occupancy_target','80') on conflict do nothing;
alter table app_settings enable row level security;
drop policy if exists "public read settings" on app_settings;
create policy "public read settings" on app_settings for select to anon, authenticated using (true);
drop policy if exists "admin write settings" on app_settings;
create policy "admin write settings" on app_settings for all to authenticated using (app_role()='admin') with check (app_role()='admin');
grant select on app_settings to anon, authenticated; grant insert, update on app_settings to authenticated;

-- ===== 5) ประวัติการใช้งาน (Audit) =====
create table if not exists audit_log(id bigserial primary key, at timestamptz not null default now(), actor_id uuid, actor_name text, actor_role text,
  action text not null, entity text, entity_id text, detail text);
create index if not exists audit_log_at_idx on audit_log(at desc);
alter table audit_log enable row level security;
drop policy if exists "admin read audit" on audit_log;
create policy "admin read audit" on audit_log for select to authenticated using (app_role()='admin');
grant select on audit_log to authenticated;

create or replace function log_event(p_action text, p_detail text default '', p_entity text default null, p_entity_id text default null)
returns void language plpgsql security definer set search_path=public as $$
declare p profiles;
begin
  select * into p from profiles where id=auth.uid() and coalesce(active,true);
  if not found then return; end if;
  insert into audit_log(actor_id,actor_name,actor_role,action,entity,entity_id,detail)
  values (p.id, coalesce(p.name,p.username), p.role, left(p_action,80), left(p_entity,60), left(p_entity_id,60), left(p_detail,500));
end $$;
grant execute on function log_event(text,text,text,text) to authenticated;

-- ===== 6) ฟอร์มจอง (ปิด/เปิดรับจอง + จำนวนวันล่วงหน้าจากตั้งค่า) =====
create or replace function create_booking_v2(p_title text,p_fname text,p_lname text,p_insurance text,p_ward text,p_date date,
  p_type text,p_bname text,p_smc boolean,p_phone text) returns text language plpgsql security definer set search_path=public as $$
declare c text; win int; opn text;
begin
  select coalesce(nullif(value,'')::int,7) into win from app_settings where key='booking_window_days';
  select value into opn from app_settings where key='booking_open';
  if coalesce(opn,'true')='false' then raise exception 'booking closed'; end if;
  win := greatest(1, least(coalesce(win,7), 60));
  if p_date < current_date or p_date > current_date + win then raise exception 'bad date'; end if;
  if length(trim(p_fname))<1 or length(trim(p_lname))<1 then raise exception 'bad name'; end if;
  if p_phone !~ '^[0-9]{10}$' then raise exception 'check constraint phone'; end if;
  insert into bookings(patient,phone,room_type,expected_date,reason,title,insurance,ward,booker_name,booker_smc)
  values(left(trim(p_title||' '||p_fname||' '||p_lname),120),p_phone,p_type,p_date,'จองออนไลน์',p_title,p_insurance,p_ward,left(p_bname,120),p_smc)
  returning code into c; return c; end $$;
grant execute on function create_booking_v2 to anon, authenticated;

-- ===== 7) แบบสำรวจ =====
create table if not exists surveys(id bigserial primary key, created_at timestamptz default now(), user_type text not null, ratings jsonb not null, comment text);
alter table surveys enable row level security;
drop policy if exists "staff read surveys" on surveys;
create policy "staff read surveys" on surveys for select to authenticated using (app_role() is not null);
grant select on surveys to authenticated;
create or replace function submit_survey(p_user_type text,p_ratings jsonb,p_comment text) returns void language plpgsql security definer set search_path=public as $$
begin
  if jsonb_typeof(p_ratings)<>'array' or jsonb_array_length(p_ratings)>20 then raise exception 'bad ratings'; end if;
  insert into surveys(user_type,ratings,comment) values(left(p_user_type,60),p_ratings,left(p_comment,1000)); end $$;
grant execute on function submit_survey to anon, authenticated;

-- ===== 8) การทำรายการของเจ้าหน้าที่ (เพิ่ม audit) =====
create or replace function staff_action(p_action text, p_id text) returns text language plpgsql security definer set search_path=public as $$
declare r text;
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  r := _do(p_action, p_id);
  if r='ok' then perform log_event('staff:'||p_action, '', case when p_action in ('out','ready') then 'room' else 'booking' end, p_id); end if;
  return r; end $$;

-- ===== 9) ลากย้ายสถานะเตียง (Kanban / มอนิเตอร์) =====
create or replace function staff_move_room(p_room text, p_to room_status) returns text language plpgsql security definer set search_path=public as $$
declare r rooms; b bookings; res text := 'ok';
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into r from rooms where id=p_room for update;
  if not found then raise exception 'not found'; end if;
  if r.status = p_to then return 'same'; end if;

  if r.status='occupied' and p_to='cleaning' then res := _do('out', p_room);
  elsif r.status='cleaning' and p_to='free' then res := _do('ready', p_room);
  elsif r.status='free' and p_to in ('cleaning','occupied','reserved') then
    update rooms set status=p_to, since=now() where id=p_room;
  elsif r.status='reserved' and p_to='occupied' then
    select * into b from bookings where room_id=p_room and status='assigned' limit 1;
    if found then res := _do('admit', b.code); else update rooms set status='occupied', since=now() where id=p_room; end if;
  elsif r.status='reserved' and p_to='free' then
    update bookings set status='approved', room_id=null, assigned_at=null where room_id=p_room and status='assigned';
    update rooms set status='free', since=now() where id=p_room;
  elsif r.status='occupied' and p_to='free' then
    update rooms set status='free', since=now() where id=p_room;
  else raise exception 'bad transition';
  end if;
  if res='ok' then perform log_event('ย้ายสถานะเตียง', r.status||' → '||p_to, 'room', p_room); end if;
  return res; end $$;
grant execute on function staff_move_room(text, room_status) to authenticated;

-- ให้เจ้าหน้าที่ระบุประเภทห้องจริงให้การจอง "ให้แพทย์พิจารณา" ก่อนจัดห้อง
create or replace function staff_set_booking_type(p_code text, p_type text) returns text language plpgsql security definer set search_path=public as $$
begin
  if app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_type not in ('shared','special','vip') then raise exception 'bad type'; end if;
  update bookings set room_type=p_type where code=p_code and status in ('pending','approved') and room_type='doctor';
  if not found then return 'stale'; end if;
  perform log_event('กำหนดประเภทห้อง', p_type, 'booking', p_code); return 'ok'; end $$;
grant execute on function staff_set_booking_type(text,text) to authenticated;

-- ===== 10) จัดการผู้ใช้ (แอดมิน) — สร้างบัญชีใหม่ที่ Supabase → Authentication แล้วเพิ่มแถวใน profiles =====
drop policy if exists "admin read profiles" on profiles;
create policy "admin read profiles" on profiles for select to authenticated using (app_role()='admin');
create or replace function admin_update_profile(p_id uuid, p_name text, p_role text, p_active boolean) returns text language plpgsql security definer set search_path=public as $$
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if p_role not in ('admin','director','staff') then raise exception 'bad role'; end if;
  if p_id = auth.uid() and (p_role <> 'admin' or not p_active) then raise exception 'cannot demote self'; end if;
  update profiles set name=left(p_name,120), role=p_role, active=p_active where id=p_id;
  if not found then raise exception 'not found'; end if;
  perform log_event('แก้ไขผู้ใช้', p_role||' active='||p_active, 'profile', p_id::text); return 'ok'; end $$;
grant execute on function admin_update_profile(uuid,text,text,boolean) to authenticated;

-- ===== 11) Realtime =====
do $$ begin
  begin alter publication supabase_realtime add table audit_log; exception when others then null; end;
end $$;
