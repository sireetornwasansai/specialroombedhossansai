import type { BookingStatus, CleanSub, Role, RoomStatus } from './types'
export const DEFAULT_TYPES: Record<string, { n: string; p: number }> = {
  special: { n: 'ห้องพิเศษ', p: 1400 },
}
export type Tone = 'green' | 'amber' | 'blue' | 'red' | 'gray' | 'violet' | 'white'
export const BOOKING_STATUS: Record<BookingStatus, [string, Tone]> = {
  pending: ['รอตรวจสอบ', 'amber'], approved: ['อนุมัติแล้ว รอจัดห้อง', 'blue'], assigned: ['จัดห้องแล้ว รอเข้าพัก', 'violet'],
  admitted: ['เข้าพักแล้ว', 'green'], discharged: ['จำหน่ายแล้ว', 'gray'], cancelled: ['ยกเลิก', 'red'],
}
export const ROOM_STATUS: Record<RoomStatus, { label: string; tone: Tone; dot: string; ring: string; bg: string }> = {
  free: { label: 'ว่าง', tone: 'white', dot: 'bg-white ring-2 ring-inset ring-slate-400 dark:bg-transparent', ring: 'ring-slate-300/70', bg: 'bg-slate-500/[0.07]' },
  reserved: { label: 'จองไว้', tone: 'blue', dot: 'bg-sky-500', ring: 'ring-sky-400/60', bg: 'bg-sky-500/10' },
  occupied: { label: 'มีผู้พัก', tone: 'green', dot: 'bg-emerald-500', ring: 'ring-emerald-400/60', bg: 'bg-emerald-500/10' },
  cleaning: { label: 'เตรียมห้อง', tone: 'amber', dot: 'bg-amber-500', ring: 'ring-amber-400/60', bg: 'bg-amber-500/10' },
  maintenance: { label: 'อยู่ระหว่างปรับปรุง', tone: 'violet', dot: 'bg-violet-500', ring: 'ring-violet-400/60', bg: 'bg-violet-500/10' },
  disabled: { label: 'ปิดการใช้งาน', tone: 'gray', dot: 'bg-slate-400', ring: 'ring-slate-400/50', bg: 'bg-slate-500/10' },
}
/** สถานะย่อยของ “เตรียมห้อง” */
export const CLEAN_SUB: Record<CleanSub, { label: string; dot: string; bg: string }> = {
  wait_clean: { label: 'รอทำความสะอาด', dot: 'bg-amber-500', bg: 'bg-amber-500/10' },
  wait_repair: { label: 'รอซ่อม', dot: 'bg-orange-600', bg: 'bg-orange-500/15' },
}
/** ห้องที่ใช้งานไม่ได้ชั่วคราว/ถาวร: ไม่นับเป็นเตียงทั้งหมด และจัดห้อง/ย้ายการจองเข้าไม่ได้ */
export const isClosed = (s: RoomStatus) => s === 'maintenance' || s === 'disabled'
export const ROLES: Record<Role, string> = { admin: 'แอดมิน', director: 'ผู้บริหาร', staff: 'ผู้จัดการเตียง (F6)', booker: 'จุดจอง' }
export const TITLES = ['นาย', 'นาง', 'นางสาว', 'ด.ญ.', 'ด.ช.', 'พระ', 'แม่ชี', 'Mr.', 'Ms.']
export const INSURANCE = ['ข้าราชการ เบิกต้นสังกัด', 'ประกันสุขภาพถ้วนหน้า (บัตร 30 บาท)', 'ประกันสังคม', 'อาสาสมัครสาธารณสุข (อสม.)', 'ครอบครัว อสม.', 'จ่ายเอง', 'ชาวต่างชาติ']
/** ประเภทผู้ป่วย (ไม่บังคับ) — ใช้ประกอบการจัดห้อง/ประสานงาน */
export const PATIENT_TYPES = ['อายุรกรรม', 'ศัลยกรรม', 'ศัลยกรรมกระดูกและข้อ', 'ผู้ป่วยผ่าตัด (ก่อน/หลังผ่าตัด)', 'สูติ-นรีเวชกรรม', 'กุมารเวชกรรม', 'จักษุ', 'โสต ศอ นาสิก', 'ทันตกรรม', 'แพทย์แผนไทย', 'อื่น ๆ']
/** เวลาเตรียมห้องที่ถือว่านานเกินปกติ (นาที): เตือนสีเหลืองเมื่อเกินค่าแรก สีแดงเมื่อเกินค่าที่สอง */
export const PREP_WARN_MIN: [number, number] = [30, 60]
/** จุดที่จอง (แก้รายการได้ที่นี่) — เลือก “อื่น ๆ” แล้วพิมพ์ชื่อจุดเองได้ */
export const OTHER_POINT = 'อื่น ๆ'
export const BOOKING_POINTS = ['ห้องฉุกเฉิน (ER)', 'ผู้ป่วยนอก (OPD)', 'คลินิกนอกเวลา (SMC)', 'หอผู้ป่วยอายุรกรรม', 'หอผู้ป่วยศัลยกรรม', 'หอผู้ป่วยกระดูกและข้อ', 'หอผู้ป่วยสูติ-นรีเวช', 'หอผู้ป่วยเด็ก', OTHER_POINT]
export const WARDS = ['ไม่ระบุอาคาร', 'หอผู้ป่วยศัลยกรรม', 'หอผู้ป่วยอายุรกรรม', 'หอผู้ป่วยสูติ-นรีเวช', 'หอผู้ป่วยเด็ก', 'หอผู้ป่วยกระดูกและข้อ', 'อื่น ๆ']
export const SURVEY_Q = ['ความสวยงามและสบายตาในการใช้งาน','ความสะดวกในการเข้าถึงระบบ','ขั้นตอนสั้น กระชับ ไม่ซับซ้อน','ความเร็วในการโหลดหน้าและประมวลผล','ความสะดวกบนโทรศัพท์มือถือ/แท็บเล็ต','ความง่ายในการเข้าใจข้อมูลห้องและรายละเอียด']
export const IMG = { aerial: '/images/hospital-aerial.webp', front: '/images/hospital-front.webp', logo: '/images/logo.png', mark: '/images/logo-mark.png' }

export const LOS_DEFAULT = 3 // จำนวนคืนโดยประมาณที่ใช้วาดแถบในปฏิทิน เมื่อยังไม่ได้ระบุ

/** โปสเตอร์ห้องพิเศษ 3 ประเภท (ภาพเต็ม + ภาพย่อสำหรับการ์ด/ฟอร์ม) — ใช้รหัสประเภทห้องเป็นคีย์ */
export const ROOM_POSTERS: Record<string, { full: string; thumb: string }> = {
  shared: { full: '/images/room-shared.webp', thumb: '/images/room-shared-sm.webp' },
  special: { full: '/images/room-special.webp', thumb: '/images/room-special-sm.webp' },
  vip: { full: '/images/room-vip.webp', thumb: '/images/room-vip-sm.webp' },
}
/** ภาพของประเภทห้อง: โปสเตอร์ประจำประเภทก่อน แล้วค่อยใช้ภาพที่แอดมินอัปโหลด และสุดท้ายภาพอาคาร */
export const roomImage = (t: { code: string; image_url: string | null }) =>
  ROOM_POSTERS[t.code] ?? { full: t.image_url || IMG.front, thumb: t.image_url || IMG.front }
