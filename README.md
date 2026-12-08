# SANSAI Special Room Booking (React + Vite + Supabase)

หน้าแรก (landing) ตามเทมเพลต Summit Teams: จอง · ติดตามสถานะ · แบบสำรวจ อยู่ในหน้าเดียว ใช้รูปและโลโก้โรงพยาบาลสันทราย
หลังบ้าน: เมนู WORKSPACE / INSIGHTS / ADMIN ตามระบบ SANSAI Strategy & Plan (เฉพาะฟังก์ชัน)

## รันและ deploy
```bash
npm install && npm run dev      # พัฒนา
npm run build                   # ได้โฟลเดอร์ dist (Vercel: Framework = Vite)
```
ตัวแปร (ไม่บังคับ): `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` (publishable key เท่านั้น), `VITE_TURNSTILE_SITEKEY`

## ฐานข้อมูล — รันใน Supabase SQL Editor ตามลำดับ
1. `supabase/002_roomtypes_survey_booking_v2.sql`
2. `supabase/003_admin_features.sql`  (audit, ตั้งค่า, ย้ายสถานะเตียง, จัดการผู้ใช้)
3. `supabase/004_admin_rooms.sql`     (เพิ่ม/ลบห้อง)
4. ไฟล์ `005`–`016` ตามลำดับเลข
5. `supabase/018_wards_rates_reserve.sql` (4 หอ 53 ห้อง, ค่าห้อง, ห้องสำรอง) — ลงในฐานข้อมูลจริงแล้ว
6. `supabase/019_fix_staff_guard.sql` (ปิดช่องโหว่สิทธิ) — ลงในฐานข้อมูลจริงแล้ว
ฟังก์ชันจำลองข้อมูล `admin_seed_demo / admin_sim_step / admin_clear_demo` ต้องมีอยู่แล้วจากเวอร์ชันเดิม

## หอและกติกาจัดห้อง
- MB6 14, MB7 14 (ตึกแสงเดือน รับอายุรกรรม) · F6 13, F7 12 (ตึก 7 ชั้น รับสาขาอื่น)
- ห้องสำรอง: Extra (ไม่จัดอัตโนมัติ), พระสงฆ์, สิทธิเบิกได้ (ปล่อยให้ผู้อื่น 22.00–08.00 น.) เปลี่ยนได้ในหน้ารายละเอียดห้อง
- กติกาอยู่ที่ `src/lib/wards.ts` และฟังก์ชัน `_room_fits` ในฐานข้อมูล ต้องแก้คู่กัน

## เมนูแอดมิน
ภาพรวมผู้บริหาร · จัดการสถานะเตียง (Kanban ลากวาง) · มอนิเตอร์เตียง (ลากวางอิสระ) · คิวจองห้อง ·
ผลแบบสำรวจ · ห้อง/รูปภาพ · ผู้ใช้งาน · ข้อมูลหลัก/ตั้งค่า · รายงาน/ส่งออก · ประวัติการใช้งาน · จำลองข้อมูล · QR

## ติดตั้งเป็นแอป (PWA)
ติดตั้งเป็นแอปได้ทั้ง PC และมือถือ **เฉพาะหน้าเจ้าหน้าที่** (`#/login`, `#/admin/*`) หน้าผู้ป่วย/ญาติไม่แสดงปุ่มและไม่โหลด manifest (ต้องเปิดผ่าน HTTPS เช่น Vercel)
- **Chrome / Edge (PC, Android):** กดปุ่ม "ติดตั้งเป็นแอป" มุมขวาล่าง หรือไอคอนติดตั้งในแถบที่อยู่
- **iPhone / iPad (Safari):** แชร์ → เพิ่มลงในหน้าจอโฮม (ปุ่มจะแสดงวิธีให้)
- ไฟล์ที่เกี่ยวข้อง: `public/manifest.webmanifest`, `public/sw.js`, `public/icons/*`, `src/components/ui/install-app.tsx`
- service worker ไม่แคชข้อมูล Supabase/ข้อมูลผู้ป่วย แคชเฉพาะไฟล์หน้าเว็บ/รูป
