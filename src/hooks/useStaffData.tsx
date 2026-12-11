import * as React from 'react'
import { sb, CFG } from '@/lib/supabase'
import { avg, H, ts } from '@/lib/format'
import type { Booking, CleanSub, OccPoint, Room, RoomStatus } from '@/lib/types'
import { useAuth } from './useAuth'
import { toast } from '@/components/ui/toast'
import { openHold, openRoomState } from '@/lib/events'
import { needsDialog } from '@/lib/rooms'
import { isClosed } from '@/lib/constants'
import { rpcErr } from '@/lib/rpc-errors'
import { bookingInWard, effectiveWard, wardOf, wardStats, type WardFilter } from '@/lib/wards'

/** ข้อมูลผู้ขอจอง ใช้เมื่อย้ายเตียงว่างไป “จองไว้” โดยตรง: ต้องมีเบอร์โทร 10 หลัก หรือติ๊กว่าเจ้าหน้าที่รับประสาน */
/** รายละเอียดการเปลี่ยนสถานะที่ผ่านหน้าต่างยืนยันแล้ว: สถานะย่อยของเตรียมห้อง + หมายเหตุ */
export interface StateOpt { sub?: CleanSub; note?: string }
export interface HoldInfo { phone?: string; staff?: boolean; patient?: string; hn?: string }

interface Data {
  /** rooms/bookings ถูกกรองตามหอที่เลือกแล้ว; allRooms/allBookings คือทั้งโรงพยาบาล */
  rooms: Room[]; bookings: Booking[]; allRooms: Room[]; allBookings: Booking[]
  ward: WardFilter; setWard: (w: WardFilter) => void; onlyFree: boolean; setOnlyFree: (v: boolean) => void; onlyReserve: boolean; setOnlyReserve: (v: boolean) => void; wardLocked: boolean; stats: ReturnType<typeof wardStats>
  /** ค้นหาผู้ป่วย (HN / ชื่อ-นามสกุล / รหัสจอง) ใช้กับหน้าจัดการเตียง มอนิเตอร์ และปฏิทิน — matchIds = id เตียงที่ตรง (null = ไม่ได้ค้นหา) */
  search: string; setSearch: (s: string) => void; matchIds: Set<string> | null
  prep: number[]; occ: OccPoint[]; loading: boolean
  reload: () => Promise<void>
  /** ย้ายสถานะเตียง: อัปเดตหน้าจอทันที แล้วยืนยันกับฐานข้อมูล (ล้มเหลวจะย้อนกลับ) */
  moveRoom: (id: string, to: RoomStatus, hold?: HoldInfo, opt?: StateOpt) => Promise<boolean>
  /** ติด/ถอดดาวเคสพิเศษ (ห้องจองไว้/มีผู้พักเท่านั้น) */
  setStar: (id: string, star: boolean, note?: string) => Promise<boolean>
}
const Ctx = React.createContext<Data>(null as unknown as Data)
export const useStaffData = () => React.useContext(Ctx)
/** ทำให้เทียบข้อความได้: ตัวพิมพ์เล็ก ตัดช่องว่าง/ขีด/ทับ/จุด (HN “12-345” ค้นด้วย “12345” ได้, “กด สอบ” = “กดสอบ”) */
export const normQ = (v?: string | null) => (v || '').toLowerCase().replace(/[\s\-/.]/g, '')

export function StaffDataProvider({ children }: { children: React.ReactNode }) {
  const { user, canAct } = useAuth()
  const [allRooms, setRooms] = React.useState<Room[]>([])
  const [pick, setWard] = React.useState<WardFilter>('all')
  const [onlyFree, setOnlyFree] = React.useState(false)
  const [onlyReserve, setOnlyReserve] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [allBookings, setBookings] = React.useState<Booking[]>([])
  const [prep, setPrep] = React.useState<number[]>([])
  const [occ, setOcc] = React.useState<OccPoint[]>([])
  const [loading, setLoading] = React.useState(true)
  const ward = effectiveWard(user, pick), wardLocked = ward !== pick || (user?.role === 'staff' && !!user.unit)
  const rooms = React.useMemo(() => allRooms.filter((r) => (ward === 'all' || wardOf(r.id) === ward) && (!onlyFree || r.status === 'free') && (!onlyReserve || !!r.reserve)), [allRooms, ward, onlyFree, onlyReserve])
  /* กรองห้องสำรอง: เหลือเฉพาะรายการจองที่อยู่ในห้องสำรอง */
  const bookings = React.useMemo(() => {
    const res = new Set(allRooms.filter((r) => r.reserve).map((r) => r.id))
    return allBookings.filter((b) => (ward === 'all' || bookingInWard(b, ward)) && (!onlyReserve || (!!b.room_id && res.has(b.room_id))))
  }, [allBookings, allRooms, ward, onlyReserve])
  const matchIds = React.useMemo(() => {
    const q = normQ(search); if (!q) return null
    const ids = new Set<string>()
    for (const b of allBookings) if (b.room_id && ['assigned', 'admitted'].includes(b.status) && [b.patient, b.hn, b.code].some((v) => normQ(v).includes(q))) ids.add(b.room_id)
    for (const r of allRooms) if ([r.hold_patient, r.hold_hn].some((v) => normQ(v).includes(q))) ids.add(r.id)
    return ids
  }, [search, allBookings, allRooms])
  const stats = React.useMemo(() => wardStats(allRooms), [allRooms])
  const timer = React.useRef<number>()
  const busy = React.useRef(0)

  const reload = React.useCallback(async () => {
    const since = new Date(Date.now() - 7 * 864e5).toISOString()
    const [r, b, p, o] = await Promise.all([
      sb.from('rooms').select('*').order('id'),
      sb.from('bookings').select('*').order('created_at', { ascending: false }).limit(500),
      sb.from('prep_log').select('minutes,at').order('at', { ascending: false }).limit(200),
      sb.from('occupancy_log').select('at,total,occupied').gte('at', since).order('at').limit(3000),
    ])
    if (r.error || b.error) { toast('โหลดข้อมูลไม่สำเร็จ', 'error'); setLoading(false); return }
    if (busy.current === 0) setRooms(r.data as Room[])
    setBookings(b.data as Booking[])
    setPrep((p.data || []).map((x: { minutes: number | string }) => +x.minutes))
    setOcc((o.data || []) as OccPoint[]); setLoading(false)
  }, [])

  React.useEffect(() => {
    if (!user) return
    reload()
    const sched = () => { clearTimeout(timer.current); timer.current = window.setTimeout(reload, 400) }
    const ch = sb.channel('rt-staff')
    ;['rooms', 'bookings', 'prep_log'].forEach((t) => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, sched))
    ch.subscribe()
    const iv = window.setInterval(reload, 30000)
    return () => { sb.removeChannel(ch); clearInterval(iv); clearTimeout(timer.current) }
  }, [user, reload])

  const moveRoom = React.useCallback(async (id: string, to: RoomStatus, hold?: HoldInfo, opt?: StateOpt) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const prev = allRooms.find((r) => r.id === id)
    if (!prev || (prev.status === to && !(to === 'cleaning' && opt))) return false
    /* เตรียมห้อง/ปรับปรุง/ปิดใช้งาน/พร้อมใช้งาน ต้องผ่านหน้าต่างระบุรายละเอียดหรือยืนยันก่อนเสมอ */
    if (!opt && needsDialog(prev.status, to)) { openRoomState(id, to); return false }
    /* ว่าง → จองไว้ ต้องระบุผู้ขอก่อนเสมอ: ยังไม่มีข้อมูล = เปิดหน้าต่างให้กรอก (ยังไม่ย้าย) */
    if (prev.status === 'free' && to === 'reserved' && !hold) { openHold(id); return false }
    busy.current++
    const now = new Date().toISOString()
    setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, status: to, since: prev.status === to ? r.since : now, sub: to === 'cleaning' ? (opt?.sub || 'wait_clean') : null, note: to === 'free' || to === 'reserved' || to === 'occupied' ? null : (opt?.note || null), ...(to === 'reserved' && hold ? { hold_phone: hold.phone || null, hold_staff: !!hold.staff, hold_patient: hold.patient || null, hold_hn: hold.hn || null, hold_at: now } : {}) } : r)))
    const { data, error } = await sb.rpc('staff_move_room_v3', { p_sub: opt?.sub || null, p_note: opt?.note || null, p_room: id, p_to: to, p_phone: hold?.phone || null, p_staff: !!hold?.staff, p_patient: hold?.patient || null, p_hn: hold?.hn || null })
    busy.current--
    if (error || data === 'stale' || data === 'no_room') {
      setRooms((rs) => rs.map((r) => (r.id === id ? prev : r)))
      toast(error ? rpcErr(error, 'ย้ายไม่สำเร็จ ลองใหม่อีกครั้ง') : 'สถานะเปลี่ยนไปแล้ว รีเฟรชให้แล้ว', error ? 'error' : 'warn')
      reload(); return false
    }
    reload(); return true
  }, [allRooms, canAct, reload])

  const setStar = React.useCallback(async (id: string, star: boolean, note?: string) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const prev = allRooms.find((r) => r.id === id)
    if (!prev) return false
    const nt = note?.trim().slice(0, 200) || null
    busy.current++
    setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, starred: star, star_note: star ? nt : null } : r)))
    const { error } = await sb.rpc('staff_set_room_star', { p_room: id, p_star: star, p_note: nt })
    busy.current--
    if (error) {
      setRooms((rs) => rs.map((r) => (r.id === id ? prev : r)))
      toast(rpcErr(error, 'ติดดาวไม่สำเร็จ ลองใหม่อีกครั้ง'), 'error'); reload(); return false
    }
    reload(); return true
  }, [allRooms, canAct, reload])

  return <Ctx.Provider value={{ rooms, bookings, allRooms, allBookings, ward, setWard, onlyFree, setOnlyFree, onlyReserve, setOnlyReserve, wardLocked, stats, search, setSearch, matchIds, prep, occ, loading, reload, moveRoom, setStar }}>{children}</Ctx.Provider>
}

export function useMetrics() {
  const { rooms, bookings, prep, occ } = useStaffData()
  return React.useMemo(() => {
    const open = rooms.filter((r) => !isClosed(r.status)), tot = open.length, closed = rooms.length - open.length, occN = rooms.filter((r) => r.status === 'occupied').length
    const adm = bookings.filter((b) => b.admitted_at)
    const queue = bookings.filter((b) => ['pending', 'approved', 'assigned'].includes(b.status))
    const pts = occ.filter((o) => o.total > 0).map((o) => (o.occupied / o.total) * 100)
    return {
      tot, closed, occ: occN, pct: tot ? Math.round((occN / tot) * 100) : 0,
      wait: avg(adm.map((b) => (ts(b.admitted_at) - ts(b.created_at)) / H)),
      queue, oldest: queue.length ? (Date.now() - Math.min(...queue.map((b) => ts(b.created_at)))) / H : 0,
      prep: avg(prep), cleaning: rooms.filter((r) => r.status === 'cleaning').length,
      free: rooms.filter((r) => r.status === 'free').length, reserved: rooms.filter((r) => r.status === 'reserved').length,
      avg7: avg(pts), above: pts.length ? Math.round((pts.filter((p) => p >= CFG.TARGET).length / pts.length) * 100) : 0,
    }
  }, [rooms, bookings, prep, occ])
}
