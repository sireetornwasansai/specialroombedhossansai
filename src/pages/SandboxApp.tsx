import * as React from 'react'
import { ChevronDown, ChevronUp, Flame, FlaskConical, UserRound, Stethoscope, BarChart3, ShieldCheck, ClipboardPlus, Database, StepForward, Play, Square, Eraser, RotateCcw, LogOut, type LucideIcon } from 'lucide-react'
import { AuthCtx, useAuth, type Ctx } from '@/hooks/useAuth'
import { StressPanel } from '@/components/admin/StressPanel'
import { stress } from '@/lib/stress'
import { sandbox, sandboxUser, SANDBOX_ROLES, type SandboxRole } from '@/lib/sandbox'
import { cn } from '@/lib/utils'
import { useMedia } from '@/hooks/useMedia'
import { toast } from '@/components/ui/toast'
import LandingPage from '@/components/landing/LandingPage'
import AdminApp from '@/pages/AdminApp'
import type { SbxRole } from '@/lib/router'

const ICON: Record<SandboxRole, LucideIcon> = { patient: UserRound, staff: Stethoscope, booker: ClipboardPlus, director: BarChart3, admin: ShieldCheck }
const ORDER: SandboxRole[] = ['patient', 'staff', 'booker', 'director', 'admin']

/** หน้าจำลองแยกระบบ (Sandbox): ข้อมูลอยู่ในหน้านี้เท่านั้น ไม่เขียนฐานข้อมูลจริง และสวมบทบาทได้ทุกบทบาท */
export default function SandboxApp({ role, view }: { role: SbxRole; view: string }) {
  const real = useAuth()
  const [, force] = React.useState(0)
  const [auto, setAuto] = React.useState(false)
  const [stressOpen, setStressOpen] = React.useState(false)
  const small = useMedia('(max-width: 767px)'); const [open, setOpen] = React.useState(false)
  const barRef = React.useRef<HTMLDivElement>(null); const [barH, setBarH] = React.useState(96)
  React.useLayoutEffect(() => {
    const el = barRef.current; if (!el) return
    const ro = new ResizeObserver(() => setBarH(el.offsetHeight)); ro.observe(el); setBarH(el.offsetHeight)
    return () => ro.disconnect()
  }, [])
  const rerender = () => force((n) => n + 1)
  React.useEffect(() => {
    if (!auto) return
    const id = window.setInterval(() => sandbox.step(), 3000)
    return () => clearInterval(id)
  }, [auto])
  React.useEffect(() => () => { setAuto(false); stress.pause() }, [])

  const value = React.useMemo<Ctx>(() => {
    const r = (role || 'admin') as SandboxRole
    return { user: sandboxUser(r), ready: true, canAct: r === 'admin' || r === 'staff', isAdmin: r === 'admin', isBooker: r === 'booker', canBook: r === 'admin' || r === 'staff' || r === 'booker', signIn: async () => null, signOut: async () => {}, reload: async () => {} }
  }, [role])

  const act = (fn: () => void, msg: string) => () => { fn(); toast(msg); rerender() }
  const exitHref = real.user ? '#/admin/sim' : '#/'
  const currentView = role === 'patient' || role === '' ? 'dash' : view

  const bar = (
    <div ref={barRef} className="no-print fixed inset-x-0 bottom-0 z-[200] max-h-[78vh] overflow-y-auto border-t-2 border-amber-400 bg-amber-50 px-3 py-2 text-amber-950 shadow-[0_-8px_24px_-12px_rgba(0,0,0,.35)] dark:bg-zinc-900 dark:text-amber-100">
      {small && !open && (
        <div className="flex items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-400 px-2 py-1 text-xs font-bold text-amber-950"><FlaskConical className="h-3.5 w-3.5" /> SANDBOX</span>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{role ? SANDBOX_ROLES[role as SandboxRole]?.label : 'เลือกบทบาท'}</span>
          <button type="button" className="sbx-btn !min-h-[40px]" aria-expanded={false} onClick={() => setOpen(true)}><ChevronUp className="h-4 w-4" /> เมนูจำลอง</button>
        </div>)}
      {small && open && <button type="button" className="sbx-btn mb-2 !min-h-[40px] w-full justify-center" aria-expanded onClick={() => setOpen(false)}><ChevronDown className="h-4 w-4" /> ย่อเมนูจำลอง</button>}
      {(!small || open) && <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2"><span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2 py-1 text-xs font-bold text-amber-950"><FlaskConical className="h-3.5 w-3.5" /> SANDBOX</span>
          <span className="hidden text-xs sm:inline">ข้อมูลทั้งหมดอยู่ในหน้านี้ ไม่กระทบระบบจริง</span></div>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="สวมบทบาท">
          <span className="mr-1 text-xs font-semibold">สวมบทบาท:</span>
          {ORDER.map((r) => { const I = ICON[r]; return (
            <a key={r} href={r === 'patient' ? '#/sandbox/patient' : currentView ? `#/sandbox/${r}/${currentView}` : `#/sandbox/${r}`} aria-current={role === r ? 'true' : undefined} title={SANDBOX_ROLES[r].desc}
              className={cn('inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium', role === r ? 'border-amber-600 bg-amber-500 text-amber-950' : 'border-amber-300 bg-white/70 hover:bg-white dark:bg-zinc-800 dark:hover:bg-zinc-700')}><I className="h-3.5 w-3.5" />{SANDBOX_ROLES[r].label}</a>) })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button className={cn('sbx-btn', stressOpen && '!border-orange-600 !bg-orange-500 !text-white')} onClick={() => setStressOpen(!stressOpen)}><Flame className="h-3.5 w-3.5" /> จำลอง Traffic หนัก</button>
          <button className="sbx-btn" onClick={act(() => sandbox.seed(), 'โหลดข้อมูลตัวอย่างแล้ว')}><Database className="h-3.5 w-3.5" /> โหลดข้อมูลตัวอย่าง</button>
          <button className="sbx-btn" onClick={act(() => sandbox.step(), 'เกิดเหตุการณ์จำลอง')}><StepForward className="h-3.5 w-3.5" /> เหตุการณ์ 1 ครั้ง</button>
          <button className={cn('sbx-btn', auto && '!border-rose-500 !bg-rose-500 !text-white')} onClick={() => setAuto(!auto)}>{auto ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {auto ? 'หยุดอัตโนมัติ' : 'เล่นอัตโนมัติ'}</button>
          <button className="sbx-btn" onClick={() => { if (window.confirm('ล้างข้อมูลจำลองทั้งหมด (คำขอจอง ประวัติ แบบสำรวจ) และคืนเตียงเป็นว่าง?')) { setAuto(false); act(() => sandbox.clear(), 'ล้างข้อมูลจำลองแล้ว')() } }}><Eraser className="h-3.5 w-3.5" /> ล้างข้อมูล</button>
          <button className="sbx-btn" onClick={() => { if (window.confirm('รีเซ็ต Sandbox กลับเป็นค่าเริ่มต้น (ห้อง/ราคา/ตั้งค่า/ผู้ใช้จำลอง)?')) { setAuto(false); act(() => sandbox.reset(), 'รีเซ็ต Sandbox แล้ว')() } }}><RotateCcw className="h-3.5 w-3.5" /> รีเซ็ต</button>
          <a className="sbx-btn !border-amber-700 !bg-amber-700 !text-white" href={exitHref}><LogOut className="h-3.5 w-3.5" /> ออกจากโหมดจำลอง</a>
        </div>
      </div>}
      <style>{`.sbx-btn{display:inline-flex;align-items:center;gap:6px;min-height:34px;border:1px solid #fcd34d;background:#fff;color:#451a03;border-radius:8px;padding:5px 10px;font-size:12px;font-weight:600}.sbx-btn:hover{background:#fef3c7}.dark .sbx-btn{background:#27272a;color:#fde68a;border-color:#78350f}`}</style>
    </div>)

  let body: React.ReactNode
  if (!role) {
    body = (
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-4xl content-center gap-6 p-6">
        <div className="text-center"><span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900"><FlaskConical className="h-4 w-4" /> โหมดจำลอง (Sandbox)</span>
          <h1 className="mt-3 text-3xl font-semibold">ทดลองใช้ระบบแบบแยกต่างหาก</h1>
          <p className="mx-auto mt-2 max-w-2xl text-muted-foreground">สร้างระบบจำลองเต็มรูปแบบในหน้านี้ ข้อมูลทั้งหมดอยู่ในหน่วยความจำของเบราว์เซอร์ ไม่เขียนลงฐานข้อมูลจริง เลือกบทบาทเพื่อสวมบทบาท และสลับบทบาทได้ตลอดจากแถบด้านล่าง เช่น จองห้องในฐานะผู้ป่วย แล้วสลับเป็นเจ้าหน้าที่เพื่ออนุมัติ</p></div>
        <div className="grid gap-3 sm:grid-cols-2">{ORDER.map((r) => { const I = ICON[r]; return (
          <a key={r} href={r === 'patient' ? '#/sandbox/patient' : `#/sandbox/${r}/dash`} className="flex items-start gap-4 rounded-2xl border bg-card p-5 shadow-sm transition hover:border-primary hover:shadow-md">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><I className="h-6 w-6" /></span>
            <span><b className="block text-lg">{SANDBOX_ROLES[r].label}</b><span className="text-sm text-muted-foreground">{SANDBOX_ROLES[r].desc}</span></span></a>) })}</div>
        <p className="text-center text-sm text-muted-foreground">เริ่มต้นไม่มีข้อมูล กด “โหลดข้อมูลตัวอย่าง” ที่แถบด้านล่างเพื่อสร้างผู้ป่วยและเตียงตัวอย่าง · “ล้างข้อมูล” ลบคำขอทั้งหมด · “รีเซ็ต” คืนค่าเริ่มต้น</p>
      </div>)
  } else if (role === 'patient') body = <LandingPage sandbox />
  else body = <AdminApp view={currentView} base={`#/sandbox/${role}`} />

  return <AuthCtx.Provider value={value}>{body}{stressOpen && <StressPanel onClose={() => setStressOpen(false)} />}<div aria-hidden className="no-print" style={{ height: barH }} />{bar}</AuthCtx.Provider>
}
