import * as React from 'react'
import { Search, CircleCheck, Circle } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { BOOKING_STATUS } from '@/lib/constants'
import { BOOKING_STATUS_EN, useLang } from '@/lib/i18n'
import { fmtT, fmtDate } from '@/lib/format'
import { useRoomTypes, roomName } from '@/hooks/usePublic'
import type { TrackRow } from '@/lib/types'
import { Slot, SlotHead } from './parts'
import type { LastBooking } from './BookingSection'

const TONE: Record<string, string> = { amber: 'bg-amber-100 text-amber-900', blue: 'bg-sky-100 text-sky-900', violet: 'bg-blue-100 text-blue-900', green: 'bg-emerald-100 text-emerald-900', red: 'bg-rose-100 text-rose-900', gray: 'bg-slate-100 text-slate-900' }

export function TrackSection({ preset }: { preset: LastBooking | null }) {
  const { map } = useRoomTypes(); const { t, lang } = useLang(); const tRef = React.useRef(t); tRef.current = t
  const [phone, setPhone] = React.useState('')
  const [rows, setRows] = React.useState<TrackRow[]>([])
  const [searched, setSearched] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const q = React.useRef('')

  const fetchRows = React.useCallback(async (p: string, quiet = false) => {
    if (!quiet) setBusy(true)
    const { data, error } = await sb.rpc('track_by_phone', { p_phone: p })
    setBusy(false)
    if (error) { if (!quiet) toast(tRef.current('tr.fail'), 'error'); return }
    setRows((data as TrackRow[]) || []); setSearched(true)
  }, [])
  React.useEffect(() => { if (!preset) return; setPhone(preset.phone); q.current = preset.phone; fetchRows(preset.phone) }, [preset, fetchRows])
  React.useEffect(() => { if (!rows.length) return; const iv = window.setInterval(() => q.current && fetchRows(q.current, true), 30000); return () => clearInterval(iv) }, [rows.length, fetchRows])
  const submit = (e: React.FormEvent) => { e.preventDefault(); q.current = phone.trim(); fetchRows(q.current) }

  return (
    <Slot id="track">
      <SlotHead label={t('tr.label')} title={t('tr.title')} text={t('tr.text')} id="track-t" />
      <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-[1fr_1.2fr]">
        <form onSubmit={submit} className="stt-glass grid content-start gap-5 p-6 sm:p-8" data-stt-reveal="">
          <div><label className="lbl">{t('tr.phone')}</label><input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} className="fld" placeholder="08xxxxxxxx" /></div>
          <button className="stt-btn stt-btn-light !h-12" disabled={busy}><Search className="h-4 w-4" /> {busy ? t('tr.checking') : t('tr.check')}</button>
        </form>
        <div className="stt-glass p-6 sm:p-8" data-stt-reveal="" aria-live="polite">
          {!rows.length && !searched && <p className="grid h-full min-h-[180px] place-items-center text-center text-lg text-slate-700">{t('tr.hint')}</p>}
          {searched && !rows.length && <p className="grid h-full min-h-[180px] place-items-center text-center text-lg text-amber-800">{t('tr.none')}</p>}
          <div className="grid gap-8">{rows.map((row) => {
            const steps: [string, string | null][] = [[t('st.sent'), row.created_at], [t('st.approved'), row.approved_at], [t('st.assigned'), row.assigned_at], [t('st.admitted'), row.admitted_at]]
            return (
              <div key={row.created_at}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={'rounded-full px-4 py-1.5 text-base font-semibold ' + TONE[BOOKING_STATUS[row.status][1]]}>{lang === 'en' ? BOOKING_STATUS_EN[row.status] : BOOKING_STATUS[row.status][0]}</span>
                  <span className="text-lg text-slate-800">{map[row.room_type] ? roomName(map[row.room_type], lang) : (row.room_type === 'doctor' ? t('rooms.doctorName') : row.room_type)} · {t('tr.appt', { d: fmtDate(row.expected_date, lang === 'en') })}</span>
                </div>
                <ol className="mt-4">{steps.map(([n, ts]) => (
                  <li key={n} className={'flex items-center gap-3 border-b border-white/10 py-3.5 ' + (ts ? '' : 'opacity-60')}>
                    {ts ? <CircleCheck className="h-6 w-6 text-emerald-700" /> : <Circle className="h-6 w-6" />}<span className="text-lg">{n}</span><span className="ml-auto text-base text-slate-700">{fmtT(ts, lang)}</span>
                  </li>))}</ol>
                {(row.status === 'pending' || row.status === 'approved') && <p className="mt-4 text-base text-slate-700">{t('tr.ahead', { n: row.ahead })}</p>}
              </div>)
          })}</div>
        </div>
      </div>
    </Slot>)
}
