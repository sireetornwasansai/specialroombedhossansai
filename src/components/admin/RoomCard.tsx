import * as React from 'react'
import { GripVertical, User, Eye, Clock, AlertTriangle, Check } from 'lucide-react'
import { openBed } from '@/components/admin/BookingDialogs'
import { openRoomState } from '@/lib/events'
import { cn } from '@/lib/utils'
import { ROOM_STATUS, CLEAN_SUB } from '@/lib/constants'
import { MOVES, bookingOf } from '@/lib/rooms'
import { fmtDur, fmtSince, H, ts } from '@/lib/format'
import type { Booking, Room, RoomStatus } from '@/lib/types'

/** เกณฑ์เตือนเวลาค้างในสถานะ (ชม.): [เหลือง, แดง] — ว่าง/มีผู้พักไม่เตือน */
const WARN: Partial<Record<RoomStatus, [number, number]>> = { reserved: [24, 48], cleaning: [1, 3] }
const WARN_REPAIR: [number, number] = [24, 72] // รอซ่อมใช้เวลานานกว่ารอทำความสะอาด
/** ตัวจับเวลาสด: อัปเดตทุก 30 วินาที แสดงเวลาที่อยู่ในสถานะนี้ตัวใหญ่ พร้อมเวลาเริ่ม */
function Elapsed({ room, bg }: { room: Room; bg: string }) {
  const [, tick] = React.useReducer((n: number) => n + 1, 0)
  React.useEffect(() => { const t = setInterval(tick, 3e4); return () => clearInterval(t) }, [])
  const ms = Date.now() - ts(room.since), h = ms / H, w = room.status === 'cleaning' && room.sub === 'wait_repair' ? WARN_REPAIR : WARN[room.status]
  const lvl = w ? (h >= w[1] ? 2 : h >= w[0] ? 1 : 0) : 0
  return (
    <div className={cn('mt-2 rounded-xl px-3 py-2', lvl === 2 ? 'bg-rose-600 text-white' : lvl === 1 ? 'bg-amber-400 text-black' : bg)} title={`อยู่ในสถานะนี้ตั้งแต่ ${fmtSince(room.since)}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold"><span>{room.status === 'cleaning' ? CLEAN_SUB[room.sub || 'wait_clean'].label : ROOM_STATUS[room.status].label}</span>{lvl > 0 && <span className="flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" />{lvl === 2 ? 'ค้างนานมาก' : 'ค้างนาน'}</span>}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-xl font-bold leading-tight tabular-nums"><Clock className="h-4 w-4 shrink-0 opacity-70" />{fmtDur(ms)}</div>
      <div className={cn('text-[11px]', lvl ? 'opacity-90' : 'text-muted-foreground')}>ตั้งแต่ {fmtSince(room.since)}</div>
    </div>)
}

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
      <Elapsed room={room} bg={st.bg} />
      {room.note && !compact && <div className="mt-2 truncate text-xs text-muted-foreground" title={room.note}>หมายเหตุ: {room.note}</div>}
      {canAct && room.status === 'cleaning' && !compact && <button type="button" onClick={(e) => { e.stopPropagation(); openRoomState(room.id, 'free') }} onMouseDown={(e) => e.stopPropagation()}
        className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700"><Check className="h-4 w-4" /> ทำความสะอาดแล้ว · พร้อมใช้งาน</button>}
      {b && !compact && <div className="mt-2 flex items-center gap-1.5 truncate text-xs text-muted-foreground"><User className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{b.patient}</span></div>}
      {canAct && (
        <select aria-label={`ย้ายเตียง ${room.id} ไปสถานะ`} value="" onChange={(e) => e.target.value && onMove(room.id, e.target.value as RoomStatus)}
          className="mt-2 h-8 w-full rounded-lg border bg-background px-2 text-xs">
          <option value="">ย้ายไป…</option>
          {MOVES[room.status].map((s) => <option key={s} value={s}>{room.status === 'cleaning' && s === 'free' ? 'ทำความสะอาดแล้ว · พร้อมใช้งาน' : ROOM_STATUS[s].label}</option>)}
        </select>)}
    </div>)
}
