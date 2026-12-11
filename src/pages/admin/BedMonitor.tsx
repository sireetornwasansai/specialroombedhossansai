import * as React from 'react'
import { LayoutGrid, Lock, Unlock, RotateCcw, Save, Bed, ListChecks, Brush, Percent } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useMetrics, useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { sb } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { Demo, PageHead } from '@/components/admin/common'
import { RoomCard } from '@/components/admin/RoomCard'
import { toast } from '@/components/ui/toast'
import { fmtH } from '@/lib/format'
import { inSandbox } from '@/lib/supabase'

type Pos = { x: number; y: number }
type Layout = Record<string, Pos>
const GRID = 8, ROOM_W = 216, ROOM_H = 196, W_W = 216, W_H = 104, GAP = 20, SHARED_KEY = 'monitor_layout'
const snap = (n: number) => Math.round(n / GRID) * GRID
/** มีการ์ดเตียงซ้อนทับกันหรือไม่ (ผังเก่าที่บันทึกไว้ตอนการ์ดยังเล็กกว่านี้จะทับกัน) */
const overlaps = (L: Layout, ids: string[], h: number) => {
  const r = ids.filter((id) => !id.startsWith('w:') && L[id])
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
    const a = L[r[i]], b = L[r[j]]
    if (Math.abs(a.x - b.x) < ROOM_W - 2 && Math.abs(a.y - b.y) < h - 2) return true
  }
  return false
}

const WIDGETS = [
  { id: 'w:pct', label: 'ครองเตียง', icon: Percent },
  { id: 'w:free', label: 'เตียงว่าง', icon: Bed },
  { id: 'w:queue', label: 'คิวรอ', icon: ListChecks },
  { id: 'w:clean', label: 'กำลังเตรียมห้อง', icon: Brush },
]

/* มอนิเตอร์เตียง: ลากการ์ดไปวางตรงไหนก็ได้ (เมาส์/นิ้ว) จำตำแหน่งในเครื่อง และแอดมินบันทึกเป็นค่าเริ่มต้นของทุกคนได้ */
export default function BedMonitor() {
  const { user, canAct, isAdmin } = useAuth()
  const { rooms, bookings, moveRoom, loading, matchIds } = useStaffData(); const sandbox = inSandbox()
  const m = useMetrics(); const { map } = useRoomTypes()
  const lsKey = 'monitor-layout-v1:' + (user?.id || '')
  const [layout, setLayout] = React.useState<Layout>({})
  const [shared, setShared] = React.useState<Layout | null>(null)
  const [locked, setLocked] = React.useState(false)
  const [z, setZ] = React.useState<Record<string, number>>({})
  const zTop = React.useRef(1)
  const [rowH, setRowH] = React.useState(ROOM_H) // ความสูงจริงของการ์ดที่สูงที่สุด (วัดจากหน้าจอ)
  const [measured, setMeasured] = React.useState(false)
  const sanitized = React.useRef(false)
  const wrap = React.useRef<HTMLDivElement>(null)
  const drag = React.useRef<{ id: string; sx: number; sy: number; ox: number; oy: number; w: number; h: number } | null>(null)
  const ids = React.useMemo(() => [...WIDGETS.map((w) => w.id), ...rooms.map((r) => r.id)], [rooms])

  const auto = React.useCallback((): Layout => {
    const width = wrap.current?.clientWidth || 1000
    const cols = Math.max(1, Math.floor((width - GAP) / (ROOM_W + GAP)))
    const L: Layout = {}
    WIDGETS.forEach((w, i) => { L[w.id] = { x: GAP + i * (W_W + GAP), y: GAP } })
    const top = GAP * 2 + W_H
    rooms.forEach((r, i) => { L[r.id] = { x: GAP + (i % cols) * (ROOM_W + GAP), y: top + Math.floor(i / cols) * (rowH + GAP) } })
    return L
  }, [rooms, rowH])

  /* โหลดตำแหน่ง: ของตนเอง → ค่ากลางที่แอดมินบันทึก → จัดเรียงอัตโนมัติ */
  React.useEffect(() => {
    if (sandbox) return
    sb.from('app_settings').select('value').eq('key', SHARED_KEY).maybeSingle().then(({ data }) => {
      try { if (data?.value) setShared(JSON.parse(data.value)) } catch { /* ค่าเสีย: ข้าม */ }
    })
  }, [])
  const loaded = React.useRef(false)
  React.useEffect(() => {
    if (loading || !rooms.length) return
    let base: Layout = {}
    if (!loaded.current) {
      try { base = JSON.parse(localStorage.getItem(lsKey) || 'null') || shared || {} } catch { base = shared || {} }
      loaded.current = true
    } else base = layout
    const fill = auto(); const next: Layout = {}
    ids.forEach((id) => { next[id] = base[id] || fill[id] })
    setLayout(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, ids.join('|'), shared])

  /* วัดความสูงจริงของการ์ด เพื่อไม่ให้ทับกัน (ข้อความไทยบรรทัดอาจขึ้นบรรทัดใหม่ทำให้การ์ดสูงกว่าที่คาด) */
  React.useEffect(() => {
    const el = wrap.current; if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => { let h = 0; el.querySelectorAll<HTMLElement>('[data-room-card]').forEach((c) => { h = Math.max(h, Math.ceil(c.offsetHeight)) }); if (h) { setRowH((p) => (p === h ? p : h)); setMeasured(true) } }
    const ro = new ResizeObserver(measure)
    const attach = () => { ro.disconnect(); el.querySelectorAll('[data-room-card]').forEach((c) => ro.observe(c)); measure() }
    attach(); const mo = new MutationObserver(attach); mo.observe(el, { childList: true })
    return () => { ro.disconnect(); mo.disconnect() }
  }, [loading, rooms.length])
  /* ครั้งแรกหลังวัดขนาดจริง: ถ้าผังที่โหลดมาทับกัน ให้จัดเรียงใหม่อัตโนมัติ */
  React.useEffect(() => {
    if (!measured || sanitized.current || !Object.keys(layout).length) return
    sanitized.current = true
    if (overlaps(layout, ids, rowH)) { const L = auto(); setLayout(L); persist(L) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, rowH, measured])

  const persist = (L: Layout) => { try { localStorage.setItem(lsKey, JSON.stringify(L)) } catch { /* เต็ม: ข้าม */ } }

  const down = (e: React.PointerEvent<HTMLDivElement>, id: string, w: number, h: number) => {
    if (locked || e.button > 0 || (e.target as HTMLElement).closest('select,button,a,input')) return
    const p = layout[id]; if (!p) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id, sx: e.clientX, sy: e.clientY, ox: p.x, oy: p.y, w, h }
    setZ((s) => ({ ...s, [id]: ++zTop.current }))
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return
    const cw = wrap.current?.clientWidth || 0
    const x = Math.max(0, Math.min(cw - d.w, snap(d.ox + e.clientX - d.sx))), y = Math.max(0, snap(d.oy + e.clientY - d.sy))
    setLayout((L) => ({ ...L, [d.id]: { x, y } }))
  }
  const up = () => { if (drag.current) { drag.current = null; setLayout((L) => { persist(L); return L }) } }

  const height = Math.max(640, ...Object.entries(layout).map(([id, p]) => p.y + (id.startsWith('w:') ? W_H : rowH) + GAP * 6))
  const widgetVal: Record<string, [string, string]> = {
    'w:pct': [m.pct + '%', `${m.occ}/${m.tot} ห้อง`], 'w:free': [String(m.free), `จองไว้ ${m.reserved}`],
    'w:queue': [m.queue.length + ' ราย', m.queue.length ? 'นานสุด ' + fmtH(m.oldest) : 'ไม่มีคิวค้าง'], 'w:clean': [String(m.cleaning), m.prep ? `เฉลี่ย ${Math.round(m.prep)} นาที` : 'กำลังเตรียม'],
  }

  async function saveShared() {
    if (sandbox) return
    const { error } = await sb.from('app_settings').upsert({ key: SHARED_KEY, value: JSON.stringify(layout), updated_at: new Date().toISOString() })
    if (error) return toast('บันทึกไม่สำเร็จ', 'error')
    setShared(layout); sb.rpc('log_event', { p_action: 'บันทึกผังมอนิเตอร์เป็นค่าเริ่มต้น', p_detail: '' }).then(() => {}, () => {})
    toast('บันทึกเป็นค่าเริ่มต้นของทุกคนแล้ว')
  }
  const reset = () => { const L = auto(); setLayout(L); persist(L); toast('จัดเรียงอัตโนมัติแล้ว', 'info') }

  if (loading) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <Demo show={bookings.some((b) => b.is_demo)} />
    <PageHead title="มอนิเตอร์เตียง" sub="ลากการ์ดไปวางตำแหน่งที่ต้องการเพื่อทำผังตามหน้างาน ตำแหน่งจำไว้ในเครื่องนี้ · สถานะเตียงอัปเดตแบบเรียลไทม์ และเปลี่ยนสถานะได้จากเมนูในการ์ด"
      right={<div className="flex flex-wrap gap-2">
        <button onClick={() => setLocked(!locked)} className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm hover:bg-accent">{locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}{locked ? 'ปลดล็อกการลาก' : 'ล็อกตำแหน่ง'}</button>
        <button onClick={reset} className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm hover:bg-accent"><LayoutGrid className="h-4 w-4" /> จัดเรียงอัตโนมัติ</button>
        {shared && <button onClick={() => { setLayout((L) => { const f = auto(), n: Layout = {}; ids.forEach((id) => (n[id] = shared[id] || f[id])); persist(n); return n }) }} className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm hover:bg-accent"><RotateCcw className="h-4 w-4" /> ใช้ผังกลาง</button>}
        {isAdmin && !sandbox && <button onClick={saveShared} className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/90"><Save className="h-4 w-4" /> บันทึกเป็นผังกลาง</button>}
      </div>} />
    <div ref={wrap} className="relative w-full overflow-x-clip rounded-3xl border bg-muted/30 bg-[radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:16px_16px]" style={{ height }}>
      {WIDGETS.map((w) => { const p = layout[w.id]; if (!p) return null; const [v, s] = widgetVal[w.id]
        return (
          <div key={w.id} onPointerDown={(e) => down(e, w.id, W_W, W_H)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            className={cn('absolute select-none rounded-2xl border bg-gradient-to-br from-primary/15 to-card p-3.5 shadow-sm', !locked && 'cursor-grab touch-none active:cursor-grabbing')}
            style={{ left: p.x, top: p.y, width: W_W, height: W_H, zIndex: z[w.id] || 1 }}>
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground"><span>{w.label}</span><w.icon className="h-4 w-4" /></div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{v}</div><div className="text-xs text-muted-foreground">{s}</div>
          </div>) })}
      {rooms.map((r) => { const p = layout[r.id]; if (!p) return null
        return (
          <RoomCard key={r.id} room={r} typeName={map[r.type]?.name || r.type} bookings={bookings} canAct={canAct} onMove={moveRoom} compact data-room-card=""
            onPointerDown={(e) => down(e, r.id, ROOM_W, ROOM_H)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            className={cn('absolute select-none transition-opacity', !locked && 'cursor-grab touch-none active:cursor-grabbing', matchIds && !matchIds.has(r.id) && 'opacity-20', matchIds?.has(r.id) && 'ring-4 ring-amber-400 ring-offset-2')} style={{ left: p.x, top: p.y, width: ROOM_W, zIndex: z[r.id] || 1 }} />) })}
    </div>
  </>)
}
