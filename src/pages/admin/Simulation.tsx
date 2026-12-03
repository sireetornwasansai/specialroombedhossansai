import * as React from 'react'
import { Database, StepForward, Play, Square, Trash2, TriangleAlert } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { useSandbox } from '@/hooks/useSandbox'
import { Card } from '@/components/ui/card'
import { useMetrics } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { ROOM_STATUS, BOOKING_STATUS } from '@/lib/constants'
import { STATUS_ORDER } from '@/lib/rooms'
import { fmtT, ts } from '@/lib/format'
import { openBed, openBooking } from '@/components/admin/BookingDialogs'
import { OccChart } from '@/pages/admin/Dashboard'
import { cn } from '@/lib/utils'
import type { BookingStatus } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { PageHead, errMsg } from '@/components/admin/common'

/** Sandbox: ปุ่มควบคุมอยู่ที่แถบด้านบน หน้านี้แสดงบันทึกเหตุการณ์ในระบบจำลอง */
function SandboxLog() {
  const c = useSandbox(); const { rooms, bookings } = useStaffData()
  if (!c) return null
  return (
    <div>
      <PageHead title="ข้อมูลจำลอง / เหตุการณ์" sub="ระบบทดลองแยกจากระบบจริง — ใช้แถบสีเหลืองด้านบนเพื่อโหลดตัวอย่าง สุ่มเหตุการณ์ เล่นอัตโนมัติ ล้างข้อมูล และสวมบทบาท" />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="p-4"><div className="text-sm text-muted-foreground">ห้องทั้งหมด</div><div className="text-2xl font-bold">{rooms.length}</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">รายการจอง</div><div className="text-2xl font-bold">{bookings.length}</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">ผู้พักอยู่</div><div className="text-2xl font-bold">{rooms.filter((r) => r.status === 'occupied').length}</div></Card>
      </div>
      <Card className="p-4">
        <h3 className="mb-2 font-semibold">บันทึกเหตุการณ์ล่าสุด</h3>
        {c.log.length === 0 ? <p className="text-sm text-muted-foreground">ยังไม่มีเหตุการณ์ — กด “เกิดเหตุการณ์ 1 ครั้ง” หรือทดลองใช้งานในเมนูอื่น</p> : (
          <ul className="max-h-[480px] divide-y overflow-auto text-sm">{c.log.map((l, i) => <li key={i} className="flex flex-wrap gap-x-3 py-1.5"><span className="text-muted-foreground">{ts(l.at)}</span><b>{l.actor}</b><span>{l.action}</span><span className="text-muted-foreground">{l.detail}</span></li>)}</ul>)}
      </Card>
    </div>)
}

export default function Simulation() {
  const sbx = useSandbox()
  return sbx ? <SandboxLog /> : <RealSimulation />
}

function RealSimulation() {
  const { rooms, bookings, occ, reload } = useStaffData(); const { confirm, node } = useConfirm(); const m = useMetrics(); const { map } = useRoomTypes()
  const [auto, setAuto] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const real = bookings.some((b) => !b.is_demo)
  const auto_ = React.useRef(false)
  const run = React.useCallback(async (fn: 'admin_seed_demo' | 'admin_sim_step' | 'admin_clear_demo', msg?: string) => {
    const { error } = await sb.rpc(fn)
    if (error) { toast(errMsg(error), 'error'); return false }
    if (msg) toast(msg); reload(); return true
  }, [reload])
  React.useEffect(() => {
    if (!auto) return
    const id = window.setInterval(async () => { if (auto_.current) return; auto_.current = true; const ok = await run('admin_sim_step'); auto_.current = false; if (!ok) setAuto(false) }, 3000)
    return () => clearInterval(id)
  }, [auto, run])
  React.useEffect(() => { if (real) setAuto(false) }, [real])
  const click = (fn: Parameters<typeof run>[0], msg: string) => async () => { setBusy(true); await run(fn, msg); setBusy(false) }
  return (<>{node}
    <PageHead title="จำลองข้อมูล" sub="ใช้สำหรับสาธิต/ฝึกอบรม ข้อมูลจำลองเขียนลงฐานข้อมูลจริง ทุกอุปกรณ์เห็นพร้อมกัน แยกด้วยป้ายข้อมูลจำลอง และล้างได้ด้วยปุ่มเดียว" />
    {real && <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />มีรายการจองจริงในระบบ ปุ่มจำลองจึงถูกปิดเพื่อป้องกันข้อมูลปนกัน</div>}
    <Card className="flex flex-wrap gap-2 p-5">
      <Button disabled={real || busy} onClick={click('admin_seed_demo', 'โหลดข้อมูลจำลองแล้ว')}><Database className="h-4 w-4" /> โหลดข้อมูลตัวอย่าง ({rooms.length} ห้อง)</Button>
      <Button variant="outline" disabled={real || busy} onClick={click('admin_sim_step', 'เกิดเหตุการณ์จำลอง')}><StepForward className="h-4 w-4" /> เกิดเหตุการณ์ 1 ครั้ง</Button>
      <Button variant={auto ? 'danger' : 'outline'} disabled={real} onClick={() => setAuto(!auto)}>{auto ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}{auto ? 'หยุด' : 'เล่นอัตโนมัติ'} (ทุก 3 วินาที)</Button>
      <Button variant="ghost" className="text-rose-600" disabled={real || busy} onClick={async () => { if (await confirm('ล้างข้อมูลจำลองและรีเซ็ตห้องเป็นว่างทั้งหมด?', 'ล้างข้อมูลจำลอง', true)) { setAuto(false); setBusy(true); await run('admin_clear_demo', 'ล้างข้อมูลจำลองแล้ว'); setBusy(false) } }}><Trash2 className="h-4 w-4" /> ล้างข้อมูลจำลอง</Button>
    </Card>
    <p className="mt-3 text-xs text-muted-foreground">ทดสอบฝั่งผู้ป่วย: เปิดหน้าแรกในอีกแท็บแล้วจอง (ถ้าจองจริงระหว่างจำลอง ปุ่มจำลองจะถูกปิดจนกว่าจะล้างข้อมูล)</p>

    <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="สรุปสถานะ">
      {STATUS_ORDER.map((st) => { const n = rooms.filter((r) => r.status === st).length, c = ROOM_STATUS[st]; return (
        <Card key={st} className={cn('flex items-center gap-4 p-4 ring-1', c.ring)}><span className={cn('h-4 w-4 shrink-0 rounded-full', c.dot, st === 'cleaning' && 'animate-pulse')} /><div><div className="text-3xl font-bold tabular-nums leading-none">{n}</div><div className="mt-1 text-sm text-muted-foreground">เตียง{c.label}</div></div></Card>) })}
      <Card className="flex items-center gap-4 bg-primary p-4 text-primary-foreground"><div><div className="text-3xl font-bold tabular-nums leading-none">{m.pct}%</div><div className="mt-1 text-sm opacity-85">ครองเตียง ({m.occ}/{m.tot})</div></div></Card>
    </section>

    <div className="mt-5 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <Card className="p-5"><h3 className="font-semibold">แผนผังเตียงทั้งหมด</h3><p className="mb-3 text-sm text-muted-foreground">สีแสดงสถานะ คลิกเตียงเพื่อดูรายละเอียด · เปลี่ยนตามเหตุการณ์จำลองแบบเรียลไทม์</p>
        {!rooms.length ? <p className="py-8 text-center text-sm text-muted-foreground">ยังไม่มีห้อง</p> : Array.from(new Set(rooms.map((r) => r.type))).map((t) => (
          <div key={t} className="mb-4 last:mb-0"><div className="mb-2 text-sm font-semibold">{map[t]?.name || t} <span className="font-normal text-muted-foreground">· {rooms.filter((r) => r.type === t).length} เตียง</span></div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
              {rooms.filter((r) => r.type === t).map((r) => { const c = ROOM_STATUS[r.status]; return (
                <button key={r.id} onClick={() => openBed(r.id)} className={cn('rounded-xl border p-2.5 text-left ring-1 transition hover:scale-[1.03] hover:shadow-md', c.bg, c.ring)}>
                  <div className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-full', c.dot, r.status === 'cleaning' && 'animate-pulse')} /><b className="text-base">{r.id}</b></div><div className="mt-0.5 text-xs">{c.label}</div></button>) })}
            </div></div>))}
      </Card>
      <div className="grid content-start gap-4">
        <Card className="p-5"><h3 className="font-semibold">เส้นทางคำขอจอง</h3><p className="mb-3 text-sm text-muted-foreground">จำนวนคำขอในแต่ละขั้น</p>
          {(['pending', 'approved', 'assigned', 'admitted', 'cancelled'] as BookingStatus[]).map((st) => { const n = bookings.filter((b) => b.status === st).length, mx = Math.max(1, bookings.length); return (
            <div key={st} className="mb-2.5 last:mb-0"><div className="mb-1 flex justify-between text-sm"><span>{BOOKING_STATUS[st][0]}</span><b className="tabular-nums">{n}</b></div><div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full bg-primary/80 transition-all duration-500" style={{ width: `${(n / mx) * 100}%` }} /></div></div>) })}
        </Card>
        <Card className="p-5"><h3 className="font-semibold">เหตุการณ์ล่าสุด</h3><p className="mb-2 text-sm text-muted-foreground">รายการจองที่มีความเคลื่อนไหวล่าสุด</p>
          <ul className="divide-y">{[...bookings].sort((a, b) => Math.max(ts(b.admitted_at), ts(b.assigned_at), ts(b.approved_at), ts(b.created_at)) - Math.max(ts(a.admitted_at), ts(a.assigned_at), ts(a.approved_at), ts(a.created_at))).slice(0, 8).map((b) => (
            <li key={b.code}><button className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm hover:text-primary" onClick={() => openBooking(b.code)}><span className="truncate">{b.patient}{b.room_id ? ` · ${b.room_id}` : ''}</span><span className="shrink-0 text-xs text-muted-foreground">{BOOKING_STATUS[b.status][0]} · {fmtT(b.admitted_at || b.assigned_at || b.approved_at || b.created_at)}</span></button></li>))}
            {!bookings.length && <li className="py-6 text-center text-sm text-muted-foreground">ยังไม่มีเหตุการณ์ กด “โหลดข้อมูลตัวอย่าง”</li>}</ul></Card>
      </div>
    </div>
    <Card className="mt-4 p-5"><h3 className="font-semibold">อัตราครองเตียงย้อนหลัง</h3><div className="mt-3"><OccChart occ={occ} /></div></Card></>)
}
