-- 026: ล็อกอินได้ทั้ง username และอีเมลที่ใช้สมัคร
-- หน้าเว็บส่งอีเมลมาถามฟังก์ชันนี้ ถ้าตรงกับบัญชีเดียวจะได้ username กลับไป แล้วล็อกอินด้วย username@bed.sansai.local
-- คืนเฉพาะ username (ไม่คืนอีเมล) และคืนก็ต่อเมื่อพบบัญชีเดียวเท่านั้น (อีเมลซ้ำหลายบัญชี = null)
create or replace function public.resolve_login_username(p_email text) returns text
language sql stable security definer set search_path = public, auth as $$
  with m as (
    select p.username from public.profiles p where lower(trim(p.contact_email)) = lower(trim(p_email))
    union
    select r.username from public.signup_requests r where lower(trim(r.contact_email)) = lower(trim(p_email))
  )
  select case when count(*) = 1 then max(m.username) end
  from m
  where m.username is not null and length(coalesce(p_email,'')) between 5 and 254
    and exists (select 1 from auth.users u where lower(u.email) = lower(m.username) || '@bed.sansai.local');
$$;
revoke all on function public.resolve_login_username(text) from public;
grant execute on function public.resolve_login_username(text) to anon, authenticated;
