import * as React from 'react'
import { AlarmClock, Siren, Users2 } from 'lucide-react'
import { useStaffData } from '@/hooks/useStaffData'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { withHn } from '@/lib/hn'
import { ts } from '@/lib/format'
import { ASM_MAX, ASM_SOFT, CHECKPOINTS, CLEAN_MAX_MIN, PRIORITY, RESERVE_TARGET, RESPONSE_MAX_H, asmInUse, bkkHourNow, byQueue, priorityOf } from '@/lib/policy'

const min = (t: string) => Math.round((Date.now() - ts(t)) / 60000)
/** แผงติดตามตามหลักเกณฑ์: คิวด่วน · โควตา อสม. · เตียงสำรอง · เวลาควบคุม (ทั้งโรงพยาบาล ไม่กรองตามหอ) */
export function PolicyPanel() {
  const { allRooms, allBookings } = useStaffData()
  const [, tick] = React.useState(0); React.useEffect(() => { const i = window.setInterval(() => tick((n) => n + 1), 60000); return () => clearInterval(i) }, [])
  const open = allRooms.filter((r) => r.status !== 'maintenance' && r.status !== 'disabled')
  const urgent = allBookings.filter((b) => (b.status === 'pending' || b.status === 'approved') && priorityOf(b) <= 2).sort(byQueue)
  const asm = asmInUse(allBookings), reserved = open.filter((r) => r.reserve).length
  const rPct = open.length ? Math.round((reserved / open.length) * 100) : 0
  const slowClean = allRooms.filter((r) => r.status === 'cleaning' && min(r.since) > CLEAN_MAX_MIN)
  const noShow = allBookings.filter((b) => b.status === 'assigned' && b.assigned_at && min(b.assigned_at) > RESPONSE_MAX_H * 60)
  const now = bkkHourNow()
  const next = CHECKPOINTS.find((c) => c.h > now)
  const tone = (ok: boolean) => (ok ? 'text-emerald-600' : 'text-rose-600')
  return (
    <Card className="mt-4 p-5">
      <h3 className="flex items-center gap-2 font-semibold"><Siren className="h-4 w-4" /> ติดตามตามหลักเกณฑ์การจัดสรรเตียง</h3>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border p-3"><small className="text-muted-foreground">คิวลำดับ 1–2 (จัดสรรทันที)</small>
          <div className={cn('text-2xl font-bold tabular-nums', urgent.length ? 'text-rose-600' : 'text-emerald-600')}>{urgent.length} ราย</div>
          <ul className="mt-1 space-y-0.5 text-xs">{urgent.slice(0, 4).map((b) => <li key={b.code} className="truncate"><b>{priorityOf(b)}</b> · {withHn(b.patient, b.hn)} <span className="text-muted-foreground">({PRIORITY[priorityOf(b)].name})</span></li>)}{!urgent.length && <li className="text-muted-foreground">ไม่มีคิวเร่งด่วนค้าง</li>}</ul></div>
        <div className="rounded-xl border p-3"><small className="flex items-center gap-1 text-muted-foreground"><Users2 className="h-3.5 w-3.5" /> โควตา อสม. (ปกติ {ASM_SOFT} · สูงสุด {ASM_MAX} ห้อง)</small>
          <div className={cn('text-2xl font-bold tabular-nums', asm >= ASM_MAX ? 'text-rose-600' : asm >= ASM_SOFT ? 'text-amber-600' : 'text-emerald-600')}>{asm}/{ASM_MAX} ห้อง</div>
          <div className="mt-1 h-2 rounded-full bg-muted"><div className={cn('h-2 rounded-full', asm >= ASM_MAX ? 'bg-rose-500' : asm >= ASM_SOFT ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, (asm / ASM_MAX) * 100)}%` }} /></div>
          <small className="text-muted-foreground">นับ อสม. และครอบครัว ที่จัดห้องหรือเข้าพักอยู่</small></div>
        <div className="rounded-xl border p-3"><small className="text-muted-foreground">เตียงสำรอง (เป้า {RESERVE_TARGET[0]}–{RESERVE_TARGET[1]}%)</small>
          <div className={cn('text-2xl font-bold tabular-nums', tone(rPct >= RESERVE_TARGET[0] && rPct <= RESERVE_TARGET[1]))}>{rPct}%</div>
          <small className="text-muted-foreground">{reserved} จาก {open.length} ห้องที่เปิดใช้ · ปลดล็อกเข้าคิวปกติ 22.00 น.</small></div>
        <div className="rounded-xl border p-3"><small className="flex items-center gap-1 text-muted-foreground"><AlarmClock className="h-3.5 w-3.5" /> เกินเวลาควบคุม</small>
          <div className={cn('text-2xl font-bold tabular-nums', slowClean.length + noShow.length ? 'text-rose-600' : 'text-emerald-600')}>{slowClean.length + noShow.length} รายการ</div>
          <ul className="mt-1 space-y-0.5 text-xs">{slowClean.slice(0, 3).map((r) => <li key={r.id}>ห้อง {r.id} เตรียมห้อง {min(r.since)} นาที (เกิน {CLEAN_MAX_MIN})</li>)}{noShow.slice(0, 3).map((b) => <li key={b.code}>{withHn(b.patient, b.hn)} จัดห้องแล้วเกิน {RESPONSE_MAX_H} ชม. ยังไม่เข้าพัก</li>)}{!slowClean.length && !noShow.length && <li className="text-muted-foreground">ทุกรายการอยู่ในกรอบเวลา</li>}</ul></div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">{CHECKPOINTS.map((c) => <span key={c.h} className={cn('rounded-full border px-3 py-1', now >= c.h ? 'bg-muted text-muted-foreground' : c === next ? 'border-primary bg-primary/10 font-semibold text-primary' : '')}>{String(c.h).padStart(2, '0')}.00 น. {c.label} · {c.by}{now >= c.h ? ' ✓' : c === next ? ' ← ถัดไป' : ''}</span>)}</div>
    </Card>)
}
