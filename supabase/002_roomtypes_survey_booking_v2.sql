-- รันครั้งเดียวใน Supabase → SQL Editor
alter table bookings add column if not exists title text, add column if not exists insurance text,
  add column if not exists ward text, add column if not exists booker_name text, add column if not exists booker_smc boolean;

create table if not exists room_types(code text primary key, name text not null, price int not null default 0,
  detail text, image_url text, sort int default 0, active boolean default true);
insert into room_types(code,name,price,sort) values('shared','ห้องพิเศษรวม',800,1),('special','ห้องพิเศษ',1600,2),('vip','ห้อง VIP',2400,3) on conflict do nothing;
alter table room_types enable row level security;
create policy "public read room_types" on room_types for select to anon, authenticated using (active);
create policy "admin write room_types" on room_types for all to authenticated using (app_role()='admin') with check (app_role()='admin');
grant select on room_types to anon, authenticated; grant insert, update, delete on room_types to authenticated;

insert into storage.buckets(id,name,public) values('room-images','room-images',true) on conflict do nothing;
create policy "public read room images" on storage.objects for select using (bucket_id='room-images');
create policy "admin upload room images" on storage.objects for insert to authenticated with check (bucket_id='room-images' and app_role()='admin');
create policy "admin update room images" on storage.objects for update to authenticated using (bucket_id='room-images' and app_role()='admin');
create policy "admin delete room images" on storage.objects for delete to authenticated using (bucket_id='room-images' and app_role()='admin');

create or replace function create_booking_v2(p_title text,p_fname text,p_lname text,p_insurance text,p_ward text,p_date date,
  p_type text,p_bname text,p_smc boolean,p_phone text) returns text language plpgsql security definer set search_path=public as $$
declare c text; begin
  if p_date < current_date or p_date > current_date + 7 then raise exception 'bad date'; end if;
  if length(trim(p_fname))<1 or length(trim(p_lname))<1 then raise exception 'bad name'; end if;
  if p_phone !~ '^[0-9]{10}$' then raise exception 'check constraint phone'; end if;
  insert into bookings(patient,phone,room_type,expected_date,reason,title,insurance,ward,booker_name,booker_smc)
  values(left(trim(p_title||' '||p_fname||' '||p_lname),120),p_phone,p_type,p_date,'จองออนไลน์',p_title,p_insurance,p_ward,left(p_bname,120),p_smc)
  returning code into c; return c; end $$;
grant execute on function create_booking_v2 to anon, authenticated;

create table if not exists surveys(id bigserial primary key, created_at timestamptz default now(), user_type text not null,
  ratings jsonb not null, comment text);
alter table surveys enable row level security;
create policy "staff read surveys" on surveys for select to authenticated using (app_role() is not null);
grant select on surveys to authenticated;
create or replace function submit_survey(p_user_type text,p_ratings jsonb,p_comment text) returns void language plpgsql security definer set search_path=public as $$
begin insert into surveys(user_type,ratings,comment) values(p_user_type,p_ratings,left(p_comment,1000)); end $$;
grant execute on function submit_survey to anon, authenticated;
