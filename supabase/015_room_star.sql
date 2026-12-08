-- 015: ติดดาวเคสที่ต้องดูแลเป็นพิเศษ (เก็บที่ห้อง · ใช้ได้ทั้งห้อง "จองไว้" และ "มีผู้พัก")
-- ดาวหลุดอัตโนมัติเมื่อห้องออกจากสถานะจองไว้/มีผู้พัก (ว่าง/เตรียมห้อง/ปรับปรุง/ปิดใช้งาน) จึงไม่ติดข้ามไปยังผู้พักคนถัดไป
alter table public.rooms add column if not exists starred boolean not null default false;
alter table public.rooms add column if not exists star_note text;
alter table public.rooms add column if not exists starred_at timestamptz;
alter table public.rooms add column if not exists starred_by uuid;

create or replace function public.rooms_clear_star() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and new.status::text not in ('reserved','occupied') and old.starred then
    new.starred := false; new.star_note := null; new.starred_at := null; new.starred_by := null;
  end if;
  return new;
end $$;
drop trigger if exists rooms_clear_star on public.rooms;
create trigger rooms_clear_star before update on public.rooms for each row execute function public.rooms_clear_star();

-- ติด/ถอดดาว (เฉพาะแอดมิน/เจ้าหน้าที่) · p_note ไม่บังคับ ไม่เกิน 200 ตัวอักษร
create or replace function public.staff_set_room_star(p_room text, p_star boolean, p_note text default null)
returns text language plpgsql security definer set search_path = public as $$
declare r rooms; nt text := nullif(left(trim(coalesce(p_note,'')), 200), '');
begin
  if coalesce(app_role(), '') not in ('admin','staff') then raise exception 'forbidden'; end if;
  select * into r from rooms where id = p_room for update;
  if not found then raise exception 'not found'; end if;
  if coalesce(p_star, false) then
    if r.status::text not in ('reserved','occupied') then raise exception 'not in use'; end if;
    update rooms set starred = true, star_note = nt, starred_at = case when r.starred then r.starred_at else now() end,
      starred_by = case when r.starred then r.starred_by else auth.uid() end where id = p_room;
    perform log_event('ติดดาวเคสพิเศษ', p_room || coalesce(' · ' || nt, ''), 'room', p_room);
  else
    update rooms set starred = false, star_note = null, starred_at = null, starred_by = null where id = p_room;
    perform log_event('ถอดดาวเคสพิเศษ', p_room, 'room', p_room);
  end if;
  return 'ok';
end $$;
revoke all on function public.staff_set_room_star(text, boolean, text) from public, anon;
grant execute on function public.staff_set_room_star(text, boolean, text) to authenticated;
