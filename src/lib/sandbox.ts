/**
 * Sandbox: ระบบจำลองแยกจากระบบจริงทั้งหมด
 * - เป็นตัวแทน Supabase client (rpc / from / channel) ที่เก็บข้อมูลไว้ในหน่วยความจำของหน้านี้เท่านั้น
 * - ไม่มีการเขียน/อ่านฐานข้อมูลจริง ปิดหน้าแท็บหรือกด "รีเซ็ต" ข้อมูลก็หายทั้งหมด
 * - ตรรกะ (อนุมัติ → จัดห้อง → รับเข้าพัก, ย้ายสถานะเตียง, ย้ายวัน/ห้อง, สิทธิ์ตามบทบาท) สะท้อนฟังก์ชันใน supabase/*.sql
 */
import { WARD_LIST, deptRank, roomFits } from './wards'
import { centralBeds } from './policy'
import { INSURANCE, PATIENT_TYPES, TITLES, WARDS } from './constants'

const DEMO_DOCTORS = ['นพ.สมชาย ใจดี', 'พญ.วริษา สุขสันต์', 'นพ.ธีรพงศ์ มั่นคง', 'พญ.ปวีณา รักษ์ไทย']
import { HN_RE } from './hn'
import { LOS_DEFAULT } from './constants'
import { dnum, fromNum, roomClash, stayOf } from './stay'
import { setSandboxClient } from './supabase'
import { resetPublicCache } from '@/hooks/usePublic'
import type { StressCfg, StressRun } from './stress'
import type { AuditRow, Booking, OccPoint, Profile, Room, RoomStatus, RoomType, Survey } from './types'

type Row = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
export type SandboxRole = 'patient' | 'staff' | 'booker' | 'director' | 'admin'
export const SANDBOX_ROLES: Record<SandboxRole, { label: string; desc: string }> = {
  patient: { label: 'ผู้ป่วย / ญาติ', desc: 'จองห้องและติดตามสถานะจากหน้าแรก' },
  staff: { label: 'ผู้จัดการเตียง (F6)', desc: 'อนุมัติ จัดห้อง เลือกตึก/เตียง ย้ายเตียง ใช้ปฏิทิน' },
  booker: { label: 'จุดจอง', desc: 'จองอย่างเดียว ดูเตียงว่าง แก้ไข/ลบเฉพาะรายการที่ตนจอง (จัดห้องไม่ได้)' },
  director: { label: 'ผู้บริหาร', desc: 'ดูภาพรวมและรายงาน (ดูได้อย่างเดียว)' },
  admin: { label: 'แอดมิน', desc: 'จัดการห้อง ผู้ใช้ ตั้งค่า และทุกเมนู' },
}
const ACTOR: Record<SandboxRole, string> = { patient: 'ผู้ป่วย (จำลอง)', staff: 'ผู้จัดการเตียง (จำลอง)', booker: 'จุดจอง (จำลอง)', director: 'ผู้บริหาร (จำลอง)', admin: 'แอดมิน (จำลอง)' }
export const sandboxUser = (role: SandboxRole): Profile => ({ id: 'sandbox-' + role, role: role === 'patient' ? 'staff' : role, name: ACTOR[role], username: 'sandbox-' + role, active: true })

const DAY = 864e5, HOUR = 36e5
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const plus = (n: number) => iso(new Date(Date.now() + n * DAY))
const rnd = (n: number) => Math.floor(Math.random() * n)
const pick = <T,>(a: readonly T[]): T => a[rnd(a.length)]
const poisson = (l: number) => { if (l <= 0) return 0; const L = Math.exp(-Math.min(l, 30)); let k = 0, p = 1; do { k++; p *= Math.random() } while (p > L); return k - 1 }
const weighted = (m: Record<string, number>) => { const e = Object.entries(m), tot = e.reduce((a, [, w]) => a + w, 0); let x = Math.random() * tot; for (const [k, w] of e) { if ((x -= w) < 0) return k } return e[0][0] }
const ago = (ms: number) => new Date(Date.now() - ms).toISOString()
class Fail extends Error {}
const bad = (m: string): never => { throw new Fail(m) }
const FIRST = ['สมชาย', 'สมศรี', 'วิชัย', 'มาลี', 'ประเสริฐ', 'สุดา', 'อนันต์', 'นภา', 'ธนากร', 'พิมพ์ใจ', 'กิตติ', 'รัตนา', 'สุรชัย', 'จันทร์เพ็ญ', 'บุญมี', 'วันเพ็ญ', 'ณัฐพล', 'ศิริพร']
const LAST = ['ใจดี', 'สุขสันต์', 'แก้วมา', 'ปัญญา', 'วงศ์ใหญ่', 'ทองดี', 'สายสุข', 'คำแสน', 'เชียงแสน', 'ศรีวิชัย', 'อินทร์แก้ว', 'มะลิวัลย์']
const OPEN = ['pending', 'approved', 'assigned']

interface State { rooms: Room[]; bookings: Booking[]; prep: { minutes: number; at: string }[]; occ: OccPoint[]; types: RoomType[]; settings: Record<string, string>; surveys: Survey[]; profiles: Profile[]; audit: AuditRow[] }
const initial = (): State => {
  const size = { MB6: 14, MB7: 14, F6: 13, F7: 12 }
  const reserve: Record<string, Room['reserve']> = { 'MB6-13': 'emergency', 'MB6-12': 'emergency', 'MB7-14': 'emergency', 'MB7-13': 'emergency', 'F6-12': 'emergency', 'F6-11': 'emergency', 'F7-10': 'emergency', 'MB6-14': 'extra', 'F6-13': 'monk', 'F7-11': 'gov', 'F7-12': 'gov' }
  const beds: Room[] = WARD_LIST.flatMap((w) => Array.from({ length: size[w] }, (_, i) => { const id = `${w}-${String(i + 1).padStart(2, '0')}`; return { id, type: 'special', status: 'free' as const, since: ago(rnd(6) * HOUR), reserve: reserve[id] ?? null } }))
  return {
    rooms: beds, bookings: [], prep: [], occ: [], surveys: [], audit: [],
    types: [{ code: 'special', name: 'ห้องพิเศษ', price: 1400, detail: 'ห้องเดี่ยว มีห้องน้ำในตัว', name_en: 'Special room', detail_en: 'Private room with en-suite bathroom', image_url: null, sort: 1, active: true }],
    settings: { booking_window_days: '14', booking_open: 'true', hotline: '053-921-199', hospital_name: 'โรงพยาบาลสันทราย (Sandbox)', occupancy_target: '80' },
    profiles: [{ id: 'sandbox-admin', role: 'admin', name: 'แอดมิน (จำลอง)', username: 'admin', active: true }, { id: 'sandbox-staff', role: 'staff', name: 'เจ้าหน้าที่ (จำลอง)', username: 'staff', active: true }, { id: 'sandbox-director', role: 'director', name: 'ผู้บริหาร (จำลอง)', username: 'director', active: true }],
  }
}

type Sub = { table: string; event: string; cb: (p: { new: Row; eventType: string }) => void }
class Sandbox {
  st: State = initial(); role: SandboxRole = 'admin'; active = false; private subs = new Set<Sub>(); private seq = 0

  /* ---------- สลับระบบจริง/ระบบจำลอง ---------- */
  activate(role: SandboxRole) { this.role = role; if (!this.active) { this.active = true; setSandboxClient(this.client); resetPublicCache() } }
  deactivate() { if (this.active) { this.active = false; setSandboxClient(null); resetPublicCache() } }

  /* ---------- ควบคุมข้อมูล ---------- */
  reset() { this.st = initial(); this.touch() }
  /** ล้างข้อมูลจำลองทั้งหมด: คำขอจอง ประวัติ แบบสำรวจ บันทึกการใช้งาน และคืนเตียงทุกห้องเป็นว่าง (ผังห้อง/ตั้งค่าคงเดิม) */
  clear() { const s = this.st; s.bookings = []; s.prep = []; s.occ = []; s.surveys = []; s.audit = []; s.rooms = s.rooms.map((r) => ({ ...r, status: 'free', since: new Date().toISOString(), hold_phone: null, hold_staff: false, hold_patient: null, hold_hn: null })); this.touch() }
  seed() {
    this.clear(); const s = this.st
    const person = () => ({ title: pick(TITLES.slice(0, 3)), f: pick(FIRST), l: pick(LAST) })
    const hn = () => `${rnd(90) + 10}-${String(rnd(900000) + 100000)}`
    const rooms = [...s.rooms].sort(() => Math.random() - 0.5)
    rooms.forEach((r, i) => {
      const p = person(), x = i / rooms.length
      const base = { patient: `${p.title} ${p.f} ${p.l}`, hn: hn(), phone: '08' + String(rnd(1e8)).padStart(8, '0'), room_type: r.type, room_id: r.id, booker_name: `${p.title} ${p.f} ${p.l}`, insurance: pick(INSURANCE), ward: pick(WARDS.slice(1, 6)), patient_type: pick(PATIENT_TYPES), doctor: pick(DEMO_DOCTORS) }
      if (x < 0.45) { const t = (rnd(60) + 2) * HOUR; Object.assign(r, { status: 'occupied', since: ago(t) }); s.bookings.push(this.mk({ ...base, status: 'admitted', created_at: ago(t + 30 * HOUR), approved_at: ago(t + 26 * HOUR), assigned_at: ago(t + 8 * HOUR), admitted_at: ago(t), expected_date: iso(new Date(Date.now() - t)), los_days: rnd(5) + 2 })) }
      else if (x < 0.6) { Object.assign(r, { status: 'reserved', since: ago(rnd(20) * HOUR) }); s.bookings.push(this.mk({ ...base, status: 'assigned', created_at: ago(40 * HOUR), approved_at: ago(30 * HOUR), assigned_at: ago(rnd(20) * HOUR), expected_date: plus(rnd(5)), los_days: rnd(4) + 1 })) }
      else if (x < 0.68) { Object.assign(r, { status: 'cleaning', since: ago(rnd(50) * 60000) }) }
    })
    const types = s.types.map((t) => t.code)
    for (let i = 0; i < 14; i++) {
      const p = person(), st = i < 6 ? 'pending' : i < 11 ? 'approved' : 'cancelled', c = ago((rnd(50) + 1) * HOUR)
      s.bookings.push(this.mk({ patient: `${p.title} ${p.f} ${p.l}`, hn: i % 3 ? hn() : null, phone: '09' + String(rnd(1e8)).padStart(8, '0'), room_type: i % 7 === 0 ? 'doctor' : pick(types), status: st as Booking['status'], created_at: c, approved_at: st === 'approved' ? c : null,
        expected_date: plus(rnd(10)), los_days: i % 2 ? rnd(5) + 1 : null, insurance: pick(INSURANCE), ward: pick(WARDS.slice(1, 6)), booker_name: `${p.title} ${p.f} ${p.l}` }))
    }
    const host = s.bookings.find((x) => x.status === 'admitted')
    if (host) { // ตัวอย่างพักต่อแบบโบกี้: รายการพักอยู่ + โบกี้ต่อท้ายที่ยังไม่จัดห้อง
      const st = stayOf(host, dnum(plus(0))); if (!host.los_days) host.los_days = st.e - st.s
      s.bookings.push(this.mk({ patient: host.patient, hn: host.hn ?? null, phone: host.phone, room_type: host.room_type, expected_date: fromNum(st.e), status: 'approved', approved_at: ago(2 * HOUR), chain_prev: host.code, los_days: 2, reason: 'พักต่อจาก ' + host.code, insurance: host.insurance, ward: host.ward, booker_name: host.booker_name, source: 'staff' }))
    }
    for (let d = 7 * 8; d >= 0; d--) s.occ.push({ at: ago(d * 3 * HOUR), total: s.rooms.length, occupied: Math.round(s.rooms.length * (0.45 + Math.random() * 0.35)) })
    for (let i = 0; i < 15; i++) s.prep.push({ minutes: 20 + rnd(50), at: ago((i + 1) * 5 * HOUR) })
    for (let i = 0; i < 8; i++) s.surveys.push({ id: i + 1, created_at: ago(i * 9 * HOUR), user_type: pick(['บุคคลทั่วไป', 'บุคลากรภายใน']), ratings: Array.from({ length: 6 }, () => 3 + rnd(3)), comment: i % 3 ? null : 'ใช้งานง่ายดี' })
    this.touch()
  }
  /** เกิดเหตุการณ์จำลอง 1 ครั้ง (คำขอใหม่ / อนุมัติ / จัดห้อง / รับเข้าพัก / จำหน่าย / เตรียมห้องเสร็จ / ยกเลิก) */
  step() {
    const b = this.st.bookings, r = this.st.rooms, ops: string[] = ['new', 'new']
    if (b.some((x) => x.status === 'pending')) ops.push('approve', 'approve')
    if (b.some((x) => x.status === 'approved' && x.room_type !== 'doctor' && r.some((m) => m.type === x.room_type && m.status === 'free'))) ops.push('assign', 'assign')
    if (b.some((x) => x.status === 'assigned')) ops.push('admit', 'admit')
    if (r.some((x) => x.status === 'occupied')) ops.push('out')
    if (r.some((x) => x.status === 'cleaning')) ops.push('ready', 'ready')
    if (b.some((x) => ['pending', 'approved'].includes(x.status))) ops.push('cancel')
    const op = pick(ops), role = this.role; this.role = 'admin'
    try {
      if (op === 'new') { const p = { title: pick(TITLES.slice(0, 3)), f: pick(FIRST), l: pick(LAST) }; this.st.bookings.push(this.mk({ patient: `${p.title} ${p.f} ${p.l}`, hn: rnd(2) ? `${rnd(90) + 10}-${rnd(900000) + 100000}` : null, phone: '08' + String(rnd(1e8)).padStart(8, '0'), room_type: pick([...this.st.types.map((t) => t.code), 'doctor']), expected_date: plus(rnd(7)), insurance: pick(INSURANCE), ward: pick(WARDS.slice(1, 6)), booker_name: `${p.title} ${p.f} ${p.l}` })) }
      else if (op === 'approve') this.act('approve', pick(b.filter((x) => x.status === 'pending')).code)
      else if (op === 'assign') this.act('assign', pick(b.filter((x) => x.status === 'approved' && x.room_type !== 'doctor' && r.some((m) => m.type === x.room_type && m.status === 'free'))).code)
      else if (op === 'admit') this.act('admit', pick(b.filter((x) => x.status === 'assigned')).code)
      else if (op === 'out') this.act('out', pick(r.filter((x) => x.status === 'occupied')).id)
      else if (op === 'ready') this.act('ready', pick(r.filter((x) => x.status === 'cleaning')).id)
      else this.act('cancel', pick(b.filter((x) => ['pending', 'approved'].includes(x.status))).code)
    } finally { this.role = role }
    this.touch()
  }

  /** จำลองเวลา 1 รอบสำหรับ Stress test: ผู้ป่วยเข้า → เจ้าหน้าที่ทำงานตามกำลังคน → ผู้ป่วยออก/ทำความสะอาด + เก็บสถิติ */
  stressTick(c: StressCfg, run: StressRun) {
    const role = this.role; this.role = 'admin'
    try {
      const s = this.st, t = run.tick++
      if (t === 0 && c.offline > 0) {
        s.rooms.filter((r) => r.status === 'free' || r.status === 'cleaning').sort(() => Math.random() - 0.5).slice(0, Math.round(s.rooms.length * c.offline))
          .forEach((r) => { this.setRoom(r, 'cleaning'); run.offline.add(r.id) })
      }
      const born = (b: Booking) => { if (!run.born.has(b.code)) run.born.set(b.code, t); return run.born.get(b.code) as number }
      // 1) ผู้ป่วยเข้ามาจอง (ปกติ + ทะลักพร้อมกัน)
      const n = poisson(c.arrive * run.mult) + (t === c.burstAt ? Math.round(c.burst * run.mult) : 0)
      for (let i = 0; i < n; i++) this.stressNew(c, run, t)
      // 2) แพทย์พิจารณาห้องให้ผู้ที่เลือก "ให้แพทย์พิจารณา"
      s.bookings.forEach((b) => { if (b.status === 'approved' && b.room_type === 'doctor' && Math.random() < 0.5) b.room_type = weighted(c.mix) })
      // 3) เจ้าหน้าที่ทำงานตามกำลังคน: อนุมัติ/จัดห้อง เรียงตามคิวที่รอนานสุด
      const freeOf = (ty: string) => s.rooms.some((m) => m.type === ty && m.status === 'free')
      const work = s.bookings.filter((b) => b.status === 'pending' || (b.status === 'approved' && b.room_type !== 'doctor')).sort((a, b) => born(a) - born(b))
      let cap = c.staff
      for (const b of work) {
        if (cap <= 0) break
        if (b.status === 'pending') { if (this.act('approve', b.code) === 'ok') run.approved++; cap--; continue }
        if (b.status === 'approved') {
          if (!freeOf(b.room_type)) { run.blocked.add(b.code); continue }
          const r = this.act('assign', b.code); cap--
          if (r === 'ok') { run.assigned++; run.blocked.delete(b.code); const w = (t - born(b)) * c.minPerTick; run.sumWait += w; run.waitN++; run.maxWait = Math.max(run.maxWait, w) }
        }
      }
      run.noRoom = run.blocked.size
      // 4) ผู้ป่วยมาถึง (รับเข้าพัก) / ผู้ป่วยออก / ทำความสะอาด / ยกเลิก
      s.bookings.filter((b) => b.status === 'assigned').forEach((b) => { if (Math.random() < c.admitP && this.act('admit', b.code) === 'ok') run.admitted++ })
      s.rooms.filter((r) => r.status === 'occupied').forEach((r) => { if (Math.random() < c.outP && this.act('out', r.id) === 'ok') { run.discharged++; run.cleanT.set(r.id, t) } })
      if (t >= Math.floor(c.ticks / 2)) run.offline.clear()
      s.rooms.filter((r) => r.status === 'cleaning' && !run.offline.has(r.id)).sort(() => Math.random() - 0.5).slice(0, c.crew).forEach((r) => {
        if (Math.random() < c.readyP && this.act('ready', r.id) === 'ok' && s.prep[0]) s.prep[0].minutes = Math.max(5, (t - (run.cleanT.get(r.id) ?? t)) * c.minPerTick)
      })
      s.bookings.filter((b) => OPEN.includes(b.status)).forEach((b) => {
        if (Math.random() < c.cancelP && this.act('cancel', b.code) === 'ok') { run.cancelled++; if (Math.random() < c.rebook) this.stressNew(c, run, t, b) }
      })
      // 5) เก็บสถิติ
      const queue = s.bookings.filter((b) => b.status === 'pending' || (b.status === 'approved' && b.room_type !== 'doctor'))
      let age = 0
      queue.forEach((b) => { const a = (t - born(b)) * c.minPerTick; age = Math.max(age, a); if (a > c.slaMin) run.sla.add(b.code) })
      const occN = s.rooms.filter((r) => r.status === 'occupied').length, pct = s.rooms.length ? Math.round((occN / s.rooms.length) * 100) : 0
      s.types.forEach((ty) => { const rs = s.rooms.filter((r) => r.type === ty.code); if (!rs.length) return; run.typeTicks[ty.code] = (run.typeTicks[ty.code] || 0) + 1; if (rs.every((r) => r.status !== 'free')) run.full[ty.code] = (run.full[ty.code] || 0) + 1 })
      Object.assign(run, { queue: queue.length, occ: pct, age, free: s.rooms.filter((r) => r.status === 'free').length })
      run.peakQueue = Math.max(run.peakQueue, queue.length); run.peakOcc = Math.max(run.peakOcc, pct); run.peakAge = Math.max(run.peakAge, age)
      if (t % run.stride === 0) { run.series.push({ t, q: queue.length, occ: pct, age }); if (run.series.length > 300) { run.series = run.series.filter((_, i) => i % 2 === 0); run.stride *= 2 } }
      if (s.bookings.length > 1200) { let drop = s.bookings.length - 1000; s.bookings = s.bookings.filter((b) => !(drop > 0 && ['cancelled', 'discharged'].includes(b.status) && drop--)) }
      if (s.occ.length > 1500) s.occ.splice(0, s.occ.length - 1500)
    } finally { this.role = role }
  }
  private stressNew(c: StressCfg, run: StressRun, t: number, again?: Booking) {
    const p = { title: pick(TITLES.slice(0, 3)), f: pick(FIRST), l: pick(LAST) }
    const prev = again ? { patient: again.patient, hn: again.hn ?? null, phone: again.phone } : run.last && Math.random() < c.dupe ? run.last : null
    if (prev && !again) run.dupes++
    const name = prev?.patient ?? `${p.title} ${p.f} ${p.l}`
    const b = this.mk({ patient: name, hn: prev ? prev.hn : rnd(2) ? `${rnd(90) + 10}-${rnd(900000) + 100000}` : null, phone: prev?.phone ?? '08' + String(rnd(1e8)).padStart(8, '0'),
      room_type: Math.random() < c.doctor ? 'doctor' : weighted(c.mix), expected_date: plus(rnd(3)), insurance: pick(INSURANCE), ward: pick(WARDS.slice(1, 6)), booker_name: name })
    this.st.bookings.push(b); run.born.set(b.code, t); run.created++; run.last = { patient: b.patient, hn: b.hn ?? null, phone: b.phone ?? '' }
  }

  /* ---------- ตัวช่วยภายใน ---------- */
  private mk(o: Partial<Booking>): Booking {
    return { code: this.code(), patient: '', phone: '', room_type: 'special', expected_date: plus(0), reason: null, status: 'pending', room_id: null, created_at: new Date().toISOString(), approved_at: null, assigned_at: null, admitted_at: null, is_demo: true,
      title: null, insurance: INSURANCE[0], ward: WARDS[0], booker_name: null, booker_smc: false, los_days: null, source: 'online', consent_version: 'sandbox', consent_at: new Date().toISOString(), hn: null, chain_prev: null, ...o }
  }
  private code() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = ''; do { c = Array.from({ length: 6 }, () => A[rnd(A.length)]).join('') } while (this.st.bookings.some((b) => b.code === c)); return c }
  private snap() { const t = this.st.rooms.length; this.st.occ.push({ at: new Date().toISOString(), total: t, occupied: this.st.rooms.filter((r) => r.status === 'occupied').length }) }
  private emit(table: string, eventType: string, row: Row) { this.subs.forEach((s) => { if (s.table === table && (s.event === '*' || s.event === eventType)) s.cb({ new: row, eventType }) }) }
  touch() { this.snap(); this.emit('rooms', 'UPDATE', {}); this.emit('bookings', 'UPDATE', {}); this.emit('prep_log', 'INSERT', {}) }
  private log(action: string, detail = '', entity?: string, id?: string) {
    const row: AuditRow = { id: this.st.audit.length + 1 + this.seq++, at: new Date().toISOString(), actor_name: ACTOR[this.role], actor_role: this.role, action, entity: entity ?? null, entity_id: id ?? null, detail }
    this.st.audit.unshift(row); this.emit('audit_log', 'INSERT', row)
  }
  private staff() { if (this.role !== 'admin' && this.role !== 'staff') bad('forbidden') }
  private booking_role() { if (this.role !== 'admin' && this.role !== 'staff' && this.role !== 'booker') bad('forbidden') }
  private ownBooking(b: Booking) { if (this.role === 'booker' && b.created_by !== 'sandbox-booker') bad('forbidden') }
  private admin() { if (this.role !== 'admin') bad('forbidden') }
  private room(id: string) { return this.st.rooms.find((r) => r.id === id) || bad('not found') }
  private booking(code: string) { return this.st.bookings.find((b) => b.code === code) || bad('not found') }
  private discharged(roomId: string) { const t = new Date(); this.st.bookings.forEach((b) => { if (b.room_id === roomId && b.status === 'admitted') { b.status = 'discharged'; b.discharged_at = t.toISOString(); b.los_days = Math.max(1, Math.round((+t - +new Date(b.admitted_at || t)) / DAY)) } }) }
  private setRoom(r: Room, status: RoomStatus) { if (status !== 'free') { r.reserve_opened_at = null; r.reserve_opened_by = null; r.reserve_open_reason = null } r.status = status; r.since = new Date().toISOString(); if (status !== 'cleaning') r.sub = null; if (status === 'free' || status === 'reserved' || status === 'occupied') r.note = null; if (status !== 'reserved' && status !== 'occupied') { r.starred = false; r.star_note = null } if (status !== 'reserved') { r.hold_phone = null; r.hold_staff = false; r.hold_patient = null; r.hold_hn = null } }
  private hn(v: unknown) { const h = String(v ?? '').trim(); if (h && !HN_RE.test(h)) bad('bad hn'); return h || null }

  /** สะท้อน _do() ในฐานข้อมูล: approve / assign / admit / out / ready / cancel */
  private act(a: string, id: string): string {
    const now = new Date().toISOString()
    if (a === 'out' || a === 'ready') {
      const r = this.room(id)
      if (a === 'out') { if (r.status !== 'occupied') return 'stale'; this.setRoom(r, 'cleaning'); this.discharged(r.id) }
      else { if (r.status !== 'cleaning') return 'stale'; this.st.prep.unshift({ minutes: Math.max(1, Math.round((Date.now() - +new Date(r.since)) / 60000)), at: now }); this.setRoom(r, 'free') }
      this.log('staff:' + a, '', 'room', id); return 'ok'
    }
    const b = this.booking(id)
    if (a === 'approve') { if (b.status !== 'pending') return 'stale'; b.status = 'approved'; b.approved_at = now }
    else if (a === 'assign') {
      if (b.status !== 'approved') return 'stale'; if (b.room_type === 'doctor') return 'stale'
      const cen = centralBeds(this.st.rooms, this.st.bookings)
      const r = this.st.rooms.filter((m) => m.type === b.room_type && m.status === 'free' && roomFits(m, b, new Date(), cen.includes(m.id))).sort((x, y) => deptRank(x, b) - deptRank(y, b))[0]; if (!r) return 'no_room'
      b.status = 'assigned'; b.room_id = r.id; b.assigned_at = now; this.setRoom(r, 'reserved')
    } else if (a === 'admit') { if (b.status !== 'assigned') return 'stale'; b.status = 'admitted'; b.admitted_at = now; if (b.room_id) this.setRoom(this.room(b.room_id), 'occupied') }
    else if (a === 'cancel') { if (!OPEN.includes(b.status)) return 'stale'; if (b.room_id && b.status === 'assigned') { const r = this.st.rooms.find((m) => m.id === b.room_id); if (r && r.status === 'reserved') this.setRoom(r, 'free') } b.status = 'cancelled'; b.room_id = null }
    else bad('bad action')
    this.log('staff:' + a, '', 'booking', id); return 'ok'
  }

  private createBooking(a: Row, online: boolean): string {
    const name = `${a.p_title ?? ''} ${String(a.p_fname ?? '').trim()} ${String(a.p_lname ?? '').trim()}`.trim()
    if (online) { if (!a.p_consent) bad('consent required'); if (this.st.settings.booking_open === 'false') bad('booking closed') }
    if (String(a.p_fname ?? '').trim().length < 1 || String(a.p_lname ?? '').trim().length < 1) bad('bad name')
    const max = +(this.st.settings.booking_window_days || 7), d = String(a.p_date)
    if (!d || d < plus(0) || d > plus(online ? max : 365)) bad('bad date')
    if (!/^[0-9]{10}$/.test(String(a.p_phone ?? ''))) bad('check constraint phone')
    if (a.p_type !== 'doctor' && !this.st.types.some((t) => t.code === a.p_type)) bad('bad type')
    const hn = this.hn(a.p_hn), approve = !online && a.p_approve && a.p_type !== 'doctor'
    const b = this.mk({ patient: name, hn, phone: a.p_phone, room_type: a.p_type, expected_date: d, title: a.p_title, insurance: a.p_insurance, ward: a.p_ward, booker_name: String(a.p_bname ?? '').trim() || name, booker_smc: !!a.p_smc, patient_type: a.p_ptype || null, doctor: String(a.p_doctor ?? '').trim() || null,
      los_days: a.p_los ?? null, reason: online ? null : a.p_reason || 'จองผ่านเจ้าหน้าที่', source: online ? 'online' : 'staff', consent_version: online ? String(a.p_consent) : 'staff-verbal-1' })
    this.st.bookings.push(b); this.log(online ? 'จองออนไลน์' : 'staff:create_booking', '', 'booking', b.code)
    if (approve) this.act('approve', b.code)
    return b.code
  }

  /** สะท้อน staff_create_booking_v4 (027): จองโดยไม่ต้องมีประเภทห้อง/เบอร์โทร · จุดจองอนุมัติเองไม่ได้ */
  private createV4(a: Row): string {
    this.booking_role()
    const name = `${a.p_title ?? ''} ${String(a.p_fname ?? '').trim()} ${String(a.p_lname ?? '').trim()}`.trim()
    if (String(a.p_fname ?? '').trim().length < 1 || String(a.p_lname ?? '').trim().length < 1) bad('bad name')
    const d = String(a.p_date); if (!d || d < plus(0) || d > plus(365)) bad('bad date')
    if (!String(a.p_point ?? '').trim()) bad('bad point')
    const typ = this.st.types.find((t) => t.active)?.code ?? 'special', hn = this.hn(a.p_hn), isB = this.role === 'booker'
    const b = this.mk({ patient: name, hn, phone: null, room_type: typ, expected_date: d, title: a.p_title, insurance: a.p_insurance, ward: String(a.p_point).trim(), booker_name: isB ? ACTOR.booker : name, booker_smc: false,
      patient_type: a.p_ptype || null, doctor: String(a.p_doctor ?? '').trim() || null, diagnosis: String(a.p_diagnosis ?? '').trim() || null, los_days: null, reason: a.p_reason || 'จองผ่านเจ้าหน้าที่', source: isB ? 'point' : 'staff', created_by: 'sandbox-' + this.role, consent_version: 'staff-verbal-1' })
    this.st.bookings.push(b); this.log(isB ? 'จุดจอง:สร้างการจอง' : 'staff:create_booking', String(a.p_point), 'booking', b.code)
    if (a.p_approve && !isB) this.act('approve', b.code)
    return b.code
  }
  private updateV4(a: Row): string {
    this.booking_role(); const b = this.booking(a.p_code); this.ownBooking(b)
    const okSt = this.role === 'booker' ? OPEN : OPEN.concat('admitted'); if (!okSt.includes(b.status)) return 'stale'
    if (!String(a.p_patient ?? '').trim()) bad('bad name'); if (!String(a.p_point ?? '').trim()) bad('bad point')
    if (a.p_date !== b.expected_date && (!a.p_date || a.p_date < plus(0) || a.p_date > plus(365))) bad('bad date')
    const hn = this.hn(a.p_hn)
    Object.assign(b, { patient: String(a.p_patient).trim(), insurance: a.p_insurance, ward: String(a.p_point).trim(), expected_date: a.p_date, diagnosis: String(a.p_diagnosis ?? '').trim() || null, reason: a.p_reason || null, hn, patient_type: a.p_ptype || null, doctor: String(a.p_doctor ?? '').trim() || null,
      ...(this.role !== 'booker' ? { phone: a.p_phone || null, los_days: a.p_los ?? null, booker_name: a.p_booker } : {}) })
    this.log(this.role === 'booker' ? 'จุดจอง:แก้ไขการจอง' : 'staff:update_booking', String(a.p_point), 'booking', b.code); return 'ok'
  }
  /** โหมดจำลองยอมรับรหัสผ่านใดก็ได้ที่ไม่ว่าง (ของจริงตรวจรหัสผ่านของบัญชีที่ล็อกอิน) */
  private deleteV4(a: Row): string {
    this.booking_role(); const b = this.booking(a.p_code); this.ownBooking(b)
    if (!String(a.p_password ?? '')) return 'bad_password'
    if (!OPEN.includes(b.status)) return 'stale'
    if (b.status === 'assigned' && b.room_id) { const r = this.st.rooms.find((x) => x.id === b.room_id); if (r && r.status === 'reserved') this.setRoom(r, 'free') }
    this.st.bookings = this.st.bookings.filter((x) => x.code !== b.code)
    this.log('ลบการจอง', `${b.patient} · ${b.status}`, 'booking', b.code); return 'ok'
  }

  /** สะท้อน staff_move_room_v3 (007b): สถานะย่อย/หมายเหตุของเตรียมห้อง, ปรับปรุง/ปิดใช้งาน และยืนยัน “ทำความสะอาดแล้ว · พร้อมใช้งาน” */
  private move3(a: Row): string {
    this.staff(); const r = this.room(a.p_room), to = a.p_to as RoomStatus, from = r.status
    const sub = String(a.p_sub ?? '').trim(), note = String(a.p_note ?? '').trim().slice(0, 200) || null
    if (sub && sub !== 'wait_clean' && sub !== 'wait_repair') bad('bad sub')
    if (from === 'cleaning' && to === 'cleaning') { r.sub = (sub || r.sub || 'wait_clean') as Room['sub']; r.note = note; this.log('อัปเดตสถานะเตรียมห้อง', String(r.sub), 'room', r.id); return 'ok' }
    if (from === to) return 'same'
    const closed = (x: RoomStatus) => x === 'maintenance' || x === 'disabled'
    if (closed(to)) {
      if (!['free', 'cleaning', 'maintenance', 'disabled'].includes(from)) bad('bad transition')
      this.setRoom(r, to); r.sub = null; r.note = note
    } else if (closed(from)) {
      if (to === 'free') { this.setRoom(r, 'free'); r.sub = null; r.note = null }
      else if (to === 'cleaning') { this.setRoom(r, 'cleaning'); r.sub = (sub || 'wait_clean') as Room['sub']; r.note = note }
      else bad('bad transition')
    } else if (to === 'cleaning' && (from === 'free' || from === 'occupied')) {
      const res = this.move(a); if (res === 'ok') { r.sub = (sub || 'wait_clean') as Room['sub']; r.note = note } return res
    } else if (from === 'cleaning' && to === 'free') {
      const res = this.move(a); if (res === 'ok') { r.sub = null; r.note = null; this.log('ยืนยันทำความสะอาดแล้ว · พร้อมใช้งาน', '', 'room', r.id) } return res
    } else return this.move(a)
    this.log('ย้ายสถานะเตียง', `${from} → ${to}${note ? ' · ' + note : ''}`, 'room', r.id)
    return 'ok'
  }

  private move(a: Row): string {
    this.staff(); const r = this.room(a.p_room), to = a.p_to as RoomStatus, from = r.status
    if (from === to) return 'same'
    const ph = String(a.p_phone ?? '').trim()
    if (from === 'free' && to === 'reserved' && !a.p_staff && !/^[0-9]{10}$/.test(ph)) bad('hold contact required')
    const hn = this.hn(a.p_hn); let res = 'ok'
    if (from === 'occupied' && to === 'cleaning') res = this.act('out', r.id)
    else if (from === 'cleaning' && to === 'free') res = this.act('ready', r.id)
    else if (from === 'free' && ['cleaning', 'occupied', 'reserved'].includes(to)) this.setRoom(r, to)
    else if (from === 'reserved' && to === 'occupied') { const b = this.st.bookings.find((x) => x.room_id === r.id && x.status === 'assigned'); if (b) res = this.act('admit', b.code); else this.setRoom(r, 'occupied') }
    else if (from === 'reserved' && to === 'free') { this.st.bookings.forEach((x) => { if (x.room_id === r.id && x.status === 'assigned') { x.status = 'approved'; x.room_id = null; x.assigned_at = null } }); this.setRoom(r, 'free') }
    else if (from === 'occupied' && to === 'free') { this.discharged(r.id); this.setRoom(r, 'free') }
    else bad('bad transition')
    if (res === 'ok') {
      if (from === 'free' && to === 'reserved') { r.hold_staff = !!a.p_staff; r.hold_phone = a.p_staff ? null : ph; r.hold_patient = String(a.p_patient ?? '').trim().slice(0, 120) || null; r.hold_hn = hn }
      this.log('ย้ายสถานะเตียง', `${from} → ${to}`, 'room', r.id)
    }
    return res
  }

  /** สะท้อน staff_reschedule_booking (008): ตรวจห้องซ้อนเป็นรายวัน ไม่บังคับให้ห้องว่างตอนนี้ */
  private reschedule(a: Row): string {
    this.staff(); const b = this.booking(a.p_code); const d = String(a.p_date || b.expected_date)
    if (!OPEN.includes(b.status)) return 'stale'
    if (d < plus(0) || d > plus(365)) bad('bad date')
    const todayN = dnum(plus(0)), s0 = dnum(d), e0 = s0 + (b.los_days || LOS_DEFAULT), to = a.p_room as string | null, now = new Date().toISOString()
    if (to && to !== b.room_id) {
      if (b.status === 'pending') bad('not approved')
      const nr = this.room(to), c = roomClash(to, s0, e0, this.st.bookings, todayN, b.code); if (c) bad('room busy:' + c.code)
      const old = b.room_id ? this.st.rooms.find((x) => x.id === b.room_id) : undefined
      this.log('ย้ายห้องจากปฏิทิน', `${b.room_id ?? '-'} → ${to}`, 'booking', b.code)
      Object.assign(b, { room_id: to, room_type: nr.type, expected_date: d, status: 'assigned', assigned_at: b.assigned_at || now, approved_at: b.approved_at || now })
      if (nr.status === 'free' && d <= plus(1)) this.setRoom(nr, 'reserved')
      if (old && old.status === 'reserved' && !this.st.bookings.some((x) => x.room_id === old.id && x.status === 'assigned' && x.code !== b.code)) this.setRoom(old, 'free')
    } else {
      if (b.room_id) { const c = roomClash(b.room_id, s0, e0, this.st.bookings, todayN, b.code); if (c) bad('room busy:' + c.code) }
      if (d !== b.expected_date) { this.log('ย้ายวันนัดจากปฏิทิน', `${b.expected_date} → ${d}`, 'booking', b.code); b.expected_date = d }
    }
    return 'ok'
  }

  /** ปล่อยห้องที่จัดไว้ แล้วคืนรายการเป็น “อนุมัติแล้ว รอจัดห้อง” (สะท้อน _release_room) */
  private release(b: Booking) {
    if (b.room_id && !this.st.bookings.some((x) => x.room_id === b.room_id && x.status === 'assigned' && x.code !== b.code)) { const r = this.st.rooms.find((m) => m.id === b.room_id); if (r && r.status === 'reserved') this.setRoom(r, 'free') }
    if (b.status === 'assigned') { b.status = 'approved'; b.room_id = null; b.assigned_at = null }
  }
  /** สะท้อน _auto_skip: โทรครบ 2 ครั้ง และพ้น 2 ชม. จากการโทรครั้งแรกโดยไม่ตอบรับ */
  private autoSkip(): number {
    let n = 0
    for (const b of this.st.bookings) {
      if (b.status !== 'assigned' || b.responded_at || (b.call_count || 0) < 2 || !b.first_call_at || +new Date(b.first_call_at) > Date.now() - 2 * HOUR) continue
      const room = b.room_id; this.release(b)
      Object.assign(b, { skip_count: (b.skip_count || 0) + 1, skipped_at: new Date().toISOString(), call_count: 0, first_call_at: null, last_call_at: null, responded_at: null })
      this.log('ข้ามคิวอัตโนมัติ', 'ไม่ตอบรับใน 2 ชม. ปล่อยห้อง ' + (room ?? '-'), 'booking', b.code); n++
    }
    return n
  }
  private setElective(a: Row): string {
    this.booking_role(); const b = this.booking(a.p_code); this.ownBooking(b); if (!['pending', 'approved', 'assigned', 'admitted'].includes(b.status)) return 'stale'
    if (!String(a.p_surgery ?? '').trim()) bad('surgery required'); if (!['preop', 'postop', 'both'].includes(a.p_mode)) bad('bad stay mode')
    const days = dnum(b.expected_date) - dnum(plus(0)), out = days < 3 || days > 7
    if (!b.confirm_status && out && !a.p_override) bad('elective window')
    const age = a.p_age == null ? null : +a.p_age
    Object.assign(b, { surgery_name: String(a.p_surgery).trim().slice(0, 160), stay_mode: a.p_mode, surgery_at: a.p_surgery_at || null, patient_age: age !== null && age >= 0 && age <= 130 ? age : null, phone2: String(a.p_phone2 ?? '').trim().slice(0, 20) || null,
      fee_informed_at: a.p_fee ? b.fee_informed_at || new Date().toISOString() : null, fee_informed_by: a.p_fee ? b.fee_informed_by || ACTOR[this.role] : null,
      elective_override: !!b.elective_override || (!b.confirm_status && out), confirm_status: b.confirm_status || 'pending' })
    this.log('บันทึกข้อมูลเคสผ่าตัด', b.surgery_name || '', 'booking', b.code); return 'ok'
  }
  private electiveStatus(a: Row): string {
    this.staff(); const b = this.booking(a.p_code); if (!b.confirm_status) bad('not elective')
    const s = String(a.p_status); if (!['pending', 'confirmed', 'postponed', 'cancelled'].includes(s)) bad('bad status')
    if ((s === 'postponed' || s === 'cancelled') && !OPEN.includes(b.status)) return 'stale'
    if (s === 'confirmed') { b.confirm_status = 'confirmed'; b.confirmed_at = new Date().toISOString() }
    else if (s === 'pending') { b.confirm_status = 'pending'; b.confirmed_at = null }
    else if (s === 'postponed') {
      if (a.p_date && (a.p_date < plus(0) || a.p_date > plus(365))) bad('bad date')
      this.release(b); Object.assign(b, { confirm_status: 'postponed', confirmed_at: null, expected_date: a.p_date || b.expected_date, call_count: 0, first_call_at: null, last_call_at: null, responded_at: null })
    } else { this.act('cancel', b.code); b.confirm_status = 'cancelled' }
    this.log('สถานะเคสผ่าตัด: ' + s, String(a.p_date ?? ''), 'booking', b.code); return 'ok'
  }
  private logCall(code: string): string {
    this.staff(); const b = this.booking(code); if (!['approved', 'assigned'].includes(b.status)) return 'stale'
    if (b.last_call_at && +new Date(b.last_call_at) > Date.now() - 15 * 60000) return 'too_soon'
    const now = new Date().toISOString(); b.call_count = Math.min((b.call_count || 0) + 1, 9); b.last_call_at = now; b.first_call_at = b.first_call_at || now
    this.log('บันทึกการโทรเรียกคิว', 'ครั้งที่ ' + b.call_count, 'booking', code); return 'ok'
  }

  private async rpc(name: string, a: Row = {}): Promise<{ data: unknown; error: { message: string } | null }> {
    try {
      let data: unknown = null, mut = true
      switch (name) {
        case 'staff_action': this.staff(); data = this.act(a.p_action, a.p_id); break
        case 'staff_move_room_v3': data = this.move3(a); break
        case 'staff_move_room_v2': case 'staff_move_room': data = this.move(a); break
        case 'staff_set_booking_type': { this.staff(); const b = this.booking(a.p_code); if (!['shared', 'special', 'vip'].includes(a.p_type)) bad('bad type'); if (!['pending', 'approved'].includes(b.status) || b.room_type !== 'doctor') { data = 'stale'; break } b.room_type = a.p_type; data = 'ok'; break }
        case 'staff_create_booking_v4': data = this.createV4(a); break
        case 'booking_update_v4': data = this.updateV4(a); break
        case 'booking_delete_v4': data = this.deleteV4(a); break
        case 'staff_create_booking_v3': case 'staff_create_booking_v2': case 'staff_create_booking': this.staff(); data = this.createBooking(a, false); break
        case 'create_booking_v5': case 'create_booking_v4': case 'create_booking_v3': data = this.createBooking(a, true); break
        case 'staff_update_booking_v3': case 'staff_update_booking_v2': case 'staff_update_booking': {
          this.staff(); const b = this.booking(a.p_code); if (!OPEN.concat('admitted').includes(b.status)) { data = 'stale'; break }
          if (!String(a.p_patient ?? '').trim()) bad('bad name'); if (!/^[0-9]{10}$/.test(String(a.p_phone ?? ''))) bad('check constraint phone')
          const hn = this.hn(a.p_hn); Object.assign(b, { patient: String(a.p_patient).trim(), phone: a.p_phone, insurance: a.p_insurance, ward: a.p_ward, expected_date: a.p_date, los_days: a.p_los ?? null, reason: a.p_reason || null, booker_name: a.p_booker, hn, ...(a.p_ptype !== undefined || a.p_doctor !== undefined ? { patient_type: a.p_ptype || null, doctor: a.p_doctor || null } : {}) })
          this.log('staff:update_booking', '', 'booking', b.code); data = 'ok'; break }
        case 'staff_reschedule_booking': data = this.reschedule(a); break
        case 'staff_set_elective': data = this.setElective(a); break
        case 'staff_elective_status': data = this.electiveStatus(a); break
        case 'staff_log_call': data = this.logCall(a.p_code); break
        case 'staff_mark_responded': { this.staff(); const b = this.booking(a.p_code); if (!['approved', 'assigned'].includes(b.status)) { data = 'stale'; break } b.responded_at = a.p_ok ? new Date().toISOString() : null; this.log(a.p_ok ? 'ผู้ป่วยตอบรับเข้าพัก' : 'ยกเลิกการตอบรับ', '', 'booking', b.code); data = 'ok'; break }
        case 'run_queue_rules': this.staff(); data = this.autoSkip(); break
        case 'staff_extend_booking': {
          this.staff(); const b = this.booking(a.p_code), n = +a.p_days; if (!(n >= 1 && n <= 60)) bad('bad days'); if (!OPEN.includes(b.status)) { data = 'stale'; break }
          const base = b.los_days || LOS_DEFAULT; if (base + n > 90) bad('bad days')
          const todayN = dnum(plus(0)), st = stayOf(b, todayN), c = b.room_id ? roomClash(b.room_id, st.s, st.s + base + n, this.st.bookings, todayN, b.code) : undefined; if (c) bad('room busy:' + c.code)
          b.los_days = base + n; this.log('ต่อวันพัก', `${base} → ${base + n} คืน`, 'booking', b.code); data = 'ok'; break }
        case 'staff_chain_booking': {
          this.staff(); const b = this.booking(a.p_code), n = +a.p_days; if (!(n >= 1 && n <= 60)) bad('bad days'); if (!['approved', 'assigned', 'admitted'].includes(b.status)) bad('stale')
          const todayN = dnum(plus(0)), st = stayOf(b, todayN), room = a.p_room ? this.room(a.p_room) : null, now = new Date().toISOString(); let ty = b.room_type
          if (room) { const c = roomClash(room.id, st.e, st.e + n, this.st.bookings, todayN, b.code); if (c) bad('room busy:' + c.code); ty = room.type }
          if (b.los_days !== st.e - st.s) b.los_days = st.e - st.s
          const nb = this.mk({ patient: b.patient, phone: b.phone, hn: b.hn ?? null, room_type: ty, expected_date: fromNum(st.e), reason: 'พักต่อจาก ' + b.code, status: room ? 'assigned' : 'approved', room_id: room ? room.id : null, approved_at: now, assigned_at: room ? now : null,
            chain_prev: b.code, title: b.title, insurance: b.insurance, ward: b.ward, booker_name: b.booker_name, booker_smc: b.booker_smc, los_days: n, source: 'staff', consent_version: b.consent_version, consent_at: b.consent_at })
          this.st.bookings.push(nb); if (room && room.status === 'free' && nb.expected_date <= plus(1)) this.setRoom(room, 'reserved')
          this.log('พักต่อแบบโบกี้', `${b.code} → ${nb.code} · ${room?.id ?? 'ยังไม่จัดห้อง'}`, 'booking', nb.code); data = nb.code; break }
        case 'staff_discharge_booking': { this.staff(); const b = this.booking(a.p_code); if (b.status !== 'admitted') { data = 'stale'; break } const r = this.st.rooms.find((x) => x.id === b.room_id); if (r && r.status === 'occupied') { this.act('out', r.id) } else { b.status = 'discharged'; b.discharged_at = new Date().toISOString() } this.log('จำหน่ายผู้ป่วย (ออกจากห้อง)', b.room_id ?? '-', 'booking', b.code); data = 'ok'; break }
        case 'staff_extend_stay': {
          this.staff(); const b = this.booking(a.p_code); const n = +a.p_days; if (!(n >= 1 && n <= 60)) bad('bad days'); if (b.status !== 'admitted') { data = 'stale'; break }
          const base = b.los_days ?? Math.max(3, Math.floor((Date.now() - +new Date(b.admitted_at || Date.now())) / DAY) + 1); const end = iso(new Date(+new Date(b.admitted_at || Date.now()) + (base + n) * DAY))
          const c = this.st.bookings.find((x) => x.room_id === b.room_id && x.status === 'assigned' && x.code !== b.code && x.expected_date < end)
          if (c && !a.p_force) { data = 'conflict:' + c.code; break }
          b.los_days = base + n; this.log('ขยายวันเข้าพัก', `${base} → ${base + n} คืน`, 'booking', b.code); data = 'ok'; break }
        case 'staff_open_reserve': { this.staff(); const r = this.room(a.p_id); const why = String(a.p_reason ?? '').trim(); if (a.p_open && why.length < 5) bad('reason required'); if (r.reserve !== 'emergency' || r.status !== 'free' || !r.reserve_opened_at !== !!a.p_open) { data = 'stale'; break } r.reserve_opened_at = a.p_open ? new Date().toISOString() : null; r.reserve_opened_by = a.p_open ? 'เจ้าหน้าที่ (จำลอง)' : null; r.reserve_open_reason = a.p_open ? why : null; this.log(a.p_open ? 'เปิดเตียงสำรองฉุกเฉิน' : 'ปิดเตียงสำรองฉุกเฉิน', why, 'room', r.id); data = 'ok'; break }
        case 'staff_set_room_reserve': { this.staff(); const r = this.room(a.p_id); r.reserve = a.p_reserve || null; this.log('กำหนดห้องสำรอง', a.p_reserve || 'ยกเลิกการสำรอง', 'room', r.id); data = 'ok'; break }
        case 'staff_set_room_image': { this.staff(); const r = this.room(a.p_room); r.image_url = a.p_url || null; this.log('อัปเดตรูปห้อง', a.p_url ? 'อัปโหลดรูป' : '(ลบรูป)', 'room', r.id); data = 'ok'; break }
        case 'admin_set_room_type': { this.admin(); const r = this.room(a.p_id); if (!this.st.types.some((t) => t.code === a.p_type)) bad('bad type'); if (r.status !== 'free') bad('room in use'); r.type = a.p_type; this.log('แก้ประเภทห้อง', a.p_type, 'room', r.id); data = 'ok'; break }
        case 'staff_set_room_star': { this.staff(); const r = this.room(a.p_room); if (a.p_star) { if (r.status !== 'reserved' && r.status !== 'occupied') bad('not in use'); r.starred = true; r.star_note = String(a.p_note ?? '').trim().slice(0, 200) || null } else { r.starred = false; r.star_note = null } this.log(a.p_star ? 'ติดดาวเคสพิเศษ' : 'ถอดดาวเคสพิเศษ', a.p_room, 'room', r.id); data = 'ok'; break }
        case 'admin_add_room': { this.admin(); if (!/^[A-Z0-9_-]{1,12}$/.test(a.p_id) || this.st.rooms.some((r) => r.id === a.p_id)) bad('bad id'); if (!this.st.types.some((t) => t.code === a.p_type)) bad('bad type'); this.st.rooms.push({ id: a.p_id, type: a.p_type, status: 'free', since: new Date().toISOString() }); this.st.rooms.sort((x, y) => x.id.localeCompare(y.id)); this.log('เพิ่มห้อง', a.p_type, 'room', a.p_id); data = 'ok'; break }
        case 'admin_delete_room': { this.admin(); const r = this.room(a.p_id); if (r.status !== 'free' || this.st.bookings.some((b) => b.room_id === r.id)) bad('room in use'); this.st.rooms = this.st.rooms.filter((x) => x.id !== r.id); this.log('ลบห้อง', '', 'room', r.id); data = 'ok'; break }
        case 'admin_update_profile_full': { this.admin(); const p = this.st.profiles.find((x) => x.id === a.p_id) || bad('not found'); if (p.id === 'sandbox-' + this.role && (a.p_role !== 'admin' || a.p_active === false)) bad('cannot demote self'); if (String(a.p_name ?? '').trim().length < 2) bad('bad name'); Object.assign(p, { name: String(a.p_name).trim(), role: a.p_role, active: a.p_active, title: a.p_title || null, position: a.p_position || null, department: a.p_dept || null, usage_note: a.p_usage ?? p.usage_note ?? null, contact_email: a.p_email ?? p.contact_email ?? null }); this.log('แก้ไขข้อมูลผู้ใช้', a.p_name, 'profile', p.id); data = 'ok'; break }
        case 'admin_set_user_unit': { this.admin(); const p = this.st.profiles.find((x) => x.id === a.p_id) || bad('not found'); p.unit = a.p_unit || null; data = 'ok'; break }
        case 'staff_set_booking_priority': { const b = this.st.bookings.find((x) => x.code === a.p_code); if (!b || !['pending', 'approved', 'assigned'].includes(b.status)) { data = 'stale'; break } b.priority = a.p_priority ?? null; data = 'ok'; break }
        case 'admin_update_profile': { this.admin(); const p = this.st.profiles.find((x) => x.id === a.p_id) || bad('not found'); if (p.id === 'sandbox-' + this.role && (a.p_role !== 'admin' || a.p_active === false)) bad('cannot demote self'); Object.assign(p, { name: a.p_name, role: a.p_role, active: a.p_active }); this.log('แก้ไขผู้ใช้', a.p_name, 'profile', p.id); data = 'ok'; break }
        case 'track_by_phone': { mut = false; const p = String(a.p_phone ?? ''); data = /^[0-9]{10}$/.test(p) ? this.st.bookings.filter((b) => b.phone === p && b.status !== 'cancelled').sort((x, y) => +new Date(y.created_at) - +new Date(x.created_at)).slice(0, 5)
          .map((b) => ({ status: b.status, room_type: b.room_type, expected_date: b.expected_date, created_at: b.created_at, approved_at: b.approved_at, assigned_at: b.assigned_at, admitted_at: b.admitted_at, ahead: this.st.bookings.filter((x) => x.room_type === b.room_type && ['pending', 'approved'].includes(x.status) && x.created_at < b.created_at).length })) : []; break }
        case 'submit_survey': this.st.surveys.unshift({ id: this.st.surveys.length + 1, created_at: new Date().toISOString(), user_type: a.p_user_type, ratings: a.p_ratings, comment: a.p_comment || null }); break
        case 'log_event': mut = false; if (this.role !== 'patient') this.log(a.p_action, a.p_detail || '', a.p_entity ?? undefined, a.p_entity_id ?? undefined); break
        case 'log_consent': mut = false; break
        default: bad('not supported in sandbox')
      }
      if (mut) this.touch()
      return { data, error: null }
    } catch (e) { return { data: null, error: { message: e instanceof Fail ? e.message : 'เกิดข้อผิดพลาด' } } }
  }

  private rows(table: string): Row[] {
    const s = this.st
    switch (table) {
      case 'rooms': return s.rooms; case 'bookings': return this.role === 'booker' ? s.bookings.filter((b) => b.created_by === 'sandbox-booker') : s.bookings; case 'prep_log': return s.prep; case 'occupancy_log': return s.occ
      case 'room_types': return s.types; case 'surveys': return s.surveys; case 'profiles': return s.profiles; case 'audit_log': return s.audit
      case 'app_settings': return Object.entries(s.settings).map(([key, value]) => ({ key, value, updated_at: new Date().toISOString() }))
      default: return []
    }
  }
  private from(table: string) {
    const f: ((r: Row) => boolean)[] = []; let ord: [string, boolean] | null = null, lim = Infinity, off = 0, mode: 'select' | 'delete' | 'upsert' = 'select', payload: Row | Row[] = []
    const n = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) && !isNaN(Date.parse(x)) ? Date.parse(x) : x) as number
    const run = () => {
      const st = this.st
      if (mode === 'upsert') {
        for (const row of ([] as Row[]).concat(payload)) {
          if (table === 'app_settings') st.settings[row.key] = String(row.value)
          else if (table === 'room_types') { const i = st.types.findIndex((t) => t.code === row.code); if (i >= 0) st.types[i] = { ...st.types[i], ...row } as RoomType; else st.types.push(row as RoomType) }
        }
        if (table === 'room_types') this.touch(); return { data: null, error: null }
      }
      const rows = this.rows(table).filter((r) => f.every((g) => g(r)))
      if (mode === 'delete') { if (table === 'app_settings') rows.forEach((r) => delete st.settings[r.key]); return { data: null, error: null } }
      let out = [...rows]; if (ord) { const [k, asc] = ord; out.sort((x, y) => (n(x[k]) > n(y[k]) ? 1 : n(x[k]) < n(y[k]) ? -1 : 0) * (asc ? 1 : -1)) }
      out = out.slice(off, off + lim).map((r) => ({ ...r })); return { data: out, error: null }
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const api: any = {
      select: () => api, eq: (k: string, v: unknown) => (f.push((r) => r[k] === v), api), gte: (k: string, v: unknown) => (f.push((r) => n(r[k]) >= n(v)), api), lte: (k: string, v: unknown) => (f.push((r) => n(r[k]) <= n(v)), api),
      like: (k: string, p: string) => { const re = new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$'); f.push((r) => re.test(String(r[k]))); return api },
      order: (k: string, o?: { ascending?: boolean }) => ((ord = [k, o?.ascending !== false]), api), limit: (c: number) => ((lim = c), api), range: (a: number, z: number) => ((off = a), (lim = z - a + 1), api),
      maybeSingle: async () => { const r = run(); return { data: (r.data as Row[] | null)?.[0] ?? null, error: null } },
      upsert: (v: Row | Row[]) => ((mode = 'upsert'), (payload = v), api), delete: () => ((mode = 'delete'), api),
      then: (a: (v: unknown) => unknown, b?: (e: unknown) => unknown) => Promise.resolve(run()).then(a, b),
    }
    return api
  }
  private channel() {
    const mine: Sub[] = []
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ch: any = { on: (_t: string, o: { event: string; table: string }, cb: Sub['cb']) => { mine.push({ table: o.table, event: o.event, cb }); return ch }, subscribe: () => { mine.forEach((s) => this.subs.add(s)); return ch }, unsubscribe: () => { mine.forEach((s) => this.subs.delete(s)); return Promise.resolve('ok') }, _mine: mine }
    return ch
  }
  client = {
    rpc: (n: string, a?: Row) => this.rpc(n, a), from: (t: string) => (t === 'x' ? null : this.from(t)),
    channel: () => this.channel(), removeChannel: (ch: { _mine?: Sub[] }) => { ch._mine?.forEach((s) => this.subs.delete(s)); return Promise.resolve('ok') },
    auth: { getSession: async () => ({ data: { session: null } }), signOut: async () => ({ error: null }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), signInWithPassword: async () => ({ data: null, error: { message: 'sandbox' } }) },
    storage: { from: () => ({ upload: async (path: string, blob: Blob) => { SBX_FILES.set(path, URL.createObjectURL(blob)); return { error: null, data: { path } } }, getPublicUrl: (path: string) => ({ data: { publicUrl: SBX_FILES.get(path) || '' } }) }) },
  }
}
/** ไฟล์รูปที่อัปโหลดในโหมดจำลอง (เก็บเป็น object URL ในหน่วยความจำ หายเมื่อปิดหน้า) */
const SBX_FILES = new Map<string, string>()
export const sandbox = new Sandbox()
