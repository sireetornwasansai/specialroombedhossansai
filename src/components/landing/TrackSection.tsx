import * as React from 'react'
import { Search, CircleCheck, Circle } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { BOOKING_STATUS } from '@/lib/constants'
import { fmtT, fmtDate } from '@/lib/format'
import { useRoomTypes, usePublicRpc } from '@/hooks/usePublic'
import type { TrackRow } from '@/lib/types'
import { Slot, SlotHead } from './parts'
import type { LastBooking } from './BookingSection'

const TONE: Record<string, string> = { amber: 'bg-amber-100 text-amber-900', blue: 'bg-sky-100 text-sky-900', violet: 'bg-violet-100 text-violet-900', green: 'bg-emerald-100 text-emerald-900', red: 'bg-rose-100 text-rose-900', gray: 'bg-slate-100 text-slate-800' }

export function TrackSection({ preset }: { preset: LastBooking | null }) {
  const { map } = useRoomTypes(); const rpc = usePublicRpc()
  const [phone, setPhone] = React.useState('')
  const [rows, setRows] = React.useState<TrackRow[]>([])
  const [searched, setSearched] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const q = React.useRef('')

  const fetchRows = React.useCallback(async (p: string, quiet = false) => {
    if (!quiet) setBusy(true)
    const { data, error } = await rpc('track_by_phone', { p_phone: p })
    setBusy(false)
    if (error) { if (!quiet) toast('ตรวจสอบไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
    setRows((data as TrackRow[]) || []); setSearched(true)
  }, [rpc])
  React.useEffect(() => { if (!preset) return; setPhone(preset.phone); q.current = preset.phone; fetchRows(preset.phone) }, [preset, fetchRows])
  React.useEffect(() => { if (!rows.length) return; const iv = window.setInterval(() => q.current && fetchRows(q.current, true), 30000); return () => clearInterval(iv) }, [rows.length, fetchRows])
  const submit = (e: React.FormEvent) => { e.preventDefault(); q.current = phone.trim(); fetchRows(q.current) }

  return (
    <Slot id="track">
      <SlotHead label="ติดตามสถานะ" title="ตรวจสอบสถานะการจอง" text="กรอกเบอร์โทรที่ใช้จอง ระบบอัปเดตสถานะให้อัตโนมัติทุก 30 วินาที" id="track-t" />
      <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-[1fr_1.2fr]">
        <form onSubmit={submit} className="stt-glass grid content-start gap-5 p-6 sm:p-8" data-stt-reveal="">
          <div><label className="lbl">เบอร์โทร</label><input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} className="fld" placeholder="08xxxxxxxx" /></div>
          <button className="stt-btn stt-btn-light !h-12" disabled={busy}><Search className="h-4 w-4" /> {busy ? 'กำลังตรวจสอบ…' : 'ตรวจสอบ'}</button>
        </form>
        <div className="stt-glass p-6 sm:p-8" data-stt-reveal="" aria-live="polite">
          {!rows.length && !searched && <p className="grid h-full min-h-[180px] place-items-center text-center text-lg text-slate-600">กรอกเบอร์โทรที่ใช้จองเพื่อดูสถานะ</p>}
          {searched && !rows.length && <p className="grid h-full min-h-[180px] place-items-center text-center text-lg text-amber-700">ไม่พบรายการจองของเบอร์นี้ ตรวจสอบเบอร์โทรอีกครั้ง</p>}
          <div className="grid gap-8">{rows.map((row) => {
            const steps: [string, string | null][] = [['ส่งคำขอ', row.created_at], ['อนุมัติ', row.approved_at], ['จัดห้อง', row.assigned_at], ['เข้าพัก', row.admitted_at]]
            return (
              <div key={row.created_at}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={'rounded-full px-4 py-1.5 text-base font-semibold ' + TONE[BOOKING_STATUS[row.status][1]]}>{BOOKING_STATUS[row.status][0]}</span>
                  <span className="text-lg text-slate-800">{map[row.room_type]?.name || (row.room_type === 'doctor' ? 'ให้แพทย์พิจารณา' : row.room_type)} · นัด {fmtDate(row.expected_date)}</span>
                </div>
                <ol className="mt-4">{steps.map(([n, t]) => (
                  <li key={n} className={'flex items-center gap-3 border-b border-violet-100 py-3.5 ' + (t ? '' : 'opacity-60')}>
                    {t ? <CircleCheck className="h-6 w-6 text-emerald-600" /> : <Circle className="h-6 w-6" />}<span className="text-lg">{n}</span><span className="ml-auto text-base text-slate-600">{fmtT(t)}</span>
                  </li>))}</ol>
                {(row.status === 'pending' || row.status === 'approved') && <p className="mt-4 text-base text-slate-600">มีคำขอห้องประเภทเดียวกันที่ยื่นก่อนหน้าและยังรอจัดห้อง {row.ahead} รายการ</p>}
              </div>)
          })}</div>
        </div>
      </div>
    </Slot>)
}
