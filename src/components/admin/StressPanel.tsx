import * as React from 'react'
import { Flame, Play, Pause, Square, RotateCcw, X } from 'lucide-react'
import { SCENARIOS, stress, simClock, simDur, type StressCfg } from '@/lib/stress'
import { cn } from '@/lib/utils'

const TONE: Record<StressCfg['tone'], string> = { green: 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10', amber: 'border-amber-400 bg-amber-50 dark:bg-amber-500/10', orange: 'border-orange-400 bg-orange-50 dark:bg-orange-500/10', red: 'border-rose-500 bg-rose-50 dark:bg-rose-500/10' }

function Spark({ data, max, color, label }: { data: number[]; max: number; color: string; label: string }) {
  const W = 300, H = 44, m = Math.max(1, max)
  const pts = data.map((v, i) => `${data.length < 2 ? 0 : (i / (data.length - 1)) * W},${H - (Math.min(v, m) / m) * (H - 4) - 2}`).join(' ')
  return (<div><div className="mb-0.5 flex justify-between text-[11px] text-muted-foreground"><span>{label}</span><span>สูงสุด {Math.round(Math.max(0, ...data))}</span></div>
    <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full rounded bg-muted/50" preserveAspectRatio="none" role="img" aria-label={label}>{data.length > 1 && <polyline points={pts} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" />}</svg></div>)
}
const Tile = ({ k, v, sub, bad }: { k: string; v: React.ReactNode; sub?: string; bad?: boolean }) => (
  <div className={cn('rounded-lg border bg-card px-2.5 py-1.5', bad && 'border-rose-400 bg-rose-50 dark:bg-rose-500/10')}><div className="text-[11px] text-muted-foreground">{k}</div><div className="text-lg font-semibold leading-tight">{v}</div>{sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}</div>)

/** แผงทดสอบภาระงานสูง: เลือกสถานการณ์ → เล่น → ดูคิว/เวลารอ/ห้องเต็ม → สรุปจุดคอขวด */
export function StressPanel({ onClose }: { onClose: () => void }) {
  React.useSyncExternalStore(stress.subscribe, stress.version)
  const [sid, setSid] = React.useState('worst'); const sc = SCENARIOS.find((x) => x.id === sid) as StressCfg
  const [mult, setMult] = React.useState(1); const [staff, setStaff] = React.useState(sc.staff); const [fresh, setFresh] = React.useState(true)
  const pick = (id: string) => { setSid(id); setStaff((SCENARIOS.find((x) => x.id === id) as StressCfg).staff) }
  const { state, run, cfg, speed } = stress; const live = state !== 'idle'
  const avgWait = run.waitN ? run.sumWait / run.waitN : 0, over = run.sla.size
  const fullPct = (ty: string) => (run.typeTicks[ty] ? Math.round(((run.full[ty] || 0) / run.typeTicks[ty]) * 100) : 0)
  const verdict = (): { tone: 'ok' | 'warn' | 'bad'; lines: string[] } => {
    const l: string[] = []; let bad = 0
    l.push(`รับคำขอ ${run.created} ราย · จัดห้องได้ ${run.assigned} · รับเข้าพัก ${run.admitted} · ยกเลิก ${run.cancelled}`)
    l.push(`คิวรอสูงสุด ${run.peakQueue} ราย · รอนานสุด ${simDur(run.peakAge)} · เฉลี่ยกว่าจะได้ห้อง ${simDur(avgWait)}`)
    if (over) { l.push(`มี ${over} ราย รอเกินเกณฑ์ ${simDur(cfg.slaMin)}`); bad += over > 5 ? 2 : 1 }
    if (run.noRoom) { l.push(`ตอนจบ มี ${run.noRoom} ราย อนุมัติแล้วแต่ไม่มีห้องว่างประเภทที่ต้องการ`); bad += 1 }
    Object.keys(run.typeTicks).forEach((ty) => { const p = fullPct(ty); if (p >= 30) { l.push(`ห้องประเภท ${ty} เต็มตลอด ${p}% ของเวลา`); bad += p >= 60 ? 2 : 1 } })
    if (run.dupes) l.push(`พบการจองซ้ำชื่อ/เบอร์เดิม ${run.dupes} ครั้ง (ควรมีกลไกรวมรายการซ้ำ)`)
    if (cfg.staff <= 1 && run.peakQueue > 15) l.push('คอขวดอยู่ที่กำลังคน: เจ้าหน้าที่ 1 คนรับคิวขนาดนี้ไม่ไหว ควรมีเวรสำรอง')
    else if (run.peakQueue > cfg.staff * 8) l.push('คิวสูงกว่าที่เจ้าหน้าที่ปัจจุบันรับไหว ลองเพิ่มจำนวนเจ้าหน้าที่แล้วรันซ้ำเพื่อเทียบ')
    return { tone: bad >= 3 ? 'bad' : bad >= 1 ? 'warn' : 'ok', lines: l }
  }
  const v = state === 'done' || state === 'paused' ? verdict() : null
  return (
    <div className="no-print fixed bottom-20 right-3 z-[210] flex max-h-[75vh] w-[min(460px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border-2 border-orange-400 bg-background text-foreground shadow-2xl" role="dialog" aria-label="ทดสอบภาระงานสูง">
      <div className="flex items-center gap-2 border-b bg-orange-100 px-3 py-2 text-orange-950 dark:bg-orange-500/20 dark:text-orange-100"><Flame className="h-4 w-4" /><b className="flex-1 text-sm">ทดสอบภาระงานสูง (Traffic / Worst case)</b>
        <button onClick={onClose} aria-label="ปิด" className="rounded p-1 hover:bg-black/10"><X className="h-4 w-4" /></button></div>
      <div className="grid gap-3 overflow-y-auto p-3 text-sm">
        {!live || state === 'done' ? (<>
          <div className="grid gap-1.5" role="radiogroup" aria-label="สถานการณ์">{SCENARIOS.map((x) => (
            <button key={x.id} role="radio" aria-checked={sid === x.id} onClick={() => pick(x.id)} className={cn('rounded-lg border px-3 py-2 text-left', sid === x.id ? TONE[x.tone] + ' ring-2 ring-primary/40' : 'hover:bg-accent')}><b>{x.label}</b><span className="block text-xs text-muted-foreground">{x.desc}</span></button>))}</div>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-xs font-medium">ปริมาณผู้ป่วย ×{mult}<input type="range" min={0.5} max={4} step={0.5} value={mult} onChange={(e) => setMult(+e.target.value)} /></label>
            <label className="grid gap-1 text-xs font-medium">เจ้าหน้าที่ (คน) {staff}<input type="range" min={1} max={8} step={1} value={staff} onChange={(e) => setStaff(+e.target.value)} /></label></div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={fresh} onChange={(e) => setFresh(e.target.checked)} /> เริ่มจากข้อมูลตัวอย่าง (ล้างข้อมูลเดิมใน Sandbox ก่อน)</label>
          <button onClick={() => stress.start(sc, { mult, staff, speed: speed || 2, fresh })} className="inline-flex items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white hover:bg-orange-700"><Play className="h-4 w-4" /> เริ่มทดสอบ</button>
        </>) : null}
        {live && (<>
          <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{cfg.label}</span><span className="text-xs text-muted-foreground">{simClock(run.tick, cfg.minPerTick)} · เวลาจำลอง</span>
            <div className="ml-auto flex gap-1">
              {state === 'running' && <button className="stress-b" onClick={() => stress.pause()}><Pause className="h-3.5 w-3.5" /> พัก</button>}
              {state === 'paused' && <button className="stress-b" onClick={() => stress.resume()}><Play className="h-3.5 w-3.5" /> เล่นต่อ</button>}
              {(state === 'running' || state === 'paused') && <button className="stress-b" onClick={() => stress.stop()}><Square className="h-3.5 w-3.5" /> หยุดและสรุป</button>}
              {state === 'done' && <button className="stress-b" onClick={() => stress.reset()}><RotateCcw className="h-3.5 w-3.5" /> ทดสอบใหม่</button>}</div></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-orange-500 transition-all" style={{ width: `${Math.min(100, (run.tick / cfg.ticks) * 100)}%` }} /></div>
          <label className="flex items-center gap-2 text-xs">ความเร็ว
            <select className="rounded border bg-background px-1.5 py-1" value={speed} onChange={(e) => stress.setSpeed(+e.target.value)}>{[1, 2, 4, 8, 16].map((n) => <option key={n} value={n}>{n}×</option>)}</select>
            <span className="text-muted-foreground">1 วินาทีจริง ≈ {Math.round((speed * cfg.minPerTick) / 0.4)} นาทีจำลอง</span></label>
          <div className="grid grid-cols-3 gap-2">
            <Tile k="คิวรอ" v={run.queue} sub={`สูงสุด ${run.peakQueue}`} bad={run.queue > cfg.staff * 8} />
            <Tile k="รอนานสุดตอนนี้" v={simDur(run.age)} sub={`เกินเกณฑ์ ${over} ราย`} bad={run.age > cfg.slaMin} />
            <Tile k="ห้องว่าง" v={run.free} sub={`เตียงใช้ ${run.occ}%`} bad={run.free === 0} />
            <Tile k="รับคำขอ" v={run.created} sub={`ซ้ำ ${run.dupes}`} /><Tile k="จัดห้องแล้ว" v={run.assigned} sub={`เฉลี่ยรอ ${simDur(avgWait)}`} /><Tile k="ไม่มีห้องให้" v={run.noRoom} bad={run.noRoom > 0} /></div>
          <Spark data={run.series.map((x) => x.q)} max={Math.max(10, run.peakQueue)} color="#ea580c" label="จำนวนคิวรอ" />
          <Spark data={run.series.map((x) => x.occ)} max={100} color="#0284c7" label="เตียงมีผู้ป่วย (%)" />
        </>)}
        {v && (<div className={cn('rounded-lg border-2 p-3', v.tone === 'bad' ? 'border-rose-500 bg-rose-50 dark:bg-rose-500/10' : v.tone === 'warn' ? 'border-amber-400 bg-amber-50 dark:bg-amber-500/10' : 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/10')}>
          <b>{state === 'done' ? 'สรุปผล' : 'สรุปชั่วคราว'}: {v.tone === 'bad' ? 'ระบบ/คนไม่ไหว มีคอขวดชัดเจน' : v.tone === 'warn' ? 'พอรับได้แต่เริ่มตึง' : 'รับมือได้'}</b>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs">{v.lines.map((x, i) => <li key={i}>{x}</li>)}</ul></div>)}
        <p className="text-[11px] text-muted-foreground">ใช้ข้อมูลใน Sandbox เท่านั้น ไม่กระทบระบบจริง · ดูหน้ามอนิเตอร์/คิว/ปฏิทินเปลี่ยนตามไปพร้อมกันได้ · ตัวเลขทั้งหมดเป็นเวลาจำลอง</p>
      </div>
      <style>{`.stress-b{display:inline-flex;align-items:center;gap:4px;border:1px solid hsl(var(--border));border-radius:8px;padding:4px 9px;font-size:12px;font-weight:600}.stress-b:hover{background:hsl(var(--accent))}`}</style>
    </div>)
}
