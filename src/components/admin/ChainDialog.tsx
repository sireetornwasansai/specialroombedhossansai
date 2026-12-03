import * as React from 'react'
import { Link2, CalendarPlus } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { errMsg } from '@/components/admin/common'
import { fmtDate } from '@/lib/format'
import { withHn } from '@/lib/hn'
import { fromNum, roomClash, stayOf, todayNum } from '@/lib/stay'
import { cn } from '@/lib/utils'

export const openChainEvent = 'sansai:open-chain'
/** เปิดหน้าต่าง “พักต่อ” ของรายการจอง (ปุ่ม + ปลายแถบในปฏิทิน และปุ่มในรายละเอียดการจอง) */
export const openChain = (code: string) => dispatchEvent(new CustomEvent(openChainEvent, { detail: code }))

/**
 * พักต่อ: ผู้ป่วยอยู่ต่อหลังวันสิ้นสุดเดิม
 * - ห้องเดิม → ต่อจำนวนคืนในรายการเดิม
 * - ห้องอื่น / ยังไม่จัดห้อง → พ่วงการจองใหม่ต่อท้าย (โบกี้) ผู้ป่วยคนเดิม เริ่มวันที่รายการเดิมสิ้นสุด
 */
export function ChainDialog({ code, onClose }: { code: string; onClose: () => void }) {
  const { rooms, bookings, reload } = useStaffData(); const { map } = useRoomTypes()
  const b = bookings.find((x) => x.code === code)
  const todayN = todayNum()
  const [days, setDays] = React.useState(1); const [room, setRoom] = React.useState<string>('__same'); const [busy, setBusy] = React.useState(false)
  const st = b ? stayOf(b, todayN) : null
  const sameOk = !!b?.room_id
  React.useEffect(() => { if (b && !sameOk) setRoom('') }, [b?.code, sameOk])
  if (!b || !st) return null
  const open = ['approved', 'assigned', 'admitted'].includes(b.status)
  const from = st.e, to = st.e + days
  const sameClash = b.room_id ? roomClash(b.room_id, from, to, bookings, todayN, b.code) : undefined
  const choices = rooms.filter((r) => r.id !== b.room_id && !roomClash(r.id, from, to, bookings, todayN, b.code))
  const typeName = (t: string) => map[t]?.name || t

  async function submit() {
    if (!b) return
    setBusy(true)
    try {
      if (room === '__same') {
        if (b.status === 'admitted') {
          let r = await sb.rpc('staff_extend_stay', { p_code: b.code, p_days: days, p_force: false })
          if (!r.error && String(r.data).startsWith('conflict:')) { setBusy(false); return toast(`ห้อง ${b.room_id} มีรายการ ${String(r.data).slice(9)} ซ้อนกับช่วงที่ต่อ เลือกห้องอื่นแทน`, 'warn') }
          if (r.error) return toast(errMsg(r.error), 'error')
          toast(`ต่อวันพักอีก ${days} คืนแล้ว`)
        } else {
          const r = await sb.rpc('staff_extend_booking', { p_code: b.code, p_days: days })
          if (r.error) return toast(errMsg(r.error), 'error')
          if (r.data === 'stale') return toast('สถานะเปลี่ยนไปแล้ว ต่อวันไม่ได้', 'warn')
          toast(`ต่อวันพักอีก ${days} คืนแล้ว`)
        }
      } else {
        const r = await sb.rpc('staff_chain_booking', { p_code: b.code, p_room: room || null, p_days: days })
        if (r.error) return toast(errMsg(r.error), 'error')
        toast(`พ่วงโบกี้ใหม่ ${String(r.data)} ${room ? `ห้อง ${room}` : '(ยังไม่จัดห้อง)'} แล้ว`)
      }
      reload(); onClose()
    } finally { setBusy(false) }
  }

  const opt = (v: string, title: string, sub: string, disabled?: boolean) => (
    <label key={v} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm', room === v && 'border-primary bg-primary/5', disabled && 'cursor-not-allowed opacity-50')}>
      <input type="radio" name="chain-room" className="mt-1 h-4 w-4" disabled={disabled} checked={room === v} onChange={() => setRoom(v)} />
      <span><b className="block">{title}</b><span className="text-muted-foreground">{sub}</span></span>
    </label>)

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>พักต่อ · {withHn(b.patient, b.hn)}</DialogTitle>
          <DialogDescription>รายการนี้สิ้นสุดวันที่ {fmtDate(fromNum(st.e))}{b.room_id ? ` · ห้อง ${b.room_id}` : ''}. ส่วนที่พักต่อเริ่มวันที่ {fmtDate(fromNum(from))}</DialogDescription></DialogHeader>
        {!open ? <p className="text-sm text-muted-foreground">รายการนี้อยู่ในสถานะที่พักต่อไม่ได้ (ต้องเป็นอนุมัติแล้ว จัดห้องแล้ว หรือกำลังพัก)</p> : (
          <div className="grid gap-4">
            <div>
              <div className="mb-1.5 text-sm font-medium">พักต่ออีกกี่คืน</div>
              <div className="flex flex-wrap items-center gap-2">
                {[1, 2, 3, 7].map((d) => <button key={d} type="button" onClick={() => setDays(d)} className={cn('h-11 rounded-lg border px-4 text-sm sm:h-9', days === d ? 'border-primary bg-primary/10 font-semibold text-primary' : 'hover:bg-accent')}>+{d} คืน</button>)}
                <input type="number" min={1} max={60} value={days} onChange={(e) => setDays(Math.max(1, Math.min(60, +e.target.value || 1)))} className="afld !w-20" aria-label="จำนวนคืนที่พักต่อ" />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">ช่วงที่เพิ่ม {fmtDate(fromNum(from))} – {fmtDate(fromNum(to))}</p>
            </div>
            <div className="grid gap-2" role="radiogroup" aria-label="ห้องที่พักต่อ">
              {opt('__same', `ห้องเดิม${b.room_id ? ` (${b.room_id})` : ''}`, !sameOk ? 'รายการนี้ยังไม่จัดห้อง' : sameClash ? `ไม่ว่าง: มี ${withHn(sameClash.patient, sameClash.hn)} ช่วงนี้` : 'ต่อจำนวนคืนในรายการเดิม ไม่สร้างรายการใหม่', !sameOk || !!sameClash)}
              <div className="rounded-xl border p-3">
                <div className="mb-2 text-sm font-semibold">พ่วงโบกี้ใหม่</div>
                <p className="mb-2 text-xs text-muted-foreground">สร้างการจองต่อท้ายให้ผู้ป่วยคนเดิม ใช้เมื่อย้ายห้องหรือต่อห้องคนละช่วง</p>
                <select className="afld" value={room === '__same' ? '__pick' : room} onChange={(e) => setRoom(e.target.value === '__pick' ? '__same' : e.target.value)} aria-label="ห้องของโบกี้ใหม่">
                  <option value="__pick" disabled={sameOk && !sameClash}>เลือกห้อง…</option>
                  <option value="">ยังไม่จัดห้อง (ไปรอจัดห้องในคิว)</option>
                  {choices.map((r) => <option key={r.id} value={r.id}>{r.id} · {typeName(r.type)}</option>)}
                </select>
                {!choices.length && <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">ไม่มีห้องที่ว่างตลอดช่วงนี้ เลือก “ยังไม่จัดห้อง” แล้วจัดห้องภายหลัง</p>}
              </div>
            </div>
          </div>)}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>ปิด</Button>
          {open && <Button onClick={submit} disabled={busy || room === '__same' && (!sameOk || !!sameClash)}>{room === '__same' ? <CalendarPlus className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}{busy ? 'กำลังบันทึก…' : room === '__same' ? `ต่ออีก ${days} คืน` : 'พ่วงโบกี้ใหม่'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>)
}
