import * as React from 'react'
import { Bed, Lock } from 'lucide-react'
import { useStaffData } from '@/hooks/useStaffData'
import { cn } from '@/lib/utils'

const bar = (p: number) => (p >= 95 ? 'bg-rose-500' : p >= 85 ? 'bg-amber-500' : 'bg-emerald-500')

/** แถบเลือกหอ + อัตราครองเตียงรวมของทุกหอ (แสดงทุกหน้า) เจ้าหน้าที่ที่ถูกกำหนดหอจะล็อกที่หอตนเอง */
export function WardBar() {
  const { ward, setWard, wardLocked, stats, allRooms, onlyFree, setOnlyFree } = useStaffData()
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
    <div className="no-print mb-4"><button type="button" onClick={() => setOnlyFree(!onlyFree)} aria-pressed={onlyFree} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs', onlyFree ? 'border-emerald-600 bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200' : 'hover:bg-accent')}><Bed className="h-3.5 w-3.5" />เฉพาะห้องที่ว่าง ({stats.reduce((a, x) => a + x.free, 0)})</button></div>
  </>)
}
