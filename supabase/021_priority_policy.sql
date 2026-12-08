-- 021: ลำดับความสำคัญ 4 ระดับตามหลักเกณฑ์การจัดสรรเตียง (1 เร่งด่วน · 2 ย้ายจากวิกฤต · 3 นัดล่วงหน้า/สวัสดิการ · 4 ทั่วไป)
-- null = ระบบเดาจากข้อมูลการจอง (พระ=1, อสม./ผ่าตัด=3, อื่น ๆ=4)
alter table bookings add column if not exists priority smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='bookings'::regclass and conname='bookings_priority_check') then
    alter table bookings add constraint bookings_priority_check check (priority between 1 and 4);
  end if;
end $$;

create or replace function staff_set_booking_priority(p_code text, p_priority int) returns text
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(app_role(),'') not in ('admin','staff') then raise exception 'forbidden'; end if;
  if p_priority is not null and p_priority not between 1 and 4 then raise exception 'bad priority'; end if;
  update bookings set priority = p_priority where code = p_code and status in ('pending','approved','assigned');
  if not found then return 'stale'; end if;
  perform log_event('กำหนดลำดับความสำคัญคิว', coalesce(p_priority::text,'อัตโนมัติ'), 'booking', p_code);
  return 'ok'; end $$;
revoke execute on function staff_set_booking_priority(text, int) from public, anon;
grant execute on function staff_set_booking_priority(text, int) to authenticated;
