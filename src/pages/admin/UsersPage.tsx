import * as React from 'react'
import { Pencil, UserPlus, Search } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Modal } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { SignupInbox, RosterPanel } from '@/components/admin/SignupInbox'
import { Empty, PageHead, TableCard, Tabs, errMsg, inputCls, td, th } from '@/components/admin/common'
import { ROLES } from '@/lib/constants'
import type { Profile, Role } from '@/lib/types'

const ROLE_HINT: Record<Role, string> = { admin: 'ทุกเมนู + จัดการผู้ใช้/ตั้งค่า', staff: 'จัดการคิว/เตียงได้', director: 'ดูภาพรวมอย่างเดียว' }
export default function UsersPage() {
  const { user } = useAuth()
  const [rows, setRows] = React.useState<Profile[] | null>(null); const [tab, setTab] = React.useState('all'); const [q, setQ] = React.useState('')
  const [edit, setEdit] = React.useState<Profile | null>(null); const [busy, setBusy] = React.useState(false); const [help, setHelp] = React.useState(false)
  const [pending, setPending] = React.useState(0)
  const load = React.useCallback(() => { sb.from('profiles').select('*').order('role').then(({ data }) => setRows((data || []) as Profile[])); sb.from('signup_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending').then(({ count }) => setPending(count ?? 0)) }, [])
  React.useEffect(load, [load])
  const isOn = (u: Profile) => u.active !== false
  const list = (rows || []).filter((u) => (tab === 'all' || (tab === 'off' ? !isOn(u) : tab === 'on' ? isOn(u) : u.role === tab)) &&
    (!q.trim() || [u.name, u.username].some((v) => (v || '').toLowerCase().includes(q.trim().toLowerCase()))))
  const cnt = (k: string) => (rows || []).filter((u) => k === 'all' || (k === 'off' ? !isOn(u) : k === 'on' ? isOn(u) : u.role === k)).length
  async function save() {
    if (!edit) return; setBusy(true)
    const { error } = await sb.rpc('admin_update_profile', { p_id: edit.id, p_name: (edit.name || '').trim(), p_role: edit.role, p_active: edit.active !== false })
    setBusy(false); if (error) return toast(errMsg(error), 'error')
    toast('บันทึกผู้ใช้แล้ว'); setEdit(null); load()
  }
  if (!rows) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <PageHead title="ผู้ใช้งาน" sub="กำหนดบทบาท เปิด/ระงับการใช้งานบัญชี มีผลทันทีในการเข้าระบบครั้งถัดไป"
      right={<Button variant="outline" size="sm" onClick={() => setHelp(true)}><UserPlus className="h-4 w-4" /> วิธีเพิ่มผู้ใช้ใหม่</Button>} />
    <Tabs value={tab} onChange={setTab} tabs={[['all', 'ทั้งหมด', cnt('all')], ['on', 'ใช้งานอยู่', cnt('on')], ['off', 'ถูกระงับ', cnt('off')], ['admin', 'แอดมิน', cnt('admin')], ['staff', 'เจ้าหน้าที่', cnt('staff')], ['director', 'ผู้บริหาร', cnt('director')], ['req', 'คำขอสมัคร', pending], ['roster', 'รายชื่อบุคลากร']]} />
    {tab === 'req' ? <SignupInbox onChanged={load} /> : tab === 'roster' ? <RosterPanel /> : <>
    <div className="relative mb-3 max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className={inputCls + ' !pl-9'} placeholder="ค้นหาชื่อ / ชื่อผู้ใช้" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" /></div>
    {!list.length ? <Empty>ไม่พบผู้ใช้</Empty> : (
      <TableCard><table className="w-full"><thead className="border-b bg-muted/40"><tr>{['ผู้ใช้', 'บทบาท', 'สถานะ', ''].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y">{list.map((u) => (
          <tr key={u.id} className="hover:bg-muted/30">
            <td className={td}><div className="flex items-center gap-3"><Avatar className="h-9 w-9"><AvatarFallback className="bg-primary/15 font-semibold text-primary">{(u.name || u.username || '?').charAt(0)}</AvatarFallback></Avatar>
              <div><b>{u.name || '–'}</b>{u.id === user?.id && <Badge variant="secondary" className="ml-2">คุณ</Badge>}<div className="text-xs text-muted-foreground">{u.username}{u.position ? ` · ${u.position}` : ''}{u.department ? ` · ${u.department}` : ''}</div></div></div></td>
            <td className={td}>{ROLES[u.role]}<div className="text-xs text-muted-foreground">{ROLE_HINT[u.role]}</div></td>
            <td className={td}><Badge variant={isOn(u) ? 'green' : 'red'}>{isOn(u) ? 'ใช้งานอยู่' : 'ถูกระงับ'}</Badge></td>
            <td className={td + ' text-right'}><Button size="sm" variant="outline" onClick={() => setEdit({ ...u })}><Pencil className="h-3.5 w-3.5" /> แก้ไข</Button></td></tr>))}</tbody></table></TableCard>)}
    <Modal open={!!edit} onClose={() => setEdit(null)} title="แก้ไขผู้ใช้" footer={<><Button variant="outline" onClick={() => setEdit(null)}>ยกเลิก</Button><Button onClick={save} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</Button></>}>
      {edit && <div className="grid gap-3">
        <div><label className="albl">ชื่อ-สกุล</label><input className="afld" value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
        <div><label className="albl">บทบาท</label><select className="afld" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>{(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r]} — {ROLE_HINT[r]}</option>)}</select></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> เปิดใช้งานบัญชีนี้</label>
        {edit.id === user?.id && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">นี่คือบัญชีของคุณ ระบบไม่อนุญาตให้ลดสิทธิ์หรือระงับตนเอง</p>}</div>}
    </Modal>
    <Modal open={help} onClose={() => setHelp(false)} title="เพิ่มผู้ใช้ใหม่" footer={<Button onClick={() => setHelp(false)}>เข้าใจแล้ว</Button>}>
      <ol className="list-decimal space-y-2 pl-5 text-sm"><li><b>แนะนำ:</b> ให้ผู้ใช้กด “สมัครเข้าใช้งาน” ที่หน้าเข้าสู่ระบบ แล้วอนุมัติในแท็บ “คำขอสมัคร” (ไม่ต้องทำขั้นตอนด้านล่าง)</li><li>หรือสร้างเอง: Supabase → <b>Authentication → Users → Add user</b> ใส่อีเมลในรูป <code className="rounded bg-muted px-1">ชื่อผู้ใช้@bed.sansai.local</code> และรหัสผ่าน</li>
        <li>ไปที่ <b>Table Editor → profiles</b> เพิ่มแถว: <code className="rounded bg-muted px-1">id</code> = UID ของผู้ใช้, <code className="rounded bg-muted px-1">username</code>, <code className="rounded bg-muted px-1">name</code>, <code className="rounded bg-muted px-1">role</code></li>
        <li>กลับมาหน้านี้เพื่อปรับบทบาทหรือระงับบัญชีได้ทันที</li></ol>
      <p className="mt-3 text-xs text-muted-foreground">ไม่สร้างบัญชีจากหน้าเว็บ เพราะต้องใช้ service_role key ซึ่งห้ามอยู่ฝั่งเบราว์เซอร์</p>
    </Modal></>}</>)
}
