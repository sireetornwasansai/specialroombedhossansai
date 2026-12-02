import * as React from 'react'
import { Download, Search, RefreshCw } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Empty, PageHead, TableCard, inputCls, td, th } from '@/components/admin/common'
import { downloadCSV, iso } from '@/lib/format'
import { ROLES } from '@/lib/constants'
import type { AuditRow, Role } from '@/lib/types'

const PAGE = 100
export default function Audit() {
  const [rows, setRows] = React.useState<AuditRow[] | null>(null); const [q, setQ] = React.useState(''); const [role, setRole] = React.useState('all')
  const [from, setFrom] = React.useState(iso(new Date(Date.now() - 7 * 864e5))); const [to, setTo] = React.useState(iso(new Date())); const [limit, setLimit] = React.useState(PAGE)
  const load = React.useCallback(async () => {
    const { data } = await sb.from('audit_log').select('*').gte('at', from + 'T00:00:00+07:00').lte('at', to + 'T23:59:59+07:00').order('at', { ascending: false }).limit(2000)
    setRows((data || []) as AuditRow[])
  }, [from, to])
  React.useEffect(() => { load() }, [load])
  React.useEffect(() => {
    const ch = sb.channel('rt-audit').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit_log' }, (p) => setRows((r) => (r ? [p.new as AuditRow, ...r] : r))).subscribe()
    return () => { sb.removeChannel(ch) }
  }, [])
  const list = React.useMemo(() => {
    const s = q.trim().toLowerCase()
    return (rows || []).filter((r) => (role === 'all' || r.actor_role === role) && (!s || [r.actor_name, r.action, r.entity, r.entity_id, r.detail].some((v) => (v || '').toLowerCase().includes(s))))
  }, [rows, q, role])
  const dt = (t: string) => new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  if (!rows) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <PageHead title="ประวัติการใช้งานระบบ" sub="บันทึกการเข้าสู่ระบบ การเปลี่ยนสถานะเตียง/คิว การตั้งค่า และการจัดการผู้ใช้ — อัปเดตแบบเรียลไทม์ ลบหรือแก้ไขไม่ได้"
      right={<div className="flex gap-2"><Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4" /> รีเฟรช</Button>
        <Button variant="outline" size="sm" disabled={!list.length} onClick={() => downloadCSV(`audit-${from}_${to}.csv`, list.map((r) => ({ เวลา: r.at, ผู้ใช้: r.actor_name || '', บทบาท: r.actor_role || '', การกระทำ: r.action, รายการ: r.entity || '', รหัส: r.entity_id || '', รายละเอียด: r.detail || '' })))}><Download className="h-4 w-4" /> ส่งออก CSV</Button></div>} />
    <div className="mb-3 flex flex-wrap items-end gap-2">
      <div className="relative min-w-[220px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className={inputCls + ' !pl-9'} placeholder="ค้นหา ผู้ใช้ / การกระทำ / รหัส" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" /></div>
      <div><label className="albl">ตั้งแต่</label><input type="date" className="afld" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
      <div><label className="albl">ถึง</label><input type="date" className="afld" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></div>
      <div><label className="albl">บทบาท</label><select className="afld" value={role} onChange={(e) => setRole(e.target.value)}><option value="all">ทั้งหมด</option>{(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</select></div>
    </div>
    {!list.length ? <Empty>ไม่พบบันทึกในช่วงที่เลือก</Empty> : <>
      <TableCard><table className="w-full"><thead className="border-b bg-muted/40"><tr>{['เวลา', 'ผู้ใช้', 'การกระทำ', 'รายการ', 'รายละเอียด'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y">{list.slice(0, limit).map((r) => (
          <tr key={r.id} className="hover:bg-muted/30"><td className={td + ' whitespace-nowrap text-xs'}>{dt(r.at)}</td>
            <td className={td}>{r.actor_name || '–'}{r.actor_role && <Badge variant="secondary" className="ml-2">{ROLES[r.actor_role as Role] || r.actor_role}</Badge>}</td>
            <td className={td}>{r.action}</td><td className={td + ' text-xs text-muted-foreground'}>{[r.entity, r.entity_id].filter(Boolean).join(' · ') || '–'}</td><td className={td + ' text-xs text-muted-foreground'}>{r.detail || ''}</td></tr>))}</tbody></table></TableCard>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground"><span>แสดง {Math.min(limit, list.length)} จาก {list.length} รายการ</span>
        {list.length > limit && <Button variant="outline" size="sm" onClick={() => setLimit(limit + PAGE)}>แสดงเพิ่ม</Button>}</div></>}
  </>)
}
