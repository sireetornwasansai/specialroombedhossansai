-- 4 หอ 53 ห้อง อัตรา 1,400 บาท และห้องสำรอง ตามข้อมูลห้องพิเศษ ปีงบ 2567–2569 (ระบบยังไม่เปิดใช้: ล้างห้องทดลองเดิม)
alter table rooms add column ward text generated always as (case when id ~ '^(MB6|MB7|F6|F7)-' then split_part(id,'-',1) end) stored;
alter table rooms add column reserve text check (reserve in ('extra','monk','gov'));

delete from rooms where id ~ '^[RSV][0-9]+$';
insert into rooms(id, type)
select w.ward || '-' || lpad(n::text, 2, '0'), 'special'
from (values ('MB6',14),('MB7',14),('F6',13),('F7',12)) w(ward, total), generate_series(1, w.total) n;
-- เลขห้องสำรองเป็นค่าตั้งต้น เปลี่ยนได้ในหน้ารายละเอียดห้อง
update rooms set reserve='extra' where id='MB6-14';
update rooms set reserve='monk'  where id='F6-13';
update rooms set reserve='gov'   where id in ('F7-11','F7-12');
delete from occupancy_log;

update room_types set active=false where code in ('shared','vip');
update room_types set name='ห้องพิเศษ', price=1400, sort=1,
  detail='บัตรทอง/ประกันสังคม จ่าย 1,000 บาท/วัน · ข้าราชการ/รัฐวิสาหกิจ (จ่ายตรง) จ่าย 200 บาท/วัน · อสม. ไม่เสียค่าห้อง · ครอบครัว อสม. ลด 50% · ชาวต่างชาติ 5,000 บาท/วัน'
where code='special';

-- กติกาจัดห้องอัตโนมัติ: อายุรกรรม → ตึกแสงเดือน (MB), สาขาอื่น → ตึก 7 ชั้น (F), ห้องสำรองให้เฉพาะผู้มีสิทธิ
create or replace function _room_fits(r rooms, b bookings, p_at timestamptz default now()) returns boolean
language sql stable set search_path=public as $$
  select case
    when r.reserve = 'extra' then false
    when r.reserve = 'monk' then coalesce(b.title = 'พระ', false)
    else (r.reserve is null
          or coalesce(b.insurance like 'ข้าราชการ%', false)
          or extract(hour from p_at at time zone 'Asia/Bangkok') >= 22
          or extract(hour from p_at at time zone 'Asia/Bangkok') < 8)
     and case
          when r.ward is null or coalesce(b.patient_type, 'อื่น ๆ') = 'อื่น ๆ' then true
          when b.patient_type = 'อายุรกรรม' then r.ward like 'MB%'
          else r.ward like 'F%' end
  end $$;
revoke execute on function _room_fits(rooms, bookings, timestamptz) from public, anon, authenticated;

do $$ declare d text; old text; new text; begin
  select pg_get_functiondef('_do(text,text)'::regprocedure) into d;
  old := 'where type=b.room_type and status=''free'' order by id limit 1';
  new := 'where type=b.room_type and status=''free'' and _room_fits(rooms, b)
        order by coalesce(reserve=''monk'' and b.title=''พระ'', false) desc, coalesce(reserve=''gov'' and b.insurance like ''ข้าราชการ%'', false) desc, (reserve is not null), id limit 1';
  if position(old in d) = 0 then raise exception '_do: pattern not found'; end if;
  execute replace(d, old, new);
  -- ข้อมูลจำลองใช้ประเภทห้องที่เปิดอยู่เท่านั้น
  for d in select pg_get_functiondef(oid) from pg_proc where proname in ('admin_seed_demo','admin_sim_step') and pronamespace='public'::regnamespace loop
    execute replace(d, '''shared'',''special'',''vip''', '''special'',''special'',''special''');
  end loop;
end $$;

create or replace function staff_set_room_reserve(p_id text, p_reserve text) returns text
language plpgsql security definer set search_path=public as $$
begin
  if app_role() is null or app_role() not in ('admin','staff') then raise exception 'forbidden'; end if;
  update rooms set reserve = nullif(p_reserve,'') where id = p_id;
  if not found then raise exception 'not found'; end if;
  perform log_event('กำหนดห้องสำรอง', coalesce(nullif(p_reserve,''),'ยกเลิกการสำรอง'), 'room', p_id);
  return 'ok'; end $$;
revoke execute on function staff_set_room_reserve(text, text) from public, anon;
grant execute on function staff_set_room_reserve(text, text) to authenticated;

-- ฟังก์ชันภายใน ไม่ให้เรียกจากหน้าเว็บ
revoke execute on function _room_clash(text, date, date, text) from public, anon, authenticated;
