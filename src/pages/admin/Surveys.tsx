import * as React from 'react'
import { Download, Star, MessageSquare } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Kpi, PageHead, Empty } from '@/components/admin/common'
import { SURVEY_Q } from '@/lib/constants'
import { avg, downloadCSV, fmtT, iso } from '@/lib/format'
import type { Survey } from '@/lib/types'

export default function Surveys() {
  const [rows, setRows] = React.useState<Survey[] | null>(null)
  const [who, setWho] = React.useState('all')
  React.useEffect(() => { sb.from('surveys').select('*').order('created_at', { ascending: false }).limit(500).then(({ data }) => setRows((data || []) as Survey[])) }, [])
  const types = React.useMemo(() => Array.from(new Set((rows || []).map((r) => r.user_type))), [rows])
  const list = (rows || []).filter((r) => who === 'all' || r.user_type === who)
  const mean = SURVEY_Q.map((_, i) => avg(list.map((x) => +x.ratings?.[i] || 0).filter(Boolean)))
  const overall = avg(mean.filter(Boolean))
  if (!rows) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <PageHead title="ผลแบบสำรวจความพึงพอใจ" sub="คะแนนเฉลี่ยจากผู้ใช้ระบบจอง (เต็ม 5) และความคิดเห็นล่าสุด"
      right={<Button variant="outline" size="sm" disabled={!list.length} onClick={() => downloadCSV(`แบบสำรวจ-${iso(new Date())}.csv`, list.map((r) => ({ เวลา: r.created_at, ผู้ตอบ: r.user_type, ...Object.fromEntries(SURVEY_Q.map((q, i) => [q, r.ratings?.[i] ?? ''])), ความคิดเห็น: r.comment || '' })))}><Download className="h-4 w-4" /> ส่งออก CSV</Button>} />
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <Kpi label="ผู้ตอบแบบสำรวจ" value={list.length} icon={<MessageSquare className="h-5 w-5" />} />
      <Kpi label="คะแนนเฉลี่ยรวม" value={overall ? overall.toFixed(2) : '–'} sub="จาก 5" icon={<Star className="h-5 w-5" />} />
      <Card className="p-4"><label className="albl" htmlFor="who">กลุ่มผู้ตอบ</label><select id="who" className="afld" value={who} onChange={(e) => setWho(e.target.value)}><option value="all">ทั้งหมด</option>{types.map((t) => <option key={t}>{t}</option>)}</select></Card>
    </div>
    {!list.length ? <Empty>ยังไม่มีผู้ตอบแบบสำรวจ</Empty> : <>
      <Card className="mb-4 space-y-3 p-5">{SURVEY_Q.map((q, i) => (
        <div key={q}><div className="mb-1 flex justify-between text-sm"><span>{q}</span><b className="tabular-nums">{mean[i].toFixed(2)} / 5</b></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: (mean[i] / 5) * 100 + '%' }} /></div></div>))}</Card>
      <div className="grid gap-3 md:grid-cols-2">{list.filter((x) => x.comment).slice(0, 30).map((x) => (
        <Card key={x.id} className="p-4"><div className="text-xs text-muted-foreground">{x.user_type} · {fmtT(x.created_at)}</div><p className="mt-1 whitespace-pre-wrap text-sm">{x.comment}</p></Card>))}</div></>}
  </>)
}
