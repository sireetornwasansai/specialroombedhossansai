-- 012: รีเซ็ตรหัสผ่านทางอีเมล
-- ล็อกอินของระบบใช้ <username>@bed.sansai.local (อีเมลปลอม ส่งเมลไม่ได้) จึงเก็บ "อีเมลจริง" แยกไว้ที่ contact_email ตอนสมัคร
-- ขั้นตอน: หน้า "ลืมรหัสผ่าน" → Edge Function password-reset (service_role) สร้างโทเคนแล้วส่งลิงก์ไปที่ contact_email
--          → หน้า #/reset/<token> เรียก complete_password_reset() ตั้งรหัสใหม่ (โทเคนใช้ได้ครั้งเดียว อายุ 30 นาที เก็บเฉพาะค่าแฮช)
alter table public.signup_requests add column if not exists contact_email text;
alter table public.profiles add column if not exists contact_email text;

create table if not exists public.password_resets (
  id bigserial primary key, user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique, expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now());
alter table public.password_resets enable row level security;
revoke all on public.password_resets from anon, authenticated;

-- (service_role เท่านั้น) สร้างโทเคนให้ username; ไม่พบ/ถูกระงับ/ไม่มีอีเมล/ขอถี่เกิน → ไม่คืนแถว (ผู้เรียกตอบหน้าเว็บแบบเดียวกันเสมอ กันเดาชื่อผู้ใช้)
create or replace function public.create_password_reset(p_username text)
returns table(email text, token text, display_name text) language plpgsql security definer set search_path = public, extensions as $$
declare un text := lower(trim(coalesce(p_username,''))); pr profiles; tk text;
begin
  select * into pr from profiles where username = un and active is not false and nullif(trim(contact_email),'') is not null;
  if not found then return; end if;
  if (select count(*) from password_resets where user_id = pr.id and created_at > now() - interval '1 hour') >= 3 then return; end if;
  update password_resets set used_at = now() where user_id = pr.id and used_at is null;
  tk := encode(gen_random_bytes(32), 'hex');
  insert into password_resets(user_id, token_hash, expires_at) values (pr.id, encode(digest(tk, 'sha256'), 'hex'), now() + interval '30 minutes');
  return query select pr.contact_email, tk, coalesce(pr.name, pr.username);
end $$;
revoke all on function public.create_password_reset(text) from public, anon, authenticated;
grant execute on function public.create_password_reset(text) to service_role;

-- ตั้งรหัสใหม่ด้วยโทเคนจากอีเมล (เรียกจากหน้าเว็บโดยยังไม่ล็อกอิน)
create or replace function public.complete_password_reset(p_token text, p_password text)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare r password_resets;
begin
  if length(coalesce(p_password,'')) < 8 or length(p_password) > 72 then raise exception 'bad password'; end if;
  select * into r from password_resets where token_hash = encode(digest(coalesce(p_token,''), 'sha256'), 'hex') and used_at is null and expires_at > now() for update;
  if not found then raise exception 'invalid token'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now() where id = r.user_id;
  update password_resets set used_at = now() where user_id = r.user_id and used_at is null;
  delete from auth.sessions where user_id = r.user_id;  -- ออกจากระบบทุกอุปกรณ์
  return 'ok';
end $$;
revoke all on function public.complete_password_reset(text, text) from public;
grant execute on function public.complete_password_reset(text, text) to anon, authenticated;

-- สมัครใช้งาน: เพิ่มอีเมลจริง (บังคับ)
drop function if exists public.submit_signup_request(text,text,text,text,text,text,text,text);
create or replace function public.submit_signup_request(p_username text, p_title text, p_fname text, p_lname text, p_position text, p_dept text, p_usage text, p_photo text default null, p_email text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); un text := lower(trim(coalesce(p_username,''))); rid bigint; f text := trim(coalesce(p_fname,'')); l text := trim(coalesce(p_lname,'')); em text := lower(trim(coalesce(p_email,'')));
begin
  if u is null then raise exception 'login required'; end if;
  if exists (select 1 from profiles where id = u) then raise exception 'already member'; end if;
  if un !~ '^[a-z0-9._-]{3,30}$' then raise exception 'bad username'; end if;
  if em !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or length(em) > 254 then raise exception 'bad email'; end if;
  if length(f) < 1 or length(l) < 1 or length(f) > 80 or length(l) > 80 then raise exception 'bad name'; end if;
  if length(trim(coalesce(p_position,''))) < 2 or length(trim(coalesce(p_dept,''))) < 2 then raise exception 'bad position'; end if;
  if length(trim(coalesce(p_usage,''))) < 5 or length(p_usage) > 600 then raise exception 'bad usage'; end if;
  if p_photo is not null and p_photo not like u::text||'/%' then raise exception 'bad photo'; end if;
  if exists (select 1 from profiles where username = un) or exists (select 1 from signup_requests where username = un and user_id <> u) then raise exception 'username taken'; end if;
  select id into rid from staff_roster where name_key = _name_key(f, l) limit 1;
  insert into signup_requests(user_id, username, title, first_name, last_name, position, department, usage_note, photo_path, roster_id, contact_email)
  values (u, un, left(trim(coalesce(p_title,'')),30), f, l, left(trim(p_position),160), left(trim(p_dept),160), trim(p_usage), p_photo, rid, em)
  on conflict (user_id) do update set username=excluded.username, title=excluded.title, first_name=excluded.first_name, last_name=excluded.last_name,
    position=excluded.position, department=excluded.department, usage_note=excluded.usage_note, photo_path=coalesce(excluded.photo_path, signup_requests.photo_path),
    roster_id=excluded.roster_id, contact_email=excluded.contact_email, status='pending', review_note=null, reviewed_by=null, reviewed_at=null, created_at=now()
  where signup_requests.status <> 'approved';
  return 'ok'; end $$;
grant execute on function public.submit_signup_request(text,text,text,text,text,text,text,text,text) to authenticated;

-- อนุมัติ: คัดลอกอีเมลไปที่โปรไฟล์
create or replace function public.admin_review_signup(p_id bigint, p_approve boolean, p_role text default 'staff', p_note text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare r signup_requests; role_ text := coalesce(nullif(p_role,''),'staff');
begin
  if app_role() is distinct from 'admin' then raise exception 'forbidden'; end if;
  select * into r from signup_requests where id = p_id for update;
  if not found then raise exception 'not found'; end if;
  if r.status = 'approved' then return 'stale'; end if;
  if p_approve then
    if role_ not in ('admin','staff','director') then raise exception 'bad role'; end if;
    insert into profiles(id, role, name, username, active, title, position, department, usage_note, photo_path, contact_email)
    values (r.user_id, role_, trim(coalesce(r.title,'')||r.first_name||' '||r.last_name), r.username, true, r.title, r.position, r.department, r.usage_note, r.photo_path, r.contact_email)
    on conflict (id) do update set role=excluded.role, name=excluded.name, username=excluded.username, active=true, title=excluded.title,
      position=excluded.position, department=excluded.department, usage_note=excluded.usage_note, photo_path=excluded.photo_path, contact_email=coalesce(excluded.contact_email, profiles.contact_email);
    update signup_requests set status='approved', review_note=left(p_note,300), reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
    perform log_event('อนุมัติผู้สมัครใช้งาน', r.username||' → '||role_, 'user', r.user_id::text);
  else
    update signup_requests set status='rejected', review_note=left(p_note,300), reviewed_by=auth.uid(), reviewed_at=now() where id=p_id;
    perform log_event('ปฏิเสธผู้สมัครใช้งาน', r.username, 'user', r.user_id::text);
  end if;
  return 'ok'; end $$;

-- โปรไฟล์ของฉัน: เพิ่มการตั้ง/แก้อีเมลสำหรับรีเซ็ตรหัสผ่าน (บัญชีเดิมที่ยังไม่มีอีเมลเข้ามาเพิ่มเองได้)
drop function if exists public.update_my_profile(text,text,text,text,text,boolean);
create or replace function public.update_my_profile(p_name text, p_title text, p_position text, p_dept text, p_photo text default null, p_clear_photo boolean default false, p_email text default null)
returns text language plpgsql security definer set search_path = public as $$
declare u uuid := auth.uid(); nm text := trim(coalesce(p_name,'')); em text := lower(trim(coalesce(p_email,'')));
begin
  if u is null then raise exception 'login required'; end if;
  if not exists (select 1 from profiles where id = u and active is not false) then raise exception 'forbidden'; end if;
  if length(nm) < 2 or length(nm) > 120 then raise exception 'bad name'; end if;
  if length(trim(coalesce(p_position,''))) > 160 or length(trim(coalesce(p_dept,''))) > 160 or length(trim(coalesce(p_title,''))) > 30 then raise exception 'bad position'; end if;
  if p_photo is not null and p_photo not like u::text || '/%' then raise exception 'bad photo'; end if;
  if em <> '' and (em !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' or length(em) > 254) then raise exception 'bad email'; end if;
  update profiles set name = nm, title = nullif(left(trim(coalesce(p_title,'')),30),''), position = nullif(left(trim(coalesce(p_position,'')),160),''),
    department = nullif(left(trim(coalesce(p_dept,'')),160),''), contact_email = case when p_email is null then contact_email else nullif(em,'') end,
    photo_path = case when p_clear_photo then null else coalesce(p_photo, photo_path) end
  where id = u;
  perform log_event('แก้ไขโปรไฟล์ของตนเอง', case when p_photo is not null then 'เปลี่ยนรูป' else '' end, 'profile', u::text);
  return 'ok';
end $$;
revoke all on function public.update_my_profile(text,text,text,text,text,boolean,text) from public, anon;
grant execute on function public.update_my_profile(text,text,text,text,text,boolean,text) to authenticated;
