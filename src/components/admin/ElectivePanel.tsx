import * as React from 'react'
import { PhoneCall, PhoneOff, Scissors, CalendarClock } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData } from '@/hooks/useStaffData'
import { Button } from '@/components/ui/button'
import { DateField } from '@/components/ui/date-field'
import { toast } from '@/components/ui/toast'
import { useConfirm } from '@/components/ui/modal'
import { errMsg } from '@/components/admin/common'
import { CONFIRM_STATUS, ELECTIVE_TYPE, ELECTIVE_WINDOW, STAY_MODES, CALL_GAP_MIN, CALLS_NEEDED, RESPONSE_MAX_H, callState, canCallAgain, confirmDue, electiveWindow, isElective } from '@/lib/policy'
import { addDays, fmtDate, fmtT, iso } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Booking } from '@/lib/types'

const L = ({ l, children, span }: { l: string; children: React.ReactNode; span?: boolean }) => <div className={span ? 'sm:col-span-2' : ''}><label className="albl !text-sm">{l}</label>{children}</div>
const OPEN = ['pending', 'approved', 'assigned']
/** เวลาผ่าตัดในรูปแบบ datetime-local (เวลาไทย) */
const toLocal = (t?: string | null) => (t ? new Date(Date.parse(t) + 7 * 3600000).toISOString().slice(0, 16) : '')

/** ข้อมูลเคสผ่าตัดล่วงหน้า: ชื่อหัตถการ พักก่อน/หลังผ่าตัด แจ้งค่าห้อง และสถานะยืนยันก่อนผ่าตัด 24 ชม. */
export function ElectivePanel({ b }: { b: Booking }) {
  const { canAct } = useAuth(); const { reload } = useStaffData(); const { confirm, node } = useConfirm()
  const [edit, setEdit] = React.useState(false); const [busy, setBusy] = React.useState(''); const [post, setPost] = React.useState(b.expected_date)
  const [override, setOverride] = React.useState(false)
  const el = isElective(b), today = iso(new Date()), win = electiveWindow(b.expected_date, today)
  const live = OPEN.includes(b.status) || b.status === 'admitted'
  if (!el && b.patient_type !== ELECTIVE_TYPE) return null
  const st = b.confirm_status ? CONFIRM_STATUS[b.confirm_status] : null
  const needOverride = !el && win !== 'ok'

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    if (needOverride && !override) return toast(`เคสผ่าตัดต้องจอง ${ELECTIVE_WINDOW[0]}–${ELECTIVE_WINDOW[1]} วันก่อนเข้าพัก — ติ๊กว่าได้รับอนุญาตหากต้องการจองนอกกรอบ`, 'warn')
    setBusy('save')
    const at = g('surgery_at') ? `${g('surgery_at')}:00+07:00` : null
    const { data, error } = await sb.rpc('staff_set_elective', { p_code: b.code, p_surgery: g('surgery'), p_mode: g('mode'), p_surgery_at: at, p_age: g('age') ? +g('age') : null, p_phone2: g('phone2') || null, p_fee: f.get('fee') === 'on', p_override: override })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว บันทึกไม่ได้' : 'บันทึกข้อมูลเคสผ่าตัดแล้ว', data === 'stale' ? 'warn' : 'success'); setEdit(false); reload()
  }
  async function setStatus(s: 'pending' | 'confirmed' | 'postponed' | 'cancelled') {
    if (s === 'cancelled' && !(await confirm(`ยกเลิกเคสผ่าตัด ${b.code} ของ ${b.patient}? ระบบจะปล่อยห้องและยกเลิกคิว`, 'ยกเลิกเคส', true))) return
    if (s === 'postponed' && (!post || post === b.expected_date)) return toast('เลือกวันนัดใหม่ที่ต่างจากเดิมก่อนกดเลื่อน', 'warn')
    setBusy(s)
    const { data, error } = await sb.rpc('staff_elective_status', { p_code: b.code, p_status: s, p_date: s === 'postponed' ? post : null })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว' : `อัปเดตสถานะเคส: ${CONFIRM_STATUS[s].label}`, data === 'stale' ? 'warn' : 'success'); reload()
  }

  return (
    <div className="mt-4 rounded-xl border p-3">
      {node}
      <div className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold"><Scissors className="h-4 w-4" /> เคสผ่าตัดล่วงหน้า
        {st && <span className={cn('rounded-full px-2 py-0.5 text-xs', st.tone)}>{st.label}</span>}
        {b.elective_override && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-700 dark:bg-slate-500/20 dark:text-slate-200">จองนอกกรอบ 3–7 วัน (ได้รับอนุญาต)</span>}</div>
      {confirmDue(b) && <div className="mb-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">เหลือไม่ถึง 24 ชม. ก่อนผ่าตัด แต่ยังไม่ได้ยืนยันกับผู้ป่วย — โทรยืนยันแล้วกด “ยืนยันแล้ว”</div>}
      {el && !edit && (
        <div className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <div><span className="text-muted-foreground">หัตถการ: </span><b>{b.surgery_name}</b></div>
          <div><span className="text-muted-foreground">รูปแบบการพัก: </span><b>{b.stay_mode ? STAY_MODES[b.stay_mode] : '–'}</b></div>
          <div><span className="text-muted-foreground">เวลาผ่าตัด: </span><b>{b.surgery_at ? fmtT(b.surgery_at) : 'ยังไม่ระบุ'}</b></div>
          <div><span className="text-muted-foreground">อายุ: </span><b>{b.patient_age ?? '–'}</b></div>
          <div><span className="text-muted-foreground">เบอร์สำรอง: </span><b>{b.phone2 || '–'}</b></div>
          <div><span className="text-muted-foreground">แจ้งค่าห้อง: </span><b>{b.fee_informed_at ? `แจ้งแล้ว (${b.fee_informed_by || '–'} · ${fmtT(b.fee_informed_at)})` : 'ยังไม่ได้แจ้ง'}</b></div>
          {b.confirmed_at && <div><span className="text-muted-foreground">ยืนยันเมื่อ: </span><b>{fmtT(b.confirmed_at)}</b></div>}
        </div>)}
      {canAct && live && (edit || !el) && (
        <form onSubmit={save} className="mt-2 grid gap-3 sm:grid-cols-2">
          <L l="ชื่อการผ่าตัด/หัตถการ *" span><input name="surgery" required defaultValue={b.surgery_name || ''} maxLength={160} className="afld" /></L>
          <L l="รูปแบบการเข้าพัก *"><select name="mode" required defaultValue={b.stay_mode || ''} className="afld"><option value="" disabled>เลือก</option>{Object.entries(STAY_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
          <L l="วัน-เวลาผ่าตัด"><input name="surgery_at" type="datetime-local" defaultValue={toLocal(b.surgery_at)} className="afld" /></L>
          <L l="อายุผู้ป่วย (ปี)"><input name="age" type="number" min={0} max={130} defaultValue={b.patient_age ?? ''} className="afld" /></L>
          <L l="เบอร์โทรสำรอง"><input name="phone2" maxLength={20} inputMode="tel" defaultValue={b.phone2 || ''} className="afld" /></L>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="fee" defaultChecked={!!b.fee_informed_at} className="h-4 w-4" /> แจ้งค่าห้อง/ส่วนต่างให้ผู้ป่วยหรือญาติรับทราบแล้ว</label>
          {needOverride && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200 sm:col-span-2"><input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
            วันนัดนี้{win === 'soon' ? 'น้อยกว่า' : 'มากกว่า'} {win === 'soon' ? ELECTIVE_WINDOW[0] : ELECTIVE_WINDOW[1]} วัน (กรอบจองล่วงหน้า {ELECTIVE_WINDOW[0]}–{ELECTIVE_WINDOW[1]} วัน) — ติ๊กยืนยันว่าได้รับอนุญาตให้จองนอกกรอบ</label>}
          <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={busy === 'save'}>{busy === 'save' ? 'กำลังบันทึก…' : 'บันทึกข้อมูลเคสผ่าตัด'}</Button>{el && <Button type="button" variant="ghost" onClick={() => setEdit(false)}>ยกเลิก</Button>}</div>
        </form>)}
      {canAct && el && !edit && OPEN.includes(b.status) && (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3">
          <Button size="sm" variant="outline" onClick={() => setEdit(true)}>แก้ข้อมูลเคส</Button>
          <Button size="sm" disabled={b.confirm_status === 'confirmed' || !!busy} onClick={() => setStatus('confirmed')}>ยืนยันแล้ว</Button>
          {b.confirm_status !== 'pending' && <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => setStatus('pending')}>กลับเป็นรอยืนยัน</Button>}
          <div className="flex items-end gap-1.5"><div className="w-40"><DateField name="postdate" min={today} max={addDays(today, 365)} defaultISO={b.expected_date} className="afld" onChange={setPost} /></div>
            <Button size="sm" variant="outline" disabled={!!busy} onClick={() => setStatus('postponed')}><CalendarClock className="h-4 w-4" /> เลื่อนวัน (ปล่อยห้อง)</Button></div>
          <Button size="sm" variant="ghost" className="text-rose-600" disabled={!!busy} onClick={() => setStatus('cancelled')}>ยกเลิกเคส</Button>
        </div>)}
      {el && <p className="mt-2 text-[11px] text-muted-foreground">นัดเข้าพัก {fmtDate(b.expected_date)} · ต้องยืนยันกับผู้ป่วยก่อนผ่าตัด 24 ชม. · เลื่อน/ยกเลิกแล้วระบบปล่อยห้องให้อัตโนมัติ</p>}
    </div>)
}

/** โทรเรียกคิว: บันทึกการโทร (ห่างกัน ≥ 15 นาที) และผู้ป่วยตอบรับ — ไม่ตอบรับภายใน 2 ชม. ระบบข้ามคิวให้อัตโนมัติ */
export function CallPanel({ b }: { b: Booking }) {
  const { canAct } = useAuth(); const { reload } = useStaffData(); const [busy, setBusy] = React.useState('')
  const [, tick] = React.useState(0); React.useEffect(() => { const i = window.setInterval(() => tick((n) => n + 1), 30000); return () => clearInterval(i) }, [])
  if (!canAct || !['approved', 'assigned'].includes(b.status)) return null
  const cs = callState(b), again = canCallAgain(b)
  const info = cs.kind === 'responded' ? 'ผู้ป่วยตอบรับแล้ว — ระบบไม่ข้ามคิว'
    : cs.kind === 'none' ? `ยังไม่ได้โทรเรียก · โทรครบ ${CALLS_NEEDED} ครั้ง (ห่างกัน ≥ ${CALL_GAP_MIN} นาที) และไม่ตอบรับใน ${RESPONSE_MAX_H} ชม. ระบบจะข้ามคิวและปล่อยห้อง`
    : cs.kind === 'calling' ? `โทรแล้ว ${cs.calls}/${CALLS_NEEDED} ครั้ง · เหลือเวลารอ ${Math.floor(cs.leftMin / 60)} ชม. ${cs.leftMin % 60} นาที${cs.calls < CALLS_NEEDED ? ' · ต้องโทรซ้ำอีก ' + (CALLS_NEEDED - cs.calls) + ' ครั้ง' : ''}`
    : cs.kind === 'skip_soon' ? 'ครบเวลาแล้ว ไม่ตอบรับ — ระบบกำลังข้ามคิวให้ (ตรวจทุก 5 นาที)' : `เกิน ${RESPONSE_MAX_H} ชม. แต่โทรไม่ครบ ${CALLS_NEEDED} ครั้ง — ต้องโทรซ้ำก่อนระบบจะข้ามคิว`
  async function call() {
    setBusy('call'); const { data, error } = await sb.rpc('staff_log_call', { p_code: b.code }); setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'too_soon' ? `ต้องห่างจากการโทรครั้งก่อน ≥ ${CALL_GAP_MIN} นาที` : data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว' : 'บันทึกการโทรแล้ว', data === 'ok' ? 'success' : 'warn'); reload()
  }
  async function resp(ok: boolean) {
    setBusy('resp'); const { data, error } = await sb.rpc('staff_mark_responded', { p_code: b.code, p_ok: ok }); setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว' : ok ? 'บันทึกว่าผู้ป่วยตอบรับแล้ว' : 'ยกเลิกการตอบรับแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  return (
    <div className="mt-4 rounded-xl border p-3">
      <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-semibold"><PhoneCall className="h-4 w-4" /> โทรเรียกคิว{(b.skip_count || 0) > 0 && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-normal text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">ถูกข้ามคิวแล้ว {b.skip_count} ครั้ง</span>}</div>
      <p className="text-xs text-muted-foreground">{info}</p>
      {b.last_call_at && <p className="text-xs text-muted-foreground">โทรล่าสุด {fmtT(b.last_call_at)}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {cs.kind !== 'responded' && <Button size="sm" variant="outline" disabled={!again || !!busy} onClick={call}><PhoneCall className="h-4 w-4" /> บันทึกการโทรครั้งที่ {cs.calls + 1}{!again ? ` (รอ ${CALL_GAP_MIN} นาที)` : ''}</Button>}
        {cs.kind !== 'responded' ? <Button size="sm" disabled={!!busy} onClick={() => resp(true)}>ผู้ป่วยตอบรับแล้ว</Button> : <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => resp(false)}><PhoneOff className="h-4 w-4" /> ยกเลิกการตอบรับ</Button>}
      </div>
    </div>)
}
