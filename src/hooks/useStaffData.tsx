import * as React from 'react'
import { sb, CFG } from '@/lib/supabase'
import { avg, H, ts } from '@/lib/format'
import type { Booking, OccPoint, Room, RoomStatus } from '@/lib/types'
import { useAuth } from './useAuth'
import { toast } from '@/components/ui/toast'
import { missingFn } from '@/lib/rpc'
import { errMsg } from '@/components/admin/common'

const MOVE_ERR: Record<string, string> = { 'bad transition': 'ย้ายสถานะแบบนี้ไม่ได้ (เช่น เตรียมห้อง → มีผู้พัก)', forbidden: 'บทบาทนี้ดูได้อย่างเดียว', 'not found': 'ไม่พบห้อง', 'hold contact required': 'ย้ายไป “จองไว้” ต้องระบุเบอร์โทรผู้ขอ หรือติ๊ก “เจ้าหน้าที่รับประสาน”' }

/** เหตุการณ์เปิดหน้าต่างระบุผู้ขอจอง เมื่อย้ายเตียงว่างไป “จองไว้” */
export const openReserveEvent = 'sansai:open-reserve'
export interface ReserveExtra { phone?: string; staff?: boolean }
export type RpcFn = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>
export { missingFn }
export const SQL_HINT = 'ฐานข้อมูลยังไม่ได้รันไฟล์ supabase/006_hn_reserve_calendar.sql'
/** เรียกฟังก์ชันใหม่ ถ้าฐานข้อมูลยังไม่มี (ยังไม่รัน 006) ให้ถอยไปใช้ฟังก์ชันเดิมแทน */
export async function rpcCompat(rpc: RpcFn, fn: string, args: Record<string, unknown>, legacy?: [string, Record<string, unknown>]) {
  const r = await rpc(fn, args)
  return legacy && missingFn(r.error) ? rpc(legacy[0], legacy[1]) : r
}

interface Data {
  rooms: Room[]; bookings: Booking[]; prep: number[]; occ: OccPoint[]; loading: boolean
  reload: () => Promise<void>
  /** ย้ายสถานะเตียง: อัปเดตหน้าจอทันที แล้วยืนยันกับฐานข้อมูล (ล้มเหลวจะย้อนกลับ) · ย้ายเตียงว่างไป “จองไว้” จะเปิดหน้าต่างให้ระบุเบอร์โทรผู้ขอ/เจ้าหน้าที่รับประสานก่อน */
  moveRoom: (id: string, to: RoomStatus, extra?: ReserveExtra) => Promise<boolean>
  /** ย้ายการจองในปฏิทิน: เปลี่ยนวัน และ/หรือ ห้อง (ฝั่งฐานข้อมูลตรวจประเภทห้อง/เวลาชนอีกครั้ง) */
  moveBooking: (code: string, date: string, room: string | null) => Promise<boolean>
  /** เรียกฟังก์ชันฐานข้อมูล (ระบบจริง = Supabase · Sandbox = เอนจินในเบราว์เซอร์) */
  rpc: RpcFn
  sandbox: boolean
}
export const Ctx = React.createContext<Data>(null as unknown as Data)
export type StaffData = Data
export { MOVE_ERR }
export const useStaffData = () => React.useContext(Ctx)

export function StaffDataProvider({ children }: { children: React.ReactNode }) {
  const { user, canAct } = useAuth()
  const [rooms, setRooms] = React.useState<Room[]>([])
  const [bookings, setBookings] = React.useState<Booking[]>([])
  const [prep, setPrep] = React.useState<number[]>([])
  const [occ, setOcc] = React.useState<OccPoint[]>([])
  const [loading, setLoading] = React.useState(true)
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

  const rpc: RpcFn = React.useCallback((fn, args) => sb.rpc(fn, args), [])

  const moveRoom = React.useCallback(async (id: string, to: RoomStatus, extra?: ReserveExtra) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const prev = rooms.find((r) => r.id === id)
    if (!prev || prev.status === to) return false
    const reserve = to === 'reserved' && prev.status === 'free'
    if (reserve && !extra) { dispatchEvent(new CustomEvent(openReserveEvent, { detail: id })); return false }
    busy.current++
    setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, status: to, since: new Date().toISOString(), hold_phone: reserve ? extra?.phone || null : null, hold_staff: reserve ? !!extra?.staff : false } : r)))
    const { data, error } = await rpcCompat(rpc, 'staff_move_room_v2', { p_room: id, p_to: to, p_phone: extra?.phone || null, p_staff: !!extra?.staff }, reserve ? undefined : ['staff_move_room', { p_room: id, p_to: to }])
    busy.current--
    if (error || data === 'stale' || data === 'no_room') {
      setRooms((rs) => rs.map((r) => (r.id === id ? prev : r)))
      toast(error ? (missingFn(error) ? SQL_HINT : MOVE_ERR[error.message]) || 'ย้ายไม่สำเร็จ ลองใหม่อีกครั้ง' : 'สถานะเปลี่ยนไปแล้ว รีเฟรชให้แล้ว', error ? 'error' : 'warn')
      reload(); return false
    }
    reload(); return true
  }, [rooms, canAct, reload, rpc])

  const moveBooking = React.useCallback(async (code: string, date: string, room: string | null) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const { data, error } = await rpc('staff_reschedule_booking', { p_code: code, p_date: date, p_room: room })
    if (error) { toast(missingFn(error) ? SQL_HINT : errMsg(error), 'error'); return false }
    if (data === 'stale') { toast('สถานะเปลี่ยนไปแล้ว ย้ายไม่ได้ รีเฟรชให้แล้ว', 'warn'); reload(); return false }
    toast('ย้ายการจองแล้ว'); reload(); return true
  }, [canAct, reload, rpc])

  return <Ctx.Provider value={{ rooms, bookings, prep, occ, loading, reload, moveRoom, moveBooking, rpc, sandbox: false }}>{children}</Ctx.Provider>
}

export function useMetrics() {
  const { rooms, bookings, prep, occ } = useStaffData()
  return React.useMemo(() => {
    const tot = rooms.length, occN = rooms.filter((r) => r.status === 'occupied').length
    const adm = bookings.filter((b) => b.admitted_at)
    const queue = bookings.filter((b) => ['pending', 'approved', 'assigned'].includes(b.status))
    const pts = occ.filter((o) => o.total > 0).map((o) => (o.occupied / o.total) * 100)
    return {
      tot, occ: occN, pct: tot ? Math.round((occN / tot) * 100) : 0,
      wait: avg(adm.map((b) => (ts(b.admitted_at) - ts(b.created_at)) / H)),
      queue, oldest: queue.length ? (Date.now() - Math.min(...queue.map((b) => ts(b.created_at)))) / H : 0,
      prep: avg(prep), cleaning: rooms.filter((r) => r.status === 'cleaning').length,
      free: rooms.filter((r) => r.status === 'free').length, reserved: rooms.filter((r) => r.status === 'reserved').length,
      avg7: avg(pts), above: pts.length ? Math.round((pts.filter((p) => p >= CFG.TARGET).length / pts.length) * 100) : 0,
    }
  }, [rooms, bookings, prep, occ])
}
