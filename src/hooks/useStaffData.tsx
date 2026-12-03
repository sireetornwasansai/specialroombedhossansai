import * as React from 'react'
import { sb, CFG } from '@/lib/supabase'
import { avg, H, ts } from '@/lib/format'
import type { Booking, OccPoint, Room, RoomStatus } from '@/lib/types'
import { useAuth } from './useAuth'
import { toast } from '@/components/ui/toast'

const MOVE_ERR: Record<string, string> = { 'bad transition': 'ย้ายสถานะแบบนี้ไม่ได้ (เช่น เตรียมห้อง → มีผู้พัก)', forbidden: 'บทบาทนี้ดูได้อย่างเดียว', 'not found': 'ไม่พบห้อง',
  'hold contact required': 'ต้องระบุเบอร์โทรผู้ขอจอง (10 หลัก) หรือติ๊ก “เจ้าหน้าที่รับประสาน”', 'bad hn': 'รูปแบบ HN ไม่ถูกต้อง' }
/** เหตุการณ์ขอข้อมูลผู้ขอจอง เมื่อย้ายเตียงว่าง → จองไว้ (หน้าต่างอยู่ใน DialogHost) */
export const needHoldEvent = 'sansai:need-hold'
export interface HoldInfo { phone: string; staff: boolean; patient: string; hn: string }

interface Data {
  rooms: Room[]; bookings: Booking[]; prep: number[]; occ: OccPoint[]; loading: boolean
  reload: () => Promise<void>
  /** ย้ายสถานะเตียง: อัปเดตหน้าจอทันที แล้วยืนยันกับฐานข้อมูล (ล้มเหลวจะย้อนกลับ) */
  moveRoom: (id: string, to: RoomStatus, hold?: HoldInfo) => Promise<boolean>
}
const Ctx = React.createContext<Data>(null as unknown as Data)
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

  const moveRoom = React.useCallback(async (id: string, to: RoomStatus, hold?: HoldInfo) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const prev = rooms.find((r) => r.id === id)
    if (!prev || prev.status === to) return false
    if (prev.status === 'free' && to === 'reserved' && !hold) { dispatchEvent(new CustomEvent(needHoldEvent, { detail: id })); return false }
    busy.current++
    setRooms((rs) => rs.map((r) => (r.id === id ? { ...r, status: to, since: new Date().toISOString(), hold_phone: hold && !hold.staff ? hold.phone : null, hold_staff: !!hold?.staff, hold_patient: hold?.patient || null, hold_hn: hold?.hn || null } : r)))
    const { data, error } = await sb.rpc('staff_move_room_v2', { p_room: id, p_to: to, p_phone: hold?.phone || null, p_staff: !!hold?.staff, p_patient: hold?.patient || null, p_hn: hold?.hn || null })
    busy.current--
    if (error || data === 'stale' || data === 'no_room') {
      setRooms((rs) => rs.map((r) => (r.id === id ? prev : r)))
      toast(error ? MOVE_ERR[error.message] || 'ย้ายไม่สำเร็จ ลองใหม่อีกครั้ง' : 'สถานะเปลี่ยนไปแล้ว รีเฟรชให้แล้ว', error ? 'error' : 'warn')
      reload(); return false
    }
    reload(); return true
  }, [rooms, canAct, reload])

  return <Ctx.Provider value={{ rooms, bookings, prep, occ, loading, reload, moveRoom }}>{children}</Ctx.Provider>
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
