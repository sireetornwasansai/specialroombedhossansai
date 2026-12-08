/** หลักเกณฑ์การจัดสรรเตียงห้องพิเศษ (จากสไลด์ “หลักเกณฑ์การจัดสรรเตียงและลำดับคิวการเข้าพัก”) */
export type Priority = 1 | 2 | 3 | 4
export const PRIORITY: Record<Priority, { name: string; hint: string; tone: string }> = {
  1: { name: 'เร่งด่วนแพทย์/ภารกิจพิเศษ', hint: 'จัดสรรทันที', tone: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' },
  2: { name: 'ย้ายจากหอวิกฤต ICU/NICU', hint: 'จัดสรรทันที คิวแรก', tone: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-200' },
  3: { name: 'นัดล่วงหน้า/สวัสดิการ', hint: 'เรียงตามเวลาจอง', tone: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200' },
  4: { name: 'ผู้ป่วยทั่วไป', hint: 'มาก่อนได้ก่อน', tone: 'bg-slate-100 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200' },
}
type B = { priority?: number | null; title?: string | null; insurance?: string | null; patient_type?: string | null; created_at: string }
export const isAsm = (insurance?: string | null) => !!insurance && (insurance.startsWith('อาสาสมัคร') || insurance.startsWith('ครอบครัว อสม.'))
/** ลำดับที่เจ้าหน้าที่กำหนด ถ้าไม่ได้กำหนดจะเดาจากข้อมูลการจอง: พระ = 1 · อสม./ผ่าตัด = 3 · อื่น ๆ = 4 */
export function priorityOf(b: B): Priority {
  if (b.priority && b.priority >= 1 && b.priority <= 4) return b.priority as Priority
  if (b.title === 'พระ') return 1
  if (isAsm(b.insurance) || b.patient_type === 'ผู้ป่วยผ่าตัด (ก่อน/หลังผ่าตัด)') return 3
  return 4
}
/** เรียงคิว: ลำดับสำคัญก่อน แล้วตามวัน-เวลาที่จอง */
export const byQueue = (a: B, b: B) => priorityOf(a) - priorityOf(b) || a.created_at.localeCompare(b.created_at)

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
