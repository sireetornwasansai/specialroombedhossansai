/** หลักเกณฑ์การจัดสรรเตียงห้องพิเศษ (จากสไลด์ “หลักเกณฑ์การจัดสรรเตียงและลำดับคิวการเข้าพัก”) */
export type Priority = 1 | 2 | 3 | 4
export const PRIORITY: Record<Priority, { name: string; hint: string; tone: string }> = {
  1: { name: 'เร่งด่วนแพทย์/ภารกิจพิเศษ', hint: 'จัดสรรทันที', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' },
  2: { name: 'ย้ายจากหอวิกฤต ICU/NICU', hint: 'จัดสรรทันที คิวแรก', tone: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200' },
  3: { name: 'นัดล่วงหน้า/สวัสดิการ', hint: 'เรียงตามเวลาจอง', tone: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200' },
  4: { name: 'ผู้ป่วยทั่วไป', hint: 'มาก่อนได้ก่อน', tone: 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200' },
}
type B = { priority?: number | null; skip_count?: number | null; title?: string | null; insurance?: string | null; patient_type?: string | null; created_at: string }
export const isAsm = (insurance?: string | null) => !!insurance && (insurance.startsWith('อาสาสมัคร') || insurance.startsWith('ครอบครัว อสม.'))
/** ลำดับที่เจ้าหน้าที่กำหนด ถ้าไม่ได้กำหนดจะเดาจากข้อมูลการจอง: พระ = 1 · อสม./ผ่าตัด = 3 · อื่น ๆ = 4 */
export function priorityOf(b: B): Priority {
  if (b.priority && b.priority >= 1 && b.priority <= 4) return b.priority as Priority
  if (b.title === 'พระ') return 1
  if (isAsm(b.insurance) || b.patient_type === ELECTIVE_TYPE) return 3
  return 4
}
/** เรียงคิว: ลำดับสำคัญก่อน → รายที่ไม่เคยถูกข้ามคิวก่อน → ตามวัน-เวลาที่จอง */
export const byQueue = (a: B, b: B) => priorityOf(a) - priorityOf(b) || (a.skip_count || 0) - (b.skip_count || 0) || a.created_at.localeCompare(b.created_at)

/** โควตา อสม.: ปกติ 4 ห้อง ยืดหยุ่นได้ถึง 5 ห้อง ไม่ล็อกห้องว่างไว้เฉย ๆ */
export const ASM_SOFT = 4, ASM_MAX = 5
export const asmInUse = (bs: { insurance?: string | null; status: string }[]) => bs.filter((b) => isAsm(b.insurance) && (b.status === 'assigned' || b.status === 'admitted')).length
export type Gate = 'ok' | 'warn' | 'block'
export const asmGate = (b: { insurance?: string | null }, bs: { insurance?: string | null; status: string }[]): Gate => {
  if (!isAsm(b.insurance)) return 'ok'
  const n = asmInUse(bs); return n >= ASM_MAX ? 'block' : n >= ASM_SOFT ? 'warn' : 'ok'
}

/** เวลาควบคุม */
export const CLEAN_MAX_MIN = 50, RESPONSE_MAX_H = 2, RESERVE_TARGET: [number, number] = [20, 30]
export const CHECKPOINTS = [
  { h: 12, label: 'แจ้งเตียงว่างประจำวัน', by: 'หัวหน้าหอ / พยาบาลเวร' },
  { h: 15, label: 'โอนเตียงว่างต่างแผนกเป็นเตียงกลาง', by: 'ศูนย์จัดสรรเตียง' },
  { h: 22, label: 'ปลดล็อกเตียงสำรองเข้าคิวปกติ', by: 'ศูนย์จัดสรรเตียง' },
]
export const bkkHourNow = (at = new Date()) => (at.getUTCHours() + 7) % 24 + (at.getUTCMinutes() / 60)

/** เคสผ่าตัดล่วงหน้า (Elective Surgery): จองได้ 3–7 วันก่อนวันเข้าพัก ต้องยืนยันก่อนผ่าตัด 24 ชม. */
export const ELECTIVE_TYPE = 'ผู้ป่วยผ่าตัด (ก่อน/หลังผ่าตัด)'
export const ELECTIVE_WINDOW: [number, number] = [3, 7]
export const STAY_MODES = { preop: 'พักก่อนผ่าตัด (Pre-op)', postop: 'พักหลังผ่าตัด (Post-op)', both: 'พักทั้งก่อนและหลัง' } as const
export const CONFIRM_STATUS = {
  pending: { label: 'รอยืนยัน', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' },
  confirmed: { label: 'ยืนยันแล้ว', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' },
  postponed: { label: 'เลื่อน', tone: 'bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-200' },
  cancelled: { label: 'ยกเลิก', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' },
} as const
export const daysUntil = (dateISO: string, todayISO: string) => Math.round((Date.parse(dateISO) - Date.parse(todayISO)) / 864e5)
export const electiveWindow = (dateISO: string, todayISO: string): 'ok' | 'soon' | 'far' => { const d = daysUntil(dateISO, todayISO); return d < ELECTIVE_WINDOW[0] ? 'soon' : d > ELECTIVE_WINDOW[1] ? 'far' : 'ok' }
export const isElective = (b: { confirm_status?: string | null }) => !!b.confirm_status
/** ถึงเวลายืนยันก่อนผ่าตัด (เหลือไม่เกิน 24 ชม.) แต่ยังไม่ได้ยืนยัน */
export const confirmDue = (b: { confirm_status?: string | null; surgery_at?: string | null; status: string }, now = Date.now()) =>
  b.confirm_status === 'pending' && !!b.surgery_at && ['pending', 'approved', 'assigned'].includes(b.status) && Date.parse(b.surgery_at) - now <= 864e5

/** การโทรเรียกคิว: โทรซ้ำ 2 ครั้งห่างกัน ≥ 15 นาที ถ้าไม่ตอบรับภายใน 2 ชม. นับจากครั้งแรก ระบบข้ามคิวและปล่อยห้องอัตโนมัติ */
export const CALL_GAP_MIN = 15, CALLS_NEEDED = 2
export type CallState = { kind: 'none' | 'calling' | 'need_repeat' | 'skip_soon' | 'responded'; calls: number; leftMin: number }
export function callState(b: { responded_at?: string | null; first_call_at?: string | null; call_count?: number | null }, now = Date.now()): CallState {
  const calls = b.call_count || 0
  if (b.responded_at) return { kind: 'responded', calls, leftMin: 0 }
  if (!b.first_call_at || !calls) return { kind: 'none', calls: 0, leftMin: 0 }
  const leftMin = Math.round((Date.parse(b.first_call_at) + RESPONSE_MAX_H * 3600000 - now) / 60000)
  return { kind: leftMin > 0 ? 'calling' : calls >= CALLS_NEEDED ? 'skip_soon' : 'need_repeat', calls, leftMin }
}
export const canCallAgain = (b: { last_call_at?: string | null }, now = Date.now()) => !b.last_call_at || now - Date.parse(b.last_call_at) >= CALL_GAP_MIN * 60000

/** เตียงกลาง: หลัง 15.00 น. (ถึง 08.00 น.) ห้องว่างของหอที่ไม่มีคิวรอของสาขาตนเอง รับผู้ป่วยต่างสาขาได้ — ตรงกับ _central_open ในฐานข้อมูล */
const grp = (id: string) => (id.startsWith('MB') ? 'MB' : id.startsWith('F') ? 'F' : null)
export function centralOpen(at = new Date()) { const h = (at.getUTCHours() + 7) % 24; return h >= 15 || h < 8 }
export function centralBeds(rooms: { id: string; status: string; reserve?: string | null }[], bookings: { status: string; room_id?: string | null; patient_type?: string | null }[], at = new Date()): string[] {
  if (!centralOpen(at)) return []
  const wait = bookings.filter((b) => ['pending', 'approved'].includes(b.status) && !b.room_id && b.patient_type && b.patient_type !== 'อื่น ๆ')
  const demand = { MB: wait.some((b) => b.patient_type === 'อายุรกรรม'), F: wait.some((b) => b.patient_type !== 'อายุรกรรม') }
  return rooms.filter((r) => { const g = grp(r.id); return r.status === 'free' && !r.reserve && !!g && !demand[g] }).map((r) => r.id)
}
