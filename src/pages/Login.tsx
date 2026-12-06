import * as React from 'react'
import { LogIn, ArrowLeft, ShieldCheck, UserPlus } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { CFG } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { go } from '@/lib/router'
import { IMG } from '@/lib/constants'

declare global { interface Window { turnstile?: { render: (el: string | HTMLElement, o: { sitekey: string; callback: (t: string) => void }) => void; reset: () => void } } }

export default function Login() {
  const { user, signIn } = useAuth()
  const [busy, setBusy] = React.useState(false); const [token, setToken] = React.useState('')
  const ts = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { if (user) go('#/admin/dash') }, [user])
  React.useEffect(() => {
    if (!CFG.TURNSTILE_SITEKEY) return undefined
    const draw = () => ts.current && window.turnstile?.render(ts.current, { sitekey: CFG.TURNSTILE_SITEKEY, callback: setToken })
    if (window.turnstile) { draw(); return undefined }
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = draw; document.head.append(s)
  }, [])
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (CFG.TURNSTILE_SITEKEY && !token) return toast('กรุณายืนยันว่าไม่ใช่โรบอต', 'error')
    const f = new FormData(e.currentTarget); setBusy(true)
    const msg = await signIn(String(f.get('id')), String(f.get('pw')), token || undefined); setBusy(false)
    if (msg) { setToken(''); window.turnstile?.reset(); return toast(msg, 'error') }
    go('#/admin/dash')
  }
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden lg:block">
        <img src={IMG.aerial} alt="โรงพยาบาลสันทราย" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1e1b4b]/90 via-[#4c1d95]/40 to-[#1e1b4b]/30" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <h2 className="text-4xl font-semibold leading-snug">ศูนย์ควบคุมการจองห้องพิเศษ</h2>
          <p className="mt-3 max-w-md text-white/80">จัดการสถานะเตียง คิวจอง ผู้ใช้งาน และรายงาน ของโรงพยาบาลสันทราย แบบเรียลไทม์</p>
        </div>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border bg-card p-8 shadow-xl">
          <img src={IMG.logo} alt="โรงพยาบาลสันทราย" className="mx-auto mb-5 w-52" />
          <h1 className="text-center text-xl font-semibold">เข้าสู่ระบบเจ้าหน้าที่</h1>
          <div className="mt-6 grid gap-4">
            <div><label className="albl">ชื่อผู้ใช้ หรืออีเมล</label><input name="id" required autoComplete="username" autoCapitalize="none" className="afld" /></div>
            <div><label className="albl">รหัสผ่าน</label><input name="pw" type="password" required autoComplete="current-password" className="afld" /></div>
            <a href="#/forgot" className="-mt-2 justify-self-end text-xs text-primary hover:underline">ลืมรหัสผ่าน?</a>
            {CFG.TURNSTILE_SITEKEY && <div ref={ts} />}
            <button disabled={busy} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"><LogIn className="h-4 w-4" /> {busy ? 'กำลังตรวจสอบ…' : 'เข้าสู่ระบบ'}</button>
          </div>
          <p className="mt-5 flex items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> บุคลากรสมัครเองได้ แต่แอดมินต้องตรวจสอบและอนุมัติก่อนจึงเข้าใช้งานได้ สิทธิ์ตรวจที่ฝั่งฐานข้อมูล</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <a href="#/" className="inline-flex items-center gap-1 text-primary hover:underline"><ArrowLeft className="h-4 w-4" /> กลับหน้าจองห้อง</a>
            <a href="#/register" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><UserPlus className="h-4 w-4" /> สมัครเข้าใช้งาน</a>
          </div>
        </form>
      </div>
    </div>)
}
