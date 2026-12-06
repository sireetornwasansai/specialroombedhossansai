import * as React from 'react'
import { UserPlus, ArrowLeft, CheckCircle2, Camera, X, ShieldCheck } from 'lucide-react'
import { sb, CFG } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { TITLES, IMG } from '@/lib/constants'

const ERR: Record<string, string> = {
  'bad password': 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร', 'username taken': 'ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเลือกชื่ออื่น', 'bad username': 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ความยาว 3–30 ตัว', 'bad name': 'กรุณากรอกชื่อและนามสกุล',
  'bad position': 'กรุณากรอกตำแหน่งและแผนก/กลุ่มงาน', 'bad usage': 'กรุณาอธิบายรายละเอียดการใช้งานอย่างน้อย 5 ตัวอักษร', 'bad email': 'รูปแบบอีเมลไม่ถูกต้อง', 'already member': 'บัญชีนี้เป็นสมาชิกอยู่แล้ว สามารถเข้าสู่ระบบได้เลย',
}

/** ย่อรูปให้ไม่เกิน 512px (JPEG) ก่อนอัปโหลด — ลดขนาดและตัดข้อมูลตำแหน่งใน EXIF ออกโดยปริยาย */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file); const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('img'))), 'image/jpeg', 0.85))
}

export default function Register() {
  const [busy, setBusy] = React.useState(false); const [done, setDone] = React.useState(false)
  const [depts, setDepts] = React.useState<string[]>([]); const [photo, setPhoto] = React.useState<File | null>(null); const [preview, setPreview] = React.useState('')
  React.useEffect(() => { sb.rpc('public_departments').then(({ data }) => setDepts((data as string[]) || [])) }, [])
  React.useEffect(() => { if (!photo) { setPreview(''); return undefined } const u = URL.createObjectURL(photo); setPreview(u); return () => URL.revokeObjectURL(u) }, [photo])

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast('รองรับเฉพาะรูป JPG / PNG / WebP', 'error'); e.target.value = ''; return }
    if (f.size > 8 * 1024 * 1024) { toast('ไฟล์ใหญ่เกิน 8 MB', 'error'); e.target.value = ''; return }
    setPhoto(f)
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    const un = g('username').toLowerCase(), pw = String(f.get('pw') ?? '')
    if (pw.length < 8) return toast('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร', 'error')
    if (pw !== String(f.get('pw2') ?? '')) return toast('รหัสผ่านสองช่องไม่ตรงกัน', 'error')
    setBusy(true)
    try {
      /* สร้างบัญชีผ่านฟังก์ชันในฐานข้อมูล (ไม่ส่งอีเมลยืนยัน จึงไม่ติดเพดานอีเมล 429) แล้วล็อกอินเพื่อส่งคำขอ */
      const { error: e0 } = await sb.rpc('create_signup_account', { p_username: un, p_password: pw })
      if (e0) throw new Error(ERR[e0.message] || (/too many/i.test(e0.message) ? 'มีผู้สมัครจำนวนมากในเวลาสั้น ๆ กรุณาลองใหม่ภายหลัง' : 'สร้างบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง'))
      const { data: su, error: e1 } = await sb.auth.signInWithPassword({ email: `${un}@${CFG.USERNAME_DOMAIN}`, password: pw })
      if (e1 || !su.session) throw new Error(e1 && /rate|429|too many/i.test(e1.message) ? 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่' : 'เข้าสู่ระบบเพื่อส่งคำขอไม่สำเร็จ ลองใหม่อีกครั้ง')
      let path: string | null = null
      if (photo) {
        const p = `${su.user!.id}/avatar.jpg`
        const { error: e2 } = await sb.storage.from('signup-photos').upload(p, await shrink(photo), { upsert: true, contentType: 'image/jpeg' })
        if (e2) toast('อัปโหลดรูปไม่สำเร็จ — ส่งคำขอต่อโดยไม่มีรูป', 'warn'); else path = p
      }
      const { error: e3 } = await sb.rpc('submit_signup_request', { p_username: un, p_title: g('title'), p_fname: g('fname'), p_lname: g('lname'), p_position: g('position'), p_dept: g('dept'), p_usage: g('usage'), p_photo: path, p_email: g('email').toLowerCase() })
      if (e3) throw new Error(ERR[e3.message] || 'ส่งคำขอไม่สำเร็จ ลองใหม่อีกครั้ง')
      await sb.auth.signOut(); setDone(true)
    } catch (err) { toast((err as Error).message, 'error') } finally { setBusy(false) }
  }

  if (done) return (
    <div className="grid min-h-screen place-items-center p-6"><div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-xl">
      <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" /><h1 className="mt-3 text-xl font-semibold">ส่งคำขอสมัครแล้ว</h1>
      <p className="mt-2 text-sm text-muted-foreground">แอดมินจะตรวจสอบชื่อ-ตำแหน่งกับรายชื่อบุคลากรของโรงพยาบาล เมื่ออนุมัติแล้วจะเข้าสู่ระบบได้ด้วยชื่อผู้ใช้และรหัสผ่านที่ตั้งไว้ (ถ้าเข้าสู่ระบบแล้วยังขึ้นว่า “ยังไม่ได้รับอนุญาต” แปลว่ายังรอการตรวจสอบ)</p>
      <a href="#/login" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">ไปหน้าเข้าสู่ระบบ</a></div></div>)

  return (
    <div className="mx-auto min-h-screen max-w-2xl p-4 sm:p-8">
      <form onSubmit={submit} className="rounded-2xl border bg-card p-6 shadow-xl sm:p-8">
        <img src={IMG.logo} alt="โรงพยาบาลสันทราย" className="mx-auto mb-4 w-48" />
        <h1 className="text-center text-xl font-semibold">สมัครเข้าใช้งานระบบ (สำหรับบุคลากร)</h1>
        <p className="mt-1 text-center text-sm text-muted-foreground">กรอกข้อมูลตามจริง แอดมินจะตรวจสอบกับรายชื่อบุคลากรก่อนเปิดสิทธิ์</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div><label className="albl">คำนำหน้า<b className="text-destructive"> *</b></label><select name="title" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{[...TITLES, 'พญ.', 'นพ.', 'ทพ.', 'ทพญ.', 'ภก.', 'ภญ.'].map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="albl">ชื่อ<b className="text-destructive"> *</b></label><input name="fname" required maxLength={80} autoComplete="given-name" className="afld" /></div>
          <div><label className="albl">นามสกุล<b className="text-destructive"> *</b></label><input name="lname" required maxLength={80} autoComplete="family-name" className="afld" /></div>
          <div className="sm:col-span-3"><label className="albl">ตำแหน่ง<b className="text-destructive"> *</b></label><input name="position" required maxLength={160} placeholder="เช่น พยาบาลวิชาชีพชำนาญการ" className="afld" /></div>
          <div className="sm:col-span-3"><label className="albl">แผนก / กลุ่มงาน<b className="text-destructive"> *</b></label>
            <input name="dept" required maxLength={160} list="dept-list" placeholder="เลือกจากรายการ หรือพิมพ์เอง" className="afld" /><datalist id="dept-list">{depts.map((d) => <option key={d} value={d} />)}</datalist></div>
          <div className="sm:col-span-3"><label className="albl">รายละเอียดการใช้งาน<b className="text-destructive"> *</b></label><textarea name="usage" required minLength={5} maxLength={600} rows={3} placeholder="ต้องการใช้ระบบทำอะไร เช่น ดูแลคิวจองห้องพิเศษตึก 3 / ดูภาพรวมเตียงสำหรับผู้บริหาร" className="afld !h-auto py-2" /></div>
          <div className="sm:col-span-3"><label className="albl">รูปถ่ายตนเอง (ไม่บังคับ)</label>
            <div className="flex items-center gap-4">
              <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border bg-muted">{preview ? <img src={preview} alt="ตัวอย่างรูป" className="h-full w-full object-cover" /> : <Camera className="h-6 w-6 text-muted-foreground" />}</div>
              <div className="text-sm"><input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="block max-w-full text-sm file:mr-3 file:rounded-lg file:border file:bg-background file:px-3 file:py-1.5" />
                {photo && <button type="button" onClick={() => { setPhoto(null); (document.getElementById('photo') as HTMLInputElement).value = '' }} className="mt-1 inline-flex items-center gap-1 text-xs text-destructive"><X className="h-3 w-3" /> ลบรูป</button>}
                <p className="mt-1 text-xs text-muted-foreground">ใช้ยืนยันตัวตนกับแอดมินเท่านั้น ระบบย่อรูปอัตโนมัติ</p></div></div></div>
          <div className="sm:col-span-3 mt-2 border-t pt-4 text-sm font-semibold">บัญชีเข้าสู่ระบบ</div>
          <div className="sm:col-span-3"><label className="albl">อีเมล (ใช้รับลิงก์รีเซ็ตรหัสผ่าน)<b className="text-destructive"> *</b></label><input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="name@example.com" className="afld" />
            <p className="mt-1 text-xs text-muted-foreground">กรอกอีเมลที่ใช้งานได้จริง หากลืมรหัสผ่านระบบจะส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลนี้</p></div>
          <div><label className="albl">ชื่อผู้ใช้<b className="text-destructive"> *</b></label><input name="username" required pattern="[A-Za-z0-9._\-]{3,30}" title="a-z 0-9 . _ - ความยาว 3–30 ตัว" autoCapitalize="none" autoComplete="username" className="afld" /></div>
          <div><label className="albl">รหัสผ่าน (8 ตัวขึ้นไป)<b className="text-destructive"> *</b></label><input name="pw" type="password" required minLength={8} autoComplete="new-password" className="afld" /></div>
          <div><label className="albl">ยืนยันรหัสผ่าน<b className="text-destructive"> *</b></label><input name="pw2" type="password" required minLength={8} autoComplete="new-password" className="afld" /></div>
        </div>
        <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> ข้อมูลที่กรอกใช้เพื่อยืนยันตัวบุคคลและกำหนดสิทธิ์การใช้งานระบบของโรงพยาบาลเท่านั้น เห็นได้เฉพาะแอดมิน</p>
        <button disabled={busy} className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><UserPlus className="h-4 w-4" /> {busy ? 'กำลังส่งคำขอ…' : 'ส่งคำขอสมัคร'}</button>
        <a href="#/login" className="mt-4 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft className="h-4 w-4" /> กลับหน้าเข้าสู่ระบบ</a>
      </form>
    </div>)
}
