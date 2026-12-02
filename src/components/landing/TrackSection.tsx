import * as React from 'react'
import { Search, CircleCheck, Circle } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { BOOKING_STATUS } from '@/lib/constants'
import { fmtT } from '@/lib/format'
import { useRoomTypes } from '@/hooks/usePublic'
import type { TrackRow } from '@/lib/types'
import { Slot, SlotHead } from './parts'
import type { LastBooking } from './BookingSection'

const TONE: Record<string, string> = { amber: 'bg-amber-300/20 text-amber-100', blue: 'bg-sky-300/20 text-sky-100', violet: 'bg-violet-300/20 text-violet-100', green: 'bg-emerald-300/20 text-emerald-100', red: 'bg-rose-300/20 text-rose-100', gray: 'bg-white/10 text-white' }

export function TrackSection({ preset }: { preset: LastBooking | null }) {
  const { map } = useRoomTypes()
  const [code, setCode] = React.useState(''); const [phone, setPhone] = React.useState('')
  const [row, setRow] = React.useState<TrackRow | null>(null)
  const [searched, setSearched] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const q = React.useRef<{ code: string; phone: string } | null>(null)

  const fetchRow = React.useCallback(async (c: string, p: string, quiet = false) => {
    if (!quiet) setBusy(true)
    const { data, error } = await sb.rpc('track_booking', { p_code: c, p_phone: p })
    setBusy(false)
    if (error) { if (!quiet) toast('ตรวจสอบไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return }
    setRow((data as TrackRow[])?.[0] || null); setSearched(true)
  }, [])
  React.useEffect(() => { if (!preset) return; setCode(preset.code); setPhone(preset.phone); q.current = preset; fetchRow(preset.code, preset.phone) }, [preset, fetchRow])
  React.useEffect(() => { if (!row) return; const iv = window.setInterval(() => q.current && fetchRow(q.current.code, q.current.phone, true), 30000); return () => clearInterval(iv) }, [row, fetchRow])
  const submit = (e: React.FormEvent) => { e.preventDefault(); q.current = { code: code.trim(), phone: phone.trim() }; fetchRow(q.current.code, q.current.phone) }
  const steps: [string, string | null][] = row ? [['ส่งคำขอ', row.created_at], ['อนุมัติ', row.approved_at], ['จัดห้อง', row.assigned_at], ['เข้าพัก', row.admitted_at]] : []

  return (
    <Slot id="track">
      <SlotHead label="ติดตามสถานะ" title="ตรวจสอบสถานะการจอง" text="ใช้รหัสจองและเบอร์โทรที่ลงไว้ ระบบอัปเดตสถานะให้อัตโนมัติทุก 30 วินาที" id="track-t" />
      <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-[1fr_1.2fr]">
        <form onSubmit={submit} className="stt-glass grid content-start gap-5 p-6 sm:p-8" data-stt-reveal="">
          <div><label className="lbl">รหัสจอง</label><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={8} className="fld tracking-[.2em]" placeholder="เช่น A1B2C" /></div>
          <div><label className="lbl">เบอร์โทร</label><input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} required inputMode="numeric" maxLength={10} className="fld" placeholder="08xxxxxxxx" /></div>
          <button className="stt-btn stt-btn-light !h-12" disabled={busy}><Search className="h-4 w-4" /> {busy ? 'กำลังตรวจสอบ…' : 'ตรวจสอบ'}</button>
        </form>
        <div className="stt-glass p-6 sm:p-8" data-stt-reveal="" aria-live="polite">
          {!row && !searched && <p className="grid h-full min-h-[180px] place-items-center text-center text-white/50">กรอกรหัสจองและเบอร์โทรเพื่อดูสถานะ</p>}
          {searched && !row && <p className="grid h-full min-h-[180px] place-items-center text-center text-amber-200">ไม่พบรายการ ตรวจรหัสและเบอร์โทรอีกครั้ง</p>}
          {row && (<>
            <div className="flex flex-wrap items-center gap-2">
              <span className={'rounded-full px-3 py-1 text-sm font-semibold ' + TONE[BOOKING_STATUS[row.status][1]]}>{BOOKING_STATUS[row.status][0]}</span>
              <span className="text-white/70">{map[row.room_type]?.name || (row.room_type === 'doctor' ? 'ให้แพทย์พิจารณา' : row.room_type)} · นัด {row.expected_date}</span>
            </div>
            <ol className="mt-5">{steps.map(([n, t]) => (
              <li key={n} className={'flex items-center gap-3 border-b border-white/10 py-3 ' + (t ? '' : 'opacity-45')}>
                {t ? <CircleCheck className="h-5 w-5 text-emerald-400" /> : <Circle className="h-5 w-5" />}<span className="text-base">{n}</span><span className="ml-auto text-sm text-white/60">{fmtT(t)}</span>
              </li>))}</ol>
            {(row.status === 'pending' || row.status === 'approved') && <p className="mt-4 text-sm text-white/55">มีคำขอห้องประเภทเดียวกันที่ยื่นก่อนหน้าและยังรอจัดห้อง {row.ahead} รายการ</p>}
          </>)}
        </div>
      </div>
    </Slot>)
}
