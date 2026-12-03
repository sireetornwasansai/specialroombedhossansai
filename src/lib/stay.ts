import { LOS_DEFAULT } from './constants'
import { iso } from './format'
import type { Booking } from './types'

/* ช่วงที่รายการจองครองห้อง — ใช้ร่วมกันในปฏิทิน หน้าต่างย้าย/พักต่อ และ Sandbox
   กติกาเดียวกับ _bk_start/_bk_end ใน supabase/008_calendar_chain.sql: เริ่ม = วันรับเข้าพักจริง (ถ้ามี) หรือวันนัด,
   ยาว = los_days หรือ LOS_DEFAULT คืน, ผู้ป่วยที่พักอยู่โดยไม่ระบุจำนวนคืนครองห้องถึงอย่างน้อยพรุ่งนี้ */
export const DAY = 864e5
export const dnum = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY }
export const fromNum = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
export const todayNum = () => dnum(iso(new Date()))

export interface Stay { s: number; e: number; est: boolean }
export function stayOf(b: Booking, todayN: number): Stay {
  const s = dnum(b.admitted_at ? iso(new Date(b.admitted_at)) : b.expected_date)
  let e = s + (b.los_days || LOS_DEFAULT)
  if (b.status === 'admitted' && !b.los_days) e = Math.max(e, todayN + 1)
  return { s, e, est: !b.los_days }
}

/** รายการที่ครองห้อง roomId ซ้อนกับช่วง [s, e) (ตรงกับ _room_clash ในฐานข้อมูล) */
export function roomClash(roomId: string, s: number, e: number, bookings: Booking[], todayN: number, except?: string): Booking | undefined {
  return bookings.find((x) => {
    if (x.room_id !== roomId || x.code === except || (x.status !== 'assigned' && x.status !== 'admitted')) return false
    const t = stayOf(x, todayN); return t.s < e && s < t.e
  })
}
