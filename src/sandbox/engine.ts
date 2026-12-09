import type { AuditRow, Booking, BookingStatus, OccPoint, Profile, Role, Room, RoomStatus, RoomType, Survey } from '@/lib/types'
import { addDays, iso } from '@/lib/format'

/* ============================================================================================
   SANDBOX — ระบบจำลองแยกจากฐานข้อมูลจริงทั้งหมด
   - เก็บข้อมูลในเบราว์เซอร์ (localStorage คีย์ sansai-sandbox-v1) ไม่มีการเรียก Supabase ใด ๆ
   - เลียนแบบฟังก์ชันฝั่งฐานข้อมูล (RPC) และตารางที่หน้าเว็บใช้ รวมถึงกติกาสิทธิ์ของแต่ละบทบาท
   - เมื่ออยู่ในเส้นทาง #/sandbox ตัวแปร sb ใน lib/supabase.ts จะชี้มาที่ไฟล์นี้แทนฐานข้อมูลจริง
   ============================================================================================ */

export type SandboxRole = Role | 'patient'
export const SANDBOX_ROLES: { id: SandboxRole; label: string; hint: string }[] = [
  { id: 'admin', label: 'แอดมิน', hint: 'ทำได้ทุกอย่าง รวมถึงตั้งค่า/ผู้ใช้/รายงาน' },
  { id: 'director', label: 'ผู้บริหาร', hint: 'ดูภาพรวมและรายงาน ทำรายการไม่ได้' },
  { id: 'staff', label: 'เจ้าหน้าที่ประสานงาน', hint: 'อนุมัติ จัดห้อง ย้ายเตียง ย้ายปฏิทิน' },
  { id: 'patient', label: 'ผู้ป่วย/ญาติ', hint: 'หน้าจอง และติดตามสถานะด้วยเบอร์โทร' },
]

interface Row { [k: string]: unknown }
interface PrepRow { id: number; minutes: number; at: string }
interface OccRow extends OccPoint { id: number }
interface SettingRow { key: string; value: string; updated_at: string }
interface DB {
  rooms: Room[]; bookings: Booking[]; prep_log: PrepRow[]; occupancy_log: OccRow[]; room_types: RoomType[]
  app_settings: SettingRow[]; surveys: Survey[]; audit_log: AuditRow[]; profiles: Profile[]; seq: number; seeded: boolean
}
type Table = keyof Omit<DB, 'seq' | 'seeded'>
interface Res { data: unknown; error: { message: string; code?: string } | null }
const ok = (data: unknown): Res => ({ data, error: null })
const fail = (message: string): Res => ({ data: null, error: { message } })

const KEY = 'sansai-sandbox-v1'
const nowIso = () => new Date().toISOString()
const rid = () => Math.random()
const pick = <T,>(a: T[]): T => a[Math.floor(rid() * a.length)]
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const PHONE_RE = /^[0-9]{10}$/
const HN_RE = /^[0-9A-Za-z/-]{1,20}$/

const TYPES: RoomType[] = [
  { code: 'shared', name: 'ห้องพิเศษรวม', name_en: 'Shared special room', price: 800, detail: null, image_url: null, sort: 1, active: true },
  { code: 'special', name: 'ห้องพิเศษ', name_en: 'Special room', price: 1600, detail: null, image_url: null, sort: 2, active: true },
  { code: 'vip', name: 'ห้อง VIP', name_en: 'VIP room', price: 2400, detail: null, image_url: null, sort: 3, active: true },
]
const ROOM_IDS: Record<string, string[]> = {
  shared: ['SH-01', 'SH-02', 'SH-03', 'SH-04', 'SH-05', 'SH-06'], special: ['SP-01', 'SP-02', 'SP-03', 'SP-04', 'SP-05'], vip: ['VIP-01', 'VIP-02', 'VIP-03'],
}
const PEOPLE: [string, string, string][] = [
  ['นาง', 'สมศรี', 'ใจดี'], ['นาย', 'วิชัย', 'รักษาดี'], ['นางสาว', 'พิมพ์ใจ', 'สุขสันต์'], ['นาย', 'ธนากร', 'มั่นคง'], ['นาง', 'ลำดวน', 'ศรีสุข'], ['นาย', 'บุญเรือง', 'แก้วมณี'],
  ['นางสาว', 'กัลยา', 'วงศ์ทอง'], ['นาย', 'สมชาย', 'ทองดี'], ['นาง', 'อรุณี', 'จันทร์เพ็ญ'], ['ด.ช.', 'ภูผา', 'เมฆา'], ['นาย', 'ประสิทธิ์', 'ชัยชนะ'], ['นางสาว', 'ณัฐธิดา', 'บุญมี'],
  ['นาย', 'อนันต์', 'สายทอง'], ['นาง', 'จันทร์เพ็ญ', 'คำแสน'], ['นาย', 'สุรศักดิ์', 'ปัญญา'], ['นางสาว', 'วรัญญา', 'ใจเย็น'], ['นาย', 'เกรียงไกร', 'ดวงดี'], ['นาง', 'ทองใบ', 'มูลเมือง'],
]
const INS = ['ข้าราชการ เบิกต้นสังกัด', 'ประกันสุขภาพถ้วนหน้า (บัตร 30 บาท)', 'ประกันสังคม', 'อาสาสมัครสาธารณสุข (อสม.)', 'จ่ายเอง']
const WARD = ['หอผู้ป่วยศัลยกรรม', 'หอผู้ป่วยอายุรกรรม', 'หอผู้ป่วยสูติ-นรีเวช', 'หอผู้ป่วยเด็ก', 'หอผู้ป่วยกระดูกและข้อ', 'ไม่ระบุอาคาร']

const emptyDB = (): DB => ({
  rooms: Object.entries(ROOM_IDS).flatMap(([type, ids]) => ids.map((id) => ({ id, type, status: 'free' as RoomStatus, since: nowIso() }))),
  bookings: [], prep_log: [], occupancy_log: [], room_types: TYPES.map((t) => ({ ...t })),
  app_settings: [
    { key: 'booking_window_days', value: '7', updated_at: nowIso() }, { key: 'booking_open', value: 'true', updated_at: nowIso() },
    { key: 'hotline', value: '', updated_at: nowIso() }, { key: 'hospital_name', value: 'โรงพยาบาลสันทราย', updated_at: nowIso() }, { key: 'occupancy_target', value: '80', updated_at: nowIso() },
  ],
  surveys: [], audit_log: [], seq: 1, seeded: false,
  profiles: [
    { id: 'sandbox-admin', role: 'admin', name: 'แอดมิน (จำลอง)', username: 'admin.demo', active: true },
    { id: 'sandbox-director', role: 'director', name: 'ผู้บริหาร (จำลอง)', username: 'director.demo', active: true },
    { id: 'sandbox-staff', role: 'staff', name: 'เจ้าหน้าที่ประสานงาน (จำลอง)', username: 'staff.demo', active: true },
  ],
})

/* ---------------- ตัวจัดเก็บ + สถานะที่หน้าจอ subscribe ---------------- */
let db: DB
const listeners = new Map<Table, Set<() => void>>()
const uiSubs = new Set<() => void>()
export interface SandboxUi { role: SandboxRole; auto: boolean; seeded: boolean; rev: number }
let ui: SandboxUi = { role: 'admin', auto: false, seeded: false, rev: 0 }
let saveT: number | undefined

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const o = JSON.parse(raw) as { db: DB; role?: SandboxRole }; if (o?.db?.rooms) { if (o.role) ui = { ...ui, role: o.role }; return o.db } }
  } catch { /* ข้อมูลเสีย: เริ่มใหม่ */ }
  return null as unknown as DB
}
function persist() {
  window.clearTimeout(saveT)
  saveT = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ db, role: ui.role })) } catch { /* เต็ม: ข้าม */ } }, 150)
}
function setUi(p: Partial<SandboxUi>) { ui = { ...ui, ...p, rev: ui.rev + 1 }; uiSubs.forEach((f) => f()); persist() }
function emit(...t: Table[]) { t.forEach((x) => listeners.get(x)?.forEach((f) => f())); setUi({ seeded: db.seeded }) }

function ensure() {
  if (db) return
  const l = load()
  if (l) { db = l; ui = { ...ui, seeded: db.seeded }; return }
  db = emptyDB(); seedData(); ui = { ...ui, seeded: true }; persist()
}

/* ---------------- ตัวช่วย ---------------- */
const nextId = () => db.seq++
const room = (id: string) => db.rooms.find((r) => r.id === id)
const booking = (code: string) => db.bookings.find((b) => b.code === code)
function newCode(): string { for (;;) { const c = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(rid() * CODE_CHARS.length)]).join(''); if (!booking(c)) return c } }
function setting(k: string, d = ''): string { return db.app_settings.find((s) => s.key === k)?.value ?? d }
function actor(): { name: string; role: string } {
  const p = db.profiles.find((x) => x.role === ui.role)
  return { name: p?.name || (ui.role === 'patient' ? 'ผู้ป่วย/ญาติ (จำลอง)' : 'ระบบ'), role: ui.role }
}
function audit(action: string, detail = '', entity?: string, entityId?: string) {
  const a = actor()
  db.audit_log.unshift({ id: nextId(), at: nowIso(), actor_name: a.name, actor_role: a.role, action: action.slice(0, 80), entity: entity ?? null, entity_id: entityId ?? null, detail: detail.slice(0, 500) })
  if (db.audit_log.length > 300) db.audit_log.length = 300
}
function snap() {
  db.occupancy_log.push({ id: nextId(), at: nowIso(), total: db.rooms.filter((r) => r.status !== 'maintenance' && r.status !== 'disabled').length, occupied: db.rooms.filter((r) => r.status === 'occupied').length })
  if (db.occupancy_log.length > 1500) db.occupancy_log.splice(0, db.occupancy_log.length - 1500)
}
const clearHold = (r: Room) => { r.hold_phone = null; r.hold_staff = false; r.hold_patient = null; r.hold_hn = null; r.hold_at = null }
function setRoom(r: Room, to: RoomStatus) { r.status = to; r.since = nowIso(); if (to !== 'cleaning') r.sub = null; if (to === 'free' || to === 'reserved' || to === 'occupied') r.note = null; snap(); emit('rooms', 'occupancy_log') }
const isStaff = () => ui.role === 'admin' || ui.role === 'staff'
const isAdmin = () => ui.role === 'admin'
const hasOtherAssigned = (roomId: string, except: string) => db.bookings.some((b) => b.room_id === roomId && b.status === 'assigned' && b.code !== except)
const fullName = (t: string, f: string, l: string) => `${t} ${f} ${l}`.replace(/\s+/g, ' ').trim().slice(0, 120)

/* ---------------- ข้อมูลตัวอย่าง ---------------- */
function mulberry(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const hnOf = (n: number) => String(6700000 + n * 137)
const phoneOf = (n: number) => '09' + String(10000000 + n * 7919).slice(0, 8)

function seedData() {
  const keep = { settings: db.app_settings, profiles: db.profiles, types: db.room_types }
  db = { ...emptyDB(), app_settings: keep.settings, profiles: keep.profiles, room_types: keep.types, seeded: true }
  const T = Date.now(), H = 36e5, D = 864e5
  const today = iso(new Date())
  let n = 0
  const mk = (o: { status: BookingStatus; type: string; room?: string; person?: number; dayOffset: number; createdAgoH: number; los?: number | null; staff?: boolean; reason?: string }): Booking => {
    const i = o.person ?? n; const [t, f, l] = PEOPLE[i % PEOPLE.length]; n++
    const created = new Date(T - o.createdAgoH * H).toISOString()
    const b: Booking = {
      code: newCode(), patient: fullName(t, f, l), phone: phoneOf(n), room_type: o.type, expected_date: addDays(today, o.dayOffset), reason: o.reason ?? (o.staff ? 'จองผ่านเจ้าหน้าที่' : 'จองออนไลน์'),
      status: o.status, room_id: o.room ?? null, created_at: created, approved_at: null, assigned_at: null, admitted_at: null, is_demo: true, title: t, insurance: INS[n % INS.length], ward: WARD[n % WARD.length],
      booker_name: `${t} ${f} ${l}`, booker_smc: n % 4 === 0, los_days: o.los ?? null, source: o.staff ? 'staff' : 'online', consent_version: o.staff ? 'staff-verbal-1' : 'pn-2026.12', consent_at: created, hn: hnOf(n),
    }
    if (o.status !== 'pending' && o.status !== 'cancelled') b.approved_at = new Date(T - (o.createdAgoH - 1.2) * H).toISOString()
    if (o.status === 'assigned' || o.status === 'admitted') b.assigned_at = new Date(T - (o.createdAgoH - 3) * H).toISOString()
    if (o.status === 'admitted') b.admitted_at = new Date(T - Math.max(0.5, o.createdAgoH - 9) * H).toISOString()
    db.bookings.push(b); return b
  }
  const R = (id: string, st: RoomStatus, agoH: number) => { const r = room(id)!; r.status = st; r.since = new Date(T - agoH * H).toISOString() }

  // กำลังพักอยู่ 8 ราย
  ;([['SH-01', 'shared', 70, 2], ['SH-02', 'shared', 52, 3], ['SH-03', 'shared', 30, null], ['SP-01', 'special', 96, 5], ['SP-02', 'special', 40, null], ['SP-03', 'special', 22, 3], ['VIP-01', 'vip', 60, 4], ['SH-04', 'shared', 8, null]] as [string, string, number, number | null][])
    .forEach(([rm, ty, ago, los], i) => { mk({ status: 'admitted', type: ty, room: rm, person: i, dayOffset: -Math.ceil(ago / 24), createdAgoH: ago + 18 + i, los, staff: i % 3 === 0 }); R(rm, 'occupied', ago) })
  // จัดห้องแล้ว รอเข้าพัก 2 ราย
  mk({ status: 'assigned', type: 'special', room: 'SP-04', person: 8, dayOffset: 0, createdAgoH: 20, los: 3 }); R('SP-04', 'reserved', 6)
  mk({ status: 'assigned', type: 'vip', room: 'VIP-02', person: 9, dayOffset: 1, createdAgoH: 14, los: 2, staff: true }); R('VIP-02', 'reserved', 4)
  // อนุมัติแล้ว รอจัดห้อง 2 ราย / รอตรวจสอบ 3 ราย / ยกเลิก 1 ราย
  mk({ status: 'approved', type: 'shared', person: 10, dayOffset: 1, createdAgoH: 11 })
  mk({ status: 'approved', type: 'special', person: 11, dayOffset: 2, createdAgoH: 9, los: 4 })
  mk({ status: 'pending', type: 'special', person: 12, dayOffset: 2, createdAgoH: 5 })
  mk({ status: 'pending', type: 'shared', person: 13, dayOffset: 3, createdAgoH: 2.5 })
  mk({ status: 'pending', type: 'doctor', person: 14, dayOffset: 1, createdAgoH: 1 })
  mk({ status: 'cancelled', type: 'vip', person: 15, dayOffset: 0, createdAgoH: 30 })
  // ประวัติผู้พักที่จำหน่ายแล้ว (ใช้คำนวณเวลารอคอย/ปฏิทินย้อนหลัง)
  ;([['SH-05', 'shared', 5, 2], ['SP-05', 'special', 4, 3], ['VIP-03', 'vip', 6, 3], ['SH-06', 'shared', 3, 1]] as [string, string, number, number][])
    .forEach(([rm, ty, back, los], i) => { mk({ status: 'admitted', type: ty, room: rm, person: 4 + i, dayOffset: -back, createdAgoH: back * 24 + 30, los }) })
  // เตียงว่างที่ถูกกัน/เตรียมห้อง: จองไว้โดยตรง (ระบุเบอร์โทร) · เตรียมห้อง
  R('SH-05', 'free', 30); R('SP-05', 'cleaning', 0.6); { const c = room('SP-05'); if (c) c.sub = 'wait_clean' } R('VIP-03', 'reserved', 2); R('SH-06', 'maintenance', 50); { const m = room('SH-06'); if (m) m.note = 'ปรับปรุงห้องน้ำ' }
  const h = room('VIP-03')!; h.hold_phone = phoneOf(77); h.hold_staff = false; h.hold_patient = 'นางสาว วรัญญา ใจเย็น'; h.hold_hn = hnOf(31); h.hold_at = new Date(T - 2 * H).toISOString()

  // ประวัติครองเตียง 7 วัน (ทุก 3 ชั่วโมง) + เวลาเตรียมห้อง + แบบสำรวจ + ประวัติการใช้งาน
  const rnd = mulberry(20261202)
  for (let t = T - 7 * D; t < T; t += 3 * H) {
    const hour = new Date(t).getHours(), wave = Math.sin(((t - (T - 7 * D)) / D) * 1.3) * 0.12
    const v = Math.min(0.95, Math.max(0.3, 0.6 + wave + (hour >= 8 && hour <= 18 ? 0.07 : -0.04) + (rnd() - 0.5) * 0.12))
    db.occupancy_log.push({ id: nextId(), at: new Date(t).toISOString(), total: db.rooms.length, occupied: Math.round(v * db.rooms.length) })
  }
  snap()
  for (let i = 0; i < 24; i++) db.prep_log.push({ id: nextId(), minutes: Math.round(28 + rnd() * 45), at: new Date(T - i * 6 * H).toISOString() })
  const users = ['บุคลากรภายใน', 'บุคคลทั่วไป', 'บุคคลทั่วไป', 'นักศึกษา/นักเรียน']
  for (let i = 0; i < 9; i++) db.surveys.push({ id: nextId(), created_at: new Date(T - i * 11 * H).toISOString(), user_type: users[i % users.length], ratings: Array.from({ length: 6 }, () => 3 + Math.round(rnd() * 2)), comment: i % 3 === 0 ? 'ใช้งานง่าย ติดตามสถานะได้สะดวก (ข้อมูลจำลอง)' : null })
  audit('โหลดข้อมูลตัวอย่าง', 'ข้อมูลจำลองใน Sandbox')
}

/* ---------------- ตัวสร้างเหตุการณ์จำลอง ---------------- */
function randomBooking(source: 'online' | 'staff'): Booking {
  const [t, f, l] = pick(PEOPLE), type = pick(['shared', 'special', 'special', 'vip', 'doctor']), ph = phoneOf(Math.floor(rid() * 9000) + 100)
  const c = nowIso()
  const b: Booking = {
    code: newCode(), patient: fullName(t, f, l), phone: ph, room_type: type, expected_date: addDays(iso(new Date()), Math.floor(rid() * 4)), reason: source === 'staff' ? 'จองผ่านเจ้าหน้าที่' : 'จองออนไลน์',
    status: 'pending', room_id: null, created_at: c, approved_at: null, assigned_at: null, admitted_at: null, is_demo: true, title: t, insurance: pick(INS), ward: pick(WARD),
    booker_name: `${t} ${f} ${l}`, booker_smc: rid() < 0.25, los_days: null, source, consent_version: source === 'staff' ? 'staff-verbal-1' : 'pn-2026.12', consent_at: c, hn: String(6700000 + Math.floor(rid() * 90000)),
  }
  db.bookings.unshift(b); return b
}

function doAction(action: string, code: string): string {
  const b = booking(code); if (!b) return 'stale'
  if (action === 'approve') { if (b.status !== 'pending') return 'stale'; b.status = 'approved'; b.approved_at = nowIso() }
  else if (action === 'assign') {
    if (b.status !== 'approved') return 'stale'
    const r = db.rooms.find((x) => x.status === 'free' && x.type === b.room_type); if (!r) return 'no_room'
    b.status = 'assigned'; b.room_id = r.id; b.assigned_at = nowIso(); clearHold(r); setRoom(r, 'reserved')
  } else if (action === 'admit') {
    if (b.status !== 'assigned') return 'stale'
    const r = room(b.room_id || ''); if (!r) return 'stale'
    b.status = 'admitted'; b.admitted_at = nowIso(); clearHold(r); setRoom(r, 'occupied')
  } else if (action === 'cancel') {
    if (!['pending', 'approved', 'assigned'].includes(b.status)) return 'stale'
    const rm = b.room_id && b.status === 'assigned' ? room(b.room_id) : undefined
    b.status = 'cancelled'
    if (rm && rm.status === 'reserved' && !hasOtherAssigned(rm.id, b.code)) setRoom(rm, 'free')
  } else return 'stale'
  emit('bookings'); return 'ok'
}

function discharge(r: Room) { setRoom(r, 'cleaning'); r.sub = 'wait_clean'; clearHold(r) }
function ready(r: Room) {
  db.prep_log.push({ id: nextId(), minutes: Math.max(1, Math.round((Date.now() - new Date(r.since).getTime()) / 60000)), at: nowIso() }); setRoom(r, 'free'); emit('prep_log')
}

/** เกิดเหตุการณ์จำลอง 1 อย่าง (สุ่มจากสิ่งที่เป็นไปได้ในตอนนี้) คืนข้อความอธิบาย */
function simStep(): string {
  const pend = db.bookings.filter((b) => b.status === 'pending'), appr = db.bookings.filter((b) => b.status === 'approved' && b.room_type !== 'doctor')
  const asg = db.bookings.filter((b) => b.status === 'assigned'), occ = db.rooms.filter((r) => r.status === 'occupied'), cln = db.rooms.filter((r) => r.status === 'cleaning')
  const free = (t: string) => db.rooms.some((r) => r.status === 'free' && r.type === t)
  const acts: [number, () => string][] = [[2, () => { const b = randomBooking(rid() < 0.25 ? 'staff' : 'online'); emit('bookings'); return `มีคำขอจองใหม่ ${b.patient}` }]]
  if (pend.length) { const b = pick(pend); acts.push([3, () => { if (b.room_type === 'doctor') b.room_type = pick(['shared', 'special']); doAction('approve', b.code); return `อนุมัติการจอง ${b.patient}` }]); if (pend.length > 3) acts.push([1, () => { doAction('cancel', b.code); return `ยกเลิกการจอง ${b.patient}` }]) }
  const canAssign = appr.filter((b) => free(b.room_type)); if (canAssign.length) { const b = pick(canAssign); acts.push([3, () => { doAction('assign', b.code); return `จัดห้อง ${b.patient} → ${b.room_id}` }]) }
  if (asg.length) { const b = pick(asg); acts.push([3, () => { doAction('admit', b.code); return `รับ ${b.patient} เข้าพัก ${b.room_id}` }]) }
  if (occ.length > 2) { const r = pick(occ); acts.push([2, () => { discharge(r); return `จำหน่ายผู้ป่วย ห้อง ${r.id} → เตรียมห้อง` }]) }
  if (cln.length) { const r = pick(cln); acts.push([3, () => { ready(r); return `เตรียมห้อง ${r.id} เสร็จ → ว่าง` }]) }
  const total = acts.reduce((s, a) => s + a[0], 0); let x = rid() * total
  for (const [w, f] of acts) { x -= w; if (x <= 0) return f() }
  return acts[0][1]()
}

/* ---------------- RPC เลียนแบบฟังก์ชันฝั่งฐานข้อมูล ---------------- */
type Args = Record<string, unknown>
const s = (v: unknown) => (v == null ? '' : String(v))
function hnCheck(h: string): Res | null { return h && !HN_RE.test(h) ? fail('bad hn') : null }

function rpc(fn: string, a: Args): Res {
  switch (fn) {
    case 'log_event': audit(s(a.p_action), s(a.p_detail), a.p_entity ? s(a.p_entity) : undefined, a.p_entity_id ? s(a.p_entity_id) : undefined); emit('audit_log'); return ok(null)
    case 'log_consent': return ok(null)

    case 'create_booking_v4': {
      if (!s(a.p_consent)) return fail('consent required')
      if (setting('booking_open', 'true') === 'false') return fail('booking closed')
      const win = Math.max(1, Math.min(60, parseInt(setting('booking_window_days', '7')) || 7)), d = s(a.p_date), today = iso(new Date())
      if (!d || d < today || d > addDays(today, win)) return fail('bad date')
      if (!s(a.p_fname).trim() || !s(a.p_lname).trim()) return fail('bad name')
      if (!PHONE_RE.test(s(a.p_phone))) return fail('check constraint phone')
      const hn = s(a.p_hn).trim(), e = hnCheck(hn); if (e) return e
      const c = nowIso()
      const b: Booking = { code: newCode(), patient: fullName(s(a.p_title), s(a.p_fname), s(a.p_lname)), phone: s(a.p_phone), room_type: s(a.p_type), expected_date: d, reason: 'จองออนไลน์', status: 'pending', room_id: null,
        created_at: c, approved_at: null, assigned_at: null, admitted_at: null, is_demo: true, title: s(a.p_title), insurance: s(a.p_insurance), ward: s(a.p_ward), booker_name: s(a.p_bname).slice(0, 120),
        booker_smc: !!a.p_smc, los_days: null, source: 'online', consent_version: s(a.p_consent).slice(0, 20), consent_at: c, hn: hn || null }
      db.bookings.unshift(b); audit('จองออนไลน์ (ผู้ป่วย/ญาติ)', '', 'booking', b.code); emit('bookings', 'audit_log'); return ok(b.code)
    }
    case 'track_by_phone': {
      const p = s(a.p_phone); if (!PHONE_RE.test(p)) return ok([])
      const rows = db.bookings.filter((b) => b.phone === p && b.status !== 'cancelled').sort((x, y) => +new Date(y.created_at) - +new Date(x.created_at)).slice(0, 5)
      return ok(rows.map((b) => ({ status: b.status, room_type: b.room_type, expected_date: b.expected_date, created_at: b.created_at, approved_at: b.approved_at, assigned_at: b.assigned_at, admitted_at: b.admitted_at,
        ahead: db.bookings.filter((x) => x.room_type === b.room_type && ['pending', 'approved'].includes(x.status) && x.created_at < b.created_at).length })))
    }
    case 'submit_survey': db.surveys.unshift({ id: nextId(), created_at: nowIso(), user_type: s(a.p_user_type).slice(0, 60), ratings: (a.p_ratings as number[]) || [], comment: s(a.p_comment).slice(0, 1000) || null }); emit('surveys'); return ok(null)
  }

  // ----- ต่อจากนี้เฉพาะเจ้าหน้าที่/แอดมิน (ตรวจสิทธิ์เหมือนฝั่งฐานข้อมูล) -----
  if (fn.startsWith('admin_')) { if (!isAdmin()) return fail('forbidden') } else if (!isStaff()) return fail('forbidden')

  switch (fn) {
    case 'staff_action': { const r = doAction(s(a.p_action), s(a.p_id)); if (r === 'ok') { audit('staff:' + s(a.p_action), '', 'booking', s(a.p_id)); emit('audit_log') } return ok(r) }

    case 'staff_move_room_v3': {
      const r = room(s(a.p_room)); if (!r) return fail('not found')
      const to = s(a.p_to) as RoomStatus, from = r.status, sub = s(a.p_sub) as 'wait_clean' | 'wait_repair' | '', note = s(a.p_note).trim().slice(0, 200) || null
      if (sub && sub !== 'wait_clean' && sub !== 'wait_repair') return fail('bad sub')
      if (from === 'cleaning' && to === 'cleaning') { r.sub = sub || r.sub || 'wait_clean'; r.note = note; emit('rooms'); audit('อัปเดตสถานะเตรียมห้อง', r.sub, 'room', r.id); return ok('ok') }
      if (from === to) return ok('same')
      const closed = (x: RoomStatus) => x === 'maintenance' || x === 'disabled'
      if (closed(to)) {
        if (!['free', 'cleaning', 'maintenance', 'disabled'].includes(from)) return fail('bad transition')
        setRoom(r, to); r.note = note
      } else if (closed(from)) {
        if (to === 'free') setRoom(r, 'free')
        else if (to === 'cleaning') { setRoom(r, 'cleaning'); r.sub = sub || 'wait_clean'; r.note = note }
        else return fail('bad transition')
      } else if (to === 'cleaning' && (from === 'free' || from === 'occupied')) {
        if (from === 'occupied') discharge(r); else setRoom(r, 'cleaning')
        r.sub = sub || 'wait_clean'; r.note = note
      } else if (from === 'cleaning' && to === 'free') { ready(r); audit('ยืนยันทำความสะอาดแล้ว · พร้อมใช้งาน', '', 'room', r.id); return ok('ok') }
      else return rpc('staff_move_room_v2', a)
      audit('ย้ายสถานะเตียง', `${from} → ${to}${note ? ' · ' + note : ''}`, 'room', r.id)
      return ok('ok')
    }

    case 'staff_move_room_v2': {
      const r = room(s(a.p_room)); if (!r) return fail('not found')
      const to = s(a.p_to) as RoomStatus, from = r.status
      if (from === to) return ok('same')
      let res = 'ok'
      if (from === 'free' && to === 'reserved') {
        const ph = s(a.p_phone), hn = s(a.p_hn).trim()
        if (!a.p_staff && !PHONE_RE.test(ph)) return fail('hold contact required')
        const e = hnCheck(hn); if (e) return e
        r.hold_phone = ph || null; r.hold_staff = !!a.p_staff; r.hold_patient = s(a.p_patient).trim().slice(0, 120) || null; r.hold_hn = hn || null; r.hold_at = nowIso(); setRoom(r, 'reserved')
      } else if (from === 'occupied' && to === 'cleaning') discharge(r)
      else if (from === 'cleaning' && to === 'free') ready(r)
      else if (from === 'free' && (to === 'cleaning' || to === 'occupied')) setRoom(r, to)
      else if (from === 'reserved' && to === 'occupied') { const b = db.bookings.find((x) => x.room_id === r.id && x.status === 'assigned'); if (b) res = doAction('admit', b.code); else setRoom(r, 'occupied') }
      else if (from === 'reserved' && to === 'free') {
        db.bookings.filter((x) => x.room_id === r.id && x.status === 'assigned').forEach((x) => { x.status = 'approved'; x.room_id = null; x.assigned_at = null })
        clearHold(r); setRoom(r, 'free'); emit('bookings')
      } else if (from === 'occupied' && to === 'free') { clearHold(r); setRoom(r, 'free') }
      else return fail('bad transition')
      if (res === 'ok') { audit('ย้ายสถานะเตียง', `${from} → ${to}${to === 'reserved' ? (a.p_staff ? ' (เจ้าหน้าที่รับประสาน)' : ` (โทร ${s(a.p_phone)})`) : ''}`, 'room', r.id); emit('audit_log') }
      return ok(res)
    }

    case 'staff_set_booking_type': {
      if (!['shared', 'special', 'vip'].includes(s(a.p_type))) return fail('bad type')
      const b = booking(s(a.p_code)); if (!b || !['pending', 'approved'].includes(b.status) || b.room_type !== 'doctor') return ok('stale')
      b.room_type = s(a.p_type); audit('กำหนดประเภทห้อง', b.room_type, 'booking', b.code); emit('bookings', 'audit_log'); return ok('ok')
    }

    case 'staff_update_booking_v2': {
      if (!s(a.p_patient).trim()) return fail('bad name'); if (!PHONE_RE.test(s(a.p_phone))) return fail('check constraint phone')
      const hn = s(a.p_hn).trim(), e = hnCheck(hn); if (e) return e
      const b = booking(s(a.p_code)); if (!b || !['pending', 'approved', 'assigned', 'admitted'].includes(b.status)) return ok('stale')
      Object.assign(b, { patient: s(a.p_patient).trim().slice(0, 120), phone: s(a.p_phone), insurance: s(a.p_insurance).slice(0, 80), ward: s(a.p_ward).slice(0, 80), expected_date: s(a.p_date) || b.expected_date,
        los_days: a.p_los ? Number(a.p_los) : null, reason: s(a.p_reason).slice(0, 200) || null, booker_name: s(a.p_booker).slice(0, 120), hn: hn || null })
      audit('staff:update_booking', '', 'booking', b.code); emit('bookings', 'audit_log'); return ok('ok')
    }

    case 'staff_create_booking_v2': {
      const today = iso(new Date()), d = s(a.p_date)
      if (!d || d < today || d > addDays(today, 365)) return fail('bad date')
      if (!s(a.p_fname).trim() || !s(a.p_lname).trim()) return fail('bad name'); if (!PHONE_RE.test(s(a.p_phone))) return fail('check constraint phone')
      const type = s(a.p_type); if (type !== 'doctor' && !db.room_types.some((t) => t.code === type)) return fail('bad type')
      const hn = s(a.p_hn).trim(), e = hnCheck(hn); if (e) return e
      const c = nowIso(), nm = fullName(s(a.p_title), s(a.p_fname), s(a.p_lname))
      const b: Booking = { code: newCode(), patient: nm, phone: s(a.p_phone), room_type: type, expected_date: d, reason: s(a.p_reason).slice(0, 200) || 'จองผ่านเจ้าหน้าที่', status: 'pending', room_id: null, created_at: c,
        approved_at: null, assigned_at: null, admitted_at: null, is_demo: true, title: s(a.p_title), insurance: s(a.p_insurance), ward: s(a.p_ward), booker_name: s(a.p_bname) || nm, booker_smc: false,
        los_days: a.p_los ? Number(a.p_los) : null, source: 'staff', consent_version: 'staff-verbal-1', consent_at: c, hn: hn || null }
      db.bookings.unshift(b); audit('staff:create_booking', '', 'booking', b.code); emit('bookings', 'audit_log')
      if (a.p_approve && type !== 'doctor') doAction('approve', b.code)
      return ok(b.code)
    }

    case 'staff_reschedule_booking': {
      const b = booking(s(a.p_code)); if (!b) return fail('not found')
      if (!['pending', 'approved', 'assigned'].includes(b.status)) return ok('stale')
      const d = s(a.p_date) || b.expected_date, today = iso(new Date())
      if (d < today || d > addDays(today, 365)) return fail('bad date')
      const to = s(a.p_room), old = b.room_id
      if (to && to !== old) {
        if (b.status === 'pending') return fail('not approved')
        const nr = room(to); if (!nr) return fail('not found'); if (nr.status === 'maintenance' || nr.status === 'disabled') return fail('room closed'); if (nr.status === 'occupied') return fail('room busy')
        if (nr.status === 'reserved' && !hasOtherAssigned(nr.id, b.code)) return fail('room busy') // เตียงที่ถูกจองไว้โดยตรง ห้ามแทรก (ตรงกับ SQL 006)
        b.room_id = to; b.room_type = nr.type; b.expected_date = d; b.status = 'assigned'; b.assigned_at ||= nowIso(); b.approved_at ||= nowIso()
        if (nr.status === 'free') { clearHold(nr); setRoom(nr, 'reserved') }
        const o = old ? room(old) : undefined
        if (o && o.status === 'reserved' && !hasOtherAssigned(o.id, b.code)) { clearHold(o); setRoom(o, 'free') }
      } else b.expected_date = d
      audit('ย้ายการจองในปฏิทิน', `${to || old || '-'} · ${d}`, 'booking', b.code); emit('bookings', 'audit_log'); return ok('ok')
    }

    case 'admin_set_room_type': {
      if (!db.room_types.some((t) => t.code === s(a.p_type))) return fail('bad type')
      const r = room(s(a.p_id)); if (!r || r.status !== 'free') return fail('room in use')
      r.type = s(a.p_type); audit('แก้ประเภทห้อง', r.type, 'room', r.id); emit('rooms', 'audit_log'); return ok('ok')
    }
    case 'admin_add_room': {
      const id = s(a.p_id); if (!/^[A-Z0-9_-]{1,12}$/.test(id) || room(id)) return fail('bad id'); if (!db.room_types.some((t) => t.code === s(a.p_type))) return fail('bad type')
      db.rooms.push({ id, type: s(a.p_type), status: 'free', since: nowIso() }); db.rooms.sort((x, y) => x.id.localeCompare(y.id)); audit('เพิ่มห้อง', s(a.p_type), 'room', id); snap(); emit('rooms', 'audit_log', 'occupancy_log'); return ok('ok')
    }
    case 'admin_delete_room': {
      const r = room(s(a.p_id)); if (!r) return fail('not found'); if (r.status !== 'free' || db.bookings.some((b) => b.room_id === r.id)) return fail('room in use')
      db.rooms = db.rooms.filter((x) => x.id !== r.id); audit('ลบห้อง', '', 'room', r.id); emit('rooms', 'audit_log'); return ok('ok')
    }
    case 'admin_update_profile': {
      const p = db.profiles.find((x) => x.id === s(a.p_id)); if (!p) return fail('not found')
      if (p.role === ui.role && (s(a.p_role) !== 'admin' || !a.p_active) && p.id === `sandbox-${ui.role}`) return fail('cannot demote self')
      p.name = s(a.p_name).slice(0, 120); p.role = s(a.p_role) as Role; p.active = !!a.p_active; audit('แก้ไขผู้ใช้', `${p.role}`, 'profile', p.id); emit('profiles', 'audit_log'); return ok('ok')
    }
  }
  return fail(`ฟังก์ชัน ${fn} ไม่รองรับใน Sandbox`)
}

/* ---------------- ตัวสร้างคำสั่งค้นตาราง (เลียนแบบ supabase-js เท่าที่หน้าเว็บใช้) ---------------- */
const DATE_RE = /^\d{4}-\d{2}-\d{2}T/
const cmp = (x: unknown, y: unknown): number => (typeof x === 'string' && typeof y === 'string' && DATE_RE.test(x) && DATE_RE.test(y) ? Date.parse(x) - Date.parse(y) : x == null ? -1 : y == null ? 1 : x < y ? -1 : x > y ? 1 : 0)
const PK: Partial<Record<Table, string>> = { app_settings: 'key', room_types: 'code', rooms: 'id', bookings: 'code', profiles: 'id' }
const ADMIN_WRITE: Table[] = ['app_settings', 'room_types', 'profiles']

class QB implements PromiseLike<Res> {
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select'
  private filters: ((r: Row) => boolean)[] = []
  private ord: { col: string; asc: boolean } | null = null
  private lim = Infinity; private off = 0; private one = false; private payload: Row | Row[] | null = null
  constructor(private t: Table) {}
  select(_c?: string) { return this }
  insert(v: Row | Row[]) { this.op = 'insert'; this.payload = v; return this }
  update(v: Row) { this.op = 'update'; this.payload = v; return this }
  upsert(v: Row | Row[]) { this.op = 'upsert'; this.payload = v; return this }
  delete() { this.op = 'delete'; return this }
  eq(c: string, v: unknown) { this.filters.push((r) => r[c] === v); return this }
  gte(c: string, v: unknown) { this.filters.push((r) => cmp(r[c], v) >= 0); return this }
  lte(c: string, v: unknown) { this.filters.push((r) => cmp(r[c], v) <= 0); return this }
  lt(c: string, v: unknown) { this.filters.push((r) => cmp(r[c], v) < 0); return this }
  range(from: number, to: number) { this.off = from; this.lim = to - from + 1; return this }
  like(c: string, pat: string) { const re = new RegExp('^' + pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); this.filters.push((r) => re.test(String(r[c] ?? ''))); return this }
  order(c: string, o?: { ascending?: boolean }) { this.ord = { col: c, asc: o?.ascending !== false }; return this }
  limit(n: number) { this.lim = n; return this }
  maybeSingle() { this.one = true; return this }
  single() { this.one = true; return this }
  then<A = Res, B = never>(res?: ((v: Res) => A | PromiseLike<A>) | null, rej?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
    return Promise.resolve().then(() => this.exec()).then(res, rej)
  }
  private exec(): Res {
    ensure()
    const tbl = db[this.t] as unknown as Row[], match = (r: Row) => this.filters.every((f) => f(r))
    if (this.op !== 'select') {
      if (!isStaff()) return fail('forbidden')
      if (ADMIN_WRITE.includes(this.t) && !isAdmin()) return fail('forbidden')
    }
    if (this.op === 'select') {
      let rows = tbl.filter(match)
      if (this.ord) { const { col, asc } = this.ord; rows = [...rows].sort((x, y) => (asc ? 1 : -1) * cmp(x[col], y[col])) }
      rows = rows.slice(this.off, this.off + this.lim).map((r) => ({ ...r }))
      return ok(this.one ? rows[0] ?? null : rows)
    }
    const pk = PK[this.t]
    if (this.op === 'insert') { (Array.isArray(this.payload) ? this.payload : [this.payload!]).forEach((p) => tbl.push({ id: nextId(), ...p })) }
    else if (this.op === 'update') tbl.filter(match).forEach((r) => Object.assign(r, this.payload))
    else if (this.op === 'upsert') {
      (Array.isArray(this.payload) ? this.payload : [this.payload!]).forEach((p) => {
        const ex = pk ? tbl.find((r) => r[pk] === p[pk]) : undefined
        if (ex) Object.assign(ex, p); else tbl.push({ ...p })
      })
    } else if (this.op === 'delete') { const keep = tbl.filter((r) => !match(r)); tbl.length = 0; tbl.push(...keep) }
    emit(this.t); return ok(null)
  }
}

interface Chan { __sandbox: true; on: (ev: string, f: { table?: string }, cb: () => void) => Chan; subscribe: () => Chan; unsubscribe: () => void }
function channel(): Chan {
  const subs: { t: Table; cb: () => void }[] = []
  const c: Chan = {
    __sandbox: true,
    on(_ev, f, cb) { if (f.table) subs.push({ t: f.table as Table, cb }); return c },
    subscribe() { subs.forEach((x) => { ensure(); if (!listeners.has(x.t)) listeners.set(x.t, new Set()); listeners.get(x.t)!.add(x.cb) }); return c },
    unsubscribe() { subs.forEach((x) => listeners.get(x.t)?.delete(x.cb)) },
  }
  return c
}

const blobs = new Map<string, string>()
export const sandboxClient = {
  rpc: (fn: string, args: Args = {}) => Promise.resolve().then(() => { ensure(); return rpc(fn, args) }),
  from: (t: string) => new QB(t as Table),
  channel: (_name: string) => channel(),
  removeChannel: (c: Chan) => { c?.unsubscribe?.(); return Promise.resolve('ok') },
  storage: { from: (_b: string) => ({
    upload: async (path: string, file: Blob) => { if (!isAdmin()) return { data: null, error: { message: 'forbidden' } }; blobs.set(path, URL.createObjectURL(file)); return { data: { path }, error: null } },
    getPublicUrl: (path: string) => ({ data: { publicUrl: blobs.get(path) || '' } }),
  }) },
}

/* ---------------- ส่วนควบคุมที่หน้าจอ Sandbox เรียกใช้ ---------------- */
let timer: number | undefined
export const sandbox = {
  ui: () => { ensure(); return ui },
  subscribe: (f: () => void) => { uiSubs.add(f); return () => { uiSubs.delete(f) } },
  setRole: (r: SandboxRole) => { ensure(); setUi({ role: r }); },
  /** โหลดข้อมูลตัวอย่างใหม่ทั้งชุด (แทนที่ข้อมูลเดิมใน Sandbox) */
  seed: () => { ensure(); sandbox.setAuto(false); seedData(); persist(); emit('rooms', 'bookings', 'prep_log', 'occupancy_log', 'surveys', 'audit_log'); setUi({ seeded: true }) },
  /** ล้างข้อมูลทั้งหมด: รายการจอง/แบบสำรวจ/ประวัติ ถูกลบ และเตียงทุกห้องกลับเป็นว่าง (คงรายการห้องและการตั้งค่าไว้) */
  clear: () => {
    ensure(); sandbox.setAuto(false)
    const keep = { rooms: db.rooms.map((r) => ({ id: r.id, type: r.type, status: 'free' as RoomStatus, since: nowIso() })), s: db.app_settings, p: db.profiles, t: db.room_types }
    db = { ...emptyDB(), rooms: keep.rooms, app_settings: keep.s, profiles: keep.p, room_types: keep.t }
    snap(); persist(); emit('rooms', 'bookings', 'prep_log', 'occupancy_log', 'surveys', 'audit_log', 'room_types', 'app_settings'); setUi({ seeded: false })
  },
  step: (): string => { ensure(); const m = simStep(); persist(); return m },
  setAuto: (on: boolean) => {
    window.clearInterval(timer); timer = undefined
    if (on) timer = window.setInterval(() => { simStep(); persist() }, 3000)
    setUi({ auto: on })
  },
  /** ข้อมูลชุดปัจจุบัน (ใช้แสดงจำนวนในแผงควบคุม) */
  counts: () => { ensure(); return { rooms: db.rooms.length, bookings: db.bookings.length, surveys: db.surveys.length, audit: db.audit_log.length } },
}

