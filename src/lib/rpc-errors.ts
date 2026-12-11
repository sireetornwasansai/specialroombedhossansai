/** แปลงข้อผิดพลาดจากฟังก์ชันฐานข้อมูล (RPC) เป็นข้อความไทย ใช้ร่วมกันทุกหน้า */
export const RPC_ERR: Record<string, string> = {
  forbidden: 'ไม่มีสิทธิ์ทำรายการนี้ (บทบาทนี้ดูได้อย่างเดียว)',
  'not found': 'ไม่พบรายการ/ห้องที่ระบุ',
  'bad transition': 'ย้ายสถานะแบบนี้ไม่ได้ (เช่น เตรียมห้อง → มีผู้พัก)',
  'hold contact required': 'ย้ายไป “จองไว้” ต้องกรอกเบอร์โทร 10 หลักของผู้ขอ หรือติ๊กว่าเจ้าหน้าที่รับประสาน',
  'bad hn': 'HN ใช้ได้เฉพาะตัวเลข ตัวอักษรอังกฤษ ขีด (-) หรือทับ (/) ไม่เกิน 20 ตัว',
  'bad date': 'วันที่ไม่ถูกต้อง (ย้ายไปวันที่ผ่านมาแล้วหรือไกลเกิน 1 ปีไม่ได้)',
  'room closed': 'ห้องนั้นปิดการใช้งานหรืออยู่ระหว่างปรับปรุง ย้ายเข้าไม่ได้',
  'bad sub': 'สถานะย่อยไม่ถูกต้อง',
  'room busy': 'ห้องนั้นมีผู้พักอยู่หรือถูกจองไว้แล้ว ย้ายเข้าไม่ได้',
  'not approved': 'รายการที่ยังรอตรวจสอบต้องอนุมัติก่อน จึงจะย้ายเข้าห้องได้ (ย้ายวันได้เลย)',
  'bad name': 'กรุณากรอกชื่อ-นามสกุล',
  'bad type': 'ประเภทห้องไม่ถูกต้อง',
  'room in use': 'ห้องนี้ยังมีผู้พัก/ถูกจอง หรือมีประวัติการจอง',
  'consent required': 'ต้องยืนยันการได้รับความยินยอมจากผู้ป่วยก่อน',
  'booking closed': 'ขณะนี้ปิดรับจองออนไลน์ชั่วคราว',
  'real data exists': 'มีข้อมูลจริงอยู่ในระบบ จึงไม่อนุญาตให้จำลอง',
  'cannot demote self': 'ไม่สามารถลดสิทธิ์หรือระงับบัญชีของตนเองได้',
  'bad id': 'รหัสห้องไม่ถูกต้อง',
  'elective window': 'เคสผ่าตัดต้องจอง 3–7 วันก่อนวันเข้าพัก (นอกกรอบต้องติ๊กว่าได้รับอนุญาต)',
  'surgery required': 'กรุณาระบุชื่อการผ่าตัด/หัตถการ',
  'bad stay mode': 'เลือกรูปแบบการเข้าพัก (ก่อน/หลัง/ทั้งสอง)',
  'not elective': 'รายการนี้ยังไม่ได้ระบุเป็นเคสผ่าตัด',
  'bad status': 'สถานะไม่ถูกต้อง',
  'bad point': 'กรุณาเลือกจุดที่จอง (ถ้าเลือก “อื่น ๆ” ให้พิมพ์ชื่อจุด)',
  'too many attempts': 'ใส่รหัสผ่านผิดหลายครั้ง ลองใหม่อีกครั้งในอีก 10 นาที',
}
export const OUTDATED_DB = 'ฐานข้อมูลยังไม่ได้อัปเดต — รันไฟล์ supabase/027_booking_points.sql ใน Supabase SQL Editor ก่อน'
export function rpcErr(e: { message?: string; code?: string } | null | undefined, fallback = 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง'): string {
  if (!e) return fallback
  if (e.code === 'PGRST202' || e.message?.includes('Could not find the function')) return OUTDATED_DB
  if (e.message && RPC_ERR[e.message]) return RPC_ERR[e.message]
  if (e.message?.includes('check constraint')) return e.message.includes('hn') ? RPC_ERR['bad hn'] : 'ข้อมูลไม่ถูกต้อง ตรวจเบอร์โทร (10 หลัก)'
  return fallback
}
