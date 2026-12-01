# จองห้องพิเศษออนไลน์ · รพ.สันทราย

เว็บ static (ไม่มี build) ต่อ Supabase โดยตรง: Auth, Postgres + RLS, Realtime
อัปขึ้น GitHub แล้วเชื่อม Vercel ได้เลย (Framework Preset: Other, ไม่ต้องใส่ build command)

## โครงสร้าง
- `index.html` · `app.js` · `config.js` · `theme/` (ธีม SANSAI)
- `config.js` ใส่ได้เฉพาะ publishable key ห้ามใส่ service_role หรือรหัสผ่าน

## บทบาทและสิทธิ์ (ตรวจที่ฐานข้อมูล ไม่ใช่แค่หน้าเว็บ)
| บทบาท | เห็น | ทำได้ |
|---|---|---|
| คนไข้/ญาติ (ไม่ล็อกอิน) | หน้าจอง + ติดตามสถานะ | จอง, ติดตามด้วยรหัสจอง + เบอร์โทร |
| เจ้าหน้าที่ (staff) | ภาพรวม ห้อง คิว | อนุมัติ จัดห้อง รับเข้าพัก ยกเลิก จำหน่าย พร้อมเข้าพัก |
| ผู้บริหาร (director) | ทุกอย่างยกเว้นบัญชีผู้ใช้ | ดูอย่างเดียว |
| แอดมิน (admin) | ทั้งหมด + บัญชีผู้ใช้ + QR | ทุกอย่าง + จำลองข้อมูล |

ล็อกอิน: ชื่อผู้ใช้ (แปลงเป็นอีเมลภายใน `<username>@bed.sansai.local`) หรืออีเมลจริงที่เพิ่มใน Supabase Auth
คนไข้ไม่มีบัญชี อ่านตารางตรงๆ ไม่ได้ ใช้เฉพาะฟังก์ชัน `create_booking` และ `track_booking`

## โหมดจำลองข้อมูล (แอดมิน → จำลองข้อมูล)
เขียนข้อมูลตัวอย่างลงฐานข้อมูลจริง ติดป้าย `is_demo` ทุกอุปกรณ์เห็นพร้อมกันแบบ realtime
ปุ่มจะถูกปิดอัตโนมัติถ้ามีรายการจองจริง กด "ล้างข้อมูลจำลอง" เพื่อรีเซ็ตห้องและลบข้อมูลตัวอย่างก่อนใช้งานจริง

## ฐานข้อมูล (Supabase project `zkvjkbwveynakoylkbxp`)
Migration ที่รันแล้ว: `init_bed_booking`, `demo_mode_occupancy_log`, `grant_select_authenticated`
ตารางห้อง (`rooms`) มี 14 ห้อง (R1–R4 ห้องรวม, S1–S7 ห้องพิเศษ, V1–V3 VIP) แก้จำนวนที่ตาราง `rooms`

## ค่าที่ต้องทำเองก่อนใช้งานจริง
1. เปลี่ยนรหัสผ่านทั้ง 3 บัญชี (Supabase → Authentication → Users) เพราะรหัสเดิมเคยส่งในแชท
2. Revoke GitHub token ที่เคยวางในแชท
3. เปิดตรวจโรบอต: สร้าง Cloudflare Turnstile → ใส่ site key ที่ `config.js` (`TURNSTILE_SITEKEY`) และเปิด CAPTCHA ที่ Supabase → Authentication → Attack Protection
4. จำกัดการสแปมฟอร์มจอง (ตอนนี้ฟังก์ชัน `create_booking` เปิดสาธารณะ ตรวจแค่รูปแบบข้อมูล)
5. พิมพ์ QR จากหน้า "QR" หลังได้ URL จาก Vercel
