import * as React from 'react'
import { Download, Printer, BedDouble, Clock, Users, Star } from 'lucide-react'
import { sb, CFG } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Kpi, PageHead, TableCard, td, th } from '@/components/admin/common'
import { avg, downloadCSV, fmtH, H, iso, ts } from '@/lib/format'
import { BOOKING_STATUS, SURVEY_Q } from '@/lib/constants'
import type { Booking, OccPoint, Survey } from '@/lib/types'

export default function Reports() {
  const { rooms } = useStaffData(); const { map } = useRoomTypes()
  const [from, setFrom] = React.useState(iso(new Date(Date.now() - 29 * 864e5))); const [to, setTo] = React.useState(iso(new Date()))
  const [b, setB] = React.useState<Booking[]>([]); const [o, setO] = React.useState<OccPoint[]>([]); const [sv, setSv] = React.useState<Survey[]>([]); const [loading, setLoading] = React.useState(true)
  React.useEffect(() => {
    let alive = true; setLoading(true)
    const a = from + 'T00:00:00+07:00', z = to + 'T23:59:59+07:00'
    Promise.all([
      sb.from('bookings').select('*').gte('created_at', a).lte('created_at', z).order('created_at').limit(5000),
      sb.from('occupancy_log').select('at,total,occupied').gte('at', a).lte('at', z).order('at').limit(20000),
      sb.from('surveys').select('*').gte('created_at', a).lte('created_at', z).limit(2000),
    ]).then(([x, y, w]) => { if (!alive) return; setB((x.data || []) as Booking[]); setO((y.data || []) as OccPoint[]); setSv((w.data || []) as Survey[]); setLoading(false) })
    return () => { alive = false }
  }, [from, to])

  const m = React.useMemo(() => {
    const adm = b.filter((x) => x.admitted_at), pts = o.filter((p) => p.total > 0).map((p) => (p.occupied / p.total) * 100)
    const byType = Object.entries(b.reduce<Record<string, Booking[]>>((acc, x) => { (acc[x.room_type] ||= []).push(x); return acc }, {}))
    return {
      total: b.length, adm: adm.length, cancelled: b.filter((x) => x.status === 'cancelled').length,
      wait: avg(adm.map((x) => (ts(x.admitted_at) - ts(x.created_at)) / H)), occ: avg(pts), above: pts.length ? Math.round((pts.filter((p) => p >= CFG.TARGET).length / pts.length) * 100) : 0,
      score: avg(sv.flatMap((s) => (s.ratings || []).map(Number).filter(Boolean))),
      byType: byType.map(([k, v]) => ({ k, n: v.length, adm: v.filter((x) => x.admitted_at).length, wait: avg(v.filter((x) => x.admitted_at).map((x) => (ts(x.admitted_at) - ts(x.created_at)) / H)) })),
      byStatus: (Object.keys(BOOKING_STATUS) as (keyof typeof BOOKING_STATUS)[]).map((k) => [k, b.filter((x) => x.status === k).length] as const),
    }
  }, [b, o, sv])
  const name = (k: string) => map[k]?.name || (k === 'doctor' ? 'ให้แพทย์พิจารณา' : k)
  const sfx = `${from}_${to}`
  const ex = {
    bookings: () => downloadCSV(`รายงานการจอง-${sfx}.csv`, b.map((x) => ({ รหัส: x.code, ผู้ป่วย: x.patient, HN: x.hn || '', โทร: x.phone || '', ประเภทห้อง: name(x.room_type), ห้อง: x.room_id || '', สิทธิ์: x.insurance || '', วันนัด: x.expected_date, สถานะ: BOOKING_STATUS[x.status][0], สร้างเมื่อ: x.created_at, อนุมัติ: x.approved_at || '', จัดห้อง: x.assigned_at || '', เข้าพัก: x.admitted_at || '', ข้อมูลจำลอง: x.is_demo ? 'ใช่' : '' }))),
    occ: () => downloadCSV(`อัตราครองเตียง-${sfx}.csv`, o.map((p) => ({ เวลา: p.at, เตียงทั้งหมด: p.total, มีผู้พัก: p.occupied, ร้อยละ: p.total ? ((p.occupied / p.total) * 100).toFixed(1) : '' }))),
    rooms: () => downloadCSV(`สถานะห้อง-${iso(new Date())}.csv`, rooms.map((r) => ({ ห้อง: r.id, ประเภท: name(r.type), สถานะ: r.status, ตั้งแต่: r.since }))),
    surveys: () => downloadCSV(`แบบสำรวจ-${sfx}.csv`, sv.map((s) => ({ เวลา: s.created_at, ผู้ตอบ: s.user_type, ...Object.fromEntries(SURVEY_Q.map((q, i) => [q, s.ratings?.[i] ?? ''])), ความคิดเห็น: s.comment || '' }))),
  }
  return (<>
    <PageHead title="รายงาน/ส่งออก" sub="สรุปตัวชี้วัดตามช่วงวันที่ พร้อมส่งออก CSV (เปิดใน Excel ได้ ภาษาไทยไม่เพี้ยน) หรือพิมพ์เป็น PDF"
      right={<Button variant="outline" size="sm" className="no-print" onClick={() => print()}><Printer className="h-4 w-4" /> พิมพ์ / PDF</Button>} />
    <div className="no-print mb-4 flex flex-wrap items-end gap-2">
      <div><label className="albl">ตั้งแต่</label><input type="date" className="afld" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
      <div><label className="albl">ถึง</label><input type="date" className="afld" value={to} min={from} max={iso(new Date())} onChange={(e) => setTo(e.target.value)} /></div>
      {[['7 วัน', 6], ['30 วัน', 29], ['90 วัน', 89]].map(([l, d]) => <Button key={l as string} size="sm" variant="ghost" onClick={() => { setFrom(iso(new Date(Date.now() - (d as number) * 864e5))); setTo(iso(new Date())) }}>{l}</Button>)}</div>
    <p className="mb-3 hidden text-sm print:block">ช่วงวันที่ {from} ถึง {to}</p>
    {loading ? <div className="h-40 animate-pulse rounded-2xl bg-muted" /> : <>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="การจองทั้งหมด" value={m.total} sub={`เข้าพัก ${m.adm} · ยกเลิก ${m.cancelled}`} icon={<Users className="h-5 w-5" />} />
        <Kpi label="รอเข้าพักเฉลี่ย" value={m.adm ? fmtH(m.wait) : '–'} sub="จากจอง → เข้าพัก" icon={<Clock className="h-5 w-5" />} />
        <Kpi label="ครองเตียงเฉลี่ย" value={o.length ? m.occ.toFixed(0) + '%' : '–'} sub={o.length ? `ถึงเป้า ${CFG.TARGET}% ${m.above}% ของเวลา` : 'ยังไม่มีประวัติ'} icon={<BedDouble className="h-5 w-5" />} />
        <Kpi label="ความพึงพอใจ" value={m.score ? m.score.toFixed(2) : '–'} sub={`${sv.length} ผู้ตอบ · เต็ม 5`} icon={<Star className="h-5 w-5" />} /></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5"><h2 className="mb-3 font-semibold">ตามสถานะ</h2><div className="space-y-2">{m.byStatus.map(([k, n]) => (
          <div key={k}><div className="mb-1 flex justify-between text-sm"><span>{BOOKING_STATUS[k][0]}</span><b className="tabular-nums">{n}</b></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: (m.total ? (n / m.total) * 100 : 0) + '%' }} /></div></div>))}</div></Card>
        <TableCard><table className="w-full"><thead className="border-b bg-muted/40"><tr>{['ประเภทห้อง', 'จอง', 'เข้าพัก', 'รอเฉลี่ย'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y">{m.byType.length ? m.byType.map((r) => <tr key={r.k}><td className={td}>{name(r.k)}</td><td className={td}>{r.n}</td><td className={td}>{r.adm}</td><td className={td}>{r.adm ? fmtH(r.wait) : '–'}</td></tr>) : <tr><td className={td + ' text-muted-foreground'} colSpan={4}>ไม่มีข้อมูลในช่วงนี้</td></tr>}</tbody></table></TableCard></div>
      <Card className="no-print mt-4 p-5"><h2 className="mb-3 font-semibold">ส่งออกข้อมูล (CSV)</h2><div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={ex.bookings} disabled={!b.length}><Download className="h-4 w-4" /> การจอง ({b.length})</Button>
        <Button variant="outline" onClick={ex.occ} disabled={!o.length}><Download className="h-4 w-4" /> อัตราครองเตียง ({o.length})</Button>
        <Button variant="outline" onClick={ex.rooms} disabled={!rooms.length}><Download className="h-4 w-4" /> สถานะห้องปัจจุบัน ({rooms.length})</Button>
        <Button variant="outline" onClick={ex.surveys} disabled={!sv.length}><Download className="h-4 w-4" /> แบบสำรวจ ({sv.length})</Button></div></Card></>}
  </>)
}
