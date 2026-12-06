import * as React from 'react'
import { KeyRound, CheckCircle2, TriangleAlert } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { IMG } from '@/lib/constants'

const ERR: Record<string, string> = { 'invalid token': 'ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่', 'bad password': 'รหัสผ่านต้องยาว 8–72 ตัวอักษร' }

/** หน้าตั้งรหัสผ่านใหม่จากลิงก์ในอีเมล (#/reset/<token>) */
export default function ResetPassword({ token }: { token: string }) {
  const [busy, setBusy] = React.useState(false); const [done, setDone] = React.useState(false); const [bad, setBad] = React.useState(token.length < 32)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const pw = String(f.get('pw') ?? '')
    if (pw.length < 8) return toast('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร', 'error')
    if (pw !== String(f.get('pw2') ?? '')) return toast('รหัสผ่านสองช่องไม่ตรงกัน', 'error')
    setBusy(true)
    const { error } = await sb.rpc('complete_password_reset', { p_token: token, p_password: pw }); setBusy(false)
    if (error) { if (error.message === 'invalid token') setBad(true); return toast(ERR[error.message] || 'ตั้งรหัสผ่านไม่สำเร็จ ลองใหม่อีกครั้ง', 'error') }
    await sb.auth.signOut(); setDone(true)
  }
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-xl">
        <img src={IMG.logo} alt="โรงพยาบาลสันทราย" className="mx-auto mb-5 w-52" />
        {done ? (<div className="text-center"><CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" /><h1 className="mt-3 text-lg font-semibold">ตั้งรหัสผ่านใหม่แล้ว</h1>
          <p className="mt-2 text-sm text-muted-foreground">เข้าสู่ระบบด้วยรหัสผ่านใหม่ได้เลย (ทุกอุปกรณ์ที่ล็อกอินค้างอยู่ถูกออกจากระบบแล้ว)</p>
          <a href="#/login" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">ไปหน้าเข้าสู่ระบบ</a></div>)
        : bad ? (<div className="text-center"><TriangleAlert className="mx-auto h-12 w-12 text-amber-500" /><h1 className="mt-3 text-lg font-semibold">ลิงก์ใช้ไม่ได้</h1>
          <p className="mt-2 text-sm text-muted-foreground">ลิงก์หมดอายุหรือถูกใช้ไปแล้ว กรุณาขอลิงก์ใหม่</p>
          <a href="#/forgot" className="mt-5 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground">ขอลิงก์ใหม่</a></div>)
        : (<form onSubmit={submit}><h1 className="text-center text-xl font-semibold">ตั้งรหัสผ่านใหม่</h1>
          <div className="mt-6 grid gap-4">
            <div><label className="albl">รหัสผ่านใหม่ (8 ตัวขึ้นไป)</label><input name="pw" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className="afld" /></div>
            <div><label className="albl">ยืนยันรหัสผ่านใหม่</label><input name="pw2" type="password" required minLength={8} maxLength={72} autoComplete="new-password" className="afld" /></div>
            <button disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><KeyRound className="h-4 w-4" /> {busy ? 'กำลังบันทึก…' : 'บันทึกรหัสผ่านใหม่'}</button>
          </div></form>)}
      </div>
    </div>)
}
