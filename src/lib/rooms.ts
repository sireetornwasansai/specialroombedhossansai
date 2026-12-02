import type { Booking, Room, RoomStatus } from './types'
import { ts } from './format'

/** กติกาการย้ายสถานะเตียง — ต้องตรงกับฟังก์ชัน staff_move_room ในฐานข้อมูล (ฝั่งฐานข้อมูลเป็นผู้ตัดสินจริง) */
export const MOVES: Record<RoomStatus, RoomStatus[]> = {
  free: ['reserved', 'occupied', 'cleaning'],
  reserved: ['occupied', 'free'],
  occupied: ['cleaning', 'free'],
  cleaning: ['free'],
}
export const STATUS_ORDER: RoomStatus[] = ['free', 'reserved', 'occupied', 'cleaning']
export const canMove = (from: RoomStatus, to: RoomStatus) => MOVES[from].includes(to)

/** การจองที่ผูกกับห้อง (จัดห้องแล้ว/เข้าพักแล้ว) */
export function bookingOf(room: Room, bookings: Booking[]): Booking | undefined {
  if (room.status !== 'reserved' && room.status !== 'occupied') return undefined
  return bookings
    .filter((b) => b.room_id === room.id && (b.status === 'assigned' || b.status === 'admitted'))
    .sort((a, b) => ts(b.created_at) - ts(a.created_at))[0]
}
