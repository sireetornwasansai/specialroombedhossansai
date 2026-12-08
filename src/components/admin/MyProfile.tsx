import * as React from 'react'
import { Camera, Trash2, Loader2 } from 'lucide-react'
import { sb, inSandbox } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { Modal } from '@/components/ui/modal'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/components/ui/toast'
import { ROLES, TITLES } from '@/lib/constants'

export const PROFILE_ERR: Record<string, string> = {
  'bad email': 'รูปแบบอีเมลไม่ถูกต้อง', 'bad name': 'กรุณากรอกชื่อที่แสดง (2–120 ตัวอักษร)', 'bad position': 'ตำแหน่ง/แผนกยาวเกินกำหนด', 'bad photo': 'รูปไม่ถูกต้อง ลองเลือกรูปใหม่',
  'bad usage': 'รายละเอียดการใช้งานยาวเกิน 600 ตัวอักษร', 'bad role': 'บทบาทไม่ถูกต้อง', 'cannot demote self': 'ไม่อนุญาตให้ลดสิทธิ์หรือระงับบัญชีตนเอง', 'not found': 'ไม่พบผู้ใช้นี้',
  forbidden: 'บัญชีนี้ไม่มีสิทธิ์แก้ไขข้อมูล', 'login required': 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่',
}
export const TITLE_OPTS = [...TITLES, 'พญ.', 'นพ.', 'ทพ.', 'ทพญ.', 'ภก.', 'ภญ.']

/** ย่อรูปให้ไม่เกิน 512px แล้วตัดเป็นสี่เหลี่ยมจัตุรัสกลางภาพ (JPEG) — ลดขนาดและตัด EXIF/ตำแหน่งออก */
export async function squareJpeg(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const side = Math.min(bmp.width, bmp.height), out = Math.min(512, side)
  const c = document.createElement('canvas'); c.width = c.height = out
  c.getContext('2d')!.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, out, out); bmp.close?.()
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('img'))), 'image/jpeg', 0.85))
}

/** ลิงก์รูปโปรไฟล์ (bucket private → ใช้ signed URL อายุ 1 ชม.) */
export function useAvatarUrl(path?: string | null, bust = 0) {
  const [url, setUrl] = React.useState('')
  React.useEffect(() => {
    let alive = true
    if (!path || inSandbox()) { setUrl(''); return }
    sb.storage.from('signup-photos').createSignedUrl(path, 3600).then(({ data }) => { if (alive) setUrl(data?.signedUrl || '') })
    return () => { alive = false }
  }, [path, bust])
  return url
}

export function MyProfile({ open, onClose, bust, onChanged }: { open: boolean; onClose: () => void; bust: number; onChanged: () => void }) {
  const { user, reload } = useAuth()
  const [name, setName] = React.useState(''); const [title, setTitle] = React.useState(''); const [position, setPosition] = React.useState(''); const [dept, setDept] = React.useState(''); const [email, setEmail] = React.useState('')
  const [file, setFile] = React.useState<File | null>(null); const [preview, setPreview] = React.useState(''); const [removeOld, setRemoveOld] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const cur = useAvatarUrl(user?.photo_path, bust)
  React.useEffect(() => {
    if (!open || !user) return
    setName(user.name || ''); setTitle(user.title || ''); setPosition(user.position || ''); setDept(user.department || ''); setEmail(user.contact_email || ''); setFile(null); setRemoveOld(false)
  }, [open, user])
  React.useEffect(() => { if (!file) { setPreview(''); return undefined } const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u) }, [file])
  if (!user) return null

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return toast('รองรับเฉพาะรูป JPG / PNG / WebP', 'error')
    if (f.size > 8 * 1024 * 1024) return toast('ไฟล์ใหญ่เกิน 8 MB', 'error')
    setFile(f); setRemoveOld(false)
  }
  async function save() {
    if (inSandbox()) return toast('โหมดทดลอง (Sandbox) ไม่บันทึกข้อมูลจริง', 'warn')
    setBusy(true)
    try {
      let path: string | null = null
      if (file) {
        const p = `${user!.id}/avatar.jpg`
        const { error: e1 } = await sb.storage.from('signup-photos').upload(p, await squareJpeg(file), { upsert: true, contentType: 'image/jpeg', cacheControl: '60' })
        if (e1) throw new Error('อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง'); path = p
      }
      const { error } = await sb.rpc('update_my_profile', { p_name: name, p_title: title, p_position: position, p_dept: dept, p_photo: path, p_clear_photo: removeOld && !file, p_email: email })
      if (error) throw new Error(PROFILE_ERR[error.message] || 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง')
      await reload(); onChanged(); toast('บันทึกโปรไฟล์แล้ว'); onClose()
    } catch (e) { toast((e as Error).message, 'error') } finally { setBusy(false) }
  }
  const shown = file ? preview : removeOld ? '' : cur
  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="โปรไฟล์ของฉัน"
      footer={<><button className="h-9 rounded-lg border px-4 text-sm hover:bg-accent" disabled={busy} onClick={onClose}>ยกเลิก</button>
        <button className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60" disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}บันทึก</button></>}>
      <div className="flex items-center gap-4">
        <Avatar className="h-24 w-24"><AvatarImage src={shown} alt="รูปโปรไฟล์" className="object-cover" /><AvatarFallback className="bg-primary/15 text-2xl font-semibold text-primary">{(name || user.username || '?').charAt(0)}</AvatarFallback></Avatar>
        <div className="space-y-2 text-sm">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 hover:bg-accent"><Camera className="h-4 w-4" />{shown ? 'เปลี่ยนรูป' : 'เลือกรูป'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} /></label>
          {(shown || user.photo_path) && <button type="button" onClick={() => { setFile(null); setRemoveOld(true) }} className="flex items-center gap-1 text-xs text-destructive"><Trash2 className="h-3.5 w-3.5" /> ลบรูป</button>}
          <p className="text-xs text-muted-foreground">JPG/PNG/WebP ไม่เกิน 8 MB · ระบบครอปเป็นสี่เหลี่ยมจัตุรัสและย่อให้อัตโนมัติ</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div><label className="albl">คำนำหน้า</label><select value={title} onChange={(e) => setTitle(e.target.value)} className="afld"><option value="">—</option>{TITLE_OPTS.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="albl">ชื่อที่แสดง <b className="text-destructive">*</b></label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className="afld" /></div>
        <div className="sm:col-span-3"><label className="albl">ตำแหน่ง</label><input value={position} onChange={(e) => setPosition(e.target.value)} maxLength={160} className="afld" /></div>
        <div className="sm:col-span-3"><label className="albl">แผนก / กลุ่มงาน</label><input value={dept} onChange={(e) => setDept(e.target.value)} maxLength={160} className="afld" /></div>
        <div className="sm:col-span-3"><label className="albl">อีเมล (ใช้รับลิงก์รีเซ็ตรหัสผ่าน)</label><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} placeholder="name@example.com" className="afld" />
          {!user.contact_email && <p className="mt-1 text-xs text-amber-600">ยังไม่ได้ตั้งอีเมล — หากลืมรหัสผ่านจะรีเซ็ตเองไม่ได้</p>}</div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        ชื่อผู้ใช้ <b className="text-foreground">{user.username}</b> · บทบาท <Badge variant="secondary">{ROLES[user.role]}</Badge> — ชื่อผู้ใช้และบทบาทแก้ได้โดยแอดมินเท่านั้น</div>
    </Modal>)
}
