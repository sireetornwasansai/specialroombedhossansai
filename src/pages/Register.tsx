import * as React from 'react'
import { UserPlus, ArrowLeft, CheckCircle2, Camera, X, ShieldCheck, Eye, EyeOff } from 'lucide-react'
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
  const [depts, setDepts] = React.useState<string[]>([]); const [photo, setPhoto] = React.useState<File | null>(null); const [preview, setPreview] = React.useState(''); const [showPw, setShowPw] = React.useState(false)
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
    <div className="grid min-h-[100dvh] place-items-center p-4 sm:p-6"><div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-xl sm:p-8">
      <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" /><h1 className="mt-3 text-xl font-semibold">ส่งคำขอสมัครแล้ว</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">แอดมินจะตรวจสอบชื่อ-ตำแหน่งกับรายชื่อบุคลากรของโรงพยาบาล เมื่ออนุมัติแล้วจะเข้าสู่ระบบได้ด้วยชื่อผู้ใช้และรหัสผ่านที่ตั้งไว้ (ถ้าเข้าสู่ระบบแล้วยังขึ้นว่า “ยังไม่ได้รับอนุญาต” แปลว่ายังรอการตรวจสอบ)</p>
      <a href="#/login" className="mt-5 inline-flex h-12 items-center rounded-xl bg-primary px-6 text-base font-medium text-primary-foreground">ไปหน้าเข้าสู่ระบบ</a></div></div>)

  /* UX มือถือ: ทุกช่องกว้างเต็มการ์ด (min-w-0 กันช่องล้นขอบ), ตัวอักษร 16px กัน iOS ซูมเองตอนแตะช่อง, ปุ่มสูง 48px, ปุ่มส่งลอยติดขอบล่างจอ */
  const F = 'afld !min-h-[3rem] !rounded-xl !px-3.5 !text-base'
  const L = 'albl !mb-1.5 !text-sm !text-foreground/80'
  const REQ = <b className="text-destructive" aria-hidden="true"> *</b>
  const pwType = showPw ? 'text' : 'password'

  return (
    <div className="mx-auto min-h-[100dvh] max-w-2xl px-3 pb-6 pt-4 sm:p-8">
      <form onSubmit={submit} className="rounded-2xl border bg-card px-4 pt-5 shadow-xl sm:p-8">
        <img src={IMG.logo} alt="โรงพยาบาลสันทราย" className="mx-auto mb-3 w-40 sm:mb-4 sm:w-48" />
        <h1 className="text-center text-xl font-semibold leading-snug [text-wrap:balance]">สมัครเข้าใช้งานระบบ (สำหรับบุคลากร)</h1>
        <p className="mt-1.5 text-center text-[15px] leading-relaxed text-muted-foreground [text-wrap:balance]">กรอกข้อมูลตามจริง แอดมินจะตรวจสอบกับรายชื่อบุคลากรก่อนเปิดสิทธิ์</p>
        <div className="mt-6 grid grid-cols-6 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-x-4 [&>*]:min-w-0">
          <div className="col-span-2 sm:col-span-1"><label htmlFor="r-title" className={L}>คำนำหน้า{REQ}</label><select id="r-title" name="title" required defaultValue="" autoComplete="honorific-prefix" className={F}><option value="" disabled>เลือก</option>{[...TITLES, 'พญ.', 'นพ.', 'ทพ.', 'ทพญ.', 'ภก.', 'ภญ.'].map((t) => <option key={t}>{t}</option>)}</select></div>
          <div className="col-span-4 sm:col-span-1"><label htmlFor="r-fname" className={L}>ชื่อ{REQ}</label><input id="r-fname" name="fname" required maxLength={80} autoComplete="given-name" enterKeyHint="next" className={F} /></div>
          <div className="col-span-6 sm:col-span-1"><label htmlFor="r-lname" className={L}>นามสกุล{REQ}</label><input id="r-lname" name="lname" required maxLength={80} autoComplete="family-name" enterKeyHint="next" className={F} /></div>
          <div className="col-span-6 sm:col-span-3"><label htmlFor="r-position" className={L}>ตำแหน่ง{REQ}</label><input id="r-position" name="position" required maxLength={160} enterKeyHint="next" placeholder="เช่น พยาบาลวิชาชีพชำนาญการ" className={F} /></div>
          <div className="col-span-6 sm:col-span-3"><label htmlFor="r-dept" className={L}>แผนก / กลุ่มงาน{REQ}</label>
            <input id="r-dept" name="dept" required maxLength={160} list="dept-list" enterKeyHint="next" placeholder="เลือกจากรายการ หรือพิมพ์เอง" className={F} /><datalist id="dept-list">{depts.map((d) => <option key={d} value={d} />)}</datalist></div>
          <div className="col-span-6 sm:col-span-3"><label htmlFor="r-usage" className={L}>รายละเอียดการใช้งาน{REQ}</label><textarea id="r-usage" name="usage" required minLength={5} maxLength={600} rows={4} placeholder="ต้องการใช้ระบบทำอะไร เช่น ดูแลคิวจองห้องพิเศษตึก 3 / ดูภาพรวมเตียงสำหรับผู้บริหาร" className={F + ' !h-auto !py-2.5 leading-relaxed'} /></div>

          <div className="col-span-6 sm:col-span-3"><span className={L + ' block'}>รูปถ่ายตนเอง (ไม่บังคับ)</span>
            <div className="flex items-center gap-4">
              <label htmlFor="photo" className="grid h-20 w-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border bg-muted" aria-label="เลือกรูปถ่าย">{preview ? <img src={preview} alt="ตัวอย่างรูป" className="h-full w-full object-cover" /> : <Camera className="h-6 w-6 text-muted-foreground" />}</label>
              <div className="min-w-0 flex-1">
                <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="peer sr-only" />
                <label htmlFor="photo" className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl border bg-background px-4 text-base font-medium text-primary active:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40"><Camera className="h-4 w-4" /> {photo ? 'เปลี่ยนรูป' : 'เลือกรูป'}</label>
                {photo && <p className="mt-1.5 truncate text-sm text-muted-foreground">{photo.name}</p>}
                {photo && <button type="button" onClick={() => { setPhoto(null); (document.getElementById('photo') as HTMLInputElement).value = '' }} className="mt-1 inline-flex h-10 items-center gap-1 text-sm text-destructive"><X className="h-4 w-4" /> ลบรูป</button>}</div></div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">ใช้ยืนยันตัวตนกับแอดมินเท่านั้น ระบบย่อรูปอัตโนมัติ</p></div>

          <div className="col-span-6 mt-2 border-t pt-4 text-base font-semibold sm:col-span-3">บัญชีเข้าสู่ระบบ</div>
          <div className="col-span-6 sm:col-span-3"><label htmlFor="r-email" className={L}>อีเมล (ใช้รับลิงก์รีเซ็ตรหัสผ่าน){REQ}</label><input id="r-email" name="email" type="email" inputMode="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" placeholder="name@example.com" className={F} />
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">กรอกอีเมลที่ใช้งานได้จริง หากลืมรหัสผ่านระบบจะส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลนี้</p></div>
          <div className="col-span-6 sm:col-span-1"><label htmlFor="r-username" className={L}>ชื่อผู้ใช้{REQ}</label><input id="r-username" name="username" required pattern="[A-Za-z0-9._\-]{3,30}" title="a-z 0-9 . _ - ความยาว 3–30 ตัว" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username" enterKeyHint="next" className={F} />
            <p className="mt-1.5 text-sm text-muted-foreground">a-z 0-9 . _ - ความยาว 3–30 ตัว</p></div>
          <div className="col-span-6 sm:col-span-1"><label htmlFor="r-pw" className={L}>รหัสผ่าน (8 ตัวขึ้นไป){REQ}</label><input id="r-pw" name="pw" type={pwType} required minLength={8} autoComplete="new-password" enterKeyHint="next" className={F} /></div>
          <div className="col-span-6 sm:col-span-1"><label htmlFor="r-pw2" className={L}>ยืนยันรหัสผ่าน{REQ}</label><input id="r-pw2" name="pw2" type={pwType} required minLength={8} autoComplete="new-password" enterKeyHint="done" className={F} /></div>
          <button type="button" onClick={() => setShowPw(!showPw)} aria-pressed={showPw} className="col-span-6 -mt-1 inline-flex h-11 items-center gap-2 justify-self-start text-sm font-medium text-primary sm:col-span-3">{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} {showPw ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}</button>
        </div>
        <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> ข้อมูลที่กรอกใช้เพื่อยืนยันตัวบุคคลและกำหนดสิทธิ์การใช้งานระบบของโรงพยาบาลเท่านั้น เห็นได้เฉพาะแอดมิน</p>
        <div className="sticky bottom-0 z-10 -mx-4 mt-5 rounded-b-2xl border-t bg-card/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <button disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-base font-medium text-primary-foreground hover:bg-primary/90 active:bg-primary/80 disabled:opacity-60"><UserPlus className="h-5 w-5" /> {busy ? 'กำลังส่งคำขอ…' : 'ส่งคำขอสมัคร'}</button>
        </div>
        <a href="#/login" className="inline-flex h-12 items-center gap-1 text-[15px] text-primary hover:underline sm:mt-3"><ArrowLeft className="h-4 w-4" /> กลับหน้าเข้าสู่ระบบ</a>
      </form>
    </div>)
}
