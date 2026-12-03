import * as React from 'react'
import { ChevronLeft, ChevronRight, TriangleAlert, CalendarCheck2 } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData } from '@/hooks/useStaffData'
import { toast } from '@/components/ui/toast'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DateField } from '@/components/ui/date-field'
import { Demo, PageHead, ERR } from '@/components/admin/common'
import { StaffBookButton, openBooking, openBed } from '@/components/admin/BookingDialogs'
import { ROOM_STATUS, LOS_DEFAULT, BOOKING_STATUS } from '@/lib/constants'
import { bookingOf } from '@/lib/rooms'
import { fmtDate, iso } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Booking, BookingStatus, Room } from '@/lib/types'

/* ปฏิทินห้อง: แถว = ห้อง, คอลัมน์ = วัน — เห็นช่วงเวลาที่ห้องถูกจอง/มีผู้พัก และแจ้งเตือนเมื่อจองซ้อนกันหรือเกินจำนวนห้อง */
const DAY = 864e5
const dnum = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY }
const fromNum = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const WD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
const BAR: Record<BookingStatus, string> = {
  pending: 'bg-amber-100 border-amber-500 text-amber-950 dark:bg-amber-500/25 dark:text-amber-100', approved: 'bg-sky-100 border-sky-500 text-sky-950 dark:bg-sky-500/25 dark:text-sky-100',
  assigned: 'bg-violet-100 border-violet-500 text-violet-950 dark:bg-violet-500/25 dark:text-violet-100', admitted: 'bg-emerald-100 border-emerald-600 text-emerald-950 dark:bg-emerald-500/25 dark:text-emerald-100',
  cancelled: '',
}
const ACTIVE: BookingStatus[] = ['pending', 'approved', 'assigned', 'admitted']
const LABEL_W = 210, CELL_MIN = 64

interface Span { b: Booking; s: number; e: number; est: boolean; lane: number; clash: boolean }
interface Drag { code: string; offset: number; len: number; room: string | null; type: string; status: BookingStatus; s: number }
const MOVABLE: BookingStatus[] = ['pending', 'approved', 'assigned']

function intervals(bookings: Booking[], rooms: Room[], todayN: number): Map<string, { s: number; e: number; est: boolean }> {
  const m = new Map<string, { s: number; e: number; est: boolean }>()
  for (const b of bookings) {
    if (!ACTIVE.includes(b.status)) continue
    const s = dnum(b.admitted_at ? iso(new Date(b.admitted_at)) : b.expected_date), los = b.los_days || LOS_DEFAULT
    let e = s + los
    if (b.status === 'admitted' && !b.los_days) {
      const r = rooms.find((x) => x.id === b.room_id)
      if (r && bookingOf(r, bookings)?.code === b.code && r.status === 'occupied') e = Math.max(e, todayN + 1)
    }
    m.set(b.code, { s, e, est: !b.los_days })
  }
  return m
}
function lanes(list: { b: Booking; s: number; e: number; est: boolean }[]): Span[] {
  const sorted = [...list].sort((a, b) => a.s - b.s || a.e - b.e); const ends: number[] = []
  const out: Span[] = sorted.map((x) => { let l = ends.findIndex((en) => en <= x.s); if (l < 0) { l = ends.length; ends.push(x.e) } else ends[l] = x.e; return { ...x, lane: l, clash: false } })
  out.forEach((a) => { a.clash = out.some((o) => o !== a && o.s < a.e && a.s < o.e) })
  return out
}

export default function CalendarPage() {
  const { rooms, bookings, loading, moveBooking } = useStaffData(); const { map, list } = useRoomTypes(); const { canAct } = useAuth()
  const [drag, setDrag] = React.useState<Drag | null>(null); const [hover, setOver] = React.useState<{ key: string; day: number } | null>(null)
  const todayN = dnum(iso(new Date()))
  const [start, setStart] = React.useState(todayN - 1); const [span, setSpan] = React.useState(14); const [type, setType] = React.useState('all'); const [shut, setShut] = React.useState<Set<string>>(new Set())
  const iv = React.useMemo(() => intervals(bookings, rooms, todayN), [bookings, rooms, todayN])
  const days = Array.from({ length: span }, (_, i) => start + i)
  const end = start + span
  const types = [...list.map((t) => t.code), 'doctor'].filter((t) => type === 'all' || t === type)

  const groups = React.useMemo(() => types.map((t) => {
    const rs = rooms.filter((r) => r.type === t)
    const mine = bookings.filter((b) => b.room_type === t && iv.has(b.code))
    const perRoom = rs.map((r) => ({ room: r, spans: lanes(mine.filter((b) => b.room_id === r.id).map((b) => ({ b, ...iv.get(b.code)! }))) }))
    const unassigned = lanes(mine.filter((b) => !b.room_id).map((b) => ({ b, ...iv.get(b.code)! })))
    const load = days.map((d) => mine.filter((b) => { const x = iv.get(b.code)!; return x.s <= d && d < x.e }).length)
    return { t, rs, perRoom, unassigned, load }
  }).filter((g) => g.rs.length || g.unassigned.length), [types.join(), rooms, bookings, iv, start, span])

  const clashes = groups.reduce((n, g) => n + g.perRoom.reduce((m, r) => m + r.spans.filter((s) => s.clash && s.e > start && s.s < end).length, 0), 0)
  const over = groups.reduce((n, g) => n + (g.t === 'doctor' ? 0 : g.load.filter((l) => l > g.rs.length).length), 0)

  if (loading) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  const movable = (b: Booking) => canAct && MOVABLE.includes(b.status)
  const dayAt = (e: React.DragEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return start + Math.max(0, Math.min(span - 1, Math.floor((e.clientX - r.left) / (r.width / span)))) }
  const endDrag = () => { setDrag(null); setOver(null) }
  /** วางแถบลงแถวห้อง (roomId = null คือแถว “ยังไม่จัดห้อง” → ย้ายวันอย่างเดียว) */
  function drop(roomId: string | null, type: string, day: number) {
    const d = drag; endDrag(); if (!d) return
    const date = fromNum(day - d.offset)
    if (date < iso(new Date())) return void toast(ERR['bad date'] + ' (เลือกวันย้อนหลังไม่ได้)', 'warn')
    let room: string | null = null
    if (roomId && roomId !== d.room) {
      if (type !== d.type) return void toast(ERR['room type mismatch'], 'warn')
      if (d.status === 'pending') toast(ERR['assign first'], 'warn'); else room = roomId
    }
    if (!room && date === fromNum(d.s)) return
    moveBooking(d.code, date, room)
  }
  const zone = (key: string, roomId: string | null, type: string) => !canAct ? {} : {
    onDragOver: (e: React.DragEvent<HTMLElement>) => { if (!drag) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; const day = dayAt(e); setOver((o) => (o && o.key === key && o.day === day ? o : { key, day })) },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o && o.key === key ? null : o)) },
    onDrop: (e: React.DragEvent<HTMLElement>) => { e.preventDefault(); drop(roomId, type, dayAt(e)) },
  }
  const ghost = (key: string, h: number) => {
    if (!drag || !hover || hover.key !== key) return null
    const s0 = hover.day - drag.offset, l = Math.max(s0, start), r = Math.min(s0 + drag.len, end); if (r <= l) return null
    return <div className="pointer-events-none absolute z-0 rounded-md bg-primary/15 ring-2 ring-primary" style={{ left: `${((l - start) / span) * 100}%`, width: `${((r - l) / span) * 100}%`, top: 2, height: h - 4 }} />
  }
  const bar = (sp: Span, key: string) => {
    const l = Math.max(sp.s, start), r = Math.min(sp.e, end); if (r <= l) return null
    const can = movable(sp.b), label = `${sp.b.patient}${sp.b.hn ? ` · HN ${sp.b.hn}` : ''}`
    return (
      <div key={key} role="button" tabIndex={0} onClick={() => openBooking(sp.b.code)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openBooking(sp.b.code) } }}
        draggable={can}
        onDragStart={(e) => {
          const rect = e.currentTarget.getBoundingClientRect(), cell = rect.width / Math.max(1, r - l)
          const grab = Math.max(0, Math.min(r - l - 1, Math.floor((e.clientX - rect.left) / cell)))
          e.dataTransfer.setData('text/plain', sp.b.code); e.dataTransfer.effectAllowed = 'move'
          setDrag({ code: sp.b.code, offset: l - sp.s + grab, len: sp.e - sp.s, room: sp.b.room_id, type: sp.b.room_type, status: sp.b.status, s: sp.s })
        }}
        onDragEnd={endDrag}
        title={`${label} · ${BOOKING_STATUS[sp.b.status][0]} · ${fmtDate(fromNum(sp.s))}${sp.est ? ' (ประมาณการ)' : ''}${can ? ' · ลากเพื่อย้ายวัน/ห้อง' : ''}`}
        style={{ left: `${((l - start) / span) * 100}%`, width: `calc(${((r - l) / span) * 100}% - 3px)`, top: 4 + sp.lane * 34 }}
        className={cn('absolute z-[1] flex h-[30px] items-center overflow-hidden whitespace-nowrap border-l-4 px-2 text-left text-[13px] font-medium shadow-sm transition hover:z-[2] hover:brightness-95', can && 'cursor-grab active:cursor-grabbing', BAR[sp.b.status], sp.s < start ? 'rounded-l-none' : 'rounded-l-md', sp.e > end ? 'rounded-r-none' : 'rounded-r-md', sp.est && 'border-r-2 border-dashed border-r-current/50', sp.clash && 'ring-2 ring-rose-500', drag?.code === sp.b.code && 'opacity-40')}>
        {sp.clash && <TriangleAlert className="mr-1 h-3.5 w-3.5 shrink-0 text-rose-600" />}<span className="truncate">{sp.b.patient}</span>{sp.b.hn && <span className="ml-1.5 shrink-0 text-[11px] font-normal opacity-75">HN {sp.b.hn}</span>}
      </div>)
  }
  const rowH = (n: number) => 8 + Math.max(1, n) * 34
  const Grid = ({ h }: { h: number }) => (
    <div className="pointer-events-none absolute inset-0 flex" style={{ height: h }}>{days.map((d) => { const wd = new Date(d * DAY).getUTCDay(); return <div key={d} className={cn('flex-1 border-l', d === todayN && 'bg-primary/10', (wd === 0 || wd === 6) && d !== todayN && 'bg-muted/60')} /> })}</div>)

  return (<>
    <Demo show={bookings.some((b) => b.is_demo)} />
    <PageHead title="ปฏิทินห้อง" sub={canAct ? "ดูการจองและผู้พักเป็นช่วงเวลา วางแผนห้องพิเศษล่วงหน้า · ลากแถบไปวางบนวันหรือห้องอื่นเพื่อย้าย (ห้องต้องเป็นประเภทเดียวกันและว่าง) · คลิกแถบเพื่ออัปเดตสถานะ/แก้ไขรายละเอียด · แถบเส้นประท้ายคือวันออกที่ประมาณการ" : "ดูการจองและผู้พักเป็นช่วงเวลา · คลิกแถบเพื่อดูรายละเอียด · แถบเส้นประท้ายคือวันออกที่ประมาณการ (บทบาทนี้ดูได้อย่างเดียว)"} right={<StaffBookButton />} />
    <Card className="mb-3 flex flex-wrap items-center gap-2 p-3">
      <Button variant="outline" size="icon" aria-label="ย้อนกลับ" onClick={() => setStart(start - span)}><ChevronLeft className="h-4 w-4" /></Button>
      <Button variant="outline" onClick={() => setStart(todayN - 1)}><CalendarCheck2 className="h-4 w-4" /> วันนี้</Button>
      <Button variant="outline" size="icon" aria-label="ถัดไป" onClick={() => setStart(start + span)}><ChevronRight className="h-4 w-4" /></Button>
      <div className="w-40"><DateField key={start} name="jump" className="afld" defaultISO={fromNum(start)} onChange={(v) => v && setStart(dnum(v))} /></div>
      <select className="afld !w-auto" value={span} onChange={(e) => setSpan(+e.target.value)} aria-label="ช่วงวันที่แสดง"><option value={7}>7 วัน</option><option value={14}>14 วัน</option><option value={30}>30 วัน</option></select>
      <select className="afld !w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="ประเภทห้อง"><option value="all">ทุกประเภท</option>{list.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
      <div className="ml-auto flex flex-wrap items-center gap-3 text-xs">{(ACTIVE).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><i className={cn('h-3 w-5 rounded-sm border-l-4', BAR[s])} />{BOOKING_STATUS[s][0]}</span>)}</div>
    </Card>
    {(clashes > 0 || over > 0) && (
      <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200" role="alert"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div>{clashes > 0 && <div>พบการจองซ้อนกันในห้องเดียวกัน {clashes} รายการ (กรอบสีแดง) ตรวจสอบและย้ายรายการใดรายการหนึ่ง</div>}{over > 0 && <div>มี {over} วัน/ประเภทที่จำนวนการจองมากกว่าจำนวนห้อง (ตัวเลขสีแดงที่แถวหัวกลุ่ม)</div>}</div></div>)}
    <Card className="overflow-hidden"><div className="overflow-x-auto">
      <div style={{ minWidth: LABEL_W + span * CELL_MIN }}>
        <div className="sticky top-0 z-[5] flex border-b bg-card">
          <div className="sticky left-0 z-[6] shrink-0 border-r bg-card px-3 py-2 text-sm font-semibold" style={{ width: LABEL_W }}>ห้อง</div>
          <div className="flex flex-1">{days.map((d) => { const dt = new Date(d * DAY), wd = dt.getUTCDay(); return (
            <div key={d} className={cn('flex-1 border-l px-1 py-1.5 text-center leading-tight', d === todayN && 'bg-primary text-primary-foreground', (wd === 0 || wd === 6) && d !== todayN && 'bg-muted/60')}>
              <div className="text-xs">{WD[wd]}</div><div className="text-sm font-bold tabular-nums">{dt.getUTCDate()}</div><div className="text-[10px] opacity-75">{String(dt.getUTCMonth() + 1).padStart(2, '0')}/{String((dt.getUTCFullYear() + 543) % 100).padStart(2, '0')}</div></div>) })}</div>
        </div>
        {!groups.length && <div className="p-10 text-center text-sm text-muted-foreground">ยังไม่มีห้องหรือการจอง</div>}
        {groups.map((g) => { const closed = shut.has(g.t), cap = g.rs.length; return (
          <div key={g.t}>
            <div className="flex border-b bg-accent/50">
              <button className="sticky left-0 z-[3] flex shrink-0 items-center gap-2 border-r bg-accent px-3 py-2 text-left text-sm font-semibold" style={{ width: LABEL_W }} aria-expanded={!closed}
                onClick={() => setShut((s) => { const n = new Set(s); n.has(g.t) ? n.delete(g.t) : n.add(g.t); return n })}>
                <ChevronRight className={cn('h-4 w-4 transition', !closed && 'rotate-90')} />{g.t === 'doctor' ? 'ให้แพทย์พิจารณา' : map[g.t]?.name || g.t}{cap > 0 && <span className="text-xs font-normal text-muted-foreground">({cap} ห้อง)</span>}</button>
              <div className="flex flex-1">{g.load.map((l, i) => { const free = cap - l; return (
                <div key={i} className="flex flex-1 items-center justify-center border-l px-0.5 py-1.5">
                  {g.t === 'doctor' ? <span className="text-xs text-muted-foreground">{l || ''}</span> :
                    <span className={cn('rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', free < 0 ? 'bg-rose-600 text-white' : free === 0 ? 'bg-amber-200 text-amber-900' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200')}>{free < 0 ? `เกิน ${-free}` : free === 0 ? 'เต็ม' : `ว่าง ${free}`}</span>}
                </div>) })}</div>
            </div>
            {!closed && (<>
              {g.perRoom.map(({ room, spans }) => { const n = Math.max(1, ...spans.map((x) => x.lane + 1)), h = rowH(n); return (
                <div key={room.id} className="flex border-b">
                  <button onClick={() => openBed(room.id)} className="sticky left-0 z-[3] flex shrink-0 items-center gap-2 border-r bg-card px-3 text-left text-sm hover:bg-accent" style={{ width: LABEL_W, height: h }}>
                    <span className={cn('h-2.5 w-2.5 rounded-full', ROOM_STATUS[room.status].dot)} /><b>{room.id}</b><span className="ml-auto text-xs text-muted-foreground">{ROOM_STATUS[room.status].label}</span></button>
                  <div className={cn('relative flex-1', drag && hover?.key === room.id && 'bg-primary/5')} style={{ height: h }} {...zone(room.id, room.id, room.type)}><Grid h={h} />{ghost(room.id, h)}{spans.map((sp) => bar(sp, sp.b.code))}</div>
                </div>) })}
              {g.unassigned.length > 0 && (() => { const n = Math.max(...g.unassigned.map((x) => x.lane + 1)), h = rowH(n); return (
                <div className="flex border-b bg-amber-50/50 dark:bg-amber-500/5"><div className="sticky left-0 z-[3] flex shrink-0 items-center border-r bg-amber-50 px-3 text-sm italic text-muted-foreground dark:bg-card" style={{ width: LABEL_W, height: h }}>ยังไม่จัดห้อง ({g.unassigned.length})</div>
                  <div className={cn('relative flex-1', drag && hover?.key === g.t + ':un' && 'bg-primary/5')} style={{ height: h }} {...zone(g.t + ':un', null, g.t)}><Grid h={h} />{ghost(g.t + ':un', h)}{g.unassigned.map((sp) => bar(sp, sp.b.code))}</div></div>) })()}
            </>)}
          </div>) })}
      </div>
    </div></Card>
    <p className="mt-3 text-xs text-muted-foreground">วันเริ่ม = วันที่จะเข้ารักษา (หรือวันรับเข้าพักจริง) · ความยาวแถบ = จำนวนคืนที่ระบุ ถ้าไม่ระบุแสดง {LOS_DEFAULT} คืน · ตัวเลข “ว่าง/เต็ม/เกิน” คำนวณจากจำนวนห้องของประเภทนั้นเทียบกับจำนวนการจองที่ทับวันนั้น</p>
  </>)
}
