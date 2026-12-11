import * as React from 'react'
import { Pencil, UserPlus, Search, Camera, Trash2 } from 'lucide-react'
import { sb, inSandbox } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Modal } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { SignupInbox, RosterPanel } from '@/components/admin/SignupInbox'
import { PROFILE_ERR, TITLE_OPTS, squareJpeg } from '@/components/admin/MyProfile'
import { Empty, PageHead, TableCard, Tabs, errMsg, inputCls, td, th } from '@/components/admin/common'
import { ROLES } from '@/lib/constants'
import type { Profile, Role } from '@/lib/types'
import { WARD_LIST } from '@/lib/wards'

const ROLE_HINT: Record<Role, string> = { admin: 'ทุกเมนู + จัดการผู้ใช้/ตั้งค่า', staff: 'จัดห้อง/จัดการคิวและเตียงได้ทุกรายการ', booker: 'จองได้อย่างเดียว · ดูเตียงว่าง · แก้ไข/ลบเฉพาะรายการที่ตนจอง', director: 'ดูภาพรวมอย่างเดียว' }
export default function UsersPage() {
  const { user, reload } = useAuth()
  const [rows, setRows] = React.useState<Profile[] | null>(null); const [tab, setTab] = React.useState('all'); const [q, setQ] = React.useState('')
  const [edit, setEdit] = React.useState<Profile | null>(null); const [busy, setBusy] = React.useState(false); const [help, setHelp] = React.useState(false)
  const [pending, setPending] = React.useState(0)
  const [photos, setPhotos] = React.useState<Record<string, string>>({})
  const [depts, setDepts] = React.useState<string[]>([])
  const [file, setFile] = React.useState<File | null>(null); const [preview, setPreview] = React.useState(''); const [removeOld, setRemoveOld] = React.useState(false)
  React.useEffect(() => { if (inSandbox()) return; sb.rpc('public_departments').then(({ data }) => setDepts((data as string[]) || [])) }, [])
  React.useEffect(() => { if (!file) { setPreview(''); return undefined } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u) }, [file])
  const openEdit = (u: Profile) => { setFile(null); setRemoveOld(false); setEdit({ ...u }) }
  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast('รองรับเฉพาะรูป JPG / PNG / WebP', 'error')
    if (f.size > 8 * 1024 * 1024) return toast('ไฟล์ใหญ่เกิน 8 MB', 'error')
    setFile(f); setRemoveOld(false)
  }
  const load = React.useCallback(() => { sb.from('profiles').select('*').order('role').then(({ data }) => {
      const list = (data || []) as Profile[]; setRows(list)
      const paths = Array.from(new Set(list.map((u) => u.photo_path).filter((x): x is string => !!x)))
      if (!paths.length || inSandbox()) { setPhotos({}); return }
      // รูปโปรไฟล์อยู่ใน bucket ส่วนตัว signup-photos → ขอลิงก์ชั่วคราวทีเดียวทั้งชุด (แอดมินอ่านได้ทุกคน)
      sb.storage.from('signup-photos').createSignedUrls(paths, 3600).then(({ data: urls }) => {
        const m: Record<string, string> = {}; (urls || []).forEach((x) => { if (x.path && x.signedUrl) m[x.path] = x.signedUrl }); setPhotos(m)
      })
    }); sb.from('signup_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending').then(({ count }) => setPending(count ?? 0)) }, [])
  React.useEffect(load, [load])
  const isOn = (u: Profile) => u.active !== false
  const list = (rows || []).filter((u) => (tab === 'all' || (tab === 'off' ? !isOn(u) : tab === 'on' ? isOn(u) : u.role === tab)) &&
    (!q.trim() || [u.name, u.username].some((v) => (v || '').toLowerCase().includes(q.trim().toLowerCase()))))
  const cnt = (k: string) => (rows || []).filter((u) => k === 'all' || (k === 'off' ? !isOn(u) : k === 'on' ? isOn(u) : u.role === k)).length
  async function save() {
    if (!edit) return
    const nm = (edit.name || '').trim(); if (nm.length < 2) return toast('กรุณากรอกชื่อ-สกุล (อย่างน้อย 2 ตัวอักษร)', 'error')
    const em = (edit.contact_email || '').trim().toLowerCase(); if (em && !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(em)) return toast('รูปแบบอีเมลไม่ถูกต้อง', 'error')
    setBusy(true)
    try {
      let path: string | null = null
      if (file && !inSandbox()) {
        const p = `${edit.id}/avatar.jpg`
        const { error: e1 } = await sb.storage.from('signup-photos').upload(p, await squareJpeg(file), { upsert: true, contentType: 'image/jpeg', cacheControl: '60' })
        if (e1) throw new Error('อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง'); path = p
      }
      const { error } = await sb.rpc('admin_update_profile_full', {
        p_id: edit.id, p_name: nm, p_role: edit.role, p_active: edit.active !== false,
        p_title: edit.title || '', p_position: edit.position || '', p_dept: edit.department || '', p_usage: edit.usage_note || '',
        p_email: em, p_photo: path, p_clear_photo: removeOld && !file })
      if (error) throw new Error(PROFILE_ERR[error.message] || errMsg(error))
      const { error: eu } = await sb.rpc('admin_set_user_unit', { p_id: edit.id, p_unit: edit.unit || '' })
      if (eu) throw new Error(errMsg(eu))
      toast(file && inSandbox() ? 'บันทึกแล้ว (Sandbox ไม่เก็บรูปจริง)' : 'บันทึกผู้ใช้แล้ว'); const self = edit.id === user?.id; setEdit(null); load(); if (self) await reload()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  if (!rows) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <PageHead title="ผู้ใช้งาน" sub="กำหนดบทบาท เปิด/ระงับการใช้งานบัญชี มีผลทันทีในการเข้าระบบครั้งถัดไป"
      right={<Button variant="outline" size="sm" onClick={() => setHelp(true)}><UserPlus className="h-4 w-4" /> วิธีเพิ่มผู้ใช้ใหม่</Button>} />
    <Tabs value={tab} onChange={setTab} tabs={[['all', 'ทั้งหมด', cnt('all')], ['on', 'ใช้งานอยู่', cnt('on')], ['off', 'ถูกระงับ', cnt('off')], ['admin', 'แอดมิน', cnt('admin')], ['staff', 'ผู้จัดการเตียง', cnt('staff')], ['booker', 'จุดจอง', cnt('booker')], ['director', 'ผู้บริหาร', cnt('director')], ['req', 'คำขอสมัคร', pending], ['roster', 'รายชื่อบุคลากร']]} />
    {tab === 'req' ? <SignupInbox onChanged={load} /> : tab === 'roster' ? <RosterPanel /> : <>
    <div className="relative mb-3 max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className={inputCls + ' !pl-9'} placeholder="ค้นหาชื่อ / ชื่อผู้ใช้" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" /></div>
    {!list.length ? <Empty>ไม่พบผู้ใช้</Empty> : (
      <TableCard><table className="w-full"><thead className="border-b bg-muted/40"><tr>{['ผู้ใช้', 'บทบาท', 'สถานะ', ''].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y">{list.map((u) => (
          <tr key={u.id} className="hover:bg-muted/30">
            <td className={td}><div className="flex items-center gap-3"><Avatar className="h-9 w-9">{u.photo_path && photos[u.photo_path] && <AvatarImage src={photos[u.photo_path]} alt={u.name || u.username || ''} className="object-cover" />}<AvatarFallback className="bg-primary/15 font-semibold text-primary">{(u.name || u.username || '?').charAt(0)}</AvatarFallback></Avatar>
              <div><b>{u.name || '–'}</b>{u.id === user?.id && <Badge variant="secondary" className="ml-2">คุณ</Badge>}<div className="text-xs text-muted-foreground">{u.username}{u.position ? ` · ${u.position}` : ''}{u.department ? ` · ${u.department}` : ''}</div></div></div></td>
            <td className={td}>{ROLES[u.role]}<div className="text-xs text-muted-foreground">{ROLE_HINT[u.role]}</div></td>
            <td className={td}><Badge variant={isOn(u) ? 'green' : 'red'}>{isOn(u) ? 'ใช้งานอยู่' : 'ถูกระงับ'}</Badge></td>
            <td className={td + ' text-right'}><Button size="sm" variant="outline" onClick={() => openEdit(u)}><Pencil className="h-3.5 w-3.5" /> แก้ไข</Button></td></tr>))}</tbody></table></TableCard>)}
    <Modal wide open={!!edit} onClose={() => !busy && setEdit(null)} title="แก้ไขผู้ใช้" footer={<><Button variant="outline" onClick={() => setEdit(null)}>ยกเลิก</Button><Button onClick={save} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</Button></>}>
      {edit && (() => { const shown = file ? preview : removeOld ? '' : (edit.photo_path ? photos[edit.photo_path] || '' : ''); return <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-4 sm:col-span-3">
          <Avatar className="h-20 w-20">{shown && <AvatarImage src={shown} alt="รูปโปรไฟล์" className="object-cover" />}<AvatarFallback className="bg-primary/15 text-2xl font-semibold text-primary">{(edit.name || edit.username || '?').charAt(0)}</AvatarFallback></Avatar>
          <div className="space-y-2 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 hover:bg-accent"><Camera className="h-4 w-4" />{shown ? 'เปลี่ยนรูป' : 'เลือกรูป'}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} /></label>
            {(shown || edit.photo_path) && <button type="button" onClick={() => { setFile(null); setRemoveOld(true) }} className="flex items-center gap-1 text-xs text-destructive"><Trash2 className="h-3.5 w-3.5" /> ลบรูป</button>}
            <p className="text-xs text-muted-foreground">JPG/PNG/WebP ไม่เกิน 8 MB · ระบบครอปเป็นสี่เหลี่ยมจัตุรัสและย่อให้อัตโนมัติ</p></div></div>
        <div><label className="albl">คำนำหน้า</label><select className="afld" value={edit.title || ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })}><option value="">—</option>{TITLE_OPTS.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="albl">ชื่อ-สกุล <b className="text-destructive">*</b></label><input className="afld" maxLength={120} value={edit.name || ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
        <div className="sm:col-span-3"><label className="albl">ตำแหน่ง</label><input className="afld" maxLength={160} placeholder="เช่น พยาบาลวิชาชีพชำนาญการ" value={edit.position || ''} onChange={(e) => setEdit({ ...edit, position: e.target.value })} /></div>
        <div className="sm:col-span-3"><label className="albl">แผนก / กลุ่มงาน</label><input className="afld" maxLength={160} list="users-dept-list" placeholder="เลือกจากรายการ หรือพิมพ์เอง" value={edit.department || ''} onChange={(e) => setEdit({ ...edit, department: e.target.value })} /><datalist id="users-dept-list">{depts.map((d) => <option key={d} value={d} />)}</datalist></div>
        <div className="sm:col-span-3"><label className="albl">รายละเอียดการใช้งาน</label><textarea className="afld !h-auto py-2" rows={3} maxLength={600} value={edit.usage_note || ''} onChange={(e) => setEdit({ ...edit, usage_note: e.target.value })} /></div>
        <div className="sm:col-span-3"><label className="albl">อีเมล (ใช้รับลิงก์รีเซ็ตรหัสผ่าน)</label><input type="email" className="afld" maxLength={254} placeholder="name@example.com" value={edit.contact_email || ''} onChange={(e) => setEdit({ ...edit, contact_email: e.target.value })} />
          {!edit.contact_email && <p className="mt-1 text-xs text-amber-600">ยังไม่ได้ตั้งอีเมล — ผู้ใช้จะรีเซ็ตรหัสผ่านเองไม่ได้</p>}</div>
        <div className="sm:col-span-3 border-t pt-3 text-sm font-semibold">บัญชีและสิทธิ์</div>
        <div><label className="albl">ชื่อผู้ใช้</label><input className="afld" value={edit.username || ''} readOnly disabled title="แก้ชื่อผู้ใช้ไม่ได้ (ผูกกับบัญชีเข้าสู่ระบบ)" /></div>
        <div className="sm:col-span-2"><label className="albl">บทบาท</label><select className="afld" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>{(Object.keys(ROLES) as Role[]).map((r) => <option key={r} value={r}>{ROLES[r]} — {ROLE_HINT[r]}</option>)}</select></div>
        <div className="sm:col-span-3"><label className="albl">หอประจำ (ตัวกรองอัตโนมัติของเจ้าหน้าที่)</label><select className="afld" value={edit.unit || ''} onChange={(e) => setEdit({ ...edit, unit: e.target.value || null })}><option value="">ส่วนกลาง — เลือกดูได้ทุกหอ</option>{WARD_LIST.map((w) => <option key={w} value={w}>{w} · {w.startsWith('MB') ? 'ตึกแสงเดือน (อายุรกรรม)' : 'ตึก 7 ชั้น'}</option>)}</select></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" checked={edit.active !== false} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> เปิดใช้งานบัญชีนี้</label>
        {edit.id === user?.id && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 sm:col-span-3 dark:bg-amber-500/10 dark:text-amber-300">นี่คือบัญชีของคุณ ระบบไม่อนุญาตให้ลดสิทธิ์หรือระงับตนเอง</p>}</div> })()}
    </Modal>
    <Modal open={help} onClose={() => setHelp(false)} title="เพิ่มผู้ใช้ใหม่" footer={<Button onClick={() => setHelp(false)}>เข้าใจแล้ว</Button>}>
      <ol className="list-decimal space-y-2 pl-5 text-sm"><li><b>แนะนำ:</b> ให้ผู้ใช้กด “สมัครเข้าใช้งาน” ที่หน้าเข้าสู่ระบบ แล้วอนุมัติในแท็บ “คำขอสมัคร” (ไม่ต้องทำขั้นตอนด้านล่าง)</li><li>หรือสร้างเอง: Supabase → <b>Authentication → Users → Add user</b> ใส่อีเมลในรูป <code className="rounded bg-muted px-1">ชื่อผู้ใช้@bed.sansai.local</code> และรหัสผ่าน</li>
        <li>ไปที่ <b>Table Editor → profiles</b> เพิ่มแถว: <code className="rounded bg-muted px-1">id</code> = UID ของผู้ใช้, <code className="rounded bg-muted px-1">username</code>, <code className="rounded bg-muted px-1">name</code>, <code className="rounded bg-muted px-1">role</code></li>
        <li>กลับมาหน้านี้เพื่อปรับบทบาทหรือระงับบัญชีได้ทันที</li></ol>
      <p className="mt-3 text-xs text-muted-foreground">ไม่สร้างบัญชีจากหน้าเว็บ เพราะต้องใช้ service_role key ซึ่งห้ามอยู่ฝั่งเบราว์เซอร์</p>
    </Modal></>}</>)
}
