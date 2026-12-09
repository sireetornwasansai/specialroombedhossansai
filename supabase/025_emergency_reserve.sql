-- 025: เตียงสำรองฉุกเฉิน (20–30%) + ปุ่มเปิดเตียงสำรองพร้อมเหตุผล (รันซ้ำได้)
begin;
alter table public.rooms drop constraint if exists rooms_reserve_check;
alter table public.rooms add constraint rooms_reserve_check check (reserve in ('extra','monk','gov','emergency'));
alter table public.rooms
  add column if not exists reserve_opened_at timestamptz,
  add column if not exists reserve_opened_by text,
  add column if not exists reserve_open_reason text;

-- ใช้ห้องแล้ว หรือเปลี่ยนประเภทการสำรอง = การเปิดครั้งนั้นสิ้นสุด ห้องกลับเป็นสำรองเมื่อว่างอีกครั้ง
create or replace function public._reserve_reset() returns trigger language plpgsql set search_path=public as $$
begin
  if new.status <> 'free' or new.reserve is distinct from 'emergency' then
    new.reserve_opened_at := null; new.reserve_opened_by := null; new.reserve_open_reason := null;
  end if;
  return new; end $$;
drop trigger if exists rooms_reserve_reset on public.rooms;
create trigger rooms_reserve_reset before update on public.rooms for each row execute function public._reserve_reset();

-- สำรองฉุกเฉิน: จัดได้เมื่อเป็นคิวลำดับ 1–2, ถูกเปิดโดยเจ้าหน้าที่ประสาน, หรือช่วง 22.00–08.00 น.
create or replace function public._room_fits(r rooms, b bookings, p_at timestamptz default now()) returns boolean
language sql stable set search_path=public as $$
  select case
    when r.reserve = 'extra' then false
    when r.reserve = 'monk' then coalesce(b.title = 'พระ', false)
    else (r.reserve is null
          or extract(hour from p_at at time zone 'Asia/Bangkok') >= 22
          or extract(hour from p_at at time zone 'Asia/Bangkok') < 8
          or (r.reserve = 'gov' and coalesce(b.insurance like 'ข้าราชการ%', false))
          or (r.reserve = 'emergency' and (r.reserve_opened_at is not null
                or coalesce(b.priority, case when b.title = 'พระ' then 1 else 4 end) <= 2)))
     and case
          when r.ward is null or coalesce(b.patient_type, 'อื่น ๆ') = 'อื่น ๆ' then true
          when b.patient_type = 'อายุรกรรม' then r.ward like 'MB%' or _central_open(r.ward, p_at)
          else r.ward like 'F%' or _central_open(r.ward, p_at) end
  end $$;

-- เปิด/ปิด: แอดมิน หรือเจ้าหน้าที่ส่วนกลาง (ไม่ได้ประจำหอ) · การเปิดต้องมีเหตุผล
create or replace function public.staff_open_reserve(p_id text, p_open boolean, p_reason text default null) returns text
language plpgsql security definer set search_path=public as $$
declare p profiles; why text := trim(coalesce(p_reason,''));
begin
  select * into p from profiles where id = auth.uid() and coalesce(active,true);
  if not found or not (p.role = 'admin' or (p.role = 'staff' and nullif(p.unit,'') is null)) then raise exception 'forbidden'; end if;
  if p_open and length(why) < 5 then raise exception 'reason required'; end if;
  update rooms set
      reserve_opened_at = case when p_open then now() end,
      reserve_opened_by = case when p_open then coalesce(p.name, p.username) end,
      reserve_open_reason = case when p_open then left(why,300) end
    where id = p_id and reserve = 'emergency' and status = 'free' and (reserve_opened_at is null) = p_open;
  if not found then return 'stale'; end if;
  perform log_event(case when p_open then 'เปิดเตียงสำรองฉุกเฉิน' else 'ปิดเตียงสำรองฉุกเฉิน' end, left(why,300), 'room', p_id);
  return 'ok'; end $$;
revoke execute on function public.staff_open_reserve(text, boolean, text) from public, anon;
grant execute on function public.staff_open_reserve(text, boolean, text) to authenticated;

-- ตั้งห้องสำรองฉุกเฉิน 7 ห้อง รวมกับสำรองเดิม 4 = 11/53 (21%) ทำครั้งเดียวเมื่อยังไม่มี
update public.rooms set reserve = 'emergency'
 where id in (
   select id from (select id, ward, row_number() over (partition by ward order by id desc) n
                     from public.rooms where reserve is null and status = 'free') x
    where n <= case when ward = 'F7' then 1 else 2 end)
   and not exists (select 1 from public.rooms where reserve = 'emergency');
commit;
notify pgrst, 'reload schema';
