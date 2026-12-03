import * as React from 'react'
import { FlaskConical, Play, Square, StepForward, Database, Trash2, LogOut, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { sandbox, SANDBOX_ROLES, type SandboxRole } from '@/lib/sandbox/engine'
import { leaveSandbox } from '@/lib/router'
import { cn } from '@/lib/utils'

/** แถบ Sandbox ด้านล่าง: บอกชัดว่าเป็นระบบจำลอง + สลับบทบาท + โหลด/ล้างข้อมูล + เล่นเหตุการณ์ + ออก */
export function SandboxBar({ role, auto, seeded }: { role: SandboxRole; auto: boolean; seeded: boolean }) {
  const { confirm, node } = useConfirm()
  const pickRole = (r: SandboxRole) => {
    sandbox.setRole(r)
    if (location.hash !== '#/sandbox' && !location.hash.startsWith('#/sandbox/' + (r === 'patient' ? 'book' : 'dash'))) location.hash = r === 'patient' ? '#/sandbox' : '#/sandbox/dash'
  }
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-[250] border-t-2 border-amber-500 bg-amber-100 text-amber-950 shadow-[0_-8px_24px_-12px_rgba(0,0,0,.35)]" role="region" aria-label="แถบควบคุม Sandbox">
      {node}
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-sm">
        <div className="flex items-center gap-2 font-bold"><FlaskConical className="h-4 w-4" /> SANDBOX <span className="hidden font-normal md:inline">· ระบบจำลองแยกจากของจริง ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น</span></div>
        <label className="flex items-center gap-2"><Users className="h-4 w-4" /><span className="hidden sm:inline">สวมบทบาท</span>
          <select value={role} onChange={(e) => pickRole(e.target.value as SandboxRole)} aria-label="สวมบทบาท" className="h-8 rounded-md border border-amber-600/60 bg-white px-2 text-sm text-slate-900">
            {SANDBOX_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select></label>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" className="border-amber-600/60 bg-white text-slate-900" onClick={() => { sandbox.seed(); toast('โหลดข้อมูลตัวอย่างแล้ว') }}><Database className="h-3.5 w-3.5" /> โหลดตัวอย่าง</Button>
          <Button size="sm" variant="outline" className="border-amber-600/60 bg-white text-slate-900" onClick={async () => { if (await confirm('ล้างข้อมูลใน Sandbox ทั้งหมด? (รายการจอง แบบสำรวจ ประวัติ — เตียงทุกห้องกลับเป็นว่าง) ไม่กระทบระบบจริง', 'ล้างข้อมูล Sandbox', true)) { sandbox.clear(); toast('ล้างข้อมูล Sandbox แล้ว') } }}><Trash2 className="h-3.5 w-3.5" /> ล้างข้อมูล</Button>
          <Button size="sm" variant="outline" className="border-amber-600/60 bg-white text-slate-900" disabled={!seeded && false} onClick={() => toast(sandbox.step())}><StepForward className="h-3.5 w-3.5" /> เกิดเหตุการณ์</Button>
          <Button size="sm" variant={auto ? 'danger' : 'outline'} className={cn(!auto && 'border-amber-600/60 bg-white text-slate-900')} onClick={() => sandbox.setAuto(!auto)}>{auto ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />} {auto ? 'หยุดอัตโนมัติ' : 'เล่นอัตโนมัติ'}</Button>
        </div>
        <Button size="sm" className="ml-auto bg-amber-900 text-white hover:bg-amber-950" onClick={() => leaveSandbox('#/')}><LogOut className="h-3.5 w-3.5" /> ออกจาก Sandbox</Button>
      </div>
    </div>)
}
