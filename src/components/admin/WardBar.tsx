import * as React from 'react'
import { Bed, Lock, ShieldAlert } from 'lucide-react'
import { useStaffData } from '@/hooks/useStaffData'
import { cn } from '@/lib/utils'
import { wardOf } from '@/lib/wards'

const bar = (p: number) => (p >= 95 ? 'bg-rose-500' : p >= 85 ? 'bg-amber-500' : 'bg-emerald-500')

/** แถบเลือกหอ + อัตราครองเตียงรวมของทุกหอ (แสดงทุกหน้า) เจ้าหน้าที่ที่ถูกกำหนดหอจะล็อกที่หอตนเอง */
export function WardBar() {
  const { ward, setWard, wardLocked, stats, allRooms, onlyFree, setOnlyFree, onlyReserve, setOnlyReserve } = useStaffData()
  if (!allRooms.length) return null
  const tot = stats.reduce((a, s) => a + s.total, 0), occ = stats.reduce((a, s) => a + s.occupied, 0)
  const all = { ward: 'all' as const, total: tot, occupied: occ, free: stats.reduce((a, s) => a + s.free, 0), pct: tot ? Math.round((occ / tot) * 100) : 0 }
  const cells = wardLocked ? stats : [all, ...stats]
  return (<>
    <div className="no-print mb-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="tablist" aria-label="เลือกหอ">
      {cells.map((s) => {
        const on = ward === s.ward, off = wardLocked && ward !== s.ward
        return (
          <button key={s.ward} type="button" role="tab" aria-selected={on} disabled={wardLocked} onClick={() => setWard(s.ward)}
            className={cn('rounded-xl border bg-card p-3 text-left transition-colors', on ? 'border-primary ring-1 ring-primary' : 'hover:bg-accent', off && 'opacity-70')}>
            <div className="flex items-center justify-between text-sm font-semibold">{s.ward === 'all' ? 'ทุกหอ' : s.ward}{wardLocked && on && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}</div>
            <div className="mt-1 flex items-baseline gap-1"><b className="text-xl tabular-nums">{s.pct}%</b><small className="text-xs text-muted-foreground">ครองเตียง</small></div>
            <div className="mt-1.5 h-1.5 rounded-full bg-muted"><div className={cn('h-1.5 rounded-full', bar(s.pct))} style={{ width: `${s.pct}%` }} /></div>
            <small className="mt-1 block text-[11px] text-muted-foreground">{s.occupied}/{s.total} ห้อง · ว่าง {s.free}</small>
          </button>)
      })}
    </div>
    <div className="no-print mb-4 flex flex-wrap gap-2"><button type="button" onClick={() => setOnlyFree(!onlyFree)} aria-pressed={onlyFree}
      className={cn('flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border-2 px-5 py-3 text-left shadow-sm transition-colors sm:w-auto sm:min-w-[22rem]', onlyFree ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700' : 'border-emerald-600 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-200')}>
      <span className="flex items-center gap-3"><Bed className="h-6 w-6" /><span className="text-lg font-bold leading-tight">เฉพาะห้องที่ว่าง<small className="block text-xs font-normal opacity-90">{onlyFree ? 'กำลังแสดงเฉพาะห้องว่าง — กดเพื่อดูทุกห้อง' : 'กดเพื่อซ่อนห้องที่ไม่ว่าง'}</small></span></span>
      <span className={cn('grid h-10 min-w-10 place-items-center rounded-full px-3 text-xl font-extrabold tabular-nums', onlyFree ? 'bg-white text-emerald-700' : 'bg-emerald-600 text-white')}>{stats.reduce((n, x) => n + x.free, 0)}</span>
    </button>
    <button type="button" onClick={() => setOnlyReserve(!onlyReserve)} aria-pressed={onlyReserve}
      className={cn('flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl border-2 px-5 py-3 text-left shadow-sm transition-colors sm:w-auto sm:min-w-[22rem]', onlyReserve ? 'border-violet-600 bg-violet-600 text-white hover:bg-violet-700' : 'border-violet-600 bg-violet-50 text-violet-900 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-200')}>
      <span className="flex items-center gap-3"><ShieldAlert className="h-6 w-6" /><span className="text-lg font-bold leading-tight">เฉพาะห้องสำรอง<small className="block text-xs font-normal opacity-90">{onlyReserve ? 'กำลังแสดงเฉพาะห้องสำรอง — กดเพื่อดูทั้งหมด' : 'กดเพื่อดูเฉพาะห้องสำรองทุกประเภท'}</small></span></span>
      <span className={cn('grid h-10 min-w-10 place-items-center rounded-full px-3 text-xl font-extrabold tabular-nums', onlyReserve ? 'bg-white text-violet-700' : 'bg-violet-600 text-white')}>{allRooms.filter((r) => r.reserve && (ward === 'all' || wardOf(r.id) === ward)).length}</span>
    </button></div>
  </>)
}
