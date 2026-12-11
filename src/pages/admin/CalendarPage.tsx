import * as React from 'react'
import { ChevronLeft, ChevronRight, TriangleAlert, CalendarCheck2, Plus, Link2 } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData, normQ } from '@/hooks/useStaffData'
import { useConfirm } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { withHn } from '@/lib/hn'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DateField } from '@/components/ui/date-field'
import { Demo, PageHead, errMsg } from '@/components/admin/common'
import { StaffBookButton, openBooking, openBed, openStaffBook } from '@/components/admin/BookingDialogs'
import { openChain } from '@/components/admin/ChainDialog'
import { useMedia } from '@/hooks/useMedia'
import { DAY, dnum, fromNum, roomClash, stayOf } from '@/lib/stay'
import { ROOM_STATUS, LOS_DEFAULT, BOOKING_STATUS } from '@/lib/constants'
import { fmtDate, iso } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Booking, BookingStatus, Room } from '@/lib/types'

/* ปฏิทินห้อง: แถว = ห้อง, คอลัมน์ = วัน — เห็นช่วงเวลาที่ห้องถูกจอง/มีผู้พัก, ลากกล่องไปวางที่วัน/ห้องใหม่เพื่อย้าย, คลิกกล่องเพื่ออัปเดตสถานะ */
const WD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
const BAR: Record<BookingStatus, string> = {
  pending: 'bg-amber-100 border-amber-500 text-amber-950 dark:bg-amber-500/25 dark:text-amber-100', approved: 'bg-sky-100 border-sky-500 text-sky-950 dark:bg-sky-500/25 dark:text-sky-100',
  assigned: 'bg-violet-100 border-violet-500 text-violet-950 dark:bg-violet-500/25 dark:text-violet-100', admitted: 'bg-emerald-100 border-emerald-600 text-emerald-950 dark:bg-emerald-500/25 dark:text-emerald-100',
  cancelled: '',
  discharged: 'bg-slate-100 border-slate-400 text-slate-700 dark:bg-slate-500/20 dark:text-slate-200',
}
const ACTIVE: BookingStatus[] = ['pending', 'approved', 'assigned', 'admitted']
const LANE = 36

interface Span { b: Booking; s: number; e: number; est: boolean; lane: number; clash: boolean }

function intervals(bookings: Booking[], todayN: number): Map<string, { s: number; e: number; est: boolean }> {
  const m = new Map<string, { s: number; e: number; est: boolean }>()
  for (const b of bookings) if (ACTIVE.includes(b.status)) m.set(b.code, stayOf(b, todayN))
  return m
}
function lanes(list: { b: Booking; s: number; e: number; est: boolean }[], flagClash = true): Span[] {
  const sorted = [...list].sort((a, b) => a.s - b.s || a.e - b.e); const ends: number[] = []
  const out: Span[] = sorted.map((x) => { let l = ends.findIndex((en) => en <= x.s); if (l < 0) { l = ends.length; ends.push(x.e) } else ends[l] = x.e; return { ...x, lane: l, clash: false } })
  if (flagClash) out.forEach((a) => { a.clash = out.some((o) => o !== a && o.s < a.e && a.s < o.e) })
  return out
}

export default function CalendarPage() {
  const { rooms, bookings, loading, reload, search, matchIds } = useStaffData(); const { map, list } = useRoomTypes(); const { canAct } = useAuth(); const { confirm, node } = useConfirm()
  const [drag, setDrag] = React.useState<{ code: string; off: number } | null>(null); const [dropKey, setDropKey] = React.useState(''); const [hoverDay, setHoverDay] = React.useState(0)
  const todayN = dnum(iso(new Date()))
  const narrow = useMedia('(max-width: 767px)'); const LABEL_W = narrow ? 92 : 210, CELL_MIN = narrow ? 54 : 64
  const [start, setStart] = React.useState(todayN - 1); const [span, setSpan] = React.useState(() => (typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches ? 7 : 14)); const [type, setType] = React.useState('all'); const [shut, setShut] = React.useState<Set<string>>(new Set())
  const iv = React.useMemo(() => intervals(bookings, todayN), [bookings, todayN])
  const days = Array.from({ length: span }, (_, i) => start + i)
  const end = start + span
  const types = [...list.map((t) => t.code), 'doctor'].filter((t) => type === 'all' || t === type)

  const groups = React.useMemo(() => types.map((t) => {
    const q = normQ(search)
    const rs = rooms.filter((r) => r.type === t && (!matchIds || matchIds.has(r.id)))
    /* ค้นหาผู้ป่วย: แสดงเฉพาะเตียงที่ตรง + รายการที่ยังไม่ได้จัดห้องซึ่งตรงกับคำค้น */
    const mine = bookings.filter((b) => b.room_type === t && iv.has(b.code) && (!q || (b.room_id ? !!matchIds?.has(b.room_id) : [b.patient, b.hn, b.code].some((v) => normQ(v).includes(q)))))
    const perRoom = rs.map((r) => ({ room: r, spans: lanes(mine.filter((b) => b.room_id === r.id).map((b) => ({ b, ...iv.get(b.code)! }))) }))
    const unassigned = lanes(mine.filter((b) => !b.room_id).map((b) => ({ b, ...iv.get(b.code)! })), false)
    const load = days.map((d) => mine.filter((b) => { const x = iv.get(b.code)!; return x.s <= d && d < x.e }).length)
    return { t, rs, perRoom, unassigned, load }
  }).filter((g) => g.rs.length || g.unassigned.length), [types.join(), rooms, bookings, iv, start, span, search, matchIds])

  const MOVABLE: BookingStatus[] = ['pending', 'approved', 'assigned']
  const dayAt = (e: React.DragEvent, el: HTMLElement) => { const r = el.getBoundingClientRect(); return start + Math.max(0, Math.min(span - 1, Math.floor(((e.clientX - r.left) / r.width) * span))) }
  async function drop(e: React.DragEvent<HTMLDivElement>, roomId: string | null, rtype: string) {
    e.preventDefault(); const d = drag; setDrag(null); setDropKey('')
    const b = d && bookings.find((x) => x.code === d.code); if (!d || !b) return
    const cur = iv.get(b.code) ?? stayOf(b, todayN), len = cur.e - cur.s
    const startN = dayAt(e, e.currentTarget) - d.off, newDate = fromNum(startN)
    if (newDate < iso(new Date())) return toast('ย้ายไปวันที่ผ่านมาแล้วไม่ได้', 'warn')
    if (roomId === null) {
      if (rtype !== b.room_type) return toast('วางที่แถวห้อง เพื่อย้ายข้ามประเภท', 'warn')
      if (b.room_id) return toast('รายการที่จัดห้องแล้ว ให้วางที่แถวห้อง', 'warn')
      if (newDate === b.expected_date) return
    } else {
      const r = rooms.find((x) => x.id === roomId); if (!r) return
      if (b.room_type !== 'doctor' && r.type !== b.room_type) return toast('ย้ายข้ามประเภทห้องไม่ได้ (วางในกลุ่มห้องประเภทเดียวกัน)', 'warn')
      if (b.status === 'pending') return toast('รายการรอตรวจสอบ ต้องอนุมัติก่อนจึงจัดห้องได้', 'warn')
      const clash = roomClash(roomId, startN, startN + len, bookings, todayN, b.code)
      if (clash) return toast(`ห้อง ${roomId} มี ${withHn(clash.patient, clash.hn)} อยู่ช่วงวันที่ทับกัน`, 'warn')
      if (roomId === b.room_id && newDate === b.expected_date) return
      const verb = roomId === b.room_id ? 'เลื่อนวันของ' : b.status === 'assigned' ? `ย้ายไปห้อง ${roomId} ให้` : `จัดเข้าห้อง ${roomId} ให้`
      if (!(await confirm(`${verb} ${withHn(b.patient, b.hn)} เข้าพักวันที่ ${fmtDate(newDate)} (${len} คืน)?`, roomId === b.room_id ? 'เลื่อนวัน' : 'จัดห้อง'))) return
    }
    const room = roomId && roomId !== b.room_id ? roomId : null
    const { data, error } = await sb.rpc('staff_reschedule_booking', { p_code: b.code, p_date: newDate, p_room: room })
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว ย้ายไม่ได้' : room ? `จัดเข้าห้อง ${room} วันที่ ${fmtDate(newDate)} แล้ว` : `เปลี่ยนวันเป็น ${fmtDate(newDate)} แล้ว`, data === 'stale' ? 'warn' : 'success'); reload()
  }
  const zone = (key: string, roomId: string | null, rtype: string) => ({
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => { if (drag) { e.preventDefault(); setDropKey(key); const dd = dayAt(e, e.currentTarget); setHoverDay((o) => (o === dd ? o : dd)) } }, onDragLeave: (e: React.DragEvent<HTMLDivElement>) => { if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return; setDropKey((o) => (o === key ? '' : o)) },
    onDrop: (e: React.DragEvent<HTMLDivElement>) => { void drop(e, roomId, rtype) },
  })
  const clashes = groups.reduce((n, g) => n + g.perRoom.reduce((m, r) => m + r.spans.filter((s) => s.clash && s.e > start && s.s < end).length, 0), 0)
  const over = groups.reduce((n, g) => n + (g.t === 'doctor' ? 0 : g.load.filter((l) => l > g.rs.length).length), 0)

  /* หัวตารางล็อกอยู่บนสุดของกรอบตาราง; แถวหัวกลุ่มห้อง (ว่าง/เต็ม) ล็อกต่อใต้หัวตาราง จึงต้องวัดความสูงหัวตารางจริง */
  const hdrRef = React.useRef<HTMLDivElement>(null); const [hh, setHh] = React.useState(64)
  React.useEffect(() => {
    const el = hdrRef.current; if (!el) return undefined
    const m = () => setHh(Math.round(el.getBoundingClientRect().height))
    m(); const ro = new ResizeObserver(m); ro.observe(el); return () => ro.disconnect()
  }, [loading, groups.length])
  if (loading) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  const bar = (sp: Span, key: string) => {
    const l = Math.max(sp.s, start), r = Math.min(sp.e, end); if (r <= l) return null
    const movable = canAct && MOVABLE.includes(sp.b.status), canChain = canAct && ['approved', 'assigned', 'admitted'].includes(sp.b.status) && sp.e <= end
    const top = 7 + sp.lane * LANE
    return (
      <React.Fragment key={key}>
        <button type="button" onClick={() => openBooking(sp.b.code)} draggable={movable}
          onDragStart={(e) => { const rc = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect(); const day = start + Math.floor(((e.clientX - rc.left) / rc.width) * span); e.dataTransfer.setData('text/plain', sp.b.code); e.dataTransfer.effectAllowed = 'move'; setDrag({ code: sp.b.code, off: Math.max(0, day - sp.s) }) }} onDragEnd={() => { setDrag(null); setDropKey('') }}
          title={`${withHn(sp.b.patient, sp.b.hn)} · ${BOOKING_STATUS[sp.b.status][0]} · ${fmtDate(fromNum(sp.s))} – ${fmtDate(fromNum(sp.e - 1))}${sp.est ? ' (ประมาณการ)' : ''}${sp.b.chain_prev ? ` · พักต่อจาก ${sp.b.chain_prev}` : ''}`}
          style={{ left: `${((l - start) / span) * 100}%`, width: `calc(${((r - l) / span) * 100}% - 3px)`, top }}
          className={cn('absolute z-[1] flex h-[30px] items-center overflow-hidden whitespace-nowrap border-l-4 px-2 text-left text-[13px] font-medium shadow-sm transition hover:z-[2] hover:brightness-95', BAR[sp.b.status], sp.s < start ? 'rounded-l-none' : 'rounded-l-md', sp.e > end ? 'rounded-r-none' : 'rounded-r-md', sp.est && 'border-r-2 border-dashed border-r-current/50', sp.clash && 'ring-2 ring-rose-500', movable && 'cursor-grab active:cursor-grabbing', drag?.code === sp.b.code && 'opacity-40', canChain && 'pr-8')}>
          {sp.clash && <TriangleAlert className="mr-1 h-3.5 w-3.5 shrink-0 text-rose-600" />}{sp.b.chain_prev && <Link2 className="mr-1 h-3.5 w-3.5 shrink-0 opacity-70" aria-label="พักต่อจากรายการก่อนหน้า" />}<span className="truncate">{withHn(sp.b.patient, sp.b.hn)}</span>
        </button>
        {canChain && (
          <button type="button" aria-label={`พักต่อ ${sp.b.patient}`} title="พักต่อ: พ่วงห้องใหม่ (โบกี้) หรือต่อวัน" onClick={() => openChain(sp.b.code)}
            style={{ left: `calc(${((r - start) / span) * 100}% - 31px)`, top: top + 3 }}
            className="absolute z-[3] grid h-6 w-6 place-items-center rounded-full border border-primary/40 bg-card text-primary shadow-sm transition before:absolute before:-inset-2.5 before:content-[''] hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-primary"><Plus className="h-3.5 w-3.5" /></button>)}
      </React.Fragment>)
  }
  const ghost = (key: string) => {
    if (!drag || dropKey !== key) return null
    const x = iv.get(drag.code); if (!x) return null
    const ns = hoverDay - drag.off, l = Math.max(ns, start), r = Math.min(ns + (x.e - x.s), end); if (r <= l) return null
    return <div aria-hidden className="pointer-events-none absolute z-[4] h-[30px] rounded-md border-2 border-dashed border-primary bg-primary/20" style={{ left: `${((l - start) / span) * 100}%`, width: `calc(${((r - l) / span) * 100}% - 3px)`, top: 7 }} />
  }
  /** ช่องวันที่คลิก/แตะเพื่อจองที่วันและห้องนั้น (เห็นเครื่องหมาย + เมื่อชี้หรือโฟกัส; บนจอสัมผัสแสดงจาง ๆ ตลอด) */
  const Cells = ({ h, roomId, type: ty }: { h: number; roomId?: string; type: string }) => !canAct ? null : (
    <div className="absolute inset-0 flex" style={{ height: h }}>{days.map((d) => (
      <button key={d} type="button" disabled={d < todayN} aria-label={`จอง${roomId ? ` ห้อง ${roomId}` : ''} วันที่ ${fmtDate(fromNum(d))}`}
        onClick={() => openStaffBook({ date: fromNum(d), type: ty, room: roomId })} className="group flex flex-1 items-end justify-center pb-0.5 outline-none disabled:pointer-events-none">
        <Plus className="h-3.5 w-3.5 text-primary opacity-0 transition group-hover:opacity-70 group-focus-visible:opacity-100 group-disabled:hidden [@media(hover:none)]:opacity-20" aria-hidden />
      </button>))}</div>)
  const rowH = (n: number) => 8 + Math.max(1, n) * LANE
  const Grid = ({ h }: { h: number }) => (
    <div className="pointer-events-none absolute inset-0 flex" style={{ height: h }}>{days.map((d) => { const wd = new Date(d * DAY).getUTCDay(); return <div key={d} className={cn('flex-1 border-l', d === todayN && 'bg-primary/10', (wd === 0 || wd === 6) && d !== todayN && 'bg-muted/60')} /> })}</div>)

  return (<>
    {node}<Demo show={bookings.some((b) => b.is_demo)} />
    <PageHead title="ปฏิทินห้อง" sub={<>แถวคือห้อง คอลัมน์คือวัน · แตะแถบเพื่อดู แก้ไข อัปเดตสถานะ หรือย้ายวัน/ห้อง · แตะ + ในช่องวันเพื่อจอง · + ท้ายแถบคือพักต่อ<span className="max-md:hidden"> (ต่อวัน หรือพ่วงห้องใหม่แบบโบกี้) · ลากแถบไปวางที่วันหรือห้องอื่นเพื่อจัดห้องตามวันนั้น</span></>} right={<StaffBookButton className="max-md:hidden" />} />
    <Card className="mb-3 flex flex-wrap items-center gap-2 p-3">
      <Button variant="outline" size="icon" aria-label="ย้อนกลับ" onClick={() => setStart(start - span)}><ChevronLeft className="h-4 w-4" /></Button>
      <Button variant="outline" onClick={() => setStart(todayN - 1)}><CalendarCheck2 className="h-4 w-4" /> วันนี้</Button>
      <Button variant="outline" size="icon" aria-label="ถัดไป" onClick={() => setStart(start + span)}><ChevronRight className="h-4 w-4" /></Button>
      <div className="w-36 sm:w-40"><DateField key={start} name="jump" className="afld" defaultISO={fromNum(start)} onChange={(v) => v && setStart(dnum(v))} /></div>
      <select className="afld !w-auto" value={span} onChange={(e) => setSpan(+e.target.value)} aria-label="ช่วงวันที่แสดง"><option value={7}>7 วัน</option><option value={14}>14 วัน</option><option value={30}>30 วัน</option></select>
      <select className="afld !w-auto" value={type} onChange={(e) => setType(e.target.value)} aria-label="ประเภทห้อง"><option value="all">ทุกประเภท</option>{list.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
      <div className="ml-auto flex items-center gap-3 whitespace-nowrap text-xs max-md:w-full max-md:overflow-x-auto max-md:pb-1">{(ACTIVE).map((s) => <span key={s} className="inline-flex items-center gap-1.5"><i className={cn('h-3 w-5 rounded-sm border-l-4', BAR[s])} />{BOOKING_STATUS[s][0]}</span>)}</div>
    </Card>
    {(clashes > 0 || over > 0) && (
      <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200" role="alert"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div>{clashes > 0 && <div>พบการจองซ้อนกันในห้องเดียวกัน {clashes} รายการ (กรอบสีแดง) ตรวจสอบและย้ายรายการใดรายการหนึ่ง</div>}{over > 0 && <div>มี {over} วัน/ประเภทที่จำนวนการจองมากกว่าจำนวนห้อง (ตัวเลขสีแดงที่แถวหัวกลุ่ม)</div>}</div></div>)}
    <Card className="overflow-hidden"><div className="max-h-[calc(100vh-5.5rem)] overflow-auto overscroll-x-contain supports-[height:100dvh]:max-h-[calc(100dvh-5.5rem)]">
      <div style={{ minWidth: LABEL_W + span * CELL_MIN }}>
        <div ref={hdrRef} className="sticky top-0 z-[5] flex border-b bg-card shadow-[0_6px_8px_-7px_rgba(15,23,42,.35)]">
          <div className="sticky left-0 z-[6] shrink-0 border-r bg-card px-3 py-2 text-sm font-semibold" style={{ width: LABEL_W }}>ห้อง</div>
          <div className="flex flex-1">{days.map((d) => { const dt = new Date(d * DAY), wd = dt.getUTCDay(); return (
            <div key={d} className={cn('flex-1 border-l px-1 py-1.5 text-center leading-tight', d === todayN && 'bg-primary text-primary-foreground', (wd === 0 || wd === 6) && d !== todayN && 'bg-muted/60')}>
              <div className="text-xs">{WD[wd]}</div><div className="text-sm font-bold tabular-nums">{dt.getUTCDate()}</div><div className="text-[10px] opacity-75">{String(dt.getUTCMonth() + 1).padStart(2, '0')}/{String((dt.getUTCFullYear() + 543) % 100).padStart(2, '0')}</div></div>) })}</div>
        </div>
        {!groups.length && <div className="p-10 text-center text-sm text-muted-foreground">ยังไม่มีห้องหรือการจอง</div>}
        {groups.map((g) => { const closed = shut.has(g.t), cap = g.rs.length; return (
          <div key={g.t}>
            <div className="sticky z-[4] flex border-b bg-card bg-[linear-gradient(hsl(var(--accent)/.5),hsl(var(--accent)/.5))]" style={{ top: hh }}>
              <button className="sticky left-0 z-[3] flex shrink-0 items-center gap-1.5 border-r bg-accent px-2 py-2 text-left text-xs font-semibold md:gap-2 md:px-3 md:text-sm" style={{ width: LABEL_W }} aria-expanded={!closed}
                onClick={() => setShut((s) => { const n = new Set(s); n.has(g.t) ? n.delete(g.t) : n.add(g.t); return n })}>
                <ChevronRight className={cn('h-4 w-4 transition', !closed && 'rotate-90')} /><span className="min-w-0 truncate" title={g.t === 'doctor' ? 'ให้แพทย์พิจารณา' : map[g.t]?.name || g.t}>{g.t === 'doctor' ? 'ให้แพทย์พิจารณา' : map[g.t]?.name || g.t}</span>{cap > 0 && <span className="shrink-0 text-xs font-normal text-muted-foreground max-md:hidden">({cap} ห้อง)</span>}</button>
              <div className="flex flex-1">{g.load.map((l, i) => { const free = cap - l; return (
                <div key={i} className="flex flex-1 items-center justify-center border-l px-0.5 py-1.5">
                  {g.t === 'doctor' ? <span className="text-xs text-muted-foreground">{l || ''}</span> :
                    <span className={cn('rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums', free < 0 ? 'bg-rose-600 text-white' : free === 0 ? 'bg-amber-200 text-amber-900' : 'bg-slate-100 text-slate-800 dark:bg-slate-500/20 dark:text-slate-200')}>{free < 0 ? `เกิน ${-free}` : free === 0 ? 'เต็ม' : `ว่าง ${free}`}</span>}
                </div>) })}</div>
            </div>
            {!closed && (<>
              {g.perRoom.map(({ room, spans }) => { const n = Math.max(1, ...spans.map((x) => x.lane + 1)), h = rowH(n); return (
                <div key={room.id} className="flex border-b">
                  <div className="sticky left-0 z-[3] flex shrink-0 items-center border-r bg-card" style={{ width: LABEL_W, height: h }}>
                    <button onClick={() => openBed(room.id)} className="flex h-full min-w-0 flex-1 items-center gap-2 px-2 text-left text-sm hover:bg-accent md:px-3">
                      <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', ROOM_STATUS[room.status].dot)} /><b>{room.id}</b><span className="ml-auto text-xs text-muted-foreground max-md:sr-only">{ROOM_STATUS[room.status].label}</span></button>
                    {canAct && <button aria-label={`จองห้อง ${room.id}`} title="จองห้องนี้" onClick={() => openStaffBook({ type: g.t, room: room.id, date: fromNum(Math.max(todayN, start)) })} className="mr-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md text-primary hover:bg-primary/10 max-md:h-11 max-md:w-9"><Plus className="h-4 w-4" /></button>}
                  </div>
                  <div {...zone('r-' + room.id, room.id, g.t)} className={cn('relative flex-1', dropKey === 'r-' + room.id && 'bg-primary/5 ring-2 ring-inset ring-primary')} style={{ height: h }}><Grid h={h} /><Cells h={h} roomId={room.id} type={g.t} />{spans.map((sp) => bar(sp, sp.b.code))}{ghost('r-' + room.id)}</div>
                </div>) })}
              {g.unassigned.length > 0 && (() => { const n = Math.max(...g.unassigned.map((x) => x.lane + 1)), h = rowH(n); return (
                <div className="flex border-b bg-amber-50/50 dark:bg-amber-500/5"><div className="sticky left-0 z-[3] flex shrink-0 items-center border-r bg-amber-50 px-2 text-xs italic text-muted-foreground dark:bg-card md:px-3 md:text-sm" style={{ width: LABEL_W, height: h }}>ยังไม่จัดห้อง ({g.unassigned.length})</div>
                  <div {...zone('u-' + g.t, null, g.t)} className={cn('relative flex-1', dropKey === 'u-' + g.t && 'bg-primary/5 ring-2 ring-inset ring-primary')} style={{ height: h }}><Grid h={h} /><Cells h={h} type={g.t} />{g.unassigned.map((sp) => bar(sp, sp.b.code))}{ghost('u-' + g.t)}</div></div>) })()}
            </>)}
          </div>) })}
      </div>
    </div></Card>
    <p className="mt-3 text-xs text-muted-foreground">แถบเริ่มวันที่จะเข้ารักษา (หรือวันรับเข้าพักจริง) ยาวตามจำนวนคืนที่ระบุ ถ้าไม่ระบุวาดเป็น {LOS_DEFAULT} คืน (ขอบขวาเส้นประ) · ไอคอนโซ่คือรายการที่พักต่อจากรายการก่อนหน้า · ตัวเลข “ว่าง/เต็ม/เกิน” คือจำนวนห้องของประเภทนั้นเทียบกับจำนวนรายการที่ทับวันนั้น</p>
  </>)
}
