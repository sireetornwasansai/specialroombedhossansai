import * as React from 'react'
import { Bed, Hourglass, ListChecks, Brush } from 'lucide-react'
import { INSURANCE } from '@/lib/constants'
import { bookingOf } from '@/lib/rooms'
import { PolicyPanel } from '@/components/admin/PolicyPanel'
import FlipClock from '@/components/ui/flip-clock'
import { BookingSkyline } from '@/components/admin/BookingSkyline'
import { EmergencyReserve } from '@/components/admin/EmergencyReserve'
import { WARD_LIST, wardName, wardOf } from '@/lib/wards'
import { avg } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { useMetrics, useStaffData } from '@/hooks/useStaffData'
import { CFG } from '@/lib/supabase'
import { fmtH, H, ts } from '@/lib/format'
import { Demo, Kpi, PageHead, TableCard, td, th } from '@/components/admin/common'
import type { OccPoint } from '@/lib/types'

export function OccChart({ occ }: { occ: OccPoint[] }) {
  if (occ.length < 2) return <p className="text-sm text-muted-foreground">ยังไม่มีประวัติเพียงพอ</p>
  const W = 720, Hh = 220, L = 34, B = 24, T = 10, R = 8
  const t0 = ts(occ[0].at), t1 = ts(occ[occ.length - 1].at) || t0 + 1
  const x = (t: number) => L + ((t - t0) / Math.max(1, t1 - t0)) * (W - L - R)
  const y = (v: number) => T + ((100 - v) / 100) * (Hh - T - B)
  const bucket = 3 * H, pts: [number, number][] = []; let cur = -1
  occ.forEach((o) => { const k = Math.floor(ts(o.at) / bucket), v = o.total ? (o.occupied / o.total) * 100 : 0; if (k === cur) pts[pts.length - 1] = [ts(o.at), v]; else { pts.push([ts(o.at), v]); cur = k } })
  const d = pts.map(([t, v], i) => (i ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ')
  const days: number[] = []; for (let t = new Date(t0).setHours(24, 0, 0, 0); t < t1; t += 864e5) days.push(t)
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} className="block h-auto w-full" role="img" aria-label="อัตราครองเตียงย้อนหลัง 7 วัน">
      {[0, 50, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-border" /><text x={L - 4} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{v}%</text></g>)}
      <line x1={L} x2={W - R} y1={y(CFG.TARGET)} y2={y(CFG.TARGET)} className="stroke-rose-500" strokeDasharray="5 4" strokeWidth={1.5} />
      <text x={L + 6} y={y(CFG.TARGET) - 5} className="fill-muted-foreground text-[11px]">เป้า {CFG.TARGET}%</text>
      {days.map((t) => <text key={t} x={x(t)} y={Hh - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">{new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}</text>)}
      <path d={d} fill="none" className="stroke-primary" strokeWidth={2} />
    </svg>)
}

export default function Dashboard() {
  const m = useMetrics(); const { rooms, allRooms, bookings, occ, loading } = useStaffData();
  const [ins, setIns] = React.useState('all')
  if (loading) return <div className="h-48 animate-pulse rounded-2xl bg-muted" />
  if (!m.tot) return <Card className="p-10 text-center">ยังไม่มีข้อมูลห้อง</Card>
  const insOf = (v?: string | null) => v || 'ไม่ระบุสิทธิ'
  const groupsKeys = [...INSURANCE, 'ไม่ระบุสิทธิ'].filter((k) => k !== 'ไม่ระบุสิทธิ' || bookings.some((b) => !b.insurance))
  const inBed = rooms.filter((r) => r.status === 'occupied').map((r) => ({ r, b: bookingOf(r, bookings) }))
  const rows = groupsKeys.map((k) => {
    const bs = bookings.filter((b) => insOf(b.insurance) === k && b.status !== 'cancelled')
    const q = bs.filter((b) => ['pending', 'approved', 'assigned'].includes(b.status))
    const adm = bs.filter((b) => b.admitted_at)
    return { k, total: bs.length, queue: q.length, occ: inBed.filter((x) => insOf(x.b?.insurance) === k).length, wait: avg(adm.map((b) => (ts(b.admitted_at) - ts(b.created_at)) / H)) }
  })
  const fb = bookings.filter((b) => ins === 'all' || insOf(b.insurance) === ins)
  const fQueue = fb.filter((b) => ['pending', 'approved', 'assigned'].includes(b.status))
  const fWait = avg(fb.filter((b) => b.admitted_at).map((b) => (ts(b.admitted_at) - ts(b.created_at)) / H))
  const fOldest = fQueue.length ? (Date.now() - Math.min(...fQueue.map((b) => ts(b.created_at)))) / H : 0
  const fOcc = ins === 'all' ? m.occ : inBed.filter((x) => insOf(x.b?.insurance) === ins).length
  const fPct = m.tot ? Math.round((fOcc / m.tot) * 100) : 0
  return (<>
    <Demo show={bookings.some((b) => b.is_demo)} />
    <section className="relative mb-5 overflow-hidden rounded-3xl bg-gradient-to-br from-[#2e1065] via-[#5b21b6] to-[#0e7490] p-6 text-white md:p-8">
      <FlipClock className="mb-4 md:absolute md:right-8 md:top-1/2 md:mb-0 md:-translate-y-1/2" />
      <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-widest"><i className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />REALTIME</div>
      <h1 className="text-2xl font-semibold md:text-3xl">อัตราครองเตียง <span className="text-amber-200">{m.pct}%</span></h1>
      <p className="mt-1 text-white/80">เป้าหมาย ≥ {CFG.TARGET}% · {m.pct >= CFG.TARGET ? 'ถึงเป้าแล้ว' : `ต่ำกว่าเป้า ${CFG.TARGET - m.pct} จุด`}</p>
    </section>
    <div className="mb-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="กรองตามสิทธิการรักษา">
      <span className="mr-1 text-sm font-medium text-muted-foreground">สิทธิการรักษา:</span>
      {['all', ...groupsKeys].map((k) => <button key={k} onClick={() => setIns(k)} aria-pressed={ins === k} className={cn('rounded-full border px-3 py-1.5 text-sm transition', ins === k ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>{k === 'all' ? 'ทุกสิทธิ' : k}</button>)}
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label={ins === 'all' ? 'ครองเตียง' : 'ผู้พักตามสิทธิที่เลือก'} value={ins === 'all' ? m.pct + '%' : fOcc + ' ห้อง'} sub={ins === 'all' ? `${m.occ}/${m.tot} ห้อง · เป้า ≥${CFG.TARGET}%` : `${fPct}% ของเตียงทั้งหมด (${fOcc}/${m.tot})`} icon={<Bed className="h-5 w-5" />} warn={ins === 'all' && m.pct < CFG.TARGET} />
      <Kpi label="รอคอยเฉลี่ย" value={fWait ? fmtH(fWait) : '–'} sub="ส่งคำขอ → เข้าพัก" icon={<Hourglass className="h-5 w-5" />} />
      <Kpi label="คิวรอ" value={fQueue.length + ' ราย'} sub={fQueue.length ? 'นานสุด ' + fmtH(fOldest) : 'ไม่มีคิวค้าง'} icon={<ListChecks className="h-5 w-5" />} warn={!!fQueue.length && fOldest > 24} />
      <Kpi label="เตรียมห้องเฉลี่ย" value={m.prep ? Math.round(m.prep) + ' นาที' : '–'} sub={`กำลังเตรียม ${m.cleaning} ห้อง`} icon={<Brush className="h-5 w-5" />} />
    </div>
    <Card className="mt-4 p-5"><h3 className="font-semibold">อัตราครองเตียงย้อนหลัง 7 วัน</h3>
      <p className="mb-3 text-sm text-muted-foreground">เฉลี่ย {Math.round(m.avg7)}% · อยู่ที่หรือสูงกว่าเป้า {m.above}% ของเวลา</p><OccChart occ={occ} /></Card>
    <BookingSkyline />
    <EmergencyReserve />
    <PolicyPanel />
    <Card className="mt-4 p-5"><h3 className="font-semibold">แยกตามสิทธิการรักษา</h3>
      <p className="mb-3 text-sm text-muted-foreground">ผู้พักตอนนี้นับจากผู้ป่วยที่อยู่ในห้องสถานะ “มีผู้พัก” · คำขอที่ยกเลิกไม่นับ</p>
      <div className="overflow-x-auto"><table className="w-full"><thead className="border-b"><tr><th className={th}>สิทธิ</th><th className={th + ' text-right'}>คำขอทั้งหมด</th><th className={th + ' text-right'}>คิวรอ</th><th className={th + ' text-right'}>มีผู้พักตอนนี้</th><th className={th + ' text-right'}>รอเฉลี่ย</th><th className={th} style={{ minWidth: 140 }}>สัดส่วนผู้พัก</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.k} className={cn('border-b last:border-0', ins === r.k && 'bg-accent/60')}><td className={td}>{r.k}</td><td className={td + ' text-right tabular-nums'}>{r.total}</td><td className={td + ' text-right tabular-nums'}>{r.queue}</td><td className={td + ' text-right tabular-nums font-semibold'}>{r.occ}</td><td className={td + ' text-right tabular-nums'}>{r.wait ? fmtH(r.wait) : '–'}</td>
          <td className={td}><div className="h-2.5 w-full rounded-full bg-muted"><div className="h-2.5 rounded-full bg-primary" style={{ width: `${m.occ ? (r.occ / m.occ) * 100 : 0}%` }} /></div></td></tr>)}</tbody></table></div></Card>
    <div className="mt-4"><TableCard><table className="w-full">
      <thead className="border-b bg-muted/40"><tr><th className={th}>หอ</th><th className={th + ' text-right'}>ทั้งหมด</th><th className={th + ' text-right'}>มีผู้พัก</th><th className={th + ' text-right'}>ว่าง</th><th className={th + ' text-right'}>ครองเตียง</th></tr></thead>
      <tbody>{WARD_LIST.map((k) => { const R = allRooms.filter((r) => wardOf(r.id) === k && r.status !== 'maintenance' && r.status !== 'disabled'), o = R.filter((r) => r.status === 'occupied').length
        return <tr key={k} className="border-b last:border-0"><td className={td}>{wardName(k + '-')}</td><td className={td + ' text-right tabular-nums'}>{R.length}</td><td className={td + ' text-right tabular-nums'}>{o}</td><td className={td + ' text-right tabular-nums'}>{R.filter((r) => r.status === 'free').length}</td><td className={td + ' text-right tabular-nums'}>{R.length ? Math.round((o / R.length) * 100) : 0}%</td></tr> })}</tbody>
    </table></TableCard></div>
  </>)
}
