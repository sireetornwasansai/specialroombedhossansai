-- 007: แก้สมัครใช้งานไม่ได้ (400 email_address_invalid / 429 over_email_send_rate_limit)
-- สาเหตุ: auth.signUp() ปฏิเสธโดเมน @bed.sansai.local (.local ไม่ใช่โดเมนจริง) และพยายามส่งอีเมลยืนยันจนติดโควตา
-- ทางแก้: สร้างบัญชีผ่านฟังก์ชันนี้ (ไม่ส่งอีเมล, ยืนยันแล้วทันที) แล้วให้หน้าสมัครเรียก signInWithPassword ต่อ
-- (รันไปแล้วบนโปรเจกต์ผ่าน MCP — ไฟล์นี้เก็บไว้เพื่อ deploy ซ้ำ)
create or replace function public.create_signup_account(p_username text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare un text := lower(trim(coalesce(p_username,''))); em text; uid uuid; ex uuid;
begin
  if un !~ '^[a-z0-9._-]{3,30}$' then raise exception 'bad username'; end if;
  if length(coalesce(p_password,'')) < 8 or length(p_password) > 72 then raise exception 'bad password'; end if;
  em := un || '@bed.sansai.local';
  if (select count(*) from auth.users u where u.created_at > now() - interval '1 hour' and not exists (select 1 from profiles p where p.id = u.id)) >= 40 then raise exception 'too many requests'; end if;
  if exists (select 1 from profiles where username = un) then raise exception 'username taken'; end if;
  select id into ex from auth.users where email = em;
  if ex is not null then
    if exists (select 1 from profiles where id = ex) or exists (select 1 from signup_requests where user_id = ex) then raise exception 'username taken'; end if;
    update auth.users set encrypted_password = crypt(p_password, gen_salt('bf', 10)), updated_at = now() where id = ex;
    return 'ok';
  end if;
  if exists (select 1 from signup_requests where username = un) then raise exception 'username taken'; end if;
  uid := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em, crypt(p_password, gen_salt('bf', 10)), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid::text, uid, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());
  return 'ok';
end $$;
revoke all on function public.create_signup_account(text, text) from public;
grant execute on function public.create_signup_account(text, text) to anon, authenticated;
