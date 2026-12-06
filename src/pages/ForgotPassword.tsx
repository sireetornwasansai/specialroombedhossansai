import * as React from 'react'
import { Mail, ArrowLeft, MailCheck } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { IMG } from '@/lib/constants'

/** ขอลิงก์รีเซ็ตรหัสผ่าน: กรอกชื่อผู้ใช้ → ระบบส่งลิงก์ไปยังอีเมลที่ลงทะเบียนไว้ (ตอบแบบเดียวกันเสมอ กันการเดาชื่อผู้ใช้) */
export default function ForgotPassword() {
  const [busy, setBusy] = React.useState(false); const [sent, setSent] = React.useState(false)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const un = String(new FormData(e.currentTarget).get('username') ?? '').trim().toLowerCase(); setBusy(true)
    try {
      const { error } = await sb.functions.invoke('password-reset', { body: { username: un } })
      if (error) { toast('ส่งอีเมลไม่สำเร็จ กรุณาลองใหม่ภายหลัง หรือติดต่อแอดมิน', 'error'); return }
      setSent(true)
    } finally { setBusy(false) }
  }
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-xl">
        <img src={IMG.logo} alt="โรงพยาบาลสันทราย" className="mx-auto mb-5 w-52" />
        {sent ? (<div className="text-center">
          <MailCheck className="mx-auto h-12 w-12 text-emerald-500" /><h1 className="mt-3 text-lg font-semibold">ตรวจสอบอีเมลของท่าน</h1>
          <p className="mt-2 text-sm text-muted-foreground">หากชื่อผู้ใช้นี้มีอยู่และได้ลงทะเบียนอีเมลไว้ ระบบได้ส่งลิงก์ตั้งรหัสผ่านใหม่ให้แล้ว (ลิงก์ใช้ได้ครั้งเดียว หมดอายุใน 30 นาที) หากไม่พบ ให้ตรวจโฟลเดอร์สแปม หรือติดต่อแอดมิน</p>
        </div>) : (<form onSubmit={submit}>
          <h1 className="text-center text-xl font-semibold">ลืมรหัสผ่าน</h1>
          <p className="mt-1 text-center text-sm text-muted-foreground">กรอกชื่อผู้ใช้ ระบบจะส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลที่ท่านใช้สมัคร</p>
          <div className="mt-6 grid gap-4">
            <div><label className="albl">ชื่อผู้ใช้</label><input name="username" required pattern="[A-Za-z0-9._\-]{3,30}" autoCapitalize="none" autoComplete="username" className="afld" /></div>
            <button disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><Mail className="h-4 w-4" /> {busy ? 'กำลังส่ง…' : 'ส่งลิงก์รีเซ็ตรหัสผ่าน'}</button>
          </div></form>)}
        <a href="#/login" className="mt-5 inline-flex items-center gap-1 text-sm text-primary hover:underline"><ArrowLeft className="h-4 w-4" /> กลับหน้าเข้าสู่ระบบ</a>
      </div>
    </div>)
}
