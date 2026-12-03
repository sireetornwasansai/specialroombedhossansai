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
ฟังก์ชันจำลองข้อมูล `admin_seed_demo / admin_sim_step / admin_clear_demo` ต้องมีอยู่แล้วจากเวอร์ชันเดิม

## เมนูแอดมิน
ภาพรวมผู้บริหาร · จัดการสถานะเตียง (Kanban ลากวาง) · มอนิเตอร์เตียง (ลากวางอิสระ) · คิวจองห้อง ·
ผลแบบสำรวจ · ห้อง/รูปภาพ · ผู้ใช้งาน · ข้อมูลหลัก/ตั้งค่า · รายงาน/ส่งออก · ประวัติการใช้งาน · จำลองข้อมูล · QR

## อัปเดตล่าสุด
- ฐานข้อมูลต้องมี migration `006_hn_hold_reschedule` (HN, ผู้ขอจองเตียง `rooms.hold_*`, `staff_move_room_v2`, `staff_reschedule_booking`) — โปรเจกต์ Supabase ปัจจุบันรันไว้แล้ว
- **Sandbox** เปิดที่ `#/sandbox/dash` (มุมมองเจ้าหน้าที่) หรือ `#/sandbox/patient` (หน้าผู้ป่วย) — ข้อมูลอยู่ในเบราว์เซอร์เท่านั้น ไม่ต่อ Supabase มีโหลดตัวอย่าง/ล้างข้อมูล/สุ่มเหตุการณ์/สวมบทบาท
- ฟอนต์ TH Sarabun PSK ใช้เฉพาะแบบฟอร์มจองห้อง (ไฟล์ใน `public/fonts`)

## License
MIT — ดูไฟล์ `LICENSE`
