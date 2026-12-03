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
4. `supabase/005_consent_calendar_staffbook.sql`
5. `supabase/006_hn_hold_reschedule.sql`  (HN · จองไว้ · ย้ายการจองในปฏิทิน)
6. `supabase/007_signup_roster_clear.sql` (สมัครใช้งาน · รายชื่อบุคลากร · ล้างข้อมูลจำลอง)
   ก่อนใช้การสมัคร: Supabase → Authentication → เปิด Allow new users to sign up และปิด Confirm email
ฟังก์ชันจำลองข้อมูล `admin_seed_demo / admin_sim_step / admin_clear_demo` ต้องมีอยู่แล้วจากเวอร์ชันเดิม

## เมนูแอดมิน
ภาพรวมผู้บริหาร · จัดการสถานะเตียง (Kanban ลากวาง) · มอนิเตอร์เตียง (ลากวางอิสระ) · คิวจองห้อง ·
ผลแบบสำรวจ · ห้อง/รูปภาพ · ผู้ใช้งาน · ข้อมูลหลัก/ตั้งค่า · รายงาน/ส่งออก · ประวัติการใช้งาน · จำลองข้อมูล · QR


## Sandbox (จำลองข้อมูล)
เมนู ADMIN → จำลองข้อมูล → เปิด Sandbox (`#/sandbox`) เป็นระบบจำลองในเบราว์เซอร์ แยกจากฐานข้อมูลจริง สวมบทบาทได้ ล้าง/โหลดข้อมูลได้

## สมัครใช้งาน
`#/register` → แอดมินตรวจที่ ผู้ใช้งาน → คำขอสมัคร โดยเทียบกับ ผู้ใช้งาน → รายชื่อบุคลากร (นำเข้า .xlsx ในหน้านั้น ห้ามใส่รายชื่อลง repo)
