import * as React from 'react'
import { GripVertical, User, UserCheck, Eye, Clock, AlertTriangle, Check, Star } from 'lucide-react'
import { openBed } from '@/components/admin/BookingDialogs'
import { useStaffData } from '@/hooks/useStaffData'
import { openRoomState } from '@/lib/events'
import { cn } from '@/lib/utils'
import { ROOM_STATUS, CLEAN_SUB, PREP_WARN_MIN } from '@/lib/constants'
import { MOVES, bookingOf, bookedBy, heldBy } from '@/lib/rooms'
import { wardName, RESERVE, govReleased } from '@/lib/wards'
import { fmtDur, fmtSince, H, ts } from '@/lib/format'
import type { Booking, Room, RoomStatus } from '@/lib/types'

/** เกณฑ์เตือนเวลาค้างในสถานะ (ชม.): [เหลือง, แดง] — ว่าง/มีผู้พักไม่เตือน · เตรียมห้อง (รอทำความสะอาด) เตือนเมื่อเกิน 30 นาที */
const WARN: Partial<Record<RoomStatus, [number, number]>> = { reserved: [24, 48], cleaning: [PREP_WARN_MIN[0] / 60, PREP_WARN_MIN[1] / 60] }
const WARN_REPAIR: [number, number] = [24, 72] // รอซ่อมใช้เวลานานกว่ารอทำความสะอาด
const OVER_LABEL = (room: Room) => (room.status === 'cleaning' ? (room.sub === 'wait_repair' ? 'รอซ่อมนานเกินปกติ' : 'เตรียมห้องนานเกินปกติ') : 'จองไว้นานเกินปกติ')
/** ระดับการเตือน 0 = ปกติ · 1 = นานเกินปกติ · 2 = นานเกินปกติมาก */
export function warnLevel(room: Room, now = Date.now()): { lvl: 0 | 1 | 2; ms: number; limit: string } {
  const ms = now - ts(room.since), h = ms / H, w = room.status === 'cleaning' && room.sub === 'wait_repair' ? WARN_REPAIR : WARN[room.status]
  const lvl = w ? (h >= w[1] ? 2 : h >= w[0] ? 1 : 0) : 0
  const lim = w ? w[lvl === 2 ? 1 : 0] : 0
  return { lvl, ms, limit: lim < 1 ? `${Math.round(lim * 60)} นาที` : `${lim} ชม.` }
}
/** วันที่เท่าไรของการเข้าพัก (นับตามวันปฏิทิน วันที่เข้าพัก = วันที่ 1) */
const stayDay = (since?: string | null) => { if (!since) return 1; const a = new Date(since), n = new Date(); a.setHours(0, 0, 0, 0); n.setHours(0, 0, 0, 0); return Math.max(1, Math.round((+n - +a) / 864e5) + 1) }
/** จุดสถานะ “กำลังใช้งาน”: วงแหวนกะพริบเบาๆ (ปิดอัตโนมัติเมื่อผู้ใช้ตั้งค่าลดการเคลื่อนไหว) */
function LiveDot({ size = 'h-2.5 w-2.5' }: { size?: string }) {
  return <span className={cn('relative inline-flex shrink-0', size)} aria-hidden><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" /><span className={cn('relative inline-flex rounded-full bg-emerald-500', size)} /></span>
}
/** ตัวจับเวลาสด: อัปเดตทุก 30 วินาที แสดงเวลาที่อยู่ในสถานะนี้ตัวใหญ่ พร้อมเวลาเริ่ม */
function Elapsed({ room, bg, compact }: { room: Room; bg: string; compact?: boolean }) {
  const live = room.status === 'occupied'
  const [, tick] = React.useReducer((n: number) => n + 1, 0)
  React.useEffect(() => { const t = setInterval(tick, 3e4); return () => clearInterval(t) }, [])
  const { lvl, ms, limit } = warnLevel(room)
  return (<>
    {lvl > 0 && !compact && (
      <div role="status" className={cn('mt-2 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-bold', lvl === 2 ? 'bg-rose-600 text-white' : 'bg-amber-400 text-black')}>
        <AlertTriangle className="h-4 w-4 shrink-0" /><span>{OVER_LABEL(room)}{lvl === 2 ? 'มาก' : ''} · เกิน {limit}</span></div>)}
    <div className={cn(lvl > 0 && !compact ? 'mt-1' : 'mt-2', 'rounded-xl px-3 py-2', lvl === 2 ? 'bg-rose-600 text-white' : lvl === 1 ? 'bg-amber-400 text-black' : live ? 'bg-gradient-to-r from-emerald-500/20 to-emerald-500/5 ring-1 ring-inset ring-emerald-500/30' : bg)} title={`อยู่ในสถานะนี้ตั้งแต่ ${fmtSince(room.since)}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold">{live ? <span className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300"><LiveDot />กำลังใช้งาน</span> : <span>{room.status === 'cleaning' ? CLEAN_SUB[room.sub || 'wait_clean'].label : ROOM_STATUS[room.status].label}</span>}{live && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">วันที่ {stayDay(room.since)}</span>}{lvl > 0 && compact && <span className="flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5" />นานเกินปกติ</span>}</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-xl font-bold leading-tight tabular-nums"><Clock className="h-4 w-4 shrink-0 opacity-70" />{fmtDur(ms)}</div>
      <div className={cn('text-[11px]', lvl ? 'opacity-90' : 'text-muted-foreground')}>{live ? 'เข้าพักตั้งแต่ ' : 'ตั้งแต่ '}{fmtSince(room.since)}</div>
    </div></>)
}

/** การ์ดเตียง 1 ใบ ใช้ร่วมกันทั้งหน้า Kanban และมอนิเตอร์อิสระ */
export function RoomCard({ room, typeName, bookings, canAct, onMove, compact, className, ...rest }: {
  room: Room; typeName: string; bookings: Booking[]; canAct: boolean; onMove: (id: string, to: RoomStatus) => void; compact?: boolean; className?: string
} & React.HTMLAttributes<HTMLDivElement>) {
  const { setStar } = useStaffData()
  const inUse = room.status === 'reserved' || room.status === 'occupied'
  const toggleStar = () => {
    if (room.starred) { setStar(room.id, false); return }
    const note = window.prompt(`ติดดาวเตียง ${room.id}\nหมายเหตุเคสที่ต้องดูแลเป็นพิเศษ (ไม่บังคับ ไม่เกิน 200 ตัวอักษร)`, '')
    if (note !== null) setStar(room.id, true, note)
  }
  const st = ROOM_STATUS[room.status], b = bookingOf(room, bookings), wl = warnLevel(room).lvl, live = room.status === 'occupied'
  const by = b ? bookedBy(b) : room.status === 'reserved' ? heldBy(room) : null
  return (
    <div {...rest} onDoubleClick={() => openBed(room.id)} className={cn('min-w-0 rounded-2xl border bg-card p-3.5 shadow-sm ring-1 transition-shadow hover:shadow-md', live && 'border-t-4 border-t-emerald-500 bg-gradient-to-b from-emerald-500/[0.08] to-card shadow-emerald-500/10', st.ring, wl > 0 && (wl === 2 ? 'ring-2 ring-rose-500' : 'ring-2 ring-amber-400'), className)}>
      <div className="flex items-start justify-between gap-2">
        {room.image_url && <img src={room.image_url} alt={`รูปห้อง ${room.id}`} loading="lazy" decoding="async" draggable={false} className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-border" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">{live ? <LiveDot /> : <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', st.dot, room.status === 'cleaning' && 'animate-pulse')} />}<b className="text-base">{room.id}</b></div>
          <div className="truncate text-xs text-muted-foreground">{wardName(room.id) || typeName}</div>
          {room.reserve && <div className="mt-1 inline-block rounded-md bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold text-violet-900 dark:bg-violet-500/20 dark:text-violet-200">{RESERVE[room.reserve]}{(room.reserve === 'gov' || room.reserve === 'emergency') && govReleased() ? ' · ปล่อยแล้ว' : room.reserve === 'emergency' && room.reserve_opened_at ? ' · เปิดแล้ว' : ''}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-1">{(room.starred || (canAct && inUse)) && <button type="button" disabled={!canAct} onClick={(e) => { e.stopPropagation(); toggleStar() }} onMouseDown={(e) => e.stopPropagation()} aria-pressed={!!room.starred} aria-label={room.starred ? `ถอดดาวเตียง ${room.id}` : `ติดดาวเตียง ${room.id} (เคสดูแลพิเศษ)`} title={room.starred ? (room.star_note ? `เคสดูแลพิเศษ: ${room.star_note} · กดเพื่อถอดดาว` : 'เคสดูแลพิเศษ · กดเพื่อถอดดาว') : 'ติดดาวเคสที่ต้องดูแลเป็นพิเศษ'} className={cn('rounded-md p-1 hover:bg-accent', room.starred ? 'text-amber-500' : 'text-muted-foreground hover:text-foreground')}><Star className={cn('h-4 w-4', room.starred && 'fill-current')} /></button>}<button type="button" onClick={(e) => { e.stopPropagation(); openBed(room.id) }} onMouseDown={(e) => e.stopPropagation()} aria-label={`ดู/แก้ไขรายละเอียดเตียง ${room.id}`} className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"><Eye className="h-4 w-4" /></button><GripVertical className="h-4 w-4 text-muted-foreground/60" aria-hidden /></div>
      </div>
      <Elapsed room={room} bg={st.bg} compact={compact} />
      {room.starred && !compact && <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" title={room.star_note || undefined}><Star className="h-3.5 w-3.5 shrink-0 fill-current" /><span className="truncate">{room.star_note || 'เคสดูแลพิเศษ'}</span></div>}
      {room.note && !compact && <div className="mt-2 truncate text-xs text-muted-foreground" title={room.note}>หมายเหตุ: {room.note}</div>}
      {canAct && room.status === 'cleaning' && !compact && <button type="button" onClick={(e) => { e.stopPropagation(); openRoomState(room.id, 'free') }} onMouseDown={(e) => e.stopPropagation()}
        className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-700"><Check className="h-4 w-4" /> ทำความสะอาดแล้ว · พร้อมใช้งาน</button>}
      {by && !compact && <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground" title={`จองโดย ${by}`}><UserCheck className="h-3.5 w-3.5 shrink-0" /><span className="truncate">จองโดย {by}</span></div>}
      {b && !compact && <div className={cn('mt-2 flex items-center gap-1.5 truncate text-xs', live ? 'font-semibold text-foreground' : 'text-muted-foreground')}><User className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{live && <span className="mr-1 font-normal text-muted-foreground">ผู้พัก:</span>}{b.patient}</span></div>}
      {live && b && !compact && (b.doctor || b.ward) && <div className="mt-0.5 truncate pl-5 text-[11px] text-muted-foreground">{[b.doctor && `แพทย์ ${b.doctor}`, b.ward && `จาก ${b.ward}`].filter(Boolean).join(' · ')}</div>}
      {canAct && (
        <select aria-label={`ย้ายเตียง ${room.id} ไปสถานะ`} value="" onChange={(e) => e.target.value && onMove(room.id, e.target.value as RoomStatus)}
          className="mt-2 h-8 w-full rounded-lg border bg-background px-2 text-xs">
          <option value="">ย้ายไป…</option>
          {MOVES[room.status].map((s) => <option key={s} value={s}>{room.status === 'cleaning' && s === 'free' ? 'ทำความสะอาดแล้ว · พร้อมใช้งาน' : ROOM_STATUS[s].label}</option>)}
        </select>)}
    </div>)
}
