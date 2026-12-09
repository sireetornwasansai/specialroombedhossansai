/** หอ ห้องสำรอง และค่าห้อง ตามข้อมูลห้องพิเศษ ปีงบ 2567–2569 */
export type Ward = 'MB6' | 'MB7' | 'F6' | 'F7'
export type Reserve = 'extra' | 'monk' | 'gov' | 'emergency'
export const WARD_LIST: Ward[] = ['MB6', 'MB7', 'F6', 'F7']
export const wardOf = (roomId: string): Ward | null => WARD_LIST.find((w) => roomId.startsWith(w + '-')) ?? null
export const wardName = (roomId: string) => { const w = wardOf(roomId); return w ? `${w} · ${w.startsWith('MB') ? 'ตึกแสงเดือน' : 'ตึก 7 ชั้น'}` : null }
export const RESERVE: Record<Reserve, string> = { extra: 'สำรอง Extra', monk: 'สำรองพระสงฆ์', gov: 'สำรองสิทธิเบิกได้', emergency: 'สำรองฉุกเฉิน' }
const bkkHour = (at: Date) => (at.getUTCHours() + 7) % 24
/** ห้องสิทธิเบิกได้ที่ไม่มีเคส ปล่อยให้ผู้ป่วยอื่นช่วง 22.00–08.00 น. */
export const govReleased = (at = new Date()) => bkkHour(at) >= 22 || bkkHour(at) < 8

/** กติกาจัดห้องอัตโนมัติ — ต้องตรงกับฟังก์ชัน _room_fits ในฐานข้อมูล */
export function roomFits(room: { id: string; reserve?: Reserve | null; reserve_opened_at?: string | null }, b: { title?: string | null; insurance?: string | null; patient_type?: string | null; priority?: number | null }, at = new Date(), central = false): boolean {
  if (room.reserve === 'extra') return false
  if (room.reserve === 'monk') return b.title === 'พระ'
  if (room.reserve === 'gov' && !b.insurance?.startsWith('ข้าราชการ') && !govReleased(at)) return false
  if (room.reserve === 'emergency' && !room.reserve_opened_at && !govReleased(at) && (b.priority || (b.title === 'พระ' ? 1 : 4)) > 2) return false
  const w = wardOf(room.id), t = b.patient_type || 'อื่น ๆ'
  if (!w || t === 'อื่น ๆ') return true
  /* เตียงกลาง: หลัง 15.00 น. หอที่ไม่มีคิวรอของสาขาตนเองรับต่างสาขาได้ (central = ห้องนี้อยู่ในรายการเตียงกลาง) */
  return (t === 'อายุรกรรม' ? w.startsWith('MB') : w.startsWith('F')) || central
}
/** ลำดับการเลือกห้อง: หอตรงสาขา = 0, เตียงกลางต่างสาขา = 1 (ตรงกับ _dept_rank) */
export function deptRank(room: { id: string }, b: { patient_type?: string | null }): number {
  const w = wardOf(room.id), t = b.patient_type || 'อื่น ๆ'
  if (!w || t === 'อื่น ๆ') return 0
  return (t === 'อายุรกรรม' ? w.startsWith('MB') : w.startsWith('F')) ? 0 : 1
}

/** ค่าห้องที่ผู้ป่วยจ่ายต่อวัน (บาท) — null = ไม่ทราบสิทธิ */
const PAYS: [prefix: string, baht: number][] = [['ประกันสุขภาพ', 1000], ['ประกันสังคม', 1000], ['ข้าราชการ', 200], ['อาสาสมัคร', 0], ['ครอบครัว อสม.', 700], ['จ่ายเอง', 1400], ['ชาวต่างชาติ', 5000]]
export const patientPays = (insurance?: string | null): number | null => PAYS.find(([p]) => insurance?.startsWith(p))?.[1] ?? null

export type WardFilter = Ward | 'all'
const CLOSED = ['maintenance', 'disabled']
/** รายการจองที่ยังไม่มีห้อง แสดงในหอที่รับสาขานั้น (อายุรกรรม = MB, สาขาอื่น = F, ไม่ระบุ = ทุกหอ) */
export function bookingInWard(b: { room_id?: string | null; patient_type?: string | null }, w: Ward): boolean {
  if (b.room_id) return wardOf(b.room_id) === w
  const t = b.patient_type || 'อื่น ๆ'
  if (t === 'อื่น ๆ') return true
  return t === 'อายุรกรรม' ? w.startsWith('MB') : w.startsWith('F')
}
/** อัตราครองเตียงรายหอ (ไม่นับห้องปิด/ซ่อม) */
export function wardStats(rooms: { id: string; status: string }[]) {
  return WARD_LIST.map((ward) => {
    const R = rooms.filter((r) => wardOf(r.id) === ward && !CLOSED.includes(r.status))
    const occupied = R.filter((r) => r.status === 'occupied').length
    return { ward, total: R.length, occupied, free: R.filter((r) => r.status === 'free').length, pct: R.length ? Math.round((occupied / R.length) * 100) : 0 }
  })
}
/** เจ้าหน้าที่ที่ถูกกำหนดหอถูกล็อกที่หอนั้น ส่วนแอดมิน/ผู้บริหาร/ส่วนกลางเลือกได้เอง */
export function effectiveWard(u: { role: string; unit?: string | null } | null, pick: WardFilter): WardFilter {
  return u?.role === 'staff' && u.unit && (WARD_LIST as string[]).includes(u.unit) ? (u.unit as Ward) : pick
}
