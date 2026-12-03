import * as React from 'react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { BOOKING_STATUS, ROOM_STATUS } from '@/lib/constants'
import type { BookingStatus, RoomStatus } from '@/lib/types'

export const ERR: Record<string, string> = {
  forbidden: 'ไม่มีสิทธิ์ทำรายการนี้', 'real data exists': 'มีข้อมูลจริงอยู่ในระบบ จึงไม่อนุญาตให้จำลอง', 'bad date': 'วันที่นัดไม่ถูกต้อง',
  'bad name': 'กรุณากรอกชื่อ-นามสกุล', 'bad transition': 'เปลี่ยนสถานะตามนี้ไม่ได้', 'cannot demote self': 'ไม่สามารถลดสิทธิ์หรือระงับบัญชีของตนเองได้',
  'room in use': 'ห้องนี้ยังมีผู้พัก/ถูกจอง หรือมีประวัติการจอง จึงลบไม่ได้', 'bad type': 'ประเภทห้องไม่ถูกต้อง', 'bad id': 'รหัสห้องไม่ถูกต้อง', 'consent required': 'ต้องยืนยันการได้รับความยินยอมจากผู้ป่วยก่อน',
  'bad hn': 'HN ไม่ถูกต้อง (ตัวเลข/ตัวอักษร ไม่เกิน 20 ตัว ไม่มีเว้นวรรค)', 'hold contact required': 'ย้ายไป “จองไว้” ต้องระบุเบอร์โทรผู้ขอ หรือติ๊ก “เจ้าหน้าที่รับประสาน”',
  'room type mismatch': 'ย้ายไปห้องต่างประเภทไม่ได้ (ห้องต้องเป็นประเภทเดียวกับที่จอง)', 'not approved': 'รายการที่ยัง “รอตรวจสอบ” ต้องอนุมัติก่อนจึงย้ายห้องได้ (ย้ายวันได้)', 'assign first': 'รายการที่ยัง “รอตรวจสอบ” ต้องอนุมัติก่อนจึงจัดห้องได้ (ย้ายวันได้ แต่ย้ายห้องไม่ได้)',
  'set type first': 'รายการ “ให้แพทย์พิจารณา” ต้องกำหนดประเภทห้องก่อนจัดห้อง', 'room busy': 'ห้องปลายทางไม่ว่าง (ต้องเป็นห้องสถานะ “ว่าง”)', 'room clash': 'ช่วงวันที่ซ้อนกับการจองอื่นในห้องนั้น',
}
export const errMsg = (e: { message?: string } | null | undefined) =>
  (e?.message && ERR[e.message]) || (e?.message?.includes('check constraint') ? 'ข้อมูลไม่ถูกต้อง ตรวจเบอร์โทร (10 หลัก)' : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง')

export function PageHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>{sub && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{sub}</p>}</div>{right}
    </div>)
}
export function Kpi({ label, value, sub, icon, warn }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: React.ReactNode; warn?: boolean }) {
  return (
    <Card className={cn('flex items-start justify-between gap-3 p-4', warn && 'border-amber-400/70 bg-amber-50/60 dark:bg-amber-500/5')}>
      <div className="min-w-0"><div className="text-xs font-medium text-muted-foreground">{label}</div><div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>{sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}</div>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground">{icon}</span>
    </Card>)
}
export const BookingBadge = ({ s }: { s: BookingStatus }) => <Badge variant={BOOKING_STATUS[s][1]}>{BOOKING_STATUS[s][0]}</Badge>
export const RoomBadge = ({ s }: { s: RoomStatus }) => <Badge variant={ROOM_STATUS[s].tone}>{ROOM_STATUS[s].label}</Badge>
export const TableCard = ({ children }: { children: React.ReactNode }) => <Card className="overflow-hidden"><div className="overflow-x-auto">{children}</div></Card>
export const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground'
export const td = 'px-4 py-3 align-top text-sm'
export function Demo({ show }: { show: boolean }) {
  if (!show) return null
  return <div className="mb-4 rounded-xl border border-sky-300 bg-sky-50 px-4 py-2.5 text-sm text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/10 dark:text-sky-200">กำลังแสดงข้อมูลจำลองเพื่อการนำเสนอ</div>
}
export const Empty = ({ children }: { children: React.ReactNode }) => <div className="grid place-items-center rounded-2xl border border-dashed p-10 text-sm text-muted-foreground">{children}</div>
export function Tabs({ tabs, value, onChange }: { tabs: [string, string, number?][]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1.5 border-b pb-2" role="tablist">
      {tabs.map(([k, l, n]) => (
        <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={cn('rounded-lg px-3 py-1.5 text-sm transition', value === k ? 'bg-primary text-primary-foreground' : 'hover:bg-accent')}>
          {l}{n !== undefined && <span className="ml-1.5 rounded-full bg-black/10 px-1.5 text-xs dark:bg-white/15">{n}</span>}</button>))}
    </div>)
}
export const inputCls = 'afld'
