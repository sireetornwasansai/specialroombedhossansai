import { FlaskConical, UserRound, Stethoscope, ClipboardPlus, BarChart3, ShieldCheck, ShieldAlert, type LucideIcon } from 'lucide-react'
import * as React from 'react'
import { Eraser } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { useStaffData } from '@/hooks/useStaffData'
import { useAuth } from '@/hooks/useAuth'
import { PageHead } from '@/components/admin/common'
import { SANDBOX_ROLES, type SandboxRole } from '@/lib/sandbox'
import { inSandbox } from '@/lib/supabase'

const ICON: Record<SandboxRole, LucideIcon> = { patient: UserRound, staff: Stethoscope, booker: ClipboardPlus, director: BarChart3, admin: ShieldCheck }

/* จำลองข้อมูล = เปิด Sandbox แยกระบบ: ไม่เขียนฐานข้อมูลจริง สวมบทบาทได้ ล้างข้อมูล/รีเซ็ตได้ */
export default function Simulation() {
  const sbx = inSandbox(); const { bookings, reload } = useStaffData(); const { isAdmin } = useAuth(); const [busy, setBusy] = React.useState(false)
  const demoN = bookings.filter((b) => b.is_demo).length
  async function clearOld() {
    if (!window.confirm(`ล้างข้อมูลจำลองเก่าในระบบจริง (${demoN} รายการจอง + ประวัติที่เกี่ยวข้อง)?\nข้อมูลจริงที่ไม่ใช่ข้อมูลจำลองจะไม่ถูกลบ`)) return
    setBusy(true); const { data, error } = await sb.rpc('admin_clear_demo_v2'); setBusy(false)
    if (error) return toast('ล้างข้อมูลไม่สำเร็จ: ' + error.message, 'error')
    toast(`ล้างข้อมูลจำลองเก่าแล้ว (${String(data)})`, 'success'); reload()
  }
  return (<>
    <PageHead title="จำลองข้อมูล (Sandbox)" sub="เปิดระบบจำลองแยกต่างหากสำหรับสาธิต/ฝึกอบรม ข้อมูลอยู่ในหน่วยความจำของเบราว์เซอร์เท่านั้น ไม่ปะปนกับข้อมูลจริง" />
    {sbx ? (
      <Card className="flex items-start gap-3 p-5"><FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div><b>คุณกำลังอยู่ในโหมดจำลอง</b><p className="mt-1 text-sm text-muted-foreground">ใช้แถบสีเหลืองด้านล่างเพื่อโหลดข้อมูลตัวอย่าง สร้างเหตุการณ์ (ทีละครั้ง/อัตโนมัติ) ล้างข้อมูล รีเซ็ต และสลับบทบาท · กด “ออกจากโหมดจำลอง” เพื่อกลับไปใช้ระบบจริง</p></div></Card>
    ) : (<>
      {isAdmin && <Card className="mb-4 flex flex-wrap items-center gap-3 p-4"><Eraser className="h-5 w-5 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1"><b>ล้างข้อมูลจำลองเก่าในระบบจริง</b><p className="text-sm text-muted-foreground">ลบเฉพาะรายการที่ติดป้ายข้อมูลจำลอง ({demoN} รายการจอง) และคืนเตียงเป็นว่าง ข้อมูลจริงไม่ถูกลบ</p></div><Button variant="outline" disabled={busy || demoN === 0} onClick={clearOld}>{busy ? 'กำลังล้าง…' : demoN === 0 ? 'ไม่มีข้อมูลจำลองค้าง' : 'ล้างข้อมูลจำลองเก่า'}</Button></Card>}
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        Sandbox แยกจากระบบจริงทั้งหมด การกดปุ่มในโหมดจำลองจะไม่สร้าง แก้ไข หรือลบข้อมูลในฐานข้อมูลจริง และข้อมูลจะหายเมื่อปิดแท็บหรือรีเฟรชหน้า</div>
      <div className="grid gap-3 sm:grid-cols-2">{(['patient', 'staff', 'booker', 'director', 'admin'] as SandboxRole[]).map((r) => { const I = ICON[r]; return (
        <a key={r} href={r === 'patient' ? '#/sandbox/patient' : `#/sandbox/${r}/${r === 'booker' ? 'queue' : 'dash'}`} className="flex items-start gap-4 rounded-2xl border bg-card p-5 shadow-sm transition hover:border-primary hover:shadow-md">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><I className="h-6 w-6" /></span>
          <span><b className="block text-lg">เข้าสวมบทบาท: {SANDBOX_ROLES[r].label}</b><span className="text-sm text-muted-foreground">{SANDBOX_ROLES[r].desc}</span></span></a>) })}</div>
      <p className="mt-4 text-sm text-muted-foreground">ในโหมดจำลองมีปุ่ม <b>โหลดข้อมูลตัวอย่าง</b> · <b>เหตุการณ์ 1 ครั้ง / เล่นอัตโนมัติ</b> · <b>ล้างข้อมูล</b> · <b>รีเซ็ต</b> · <b>สลับบทบาท</b> ที่แถบด้านล่างตลอดเวลา · <a className="text-primary underline" href="#/sandbox">เปิดหน้าเลือกบทบาท</a></p>
    </>)}
  </>)
}
