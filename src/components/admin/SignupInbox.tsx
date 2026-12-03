import * as React from 'react'
import { Check, X, UserCheck, UserX, Search, FileSpreadsheet, TriangleAlert, Upload } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card } from '@/components/ui/card'
import { toast } from '@/components/ui/toast'
import { useConfirm } from '@/components/ui/modal'
import { Empty, errMsg } from '@/components/admin/common'
import { ROLES } from '@/lib/constants'
import { fmtT } from '@/lib/format'
import type { Role } from '@/lib/types'

interface Roster { id: number; title: string | null; first_name: string; last_name: string; position: string | null; department: string | null; emp_type: string | null }
interface Req { id: number; user_id: string; username: string; title: string | null; first_name: string; last_name: string; position: string; department: string; usage_note: string; photo_path: string | null
  roster_id: number | null; status: 'pending' | 'approved' | 'rejected'; review_note: string | null; created_at: string; roster: Roster | null }
const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, '').toLowerCase()
const ST = { pending: ['รอตรวจสอบ', 'amber'], approved: ['อนุมัติแล้ว', 'green'], rejected: ['ไม่อนุมัติ', 'red'] } as const

/** คำขอสมัครใช้งาน: แอดมินเทียบกับรายชื่อบุคลากรของโรงพยาบาล แล้วอนุมัติ/ปฏิเสธ */
export function SignupInbox({ onChanged }: { onChanged: () => void }) {
  const [rows, setRows] = React.useState<Req[] | null>(null); const [f, setF] = React.useState<'pending' | 'approved' | 'rejected'>('pending')
  const [photos, setPhotos] = React.useState<Record<string, string>>({}); const { confirm, node } = useConfirm()
  const load = React.useCallback(async () => {
    const { data, error } = await sb.from('signup_requests').select('*, roster:staff_roster(*)').order('created_at', { ascending: false })
    if (error) { toast(errMsg(error), 'error'); setRows([]); return }
    const list = (data || []) as unknown as Req[]; setRows(list)
    const ph: Record<string, string> = {}
    await Promise.all(list.filter((r) => r.photo_path).map(async (r) => { const { data: u } = await sb.storage.from('signup-photos').createSignedUrl(r.photo_path!, 900); if (u?.signedUrl) ph[r.user_id] = u.signedUrl }))
    setPhotos(ph)
  }, [])
  React.useEffect(() => { load() }, [load])
  if (!rows) return <div className="h-40 animate-pulse rounded-2xl bg-muted" />
  const cnt = (s: string) => rows.filter((r) => r.status === s).length
  const list = rows.filter((r) => r.status === f)
  return (<>{node}
    <div className="mb-3 flex flex-wrap gap-1.5">{(Object.keys(ST) as (keyof typeof ST)[]).map((k) => (
      <button key={k} onClick={() => setF(k)} className={'rounded-full border px-3 py-1 text-sm transition ' + (f === k ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>{ST[k][0]} <span className="opacity-70">{cnt(k)}</span></button>))}</div>
    {!list.length ? <Empty>ไม่มีคำขอในสถานะนี้</Empty> : <div className="grid gap-3">{list.map((r) => <ReqCard key={r.id} r={r} photo={photos[r.user_id]} confirm={confirm} onDone={() => { load(); onChanged() }} />)}</div>}
  </>)
}

function ReqCard({ r, photo, confirm, onDone }: { r: Req; photo?: string; confirm: (m: string, t?: string, d?: boolean) => Promise<boolean>; onDone: () => void }) {
  const [role, setRole] = React.useState<Role>('staff'); const [note, setNote] = React.useState(''); const [busy, setBusy] = React.useState(false)
  const full = `${r.title || ''}${r.first_name} ${r.last_name}`
  const m = r.roster
  const posOk = m ? norm(m.position) === norm(r.position) : false; const depOk = m ? norm(m.department) === norm(r.department) : false
  async function review(approve: boolean) {
    if (approve && !m && !(await confirm(`ไม่พบชื่อ “${full}” ในรายชื่อบุคลากร ยืนยันอนุมัติหรือไม่? (ควรตรวจสอบด้วยวิธีอื่นก่อน)`, 'อนุมัติโดยไม่พบในรายชื่อ', true))) return
    if (!approve && !(await confirm(`ไม่อนุมัติคำขอของ ${full}?`, 'ไม่อนุมัติคำขอ', true))) return
    setBusy(true); const { data, error } = await sb.rpc('admin_review_signup', { p_id: r.id, p_approve: approve, p_role: role, p_note: note || null }); setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'รายการนี้อนุมัติไปแล้ว' : approve ? `อนุมัติ ${full} แล้ว (${ROLES[role]})` : 'บันทึกการไม่อนุมัติแล้ว', data === 'stale' ? 'warn' : 'success'); onDone()
  }
  return (
    <Card className="grid gap-4 p-4 sm:grid-cols-[96px_1fr]">
      <div className="grid h-24 w-24 place-items-center overflow-hidden rounded-xl border bg-muted text-2xl font-semibold text-muted-foreground">{photo ? <img src={photo} alt={`รูป ${full}`} className="h-full w-full object-cover" /> : r.first_name.charAt(0)}</div>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2"><b className="text-lg">{full}</b><Badge variant={ST[r.status][1] as 'amber'}>{ST[r.status][0]}</Badge>
          <span className="text-xs text-muted-foreground">ชื่อผู้ใช้ <span className="font-mono">{r.username}</span> · สมัครเมื่อ {fmtT(r.created_at)}</span></div>
        <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2"><div><span className="text-muted-foreground">ตำแหน่ง: </span>{r.position}</div><div><span className="text-muted-foreground">แผนก/กลุ่มงาน: </span>{r.department}</div>
          <div className="sm:col-span-2"><span className="text-muted-foreground">รายละเอียดการใช้งาน: </span>{r.usage_note}</div></div>
        {m ? (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-100">
            <div className="flex items-center gap-1.5 font-semibold"><UserCheck className="h-4 w-4" /> พบชื่อนี้ในรายชื่อบุคลากรของโรงพยาบาล</div>
            <div className="mt-1 grid gap-x-6 sm:grid-cols-2"><div>ตำแหน่งตามรายชื่อ: <b>{m.position || '–'}</b> {r.status === 'pending' && (posOk ? <Check className="inline h-4 w-4 text-emerald-600" /> : <span className="text-amber-700 dark:text-amber-300">(ไม่ตรงกับที่กรอก)</span>)}</div>
              <div>กลุ่มงานตามรายชื่อ: <b>{m.department || '–'}</b> {r.status === 'pending' && (depOk ? <Check className="inline h-4 w-4 text-emerald-600" /> : <span className="text-amber-700 dark:text-amber-300">(ไม่ตรงกับที่กรอก)</span>)}</div>
              {m.emp_type && <div>ประเภทการจ้าง: {m.emp_type}</div>}</div></div>
        ) : (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
            <div className="flex items-center gap-1.5 font-semibold"><TriangleAlert className="h-4 w-4" /> ไม่พบชื่อ-นามสกุลนี้ในรายชื่อบุคลากร</div>
            <p className="mt-0.5">อาจสะกดต่างจากทะเบียน หรือยังไม่ได้นำเข้ารายชื่อล่าสุด — ค้นหาในแท็บ “รายชื่อบุคลากร” หรือตรวจสอบกับต้นสังกัดก่อนอนุมัติ</p></div>)}
        {r.status === 'pending' ? (
          <div className="flex flex-wrap items-end gap-2">
            <div><label className="albl !text-xs">สิทธิ์ที่จะให้</label><select value={role} onChange={(e) => setRole(e.target.value as Role)} className="afld !h-9 !py-0 text-sm">{(Object.keys(ROLES) as Role[]).map((k) => <option key={k} value={k}>{ROLES[k]}</option>)}</select></div>
            <div className="min-w-[180px] flex-1"><label className="albl !text-xs">หมายเหตุ (ถ้าไม่อนุมัติ แจ้งเหตุผลให้ผู้สมัคร)</label><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="afld !h-9 text-sm" /></div>
            <Button size="sm" disabled={busy} onClick={() => review(true)}><Check className="h-4 w-4" /> อนุมัติ</Button>
            <Button size="sm" variant="outline" className="text-rose-600" disabled={busy} onClick={() => review(false)}><UserX className="h-4 w-4" /> ไม่อนุมัติ</Button>
          </div>) : r.review_note && <p className="text-sm text-muted-foreground">หมายเหตุ: {r.review_note}</p>}
      </div>
    </Card>)
}

/** รายชื่อบุคลากร: นำเข้าจากไฟล์ Excel (อ่านเฉพาะ คำนำหน้า/ชื่อ/นามสกุล/ตำแหน่ง/กลุ่มงาน/ประเภทการจ้าง — ไม่อ่านเลขบัตรประชาชน เบอร์โทร วันเกิด) */
export function RosterPanel() {
  const [total, setTotal] = React.useState<number | null>(null); const [q, setQ] = React.useState(''); const [hits, setHits] = React.useState<Roster[]>([])
  const [prep, setPrep] = React.useState<{ name: string; rows: Record<string, string>[] } | null>(null); const [busy, setBusy] = React.useState(false)
  const count = React.useCallback(() => { sb.from('staff_roster').select('id', { count: 'exact', head: true }).then(({ count: c }) => setTotal(c ?? 0)) }, [])
  React.useEffect(count, [count])
  React.useEffect(() => {
    const s = q.trim().replace(/[%,()]/g, ''); if (s.length < 2) { setHits([]); return undefined }
    const t = setTimeout(() => { sb.from('staff_roster').select('*').or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%`).limit(30).then(({ data }) => setHits((data || []) as Roster[])) }, 250)
    return () => clearTimeout(t)
  }, [q])

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
    try {
      const { readSheet } = await import('read-excel-file/browser')
      const data = (await readSheet(file)) as unknown[][]
      const cell = (v: unknown) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim())
      const hi = data.findIndex((r) => r.some((c) => cell(c) === 'ชื่อ') && r.some((c) => cell(c) === 'นามสกุล')); if (hi < 0) throw new Error('ไม่พบหัวตาราง “ชื่อ / นามสกุล” ในไฟล์')
      const H = data[hi].map((c) => cell(c)); const col = (...names: string[]) => H.findIndex((h) => names.some((n) => h === n || h.startsWith(n)))
      const iT = col('คำนำหน้า'), iF = col('ชื่อ'), iL = col('นามสกุล'), iP = col('ตำแหน่ง'), iD = col('กลุ่มงาน จ.18', 'กลุ่มงาน'), iE = col('ประเภทการจ้าง')
      const rows = data.slice(hi + 1).map((r) => ({ title: cell(r[iT]), first_name: cell(r[iF]), last_name: cell(r[iL]), position: cell(r[iP]), department: iD >= 0 ? cell(r[iD]) : '', emp_type: iE >= 0 ? cell(r[iE]) : '' })).filter((r) => r.first_name && r.last_name)
      if (!rows.length) throw new Error('ไม่พบข้อมูลบุคลากรในไฟล์')
      setPrep({ name: file.name, rows })
    } catch (err) { toast((err as Error).message || 'อ่านไฟล์ไม่สำเร็จ', 'error') }
  }
  async function doImport() {
    if (!prep) return; setBusy(true)
    const { data, error } = await sb.rpc('admin_import_roster', { p_rows: prep.rows, p_replace: true }); setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(`นำเข้ารายชื่อบุคลากร ${data} รายการแล้ว`); setPrep(null); count()
  }
  return (
    <div className="grid gap-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="flex items-center gap-2 font-semibold"><FileSpreadsheet className="h-5 w-5" /> รายชื่อบุคลากรสำหรับตรวจสอบผู้สมัคร</h3>
            <p className="text-sm text-muted-foreground">ในระบบขณะนี้ {total === null ? '…' : total.toLocaleString()} รายการ · นำเข้าไฟล์ใหม่จะแทนที่รายการเดิมทั้งหมด</p></div>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 text-sm font-medium hover:bg-accent"><Upload className="h-4 w-4" /> เลือกไฟล์ .xlsx<input type="file" accept=".xlsx" className="sr-only" onChange={pick} /></label>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">ระบบอ่านเฉพาะ คำนำหน้า · ชื่อ · นามสกุล · ตำแหน่ง · กลุ่มงาน · ประเภทการจ้าง จากไฟล์ในเบราว์เซอร์ของคุณ และส่งเฉพาะ 6 ช่องนี้ — ไม่อ่าน/ไม่เก็บเลขบัตรประชาชน เบอร์โทร และวันเกิด</p>
        {prep && <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border bg-muted/40 p-3 text-sm"><span>ไฟล์ <b>{prep.name}</b> พบ <b>{prep.rows.length.toLocaleString()}</b> รายการ</span>
          <Button size="sm" disabled={busy} onClick={doImport}>{busy ? 'กำลังนำเข้า…' : 'นำเข้า (แทนที่รายการเดิม)'}</Button><Button size="sm" variant="ghost" onClick={() => setPrep(null)}><X className="h-4 w-4" /> ยกเลิก</Button></div>}
      </Card>
      <div>
        <div className="relative mb-3 max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className="afld !pl-9" placeholder="ค้นหาชื่อหรือนามสกุล (อย่างน้อย 2 ตัว)" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหารายชื่อบุคลากร" /></div>
        {q.trim().length >= 2 && (hits.length ? (
          <Card className="divide-y">{hits.map((h) => <div key={h.id} className="grid gap-x-4 px-4 py-2.5 text-sm sm:grid-cols-[1.2fr_1.5fr_1.5fr]"><b>{h.title}{h.first_name} {h.last_name}</b><span>{h.position || '–'}</span><span className="text-muted-foreground">{h.department || '–'}{h.emp_type ? ` · ${h.emp_type}` : ''}</span></div>)}</Card>) : <Empty>ไม่พบรายชื่อที่ตรงกัน</Empty>)}
      </div>
    </div>)
}
