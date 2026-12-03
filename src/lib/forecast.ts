import { LOS_DEFAULT } from '@/lib/constants'
import { bookingOf } from '@/lib/rooms'
import { iso } from '@/lib/format'
import type { Booking, Room } from '@/lib/types'

const DAY = 864e5
export const dnum = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY }
export const fromNum = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
export const todayNum = () => dnum(iso(new Date()))

/** วันที่คาดว่าผู้ป่วยจะออก (เลขวัน) — ใช้จำนวนคืนที่ระบุ ถ้าไม่ระบุใช้ค่าประมาณ; เลยกำหนดแล้วจะเลื่อนเป็นวันนี้+1 */
export function dischargeOf(b: Booking, today = todayNum()): { day: number; est: boolean; overdue: boolean } {
  const start = dnum(b.admitted_at ? iso(new Date(b.admitted_at)) : b.expected_date)
  const day = start + (b.los_days || LOS_DEFAULT)
  const overdue = b.status === 'admitted' && day <= today
  return { day: overdue ? today + 1 : day, est: !b.los_days, overdue }
}

export interface RoomForecast { room: Room; freeFrom: number | null; by: Booking | null; est: boolean; overdue: boolean; next: { b: Booking; s: number } | null }

/** พยากรณ์ห้อง: ห้องว่างตั้งแต่เมื่อไหร่ (จากผู้พักปัจจุบัน/การจองที่ผูกห้องไว้) และใครเป็นคิวถัดไป — เพื่อวางแผนต่อคิว */
export function forecastRooms(rooms: Room[], bookings: Booking[], today = todayNum()): RoomForecast[] {
  return rooms.map((room) => {
    const cur = room.status === 'occupied' ? bookingOf(room, bookings) : null
    const held = bookings.filter((b) => b.room_id === room.id && (b.status === 'assigned' || b.status === 'approved'))
      .map((b) => ({ b, s: dnum(b.expected_date) })).filter((x) => x.s >= today).sort((a, b) => a.s - b.s)
    const d = cur ? dischargeOf(cur, today) : null
    // ห้องไม่ว่างตอนนี้ (เตรียมห้อง/จองไว้) ถือว่าพร้อมวันนี้-พรุ่งนี้
    const free = d ? d.day : room.status === 'free' ? today : today
    return { room, freeFrom: free, by: cur ?? null, est: d?.est ?? false, overdue: d?.overdue ?? false, next: held[0] ?? null }
  })
}

/** คิวที่ยังไม่มีห้อง (รอตรวจสอบ/อนุมัติแล้ว) พร้อมห้องแรกที่คาดว่าจะว่างทันวันนัด */
export function suggestRoom(b: Booking, fc: RoomForecast[]): RoomForecast | null {
  const need = dnum(b.expected_date), los = b.los_days || LOS_DEFAULT
  return fc
    .filter((f) => f.room.type === b.room_type)
    .filter((f) => f.room.status !== 'occupied' || (f.freeFrom ?? 1e9) <= need)                 // ผู้พักเดิมออกทันวันนัด
    .filter((f) => !f.next || f.next.b.code === b.code || f.next.s >= need + los)               // ไม่ชนคิวที่ผูกห้องนี้ไว้แล้ว
    .sort((a, c) => (a.freeFrom ?? 0) - (c.freeFrom ?? 0))[0] ?? null
}
