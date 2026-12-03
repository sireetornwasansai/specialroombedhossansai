import * as React from 'react'
import { FlaskConical, Database, StepForward, Play, Square, Trash2, ExternalLink, ShieldCheck, Users, TriangleAlert } from 'lucide-react'
import { sb, isSandbox } from '@/lib/supabase'
import { sandbox, SANDBOX_ROLES } from '@/lib/sandbox/engine'
import { useStaffData, useMetrics } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { PageHead, errMsg } from '@/components/admin/common'
import { openBed, openBooking } from '@/components/admin/BookingDialogs'
import { OccChart } from '@/pages/admin/Dashboard'
import { ROOM_STATUS, BOOKING_STATUS } from '@/lib/constants'
import { STATUS_ORDER } from '@/lib/rooms'
import { fmtT, ts } from '@/lib/format'
import { withHn } from '@/lib/hn'
import { goSandbox } from '@/lib/router'
import { cn } from '@/lib/utils'
import type { BookingStatus } from '@/lib/types'

/** หน้า “จำลองข้อมูล”: ในระบบจริงเป็นทางเข้า Sandbox · ภายใน Sandbox เป็นศูนย์ควบคุม (โหลด/ล้างข้อมูล · สร้างเหตุการณ์ · สวมบทบาท) */
export default function Simulation() { return isSandbox() ? <SandboxControl /> : <SandboxLauncher /> }

function SandboxLauncher() {
  const { bookings, reload } = useStaffData(); const { confirm, node } = useConfirm()
  const legacy = bookings.filter((b) => b.is_demo).length
  const [busy, setBusy] = React.useState(false)
  async function clearLegacy() {
    if (!(await confirm(`ลบข้อมูลจำลองเก่าที่เคยเขียนลงฐานข้อมูลจริง (${legacy} รายการจอง) และรีเซ็ตห้องเป็นว่างทั้งหมด?`, 'ล้างข้อมูลจำลองในฐานข้อมูลจริง', true))) return
    setBusy(true); const { error } = await sb.rpc('admin_clear_demo_v2'); setBusy(false)
    if (error) { console.error('admin_clear_demo_v2', error); return toast(`${errMsg(error)}${error.message ? ' · ' + error.message : ''}`, 'error') } toast('ล้างข้อมูลจำลองเก่าแล้ว (ข้อมูลจริงไม่ถูกแตะ)'); reload()
  }
  return (<>{node}
    <PageHead title="จำลองข้อมูล (Sandbox)" sub="ระบบจำลองแยกจากระบบจริงทั้งหมด — เหมือนเปิดสำเนาของระบบขึ้นมาใหม่ ฝึกอบรม สาธิต และทดลองสวมบทบาทได้โดยไม่แตะข้อมูลผู้ป่วยจริง" />
    <Card className="grid gap-5 p-6 lg:grid-cols-[1.2fr_1fr]">
      <div>
        <h3 className="flex items-center gap-2 text-lg font-semibold"><FlaskConical className="h-5 w-5" /> เปิดระบบจำลอง</h3>
        <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
          <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> ไม่เรียกฐานข้อมูลจริง ไม่ใช้บัญชีจริง ข้อมูลเก็บในเบราว์เซอร์เครื่องนี้เท่านั้น</li>
          <li className="flex gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> สวมบทบาทได้ 4 แบบ: แอดมิน · ผู้บริหาร · เจ้าหน้าที่ประสานงาน · ผู้ป่วย/ญาติ (เห็นหน้าจองและติดตามสถานะ)</li>
          <li className="flex gap-2"><Database className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> โหลดข้อมูลตัวอย่าง · ล้างข้อมูลทั้งหมด · สร้างเหตุการณ์ทีละครั้งหรือเล่นอัตโนมัติ</li>
          <li className="flex gap-2"><ExternalLink className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> เปิดหลายแท็บพร้อมกันได้ เช่น แท็บหนึ่งเป็นผู้ป่วย อีกแท็บเป็นเจ้าหน้าที่ แล้วดูข้อมูลซิงก์กัน</li>
        </ul>
        <Button className="mt-5" size="lg" onClick={() => goSandbox('#/sandbox/sim')}><FlaskConical className="h-4 w-4" /> เปิด Sandbox</Button>
      </div>
      <div className="rounded-xl border bg-muted/40 p-4 text-sm">
        <b>สิทธิ์ของแต่ละบทบาท</b>
        <dl className="mt-2 grid gap-2">{SANDBOX_ROLES.map((r) => <div key={r.id}><dt className="font-medium">{r.label}</dt><dd className="text-muted-foreground">{r.hint}</dd></div>)}</dl>
      </div>
    </Card>
    {legacy > 0 && (
      <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
        <div className="flex items-start gap-2"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> พบข้อมูลจำลองรุ่นเก่า {legacy} รายการในฐานข้อมูลจริง (จากระบบจำลองเดิม) ล้างออกได้ด้วยปุ่มนี้</div>
        <Button variant="danger" size="sm" disabled={busy} onClick={clearLegacy}><Trash2 className="h-4 w-4" /> ล้างข้อมูลจำลองเก่า</Button>
      </Card>)}
  </>)
}

function SandboxControl() {
  const { rooms, bookings, occ } = useStaffData(); const m = useMetrics(); const { map } = useRoomTypes(); const { confirm, node } = useConfirm()
  const ui = React.useSyncExternalStore(sandbox.subscribe, sandbox.ui); const c = sandbox.counts()
  return (<>{node}
    <PageHead title="ศูนย์ควบคุม Sandbox" sub="ระบบจำลองในเบราว์เซอร์ — เปลี่ยนข้อมูล/บทบาทได้อิสระโดยไม่กระทบระบบจริง (แถบสีเหลืองด้านล่างใช้ได้ทุกหน้า)" />
    <Card className="flex flex-wrap items-center gap-2 p-5">
      <Button onClick={() => { sandbox.seed(); toast('โหลดข้อมูลตัวอย่างแล้ว') }}><Database className="h-4 w-4" /> โหลดข้อมูลตัวอย่าง</Button>
      <Button variant="outline" onClick={() => toast(sandbox.step())}><StepForward className="h-4 w-4" /> เกิดเหตุการณ์ 1 ครั้ง</Button>
      <Button variant={ui.auto ? 'danger' : 'outline'} onClick={() => sandbox.setAuto(!ui.auto)}>{ui.auto ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}{ui.auto ? 'หยุด' : 'เล่นอัตโนมัติ'} (ทุก 3 วินาที)</Button>
      <Button variant="ghost" className="text-rose-600" onClick={async () => { if (await confirm('ล้างข้อมูล Sandbox ทั้งหมด? รายการจอง แบบสำรวจ และประวัติจะถูกลบ เตียงทุกห้องกลับเป็นว่าง (ไม่กระทบระบบจริง)', 'ล้างข้อมูล Sandbox', true)) { sandbox.clear(); toast('ล้างข้อมูล Sandbox แล้ว') } }}><Trash2 className="h-4 w-4" /> ล้างข้อมูลทั้งหมด</Button>
      <span className="ml-auto text-xs text-muted-foreground">ห้อง {c.rooms} · รายการจอง {c.bookings} · แบบสำรวจ {c.surveys} · ประวัติ {c.audit}</span>
    </Card>

    <section className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="สวมบทบาท">
      {SANDBOX_ROLES.map((r) => (
        <button key={r.id} onClick={() => { sandbox.setRole(r.id); location.hash = r.id === 'patient' ? '#/sandbox' : '#/sandbox/dash' }}
          className={cn('rounded-2xl border p-4 text-left transition hover:shadow-md', ui.role === r.id ? 'border-primary bg-primary/5 ring-2 ring-primary' : 'bg-card hover:bg-accent')}>
          <div className="flex items-center gap-2 font-semibold"><Users className="h-4 w-4" /> {r.label}{ui.role === r.id && <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[11px] text-primary-foreground">กำลังสวมบทบาท</span>}</div>
          <p className="mt-1 text-sm text-muted-foreground">{r.hint}</p>
        </button>))}
    </section>

    <section className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="สรุปสถานะ">
      {STATUS_ORDER.map((st) => { const n = rooms.filter((r) => r.status === st).length, cc = ROOM_STATUS[st]; return (
        <Card key={st} className={cn('flex items-center gap-4 p-4 ring-1', cc.ring)}><span className={cn('h-4 w-4 shrink-0 rounded-full', cc.dot, st === 'cleaning' && 'animate-pulse')} /><div><div className="text-3xl font-bold tabular-nums leading-none">{n}</div><div className="mt-1 text-sm text-muted-foreground">เตียง{cc.label}</div></div></Card>) })}
      <Card className="flex items-center gap-4 bg-primary p-4 text-primary-foreground"><div><div className="text-3xl font-bold tabular-nums leading-none">{m.pct}%</div><div className="mt-1 text-sm opacity-85">ครองเตียง ({m.occ}/{m.tot})</div></div></Card>
    </section>

    <div className="mt-5 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <Card className="p-5"><h3 className="font-semibold">แผนผังเตียงทั้งหมด</h3><p className="mb-3 text-sm text-muted-foreground">สีแสดงสถานะ คลิกเตียงเพื่อดูรายละเอียด · เปลี่ยนตามเหตุการณ์จำลองแบบเรียลไทม์</p>
        {!rooms.length ? <p className="py-8 text-center text-sm text-muted-foreground">ยังไม่มีห้อง</p> : Array.from(new Set(rooms.map((r) => r.type))).map((t) => (
          <div key={t} className="mb-4 last:mb-0"><div className="mb-2 text-sm font-semibold">{map[t]?.name || t} <span className="font-normal text-muted-foreground">· {rooms.filter((r) => r.type === t).length} เตียง</span></div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
              {rooms.filter((r) => r.type === t).map((r) => { const cc = ROOM_STATUS[r.status]; return (
                <button key={r.id} onClick={() => openBed(r.id)} className={cn('rounded-xl border p-2.5 text-left ring-1 transition hover:scale-[1.03] hover:shadow-md', cc.bg, cc.ring)}>
                  <div className="flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-full', cc.dot, r.status === 'cleaning' && 'animate-pulse')} /><b className="text-base">{r.id}</b></div><div className="mt-0.5 text-xs">{cc.label}</div></button>) })}
            </div></div>))}
      </Card>
      <div className="grid content-start gap-4">
        <Card className="p-5"><h3 className="font-semibold">เส้นทางคำขอจอง</h3><p className="mb-3 text-sm text-muted-foreground">จำนวนคำขอในแต่ละขั้น</p>
          {(['pending', 'approved', 'assigned', 'admitted', 'cancelled'] as BookingStatus[]).map((st) => { const n = bookings.filter((b) => b.status === st).length, mx = Math.max(1, bookings.length); return (
            <div key={st} className="mb-2.5 last:mb-0"><div className="mb-1 flex justify-between text-sm"><span>{BOOKING_STATUS[st][0]}</span><b className="tabular-nums">{n}</b></div><div className="h-3 rounded-full bg-muted"><div className="h-3 rounded-full bg-primary/80 transition-all duration-500" style={{ width: `${(n / mx) * 100}%` }} /></div></div>) })}
        </Card>
        <Card className="p-5"><h3 className="font-semibold">เหตุการณ์ล่าสุด</h3><p className="mb-2 text-sm text-muted-foreground">รายการจองที่มีความเคลื่อนไหวล่าสุด</p>
          <ul className="divide-y">{[...bookings].sort((a, b) => Math.max(ts(b.admitted_at), ts(b.assigned_at), ts(b.approved_at), ts(b.created_at)) - Math.max(ts(a.admitted_at), ts(a.assigned_at), ts(a.approved_at), ts(a.created_at))).slice(0, 8).map((b) => (
            <li key={b.code}><button className="flex w-full items-center justify-between gap-3 py-2 text-left text-sm hover:text-primary" onClick={() => openBooking(b.code)}><span className="truncate">{withHn(b.patient, b.hn)}{b.room_id ? ` · ${b.room_id}` : ''}</span><span className="shrink-0 text-xs text-muted-foreground">{BOOKING_STATUS[b.status][0]} · {fmtT(b.admitted_at || b.assigned_at || b.approved_at || b.created_at)}</span></button></li>))}
            {!bookings.length && <li className="py-6 text-center text-sm text-muted-foreground">ยังไม่มีข้อมูล กด “โหลดข้อมูลตัวอย่าง” หรือสวมบทบาทผู้ป่วยเพื่อจองเอง</li>}</ul></Card>
      </div>
    </div>
    <Card className="mt-4 p-5"><h3 className="font-semibold">อัตราครองเตียงย้อนหลัง</h3><div className="mt-3"><OccChart occ={occ} /></div></Card></>)
}
