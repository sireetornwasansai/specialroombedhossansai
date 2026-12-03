-- 007: สมัครเข้าใช้งาน (คำขอ → แอดมินตรวจกับรายชื่อบุคลากร → อนุมัติ) · รูปโปรไฟล์ · ล้างข้อมูลจำลองที่ไม่ล้มเมื่อมีข้อมูลจริง
-- รันหลัง 006 — รันซ้ำได้ ไม่ลบข้อมูลเดิม
-- หมายเหตุ: ห้ามใส่รายชื่อบุคลากร (ชื่อ/เลขบัตร/เบอร์) ลงในไฟล์ SQL หรือ repo — นำเข้าผ่านหน้า “ผู้ใช้งาน → รายชื่อบุคลากร” ในระบบ (แอดมินเท่านั้น)
-- ก่อนใช้: Supabase → Authentication → Sign In / Providers → เปิด "Allow new users to sign up" และปิด "Confirm email"
--         (อีเมลของระบบเป็นรูปแบบ ชื่อผู้ใช้@bed.sansai.local จึงยืนยันทางอีเมลไม่ได้ — บัญชีใหม่จะ “ยังเข้าระบบไม่ได้” จนกว่าแอดมินอนุมัติ)

-- ===== 1) ล้างข้อมูลจำลองในฐานข้อมูลจริง (แทน admin_clear_demo ที่ error 400 เมื่อมีข้อมูลจริงอยู่) =====
create or replace function admin_clear_demo_v2() returns text
language plpgsql security definer set search_path=public as $$
declare n int; real_exists boolean;
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  perform set_config('app.demo','true',true);
  select count(*) into n from bookings where is_demo;
  select exists(select 1 from bookings where not is_demo) into real_exists;
  create temp table _demo_rooms on commit drop as select distinct room_id from bookings where is_demo and room_id is not null;
  delete from bookings where is_demo;
  delete from prep_log where is_demo;
  delete from occupancy_log where is_demo;
  if real_exists then   -- มีข้อมูลจริง: รีเซ็ตเฉพาะห้องที่เคยผูกกับรายการจำลอง
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null where id in (select room_id from _demo_rooms);
  else
    update rooms set status='free', since=now(), hold_phone=null, hold_staff=false, hold_patient=null, hold_hn=null, hold_at=null;
  end if;
  insert into occupancy_log(total,occupied,is_demo) select count(*), count(*) filter (where status='occupied'), false from rooms;
  return 'ok:'||n; end $$;
grant execute on function admin_clear_demo_v2() to authenticated;

-- ===== 2) รายชื่อบุคลากร (ใช้ตรวจสอบผู้สมัคร) — เฉพาะแอดมินอ่านได้; ไม่เก็บเลขบัตร/เบอร์โทร/วันเกิด =====
create table if not exists staff_roster(
  id bigserial primary key, title text, first_name text not null, last_name text not null, position text, department text, emp_type text,
  name_key text not null, imported_at timestamptz not null default now());
create index if not exists staff_roster_key on staff_roster(name_key);
alter table staff_roster enable row level security;
drop policy if exists roster_admin_read on staff_roster;
create policy roster_admin_read on staff_roster for select to authenticated using (app_role() = 'admin');

create or replace function _name_key(f text, l text) returns text language sql immutable as
$$ select lower(regexp_replace(coalesce(f,'')||coalesce(l,''), '\s+', '', 'g')) $$;

create or replace function admin_import_roster(p_rows jsonb, p_replace boolean default true) returns int
language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 5000 then raise exception 'bad rows'; end if;
  if p_replace then delete from staff_roster; end if;
  insert into staff_roster(title, first_name, last_name, position, department, emp_type, name_key)
  select left(trim(coalesce(x.title,'')),30), left(trim(x.first_name),80), left(trim(x.last_name),80), left(trim(coalesce(x.position,'')),160),
         left(trim(coalesce(x.department,'')),160), left(trim(coalesce(x.emp_type,'')),40), _name_key(x.first_name, x.last_name)
  from jsonb_to_recordset(p_rows) as x(title text, first_name text, last_name text, position text, department text, emp_type text)
  where length(trim(coalesce(x.first_name,''))) > 0 and length(trim(coalesce(x.last_name,''))) > 0;
  get diagnostics n = row_count;
  perform log_event('นำเข้ารายชื่อบุคลากร', n||' รายการ', 'roster', null);
  return n; end $$;
grant execute on function admin_import_roster(jsonb, boolean) to authenticated;

-- รายชื่อกลุ่มงาน/แผนก (ไม่ระบุตัวบุคคล) ให้หน้าสมัครเลือก
create or replace function public_departments() returns text[]
language sql stable security definer set search_path=public as
$$ select coalesce(array_agg(d order by d), '{}') from (select distinct department d from staff_roster where coalesce(department,'') <> '') t $$;
grant execute on function public_departments() to anon, authenticated;

-- ===== 3) ข้อมูลเพิ่มในโปรไฟล์ =====
alter table profiles add column if not exists title text;
alter table profiles add column if not exists position text;
alter table profiles add column if not exists department text;
alter table profiles add column if not exists usage_note text;
alter table profiles add column if not exists photo_path text;

-- ===== 4) คำขอสมัคร =====
create table if not exists signup_requests(
  id bigserial primary key, user_id uuid not null unique references auth.users(id) on delete cascade, username text not null,
  title text, first_name text not null, last_name text not null, position text not null, department text not null, usage_note text not null, photo_path text,
  roster_id bigint references staff_roster(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note text, reviewed_by uuid, reviewed_at timestamptz, created_at timestamptz not null default now());
alter table signup_requests enable row level security;
drop policy if exists signup_admin_read on signup_requests; drop policy if exists signup_own_read on signup_requests;
create policy signup_admin_read on signup_requests for select to authenticated using (app_role() = 'admin');
create policy signup_own_read on signup_requests for select to authenticated using (user_id = auth.uid());

create or replace function submit_signup_request(p_username text, p_title text, p_fname text, p_lname text, p_position text, p_dept text, p_usage text, p_photo text default null) returns text
language plpgsql security definer set search_path=public as $$
declare u uuid := auth.uid(); un text := lower(trim(coalesce(p_username,''))); rid bigint; f text := trim(coalesce(p_fname,'')); l text := trim(coalesce(p_lname,''));
begin
  if u is null then raise exception 'login required'; end if;
  if exists (select 1 from profiles where id = u) then raise exception 'already member'; end if;
  if un !~ '^[a-z0-9._-]{3,30}$' then raise exception 'bad username'; end if;
  if length(f) < 1 or length(l) < 1 or length(f) > 80 or length(l) > 80 then raise exception 'bad name'; end if;
  if length(trim(coalesce(p_position,''))) < 2 or length(trim(coalesce(p_dept,''))) < 2 then raise exception 'bad position'; end if;
  if length(trim(coalesce(p_usage,''))) < 5 or length(p_usage) > 600 then raise exception 'bad usage'; end if;
  if p_photo is not null and p_photo not like u::text||'/%' then raise exception 'bad photo'; end if;
  if exists (select 1 from profiles where username = un) or exists (select 1 from signup_requests where username = un and user_id <> u) then raise exception 'username taken'; end if;
  select id into rid from staff_roster where name_key = _name_key(f, l) limit 1;
  insert into signup_requests(user_id, username, title, first_name, last_name, position, department, usage_note, photo_path, roster_id)
  values (u, un, left(trim(coalesce(p_title,'')),30), f, l, left(trim(p_position),160), left(trim(p_dept),160), trim(p_usage), p_photo, rid)
  on conflict (user_id) do update set username=excluded.username, title=excluded.title, first_name=excluded.first_name, last_name=excluded.last_name,
    position=excluded.position, department=excluded.department, usage_note=excluded.usage_note, photo_path=coalesce(excluded.photo_path, signup_requests.photo_path),
    roster_id=excluded.roster_id, status='pending', review_note=null, reviewed_by=null, reviewed_at=null, created_at=now()
  where signup_requests.status <> 'approved';
  return 'ok'; end $$;
grant execute on function submit_signup_request(text,text,text,text,text,text,text,text) to authenticated;

create or replace function my_signup_status() returns jsonb language sql stable security definer set search_path=public as
$$ select to_jsonb(t) from (select status, review_note from signup_requests where user_id = auth.uid()) t $$;
grant execute on function my_signup_status() to authenticated;

create or replace function admin_review_signup(p_id bigint, p_approve boolean, p_role text default 'staff', p_note text default null) returns text
language plpgsql security definer set search_path=public as $$
declare r signup_requests; role_ text := coalesce(nullif(p_role,''),'staff');
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  select * into r from signup_requests where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if r.status = 'approved' then return 'stale'; end if;
  if p_approve then
    if role_ not in ('admin','staff','director') then raise exception 'bad role'; end if;
    insert into profiles(id, role, name, username, active, title, position, department, usage_note, photo_path)
    values (r.user_id, role_, trim(coalesce(r.title,'')||r.first_name||' '||r.last_name), r.username, true, r.title, r.position, r.department, r.usage_note, r.photo_path)
    on conflict (id) do update set role=excluded.role, name=excluded.name, username=excluded.username, active=true, title=excluded.title,
      position=excluded.position, department=excluded.department, usage_note=excluded.usage_note, photo_path=excluded.photo_path;
    update signup_requests set status='approved', review_note=left(p_note,300), reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
    perform log_event('อนุมัติผู้สมัครใช้งาน', r.username||' → '||role_, 'user', r.user_id::text);
  else
    update signup_requests set status='rejected', review_note=left(p_note,300), reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
    perform log_event('ปฏิเสธผู้สมัครใช้งาน', r.username, 'user', r.user_id::text);
  end if;
  return 'ok'; end $$;
grant execute on function admin_review_signup(bigint, boolean, text, text) to authenticated;

-- ===== 5) รูปผู้สมัคร (bucket ส่วนตัว: เจ้าของโฟลเดอร์ + แอดมินเท่านั้นที่เห็น) =====
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('signup-photos','signup-photos',false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=2097152, allowed_mime_types=array['image/jpeg','image/png','image/webp'];
drop policy if exists signup_photo_ins on storage.objects; drop policy if exists signup_photo_upd on storage.objects; drop policy if exists signup_photo_sel on storage.objects;
create policy signup_photo_ins on storage.objects for insert to authenticated with check (bucket_id='signup-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy signup_photo_upd on storage.objects for update to authenticated using (bucket_id='signup-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy signup_photo_sel on storage.objects for select to authenticated using (bucket_id='signup-photos' and ((storage.foldername(name))[1] = auth.uid()::text or app_role() = 'admin'));
