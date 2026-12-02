import * as React from 'react'
import { Database, StepForward, Play, Square, Trash2, TriangleAlert } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { PageHead, errMsg } from '@/components/admin/common'

export default function Simulation() {
  const { rooms, bookings, reload } = useStaffData(); const { confirm, node } = useConfirm()
  const [auto, setAuto] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const real = bookings.some((b) => !b.is_demo)
  const auto_ = React.useRef(false)
  const run = React.useCallback(async (fn: 'admin_seed_demo' | 'admin_sim_step' | 'admin_clear_demo', msg?: string) => {
    const { error } = await sb.rpc(fn)
    if (error) { toast(errMsg(error), 'error'); return false }
    if (msg) toast(msg); reload(); return true
  }, [reload])
  React.useEffect(() => {
    if (!auto) return
    const id = window.setInterval(async () => { if (auto_.current) return; auto_.current = true; const ok = await run('admin_sim_step'); auto_.current = false; if (!ok) setAuto(false) }, 3000)
    return () => clearInterval(id)
  }, [auto, run])
  React.useEffect(() => { if (real) setAuto(false) }, [real])
  const click = (fn: Parameters<typeof run>[0], msg: string) => async () => { setBusy(true); await run(fn, msg); setBusy(false) }
  return (<>{node}
    <PageHead title="จำลองข้อมูล" sub="ใช้สำหรับสาธิต/ฝึกอบรม ข้อมูลจำลองเขียนลงฐานข้อมูลจริง ทุกอุปกรณ์เห็นพร้อมกัน แยกด้วยป้ายข้อมูลจำลอง และล้างได้ด้วยปุ่มเดียว" />
    {real && <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />มีรายการจองจริงในระบบ ปุ่มจำลองจึงถูกปิดเพื่อป้องกันข้อมูลปนกัน</div>}
    <Card className="flex flex-wrap gap-2 p-5">
      <Button disabled={real || busy} onClick={click('admin_seed_demo', 'โหลดข้อมูลจำลองแล้ว')}><Database className="h-4 w-4" /> โหลดข้อมูลตัวอย่าง ({rooms.length} ห้อง)</Button>
      <Button variant="outline" disabled={real || busy} onClick={click('admin_sim_step', 'เกิดเหตุการณ์จำลอง')}><StepForward className="h-4 w-4" /> เกิดเหตุการณ์ 1 ครั้ง</Button>
      <Button variant={auto ? 'danger' : 'outline'} disabled={real} onClick={() => setAuto(!auto)}>{auto ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}{auto ? 'หยุด' : 'เล่นอัตโนมัติ'} (ทุก 3 วินาที)</Button>
      <Button variant="ghost" className="text-rose-600" disabled={real || busy} onClick={async () => { if (await confirm('ล้างข้อมูลจำลองและรีเซ็ตห้องเป็นว่างทั้งหมด?', 'ล้างข้อมูลจำลอง', true)) { setAuto(false); setBusy(true); await run('admin_clear_demo', 'ล้างข้อมูลจำลองแล้ว'); setBusy(false) } }}><Trash2 className="h-4 w-4" /> ล้างข้อมูลจำลอง</Button>
    </Card>
    <p className="mt-3 text-xs text-muted-foreground">ทดสอบฝั่งผู้ป่วย: เปิดหน้าแรกในอีกแท็บแล้วจอง (ถ้าจองจริงระหว่างจำลอง ปุ่มจำลองจะถูกปิดจนกว่าจะล้างข้อมูล) · หน้ามอนิเตอร์เตียงจะเห็นการเปลี่ยนสถานะแบบเรียลไทม์</p></>)
}
