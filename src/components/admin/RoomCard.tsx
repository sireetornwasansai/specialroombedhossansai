import * as React from 'react'
import { GripVertical, User, Eye, Phone } from 'lucide-react'
import { openBed } from '@/components/admin/BookingDialogs'
import { cn } from '@/lib/utils'
import { ROOM_STATUS } from '@/lib/constants'
import { MOVES, bookingOf } from '@/lib/rooms'
import { fmtH, H, ts } from '@/lib/format'
import { withHn } from '@/lib/hn'
import { dischargeOf, fromNum, todayNum } from '@/lib/forecast'
import { fmtDate } from '@/lib/format'
import type { Booking, Room, RoomStatus } from '@/lib/types'

/** การ์ดเตียง 1 ใบ ใช้ร่วมกันทั้งหน้า Kanban และมอนิเตอร์อิสระ */
export function RoomCard({ room, typeName, bookings, canAct, onMove, compact, className, ...rest }: {
  room: Room; typeName: string; bookings: Booking[]; canAct: boolean; onMove: (id: string, to: RoomStatus) => void; compact?: boolean; className?: string
} & React.HTMLAttributes<HTMLDivElement>) {
  const st = ROOM_STATUS[room.status], b = bookingOf(room, bookings)
  return (
    <div {...rest} onDoubleClick={() => openBed(room.id)} className={cn('rounded-2xl border bg-card p-3.5 shadow-sm ring-1 transition-shadow hover:shadow-md', st.ring, className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2"><span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', st.dot, room.status === 'cleaning' && 'animate-pulse')} /><b className="text-base">{room.id}</b></div>
          <div className="truncate text-xs text-muted-foreground">{typeName}</div>
        </div>
        <div className="flex shrink-0 items-center gap-1"><button type="button" onClick={(e) => { e.stopPropagation(); openBed(room.id) }} onMouseDown={(e) => e.stopPropagation()} aria-label={`ดู/แก้ไขรายละเอียดเตียง ${room.id}`} className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><Eye className="h-4 w-4" /></button><GripVertical className="h-4 w-4 text-muted-foreground/60" aria-hidden /></div>
      </div>
      <div className={cn('mt-2 flex items-center justify-between rounded-lg px-2 py-1 text-xs font-medium', st.bg)}>
        <span>{st.label}</span><span className="tabular-nums text-muted-foreground">{fmtH((Date.now() - ts(room.since)) / H)}</span>
      </div>
      {b && !compact && <div className="mt-2 flex items-center gap-1.5 truncate text-xs text-muted-foreground"><User className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{withHn(b.patient, b.hn)}</span></div>}
      {b && room.status === 'occupied' && !compact && (() => { const d = dischargeOf(b); const left = d.day - todayNum(); return (
        <div className={'mt-1 text-xs ' + (d.overdue ? 'font-medium text-rose-600' : 'text-muted-foreground')} title="วันที่คาดว่าจะออก ใช้วางแผนรับคิวถัดไป">
          {d.overdue ? 'เกินกำหนดออก — ตรวจสอบวันจำหน่าย' : `คาดออก ${fmtDate(fromNum(d.day))}${d.est ? ' (ประมาณ)' : ''} · อีก ${left} วัน`}</div>) })()}
      {!b && room.status === 'reserved' && !compact && (room.hold_phone || room.hold_staff || room.hold_patient || room.hold_hn) && (
        <div className="mt-2 grid gap-0.5 text-xs text-muted-foreground">
          {(room.hold_patient || room.hold_hn) && <div className="flex items-center gap-1.5 truncate"><User className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{withHn(room.hold_patient || 'ผู้ป่วยที่จองไว้', room.hold_hn)}</span></div>}
          <div className="flex items-center gap-1.5 truncate"><Phone className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{room.hold_staff ? 'เจ้าหน้าที่รับประสาน' : room.hold_phone}</span></div>
        </div>)}
      {canAct && (
        <select aria-label={`ย้ายเตียง ${room.id} ไปสถานะ`} value="" onChange={(e) => e.target.value && onMove(room.id, e.target.value as RoomStatus)}
          className="mt-2 h-8 w-full rounded-lg border bg-background px-2 text-xs">
          <option value="">ย้ายไป…</option>
          {MOVES[room.status].map((s) => <option key={s} value={s}>{ROOM_STATUS[s].label}</option>)}
        </select>)}
    </div>)
}
