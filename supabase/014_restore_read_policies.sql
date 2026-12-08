-- 014: กู้คืนนโยบายอ่านข้อมูล (RLS) ของตารางหลักระบบจองห้อง ที่ถูกลบหายไปจากฐานข้อมูล
-- อาการ: เจ้าหน้าที่ล็อกอินแล้วไม่เห็นห้อง/การจอง และหน้าแรกไม่เห็นประเภทห้อง (ตอบกลับเป็น [] ทุกครั้ง)
-- สาเหตุที่เป็นไปได้: มีสคริปต์ของระบบอื่นในโปรเจกต์เดียวกัน (ชุดตาราง sm_* / นโยบายชื่อ p_*) ล้างนโยบายในสคีมา public
-- นิยามด้านล่างคัดจากไมเกรชันต้นฉบับของระบบนี้ (init_bed_booking, demo_mode_occupancy_log, admin_features..., consent_calendar_staffbook)
-- และ supabase/007_signup_roster_clear.sql ไม่มีการเปิดสิทธิ์เพิ่มจากเดิม · รันซ้ำได้
drop policy if exists "staff read rooms" on public.rooms;
create policy "staff read rooms" on public.rooms for select to authenticated using (app_role() is not null);
drop policy if exists "staff read bookings" on public.bookings;
create policy "staff read bookings" on public.bookings for select to authenticated using (app_role() is not null);
drop policy if exists "staff read prep" on public.prep_log;
create policy "staff read prep" on public.prep_log for select to authenticated using (app_role() is not null);
drop policy if exists "staff read occ" on public.occupancy_log;
create policy "staff read occ" on public.occupancy_log for select to authenticated using (app_role() is not null);

-- หมายเหตุ: ผู้เข้าชมทั่วไป (anon) เรียก app_role() ไม่ได้ จึงแยกเป็น 2 นโยบาย (ฝั่ง anon ไม่เรียกฟังก์ชัน)
drop policy if exists "public read room_types" on public.room_types;
create policy "public read room_types" on public.room_types for select to anon using (active);
drop policy if exists "staff read room_types" on public.room_types;
create policy "staff read room_types" on public.room_types for select to authenticated using (active or app_role() = 'admin');
drop policy if exists "admin write room_types" on public.room_types;
create policy "admin write room_types" on public.room_types for all to authenticated using (app_role() = 'admin') with check (app_role() = 'admin');

drop policy if exists "public read settings" on public.app_settings;
create policy "public read settings" on public.app_settings for select to anon, authenticated using (true);
drop policy if exists "admin write settings" on public.app_settings;
create policy "admin write settings" on public.app_settings for all to authenticated using (app_role() = 'admin') with check (app_role() = 'admin');

drop policy if exists "admin read audit" on public.audit_log;
create policy "admin read audit" on public.audit_log for select to authenticated using (app_role() = 'admin');
drop policy if exists "staff read surveys" on public.surveys;
create policy "staff read surveys" on public.surveys for select to authenticated using (app_role() is not null);
drop policy if exists "admin read consent" on public.consent_log;
create policy "admin read consent" on public.consent_log for select to authenticated using (app_role() = 'admin');

drop policy if exists roster_admin_read on public.staff_roster;
create policy roster_admin_read on public.staff_roster for select to authenticated using (app_role() = 'admin');
drop policy if exists signup_admin_read on public.signup_requests;
create policy signup_admin_read on public.signup_requests for select to authenticated using (app_role() = 'admin');
drop policy if exists signup_own_read on public.signup_requests;
create policy signup_own_read on public.signup_requests for select to authenticated using (user_id = auth.uid());
