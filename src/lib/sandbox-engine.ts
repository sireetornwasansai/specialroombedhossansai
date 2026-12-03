import type { Booking, BookingStatus, OccPoint, Room, RoomStatus } from './types'
import { addDays, iso } from './format'

/**
 * Sandbox engine — จำลองกติกาของฟังก์ชันฐานข้อมูล (supabase/*.sql) ในหน่วยความจำของเบราว์เซอร์
 * ไม่มีการเรียก Supabase ใด ๆ · ฟังก์ชันทั้งหมดเป็น pure: รับ state เดิม คืน state ใหม่ (ล้มเหลว = คืน state เดิม)
 * กติกาต้องตรงกับ SQL จริง ฝั่งฐานข้อมูลเป็นผู้ตัดสินในระบบจริง
 */
export type SandboxRole = 'admin' | 'director' | 'staff' | 'patient'
export interface LogRow { at: string; actor: string; action: string; detail: string }
export interface SandboxState { rooms: Room[]; bookings: Booking[]; prep: number[]; occ: OccPoint[]; log: LogRow[]; seeded: boolean }
export interface RpcResult { data?: unknown; error?: { message: string } | null }

const LOS_DEFAULT = 3
const HN_RE = /^[0-9A-Za-z/-]{1,20}$/
const ACTIVE: BookingStatus[] = ['pending', 'approved', 'assigned', 'admitted']
const nowISO = (offsetMs = 0) => new Date(Date.now() - offsetMs).toISOString()
const H = 36e5, M = 6e4
class Fail extends Error {}
const fail = (m: string): never => { throw new Fail(m) }

const ROOMS: [string, string][] = [
  ...['S01', 'S02', 'S03', 'S04', 'S05', 'S06'].map((id) => [id, 'shared'] as [string, string]),
  ...['P01', 'P02', 'P03', 'P04', 'P05'].map((id) => [id, 'special'] as [string, string]),
  ...['V01', 'V02', 'V03', 'V04'].map((id) => [id, 'vip'] as [string, string]),
]
const FIRST = ['สมชาย', 'สมศรี', 'วิชัย', 'มาลี', 'ประยุทธ', 'สุดา', 'บุญช่วย', 'นิภา', 'อนันต์', 'ศิริพร', 'ธีระ', 'ปราณี', 'กิตติ', 'จันทร์เพ็ญ', 'สมพงษ์', 'รัตนา']
const LAST = ['ใจดี', 'สุขสวัสดิ์', 'แก้วมณี', 'ทองดี', 'วงศ์ษา', 'ศรีวิชัย', 'คำปัน', 'อินทร์แก้ว', 'สายสิงห์', 'ปัญญา']
const TITLE = ['นาย', 'นาง', 'นางสาว']
const INS = ['ข้าราชการ เบิกต้นสังกัด', 'ประกันสุขภาพถ้วนหน้า (บัตร 30 บาท)', 'ประกันสังคม', 'อาสาสมัครสาธารณสุข (อสม.)', 'จ่ายเอง']
const WARD = ['หอผู้ป่วยศัลยกรรม', 'หอผู้ป่วยอายุรกรรม', 'หอผู้ป่วยสูติ-นรีเวช', 'หอผู้ป่วยกระดูกและข้อ', 'ไม่ระบุอาคาร']
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1))
const phone = () => '08' + String(rnd(0, 99999999)).padStart(8, '0')
const hn = () => String(rnd(66, 69)) + String(rnd(0, 99999)).padStart(5, '0')

function code(taken: Set<string>): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (;;) { const c = Array.from({ length: 5 }, () => A[Math.floor(Math.random() * A.length)]).join(''); if (!taken.has(c)) return c }
}

function clone(s: SandboxState): SandboxState {
  return { ...s, rooms: s.rooms.map((r) => ({ ...r })), bookings: s.bookings.map((b) => ({ ...b })), prep: [...s.prep], occ: [...s.occ], log: [...s.log] }
}
const occCount = (s: SandboxState) => s.rooms.filter((r) => r.status === 'occupied').length
function pushOcc(s: SandboxState) {
  s.occ.push({ at: nowISO(), total: s.rooms.length, occupied: occCount(s) })
  if (s.occ.length > 600) s.occ = s.occ.slice(-600)
}
function addLog(s: SandboxState, actor: string, action: string, detail = '') {
  s.log.unshift({ at: nowISO(), actor, action, detail }); if (s.log.length > 120) s.log.length = 120
}

function booking(p: Partial<Booking> & { code: string; patient: string; room_type: string; expected_date: string; status: BookingStatus }): Booking {
  return {
    phone: phone(), reason: 'จองออนไลน์', room_id: null, created_at: nowISO(), approved_at: null, assigned_at: null, admitted_at: null, is_demo: true,
    title: null, insurance: pick(INS), ward: pick(WARD), booker_name: null, booker_smc: false, hn: null, los_days: null, source: 'online', consent_version: 'sandbox', consent_at: nowISO(), ...p,
  }
}

/** โหลดข้อมูลตัวอย่าง: 15 ห้อง · 14 รายการจอง · ประวัติครองเตียงย้อนหลัง 7 วัน (ห้องกับรายการจองสอดคล้องกัน) */
export function seedSandbox(): SandboxState {
  const today = iso(new Date()); const taken = new Set<string>(); const c = () => { const x = code(taken); taken.add(x); return x }
  const rooms: Room[] = ROOMS.map(([id, type]) => ({ id, type, status: 'free' as RoomStatus, since: nowISO(rnd(1, 30) * H), hold_phone: null, hold_staff: false }))
  const R = (id: string) => rooms.find((r) => r.id === id)!
  const bookings: Booking[] = []
  const name = () => `${pick(FIRST)} ${pick(LAST)}`
  // ผู้พักอยู่ (occupied)
  ;[['S01', 'shared', 2], ['S02', 'shared', 1], ['P01', 'special', 3], ['P04', 'special', 1], ['V01', 'vip', 2]].forEach(([id, type, days], i) => {
    const adm = (days as number) * 24 * H
    bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: type as string, expected_date: addDays(today, -(days as number)), status: 'admitted', room_id: id as string,
      created_at: nowISO(adm + 20 * H), approved_at: nowISO(adm + 18 * H), assigned_at: nowISO(adm + 3 * H), admitted_at: nowISO(adm), los_days: i % 2 ? 4 : null, hn: hn() }))
    R(id as string).status = 'occupied'; R(id as string).since = nowISO(adm)
  })
  // จัดห้องแล้ว รอเข้าพัก (reserved)
  ;[['S03', 'shared'], ['P02', 'special'], ['V03', 'vip']].forEach(([id, type], i) => {
    const b = booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: type, expected_date: addDays(today, i), status: 'assigned', room_id: id, created_at: nowISO(30 * H), approved_at: nowISO(26 * H), assigned_at: nowISO(5 * H), hn: i === 0 ? hn() : null })
    bookings.push(b); R(id).status = 'reserved'; R(id).since = nowISO(5 * H); R(id).hold_phone = b.phone
  })
  R('S04').status = 'cleaning'; R('S04').since = nowISO(25 * M)
  // อนุมัติแล้ว รอจัดห้อง / รอตรวจสอบ / แพทย์พิจารณา / ยกเลิก
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'special', expected_date: addDays(today, 1), status: 'approved', created_at: nowISO(20 * H), approved_at: nowISO(15 * H), hn: hn() }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'shared', expected_date: addDays(today, 2), status: 'approved', created_at: nowISO(18 * H), approved_at: nowISO(12 * H), los_days: 5 }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'special', expected_date: addDays(today, 2), status: 'pending', created_at: nowISO(6 * H) }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'vip', expected_date: addDays(today, 3), status: 'pending', created_at: nowISO(3 * H), hn: hn() }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'doctor', expected_date: addDays(today, 1), status: 'pending', created_at: nowISO(2 * H) }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'shared', expected_date: addDays(today, 4), status: 'pending', created_at: nowISO(1 * H) }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'vip', expected_date: addDays(today, 1), status: 'cancelled', created_at: nowISO(40 * H) }))
  bookings.push(booking({ code: c(), patient: `${pick(TITLE)}${name()}`, room_type: 'shared', expected_date: today, status: 'approved', created_at: nowISO(9 * H), approved_at: nowISO(4 * H) }))
  // ประวัติครองเตียง 7 วัน (ทุก 3 ชั่วโมง) และเวลาเตรียมห้อง
  const occ: OccPoint[] = []
  for (let t = 7 * 24; t > 0; t -= 3) occ.push({ at: nowISO(t * H), total: rooms.length, occupied: Math.max(2, Math.min(rooms.length - 3, 8 + Math.round(3 * Math.sin(t / 9) + rnd(-1, 1)))) })
  occ.push({ at: nowISO(), total: rooms.length, occupied: rooms.filter((r) => r.status === 'occupied').length })
  const s: SandboxState = { rooms, bookings: bookings.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)), prep: [22, 35, 28, 41, 30, 25], occ, log: [], seeded: true }
  addLog(s, 'ระบบ', 'โหลดข้อมูลตัวอย่าง', `${rooms.length} ห้อง · ${bookings.length} รายการจอง`)
  return s
}

/** ล้างข้อมูลจำลองทั้งหมด: ลบการจอง ประวัติ และรีเซ็ตทุกห้องเป็นว่าง */
export function clearSandbox(prev?: SandboxState): SandboxState {
  const rooms: Room[] = (prev?.rooms.length ? prev.rooms.map((r) => r.id) : ROOMS.map(([id]) => id)).map((id) => {
    const type = (prev?.rooms.find((r) => r.id === id)?.type) || ROOMS.find(([x]) => x === id)?.[1] || 'shared'
    return { id, type, status: 'free' as RoomStatus, since: nowISO(), hold_phone: null, hold_staff: false }
  })
  const s: SandboxState = { rooms, bookings: [], prep: [], occ: [{ at: nowISO(), total: rooms.length, occupied: 0 }], log: [], seeded: false }
  addLog(s, 'ระบบ', 'ล้างข้อมูลจำลอง', 'ห้องทุกห้องกลับเป็นว่าง ไม่มีรายการจอง')
  return s
}

/* ---------------- กติกาแต่ละขั้น (ตรงกับฟังก์ชัน _do / staff_move_room ในฐานข้อมูล) ---------------- */
const room = (s: SandboxState, id: string) => s.rooms.find((r) => r.id === id) || fail('not found')
const bk = (s: SandboxState, c: string) => s.bookings.find((b) => b.code === c) || fail('not found')

function doAction(s: SandboxState, action: string, id: string): string {
  if (action === 'approve') { const b = bk(s, id); if (b.status !== 'pending') return 'stale'; b.status = 'approved'; b.approved_at = nowISO(); return 'ok' }
  if (action === 'assign') {
    const b = bk(s, id); if (b.status !== 'approved') return 'stale'
    if (b.room_type === 'doctor') fail('set type first')
    const r = s.rooms.filter((x) => x.type === b.room_type && x.status === 'free').sort((a, c) => a.id.localeCompare(c.id))[0]
    if (!r) return 'no_room'
    b.status = 'assigned'; b.room_id = r.id; b.assigned_at = nowISO()
    r.status = 'reserved'; r.since = nowISO(); r.hold_phone = b.phone; r.hold_staff = false; return 'ok'
  }
  if (action === 'admit') {
    const b = bk(s, id); if (b.status !== 'assigned') return 'stale'
    b.status = 'admitted'; b.admitted_at = nowISO()
    const r = b.room_id ? s.rooms.find((x) => x.id === b.room_id) : undefined; if (r) { r.status = 'occupied'; r.since = nowISO(); r.hold_phone = null; r.hold_staff = false } return 'ok'
  }
  if (action === 'cancel') {
    const b = bk(s, id); if (!['pending', 'approved', 'assigned'].includes(b.status)) return 'stale'
    const r = b.room_id ? s.rooms.find((x) => x.id === b.room_id) : undefined
    if (r && r.status === 'reserved') { r.status = 'free'; r.since = nowISO(); r.hold_phone = null; r.hold_staff = false }
    b.status = 'cancelled'; return 'ok'
  }
  if (action === 'out') { const r = room(s, id); if (r.status !== 'occupied') return 'stale'; r.status = 'cleaning'; r.since = nowISO(); return 'ok' }
  if (action === 'ready') {
    const r = room(s, id); if (r.status !== 'cleaning') return 'stale'
    s.prep.push(Math.max(1, Math.round((Date.now() - +new Date(r.since)) / M))); if (s.prep.length > 200) s.prep.shift()
    r.status = 'free'; r.since = nowISO(); return 'ok'
  }
  return fail('bad action')
}

function moveRoom(s: SandboxState, id: string, to: RoomStatus): string {
  const r = room(s, id); if (r.status === to) return 'same'
  const from = r.status
  if (from === 'occupied' && to === 'cleaning') return doAction(s, 'out', id)
  if (from === 'cleaning' && to === 'free') return doAction(s, 'ready', id)
  if (from === 'free' && ['cleaning', 'occupied', 'reserved'].includes(to)) { r.status = to; r.since = nowISO(); return 'ok' }
  if (from === 'reserved' && to === 'occupied') {
    const b = s.bookings.find((x) => x.room_id === id && x.status === 'assigned')
    if (b) return doAction(s, 'admit', b.code)
    r.status = 'occupied'; r.since = nowISO(); return 'ok'
  }
  if (from === 'reserved' && to === 'free') {
    s.bookings.filter((x) => x.room_id === id && x.status === 'assigned').forEach((x) => { x.status = 'approved'; x.room_id = null; x.assigned_at = null })
    r.status = 'free'; r.since = nowISO(); return 'ok'
  }
  if (from === 'occupied' && to === 'free') { r.status = 'free'; r.since = nowISO(); return 'ok' }
  return fail('bad transition')
}

const start = (b: Booking) => (b.admitted_at ? iso(new Date(b.admitted_at)) : b.expected_date)
const endOf = (b: Booking) => addDays(start(b), b.los_days || LOS_DEFAULT)
export const overlaps = (aS: string, aE: string, bS: string, bE: string) => aS < bE && bS < aE

function createBooking(s: SandboxState, a: Record<string, unknown>, mode: 'online' | 'staff'): string {
  const str = (k: string) => String(a[k] ?? '')
  const fname = str('p_fname').trim(), lname = str('p_lname').trim(), date = str('p_date'), ph = str('p_phone'), h = str('p_hn').trim() || null, type = str('p_type')
  const today = iso(new Date())
  if (mode === 'online') { if (!str('p_consent')) fail('consent required') }
  const win = mode === 'online' ? 7 : 365
  if (!date || date < today || date > addDays(today, win)) fail('bad date')
  if (!fname || !lname) fail('bad name')
  if (!/^[0-9]{10}$/.test(ph)) fail('check constraint phone')
  if (h && !HN_RE.test(h)) fail('bad hn')
  if (type !== 'doctor' && !s.rooms.some((r) => r.type === type)) fail('bad type')
  const c = code(new Set(s.bookings.map((b) => b.code)))
  s.bookings.unshift(booking({
    code: c, status: 'pending', patient: `${str('p_title')} ${fname} ${lname}`.trim().slice(0, 120), phone: ph, room_type: type, expected_date: date, title: str('p_title'), insurance: str('p_insurance'), ward: str('p_ward'),
    booker_name: (str('p_bname').trim() || `${str('p_title')} ${fname} ${lname}`).slice(0, 120), booker_smc: a.p_smc === true, hn: h, los_days: a.p_los ? Number(a.p_los) : null,
    reason: mode === 'staff' ? str('p_reason') || 'จองผ่านเจ้าหน้าที่' : 'จองออนไลน์', source: mode === 'staff' ? 'staff' : 'online', is_demo: true,
    consent_version: mode === 'staff' ? 'staff-verbal-1' : str('p_consent'), consent_at: nowISO(),
  }))
  return c
}

const STAFF_ONLY = new Set(['staff_action', 'staff_set_booking_type', 'staff_move_room', 'staff_move_room_v2', 'staff_reschedule_booking', 'staff_create_booking', 'staff_create_booking_v2', 'staff_update_booking', 'staff_update_booking_v2'])
const ROLE_LABEL: Record<SandboxRole, string> = { admin: 'แอดมิน', director: 'ผู้บริหาร', staff: 'เจ้าหน้าที่', patient: 'ผู้ป่วย/ญาติ' }

/** จุดเรียกเดียวแทน supabase.rpc(): คืน { state, res } — ถ้า error คืน state เดิมโดยไม่แก้ไข */
export function runRpc(prev: SandboxState, fn: string, a: Record<string, unknown>, role: SandboxRole): { state: SandboxState; res: RpcResult } {
  const s = clone(prev); const before = occCount(s); const str = (k: string) => String(a[k] ?? '')
  try {
    let data: unknown = null
    const isStaff = role === 'admin' || role === 'staff'
    if (STAFF_ONLY.has(fn) && !isStaff) fail('forbidden')
    if (fn === 'admin_set_room_type' && role !== 'admin') fail('forbidden')
    switch (fn) {
      case 'staff_action': {
        data = doAction(s, str('p_action'), str('p_id'))
        if (data === 'ok') addLog(s, ROLE_LABEL[role], 'staff:' + str('p_action'), str('p_id'))
        break
      }
      case 'staff_set_booking_type': {
        const t = str('p_type'); if (!['shared', 'special', 'vip'].includes(t)) fail('bad type')
        const b = bk(s, str('p_code')); if (!['pending', 'approved'].includes(b.status) || b.room_type !== 'doctor') { data = 'stale'; break }
        b.room_type = t; data = 'ok'; addLog(s, ROLE_LABEL[role], 'กำหนดประเภทห้อง', `${b.code} → ${t}`); break
      }
      case 'staff_move_room':
      case 'staff_move_room_v2': {
        const to = str('p_to') as RoomStatus; const r = room(s, str('p_room')); const ph = str('p_phone').trim(); const byStaff = a.p_staff === true
        if (fn === 'staff_move_room_v2' && to === 'reserved' && r.status === 'free' && !byStaff && !/^[0-9]{10}$/.test(ph)) fail('hold contact required')
        const from = r.status; data = moveRoom(s, r.id, to)
        if (data === 'ok') {
          if (fn === 'staff_move_room_v2') {
            if (to === 'reserved' && from === 'free') { r.hold_phone = ph || null; r.hold_staff = byStaff }
            else if (to !== 'reserved') { r.hold_phone = null; r.hold_staff = false }
          }
          addLog(s, ROLE_LABEL[role], 'ย้ายสถานะเตียง', `${r.id}: ${from} → ${to}`)
        }
        break
      }
      case 'staff_reschedule_booking': {
        const b = bk(s, str('p_code')); const date = str('p_date'); const target = a.p_room ? String(a.p_room) : null; const today = iso(new Date())
        if (!['pending', 'approved', 'assigned'].includes(b.status)) { data = 'stale'; break }
        if (!date || date < today || date > addDays(today, 365)) fail('bad date')
        const finalRoom = target ?? b.room_id
        let tgt: Room | undefined
        if (target && target !== b.room_id) {
          tgt = room(s, target)
          if (b.room_type === 'doctor') fail('set type first')
          if (tgt.type !== b.room_type) fail('room type mismatch')
          if (b.status === 'pending') fail('not approved')
          if (tgt.status !== 'free') fail('room busy')
        }
        const sE = addDays(date, b.los_days || LOS_DEFAULT)
        if (finalRoom && s.bookings.some((o) => o.code !== b.code && o.room_id === finalRoom && ['assigned', 'admitted'].includes(o.status) && overlaps(date, sE, start(o), endOf(o)))) fail('room clash')
        if (tgt) {
          if (b.status === 'approved') { b.status = 'assigned'; b.assigned_at = nowISO() }
          else if (b.room_id) {
            const old = s.rooms.find((r) => r.id === b.room_id)
            if (old && old.status === 'reserved' && !s.bookings.some((o) => o.code !== b.code && o.room_id === old.id && o.status === 'assigned')) { old.status = 'free'; old.since = nowISO(); old.hold_phone = null; old.hold_staff = false }
          }
          b.room_id = tgt.id; tgt.status = 'reserved'; tgt.since = nowISO(); tgt.hold_phone = b.phone; tgt.hold_staff = false
        }
        b.expected_date = date; data = 'ok'; addLog(s, ROLE_LABEL[role], 'ย้ายการจองในปฏิทิน', `${b.code} · ${tgt ? tgt.id + ' · ' : ''}${date}`); break
      }
      case 'staff_create_booking':
      case 'staff_create_booking_v2': {
        const c = createBooking(s, a, 'staff'); data = c
        if (a.p_approve === true && str('p_type') !== 'doctor') doAction(s, 'approve', c)
        addLog(s, ROLE_LABEL[role], 'staff:create_booking', c); break
      }
      case 'staff_update_booking':
      case 'staff_update_booking_v2': {
        const b = bk(s, str('p_code')); const h = str('p_hn').trim() || null
        if (!str('p_patient').trim()) fail('bad name'); if (!/^[0-9]{10}$/.test(str('p_phone'))) fail('check constraint phone'); if (h && !HN_RE.test(h)) fail('bad hn')
        if (!ACTIVE.includes(b.status)) { data = 'stale'; break }
        Object.assign(b, { patient: str('p_patient').trim().slice(0, 120), phone: str('p_phone'), insurance: str('p_insurance'), ward: str('p_ward'), expected_date: str('p_date') || b.expected_date,
          los_days: a.p_los ? Number(a.p_los) : null, reason: str('p_reason'), booker_name: str('p_booker') })
        if (fn === 'staff_update_booking_v2') b.hn = h
        data = 'ok'; addLog(s, ROLE_LABEL[role], 'staff:update_booking', b.code); break
      }
      case 'admin_set_room_type': {
        const r = room(s, str('p_id')); if (!['shared', 'special', 'vip'].includes(str('p_type'))) fail('bad type')
        if (r.status !== 'free') fail('room in use'); r.type = str('p_type'); data = 'ok'; addLog(s, ROLE_LABEL[role], 'แก้ประเภทห้อง', `${r.id} → ${r.type}`); break
      }
      case 'create_booking_v3':
      case 'create_booking_v4': { data = createBooking(s, a, 'online'); addLog(s, ROLE_LABEL.patient, 'จองออนไลน์', String(data)); break }
      case 'track_by_phone': {
        const p = str('p_phone')
        data = !/^[0-9]{10}$/.test(p) ? [] : s.bookings.filter((b) => b.phone === p && b.status !== 'cancelled').sort((x, y) => +new Date(y.created_at) - +new Date(x.created_at)).slice(0, 5).map((b) => ({
          status: b.status, room_type: b.room_type, expected_date: b.expected_date, created_at: b.created_at, approved_at: b.approved_at, assigned_at: b.assigned_at, admitted_at: b.admitted_at,
          ahead: s.bookings.filter((x) => x.room_type === b.room_type && ['pending', 'approved'].includes(x.status) && +new Date(x.created_at) < +new Date(b.created_at)).length }))
        break
      }
      case 'submit_survey': data = null; break
      default: fail('unknown function')
    }
    if (occCount(s) !== before) pushOcc(s)
    return { state: s, res: { data, error: null } }
  } catch (e) {
    if (e instanceof Fail) return { state: prev, res: { data: null, error: { message: e.message } } }
    throw e
  }
}

/** เหตุการณ์สุ่ม 1 ครั้ง (ใช้ปุ่ม “เกิดเหตุการณ์” และ “เล่นอัตโนมัติ”) — ผ่านกติกาเดียวกับเจ้าหน้าที่จริง */
export function simStep(prev: SandboxState): SandboxState {
  let s = prev; const by = (st: BookingStatus) => s.bookings.filter((b) => b.status === st)
  const run = (fn: string, a: Record<string, unknown>) => { const o = runRpc(s, fn, a, 'admin'); s = o.state; return o.res }
  const today = iso(new Date())
  const opts: (() => void)[] = []
  opts.push(() => { // ผู้ป่วยจองใหม่
    run('create_booking_v4', { p_title: pick(TITLE), p_fname: pick(FIRST), p_lname: pick(LAST), p_insurance: pick(INS), p_ward: pick(WARD), p_date: addDays(today, rnd(0, 6)), p_type: pick(['shared', 'special', 'vip', 'special', 'shared']), p_bname: '', p_smc: false, p_phone: phone(), p_consent: 'sandbox', p_hn: Math.random() < 0.4 ? hn() : null })
  })
  if (by('pending').length) opts.push(() => { const b = pick(by('pending')); run('staff_action', { p_action: 'approve', p_id: b.code }) }, () => { const b = pick(by('pending')); run('staff_action', { p_action: 'approve', p_id: b.code }) })
  const appr = by('approved').filter((b) => b.room_type !== 'doctor'); if (appr.length) opts.push(() => { run('staff_action', { p_action: 'assign', p_id: pick(appr).code }) })
  if (by('assigned').length) opts.push(() => { run('staff_action', { p_action: 'admit', p_id: pick(by('assigned')).code }) })
  const occ = s.rooms.filter((r) => r.status === 'occupied'); if (occ.length > 2) opts.push(() => { run('staff_action', { p_action: 'out', p_id: pick(occ).id }) })
  const cl = s.rooms.filter((r) => r.status === 'cleaning'); if (cl.length) opts.push(() => { run('staff_action', { p_action: 'ready', p_id: pick(cl).id }) }, () => { run('staff_action', { p_action: 'ready', p_id: pick(cl).id }) })
  if (Math.random() < 0.08 && by('pending').length) opts.push(() => { run('staff_action', { p_action: 'cancel', p_id: pick(by('pending')).code }) })
  pick(opts)()
  return s
}
