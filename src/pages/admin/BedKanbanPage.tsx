import * as React from 'react'
import { Star } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { ROOM_STATUS } from '@/lib/constants'
import { canMove } from '@/lib/rooms'
import { cn } from '@/lib/utils'
import { ts } from '@/lib/format'
import { Badge } from '@/components/ui/badge'
import { toast } from '@/components/ui/toast'
import { Demo, PageHead } from '@/components/admin/common'
import { RoomCard } from '@/components/admin/RoomCard'
import { WARD_LIST, wardOf } from '@/lib/wards'
import type { RoomStatus } from '@/lib/types'

const MAIN: RoomStatus[] = ['free', 'reserved', 'occupied', 'cleaning']
const EXTRA: RoomStatus[] = ['maintenance', 'disabled']

/* Kanban จัดการสถานะเตียง — ลากการ์ดเตียงข้ามคอลัมน์เพื่อเปลี่ยนสถานะ (มือถือใช้เมนู "ย้ายไป…" บนการ์ด) */
export default function BedKanbanPage() {
  const { canAct } = useAuth()
  const { rooms, bookings, moveRoom, loading } = useStaffData()
  const { map } = useRoomTypes()
  const [ward, setWard] = React.useState('all')
  const [onlyStar, setOnlyStar] = React.useState(false)
  const [drag, setDrag] = React.useState<{ id: string; from: RoomStatus } | null>(null)
  const [over, setOver] = React.useState<RoomStatus | null>(null)
  const starCount = rooms.filter((r) => r.starred).length
  const shown = rooms.filter((r) => (ward === 'all' || wardOf(r.id) === ward) && (!onlyStar || r.starred))

  const drop = (to: RoomStatus) => {
    const d = drag; setDrag(null); setOver(null)
    if (!d || d.from === to) return
    if (!canMove(d.from, to)) return toast(`ย้ายจาก “${ROOM_STATUS[d.from].label}” ไป “${ROOM_STATUS[to].label}” โดยตรงไม่ได้`, 'warn')
    moveRoom(d.id, to)
  }

  const column = (s: RoomStatus) => {
        const col = shown.filter((r) => r.status === s).sort((a, b) => ts(a.since) - ts(b.since)), st = ROOM_STATUS[s] /* อยู่ในสถานะนานสุดอยู่บนสุด */
        const ok = drag ? canMove(drag.from, s) : true
        return (
          <section key={s} aria-label={`คอลัมน์${st.label}`}
            onDragOver={(e) => { if (canAct && drag) { e.preventDefault(); setOver(s) } }} onDragLeave={() => setOver((o) => (o === s ? null : o))} onDrop={(e) => { e.preventDefault(); drop(s) }}
            className={cn('min-h-[240px] rounded-3xl border bg-muted/40 p-3 transition', over === s && ok && 'bg-primary/10 ring-2 ring-primary', drag && !ok && drag.from !== s && 'opacity-45')}>
            <div className="mb-3 flex items-center justify-between px-1"><div className="flex items-center gap-2"><span className={cn('h-3 w-3 rounded-full', st.dot, s === 'occupied' && col.length > 0 && 'motion-safe:animate-pulse')} /><h3 className="font-semibold">{st.label}</h3><Badge variant="secondary">{col.length}</Badge></div></div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
              {col.map((r) => (
                <RoomCard key={r.id} room={r} typeName={map[r.type]?.name || r.type} bookings={bookings} canAct={canAct} onMove={moveRoom}
                  draggable={canAct} onDragStart={(e) => { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; setDrag({ id: r.id, from: r.status }) }} onDragEnd={() => { setDrag(null); setOver(null) }}
                  className={cn(canAct && 'cursor-grab active:cursor-grabbing', drag?.id === r.id && 'opacity-40')} />))}
              {!col.length && <div className="grid h-24 place-items-center rounded-2xl border border-dashed text-xs text-muted-foreground">ไม่มีเตียง</div>}
            </div>
          </section>)
      }

  if (loading) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <Demo show={bookings.some((b) => b.is_demo)} />
    <PageHead title="จัดการสถานะเตียง" sub={canAct ? 'เรียงเตียงที่อยู่ในสถานะนานที่สุดไว้บนสุดของแต่ละคอลัมน์ · ลากการ์ดเตียงไปวางในคอลัมน์สถานะใหม่ ระบบบันทึกและแจ้งทุกเครื่องทันที (ลากไม่ได้บนมือถือ ให้ใช้เมนู “ย้ายไป…” ในการ์ด)' : 'บทบาทนี้ดูได้อย่างเดียว'}
      right={<div className="flex flex-wrap gap-1.5">{[['all', 'ทุกหอ'], ...WARD_LIST.map((w) => [w, `${w} ว่าง ${rooms.filter((r) => wardOf(r.id) === w && r.status === 'free').length}`])].map(([k, l]) => (
        <button key={k} onClick={() => setWard(k)} className={cn('rounded-full border px-3 py-1 text-xs', ward === k ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-accent')}>{l}</button>))}<button onClick={() => setOnlyStar((v) => !v)} aria-pressed={onlyStar} className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs', onlyStar ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200' : 'hover:bg-accent')}><Star className={cn('h-3.5 w-3.5', onlyStar && 'fill-current')} />เคสติดดาว {starCount}</button></div>} />
    <div className="grid gap-4 md:grid-cols-[repeat(2,minmax(0,1fr))] xl:grid-cols-[repeat(4,minmax(0,1fr))]">{MAIN.map(column)}</div>
    <h3 className="mb-2 mt-8 px-1 text-sm font-semibold text-muted-foreground">สถานะพิเศษ (ปรับปรุง / ปิดการใช้งาน)</h3>
    <div className="grid gap-4 md:grid-cols-[repeat(2,minmax(0,1fr))]">{EXTRA.map(column)}</div>
    <p className="mt-4 text-xs text-muted-foreground">กติกา: ว่าง → จองไว้/มีผู้พัก/เตรียมห้อง · จองไว้ → มีผู้พัก (รับเข้าพักตามคิว) หรือ ว่าง (ปล่อยคิวกลับไปรอจัดห้อง) · มีผู้พัก → เตรียมห้อง (จำหน่าย) · เตรียมห้อง (รอทำความสะอาด/รอซ่อม) → ว่าง ต้องกดยืนยัน “ทำความสะอาดแล้ว · พร้อมใช้งาน” (บันทึกเวลาเตรียมห้อง) · ว่าง/เตรียมห้อง → อยู่ระหว่างปรับปรุง หรือ ปิดการใช้งาน (ไม่นับเป็นเตียงทั้งหมด และไม่ถูกจัดให้ผู้ป่วย)</p>
  </>)
}
