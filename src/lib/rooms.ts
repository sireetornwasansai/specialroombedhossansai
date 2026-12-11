import type { Booking, Room, RoomStatus } from './types'

/** ผู้จอง: จองโดยใคร ผ่านช่องทางไหน (ใช้แสดงในการ์ดเตียงและหน้าต่างรายละเอียด) */
export function bookedBy(b: Booking): string {
  const who = (b.booker_name || b.patient || '').trim()
  if (b.source === 'point') return `จุดจอง${who ? ` · ${who}` : ''}`
  return b.source === 'staff' ? `เจ้าหน้าที่จองให้${who && who !== b.patient ? ` · ผู้ติดต่อ ${who}` : ''}` : `${who || '–'} · จองออนไลน์`
}
/** ผู้ขอจองเตียงที่ “จองไว้” โดยตรง (ไม่ผ่านคิวจอง) */
export const heldBy = (r: Room): string | null => (r.hold_staff ? 'เจ้าหน้าที่รับประสาน' : r.hold_phone ? `โทร ${r.hold_phone}` : null)
import { ts } from './format'

/** กติกาการย้ายสถานะเตียง — ต้องตรงกับฟังก์ชัน staff_move_room ในฐานข้อมูล (ฝั่งฐานข้อมูลเป็นผู้ตัดสินจริง) */
export const MOVES: Record<RoomStatus, RoomStatus[]> = {
  free: ['reserved', 'occupied', 'cleaning', 'maintenance', 'disabled'],
  reserved: ['occupied', 'free'],
  occupied: ['cleaning', 'free'],
  cleaning: ['free', 'maintenance', 'disabled'], // → ว่าง ต้องกดยืนยัน “ทำความสะอาดแล้ว · พร้อมใช้งาน”
  maintenance: ['cleaning', 'free', 'disabled'],
  disabled: ['free', 'maintenance'],
}
export const STATUS_ORDER: RoomStatus[] = ['free', 'reserved', 'occupied', 'cleaning', 'maintenance', 'disabled']
/** ย้ายไปสถานะเหล่านี้ต้องผ่านหน้าต่างยืนยัน/ระบุรายละเอียด (สถานะย่อย หมายเหตุ หรือยืนยันความสะอาด) */
export const needsDialog = (from: RoomStatus, to: RoomStatus) => to === 'cleaning' || to === 'maintenance' || to === 'disabled' || (from === 'cleaning' && to === 'free') || (from === 'maintenance' && to === 'free') || (from === 'disabled' && to === 'free')
export const canMove = (from: RoomStatus, to: RoomStatus) => MOVES[from].includes(to)

/** การจองที่ผูกกับห้อง (จัดห้องแล้ว/เข้าพักแล้ว) */
export function bookingOf(room: Room, bookings: Booking[]): Booking | undefined {
  if (room.status !== 'reserved' && room.status !== 'occupied') return undefined
  return bookings
    .filter((b) => b.room_id === room.id && (b.status === 'assigned' || b.status === 'admitted'))
    .sort((a, b) => ts(b.created_at) - ts(a.created_at))[0]
}
