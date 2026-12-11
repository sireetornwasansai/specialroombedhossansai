import * as React from 'react'
import { UserPlus, Pencil, Phone, ShieldCheck, ArrowRightLeft, Check, BedDouble, SprayCan, Wrench, Ban, Hammer, LogOut, CalendarPlus, Camera, UserCheck, Trash2 } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DateField, CalendarDateField } from '@/components/ui/date-field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { useConfirm } from '@/components/ui/modal'
import { BookingBadge, RoomBadge, errMsg } from '@/components/admin/common'
import { openBookingEvent, openBedEvent, openStaffBookEvent, openHoldEvent, openRoomStateEvent, openRoomState, openBooking, openBed, openStaffBook, type StaffBookPrefill } from '@/lib/events'
import { ChainDialog, openChain, openChainEvent } from '@/components/admin/ChainDialog'
import { HN_PATTERN, hnValid, normHn, HN_ERR, withHn } from '@/lib/hn'
import { RESERVE, patientPays, wardName, wardOf, WARD_LIST } from '@/lib/wards'
import { INSURANCE, PATIENT_TYPES, TITLES, BOOKING_POINTS, OTHER_POINT, LOS_DEFAULT, ROOM_STATUS, CLEAN_SUB, BOOKING_STATUS, isClosed } from '@/lib/constants'
import { fmtDate, fmtT, iso, addDays } from '@/lib/format'
import { bookedBy, heldBy } from '@/lib/rooms'
import { ELECTIVE_TYPE, ELECTIVE_WINDOW, PRIORITY, asmGate, byQueue, electiveWindow, priorityOf } from '@/lib/policy'
import { shrinkImage } from '@/lib/image'
import { cn } from '@/lib/utils'
import { ElectivePanel, CallPanel } from '@/components/admin/ElectivePanel'
import type { Booking, CleanSub, Room, RoomStatus } from '@/lib/types'

export { openBookingEvent, openBedEvent, openStaffBookEvent, openBooking, openBed, openStaffBook }

const F = ({ l, children, span }: { l: string; children: React.ReactNode; span?: boolean }) => <div className={span ? 'sm:col-span-2' : ''}><label className="albl !text-sm">{l}</label>{children}</div>
const opts = (a: string[]) => a.map((x) => <option key={x}>{x}</option>)
const Line = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 border-b py-2 text-[15px] last:border-0"><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div>

/** ช่อง “จุดที่จอง”: เลือกจากรายการ หรือเลือก “อื่น ๆ” แล้วพิมพ์ชื่อจุดเอง — อ่านค่าด้วย pointOf(g) */
function PointField({ defaultValue = '' }: { defaultValue?: string }) {
  const known = BOOKING_POINTS.includes(defaultValue)
  const [sel, setSel] = React.useState(known ? defaultValue : defaultValue ? OTHER_POINT : '')
  return (<>
    <select name="point_sel" required value={sel} onChange={(e) => setSel(e.target.value)} className="afld" aria-label="จุดที่จอง"><option value="" disabled>เลือก</option>{opts(BOOKING_POINTS)}</select>
    {sel === OTHER_POINT && <input name="point_other" required defaultValue={known || defaultValue === OTHER_POINT ? '' : defaultValue} maxLength={80} placeholder="พิมพ์ชื่อจุดที่จอง" aria-label="ชื่อจุดที่จอง (อื่น ๆ)" className="afld mt-2" />}
  </>)
}
const pointOf = (g: (k: string) => string) => (g('point_sel') === OTHER_POINT ? g('point_other') : g('point_sel'))

/** ลบรายการจอง — ต้องใส่รหัสผ่านของบัญชีที่ล็อกอินอยู่ (ตรวจที่ฐานข้อมูล) */
function DeleteBookingDialog({ b, onClose }: { b: Booking; onClose: () => void }) {
  const { reload } = useStaffData(); const [pw, setPw] = React.useState(''); const [busy, setBusy] = React.useState(false)
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true)
    const { data, error } = await sb.rpc('booking_delete_v4', { p_code: b.code, p_password: pw })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    if (data === 'bad_password') { setPw(''); return toast('รหัสผ่านไม่ถูกต้อง', 'error') }
    if (data === 'stale') { toast('สถานะเปลี่ยนไปแล้ว ลบไม่ได้ (รายการอาจเข้าพักแล้วหรือถูกลบไปก่อน)', 'warn'); reload(); onClose(); return }
    toast('ลบรายการจองแล้ว'); reload(); onClose()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>ลบรายการจอง</DialogTitle><DialogDescription>{withHn(b.patient, b.hn)} · {b.code}{b.room_id ? ` · ห้อง ${b.room_id} จะถูกปล่อยว่าง` : ''} — ลบแล้วกู้คืนไม่ได้</DialogDescription></DialogHeader>
        <form onSubmit={go} className="grid gap-3">
          <F l="ใส่รหัสผ่านของบัญชีที่ล็อกอินอยู่เพื่อยืนยัน"><input type="password" required autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} className="afld" /></F>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" variant="danger" disabled={busy || !pw}><Trash2 className="h-4 w-4" /> {busy ? 'กำลังลบ…' : 'ลบรายการจอง'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>)
}

/** ดู/แก้ไขรายละเอียดรายการจอง (ใช้ร่วมกันทั้งจากการ์ดเตียง ปฏิทิน และคิว)
 *  ผู้จัดการเตียง/แอดมิน แก้ไข-ลบได้ทุกรายการ · จุดจอง แก้ไข-ลบได้เฉพาะรายการที่ตนเองจอง และก่อนเข้าพักเท่านั้น */
function BookingEditor({ b, onSaved }: { b: Booking; onSaved: () => void }) {
  const { canAct, isBooker, user } = useAuth(); const { reload } = useStaffData(); const { map } = useRoomTypes()
  const [edit, setEdit] = React.useState(false); const [busy, setBusy] = React.useState(false); const [del, setDel] = React.useState(false)
  const mine = isBooker && !!user && b.created_by === user.id
  const beforeStay = ['pending', 'approved', 'assigned'].includes(b.status)
  const editable = (canAct && (beforeStay || b.status === 'admitted')) || (mine && beforeStay)
  const deletable = (canAct || mine) && beforeStay

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    if (!hnValid(g('hn'))) return toast(HN_ERR, 'error')
    setBusy(true)
    const { data, error } = await sb.rpc('booking_update_v4', { p_code: b.code, p_patient: g('patient'), p_insurance: g('ins'), p_point: pointOf(g), p_date: g('date'), p_diagnosis: g('diagnosis') || null, p_reason: g('reason'),
      p_hn: g('hn') || null, p_ptype: g('ptype') || null, p_doctor: g('doctor') || null,
      ...(canAct ? { p_phone: g('phone') || null, p_los: g('los') ? +g('los') : null, p_booker: g('booker') } : {}) })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว แก้ไขไม่ได้' : 'บันทึกการแก้ไขแล้ว', data === 'stale' ? 'warn' : 'success'); reload(); setEdit(false); onSaved()
  }

  if (!edit) return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2"><b className="text-lg">{b.patient}</b><BookingBadge s={b.status} />{b.is_demo && <Badge variant="gray">ข้อมูลจำลอง</Badge>}</div>
      <Line k="รหัสอ้างอิง" v={<span className="font-mono">{b.code}</span>} />
      <Line k="HN" v={b.hn ? <span className="font-mono">{b.hn}</span> : '–'} />
      <Line k="การวินิจฉัยโรค" v={b.diagnosis || '–'} />
      <Line k="ประเภทผู้ป่วย" v={b.patient_type || '–'} /><Line k="แพทย์เจ้าของไข้" v={b.doctor || '–'} />
      {canAct && b.phone && <Line k="เบอร์โทร" v={<a className="inline-flex items-center gap-1 text-primary" href={`tel:${b.phone}`}><Phone className="h-3.5 w-3.5" />{b.phone}</a>} />}
      <Line k="สิทธิการรักษา" v={b.insurance || '–'} /><Line k="ผู้ป่วยจ่ายค่าห้อง/วัน" v={patientPays(b.insurance) === null ? '–' : `${patientPays(b.insurance)!.toLocaleString('th-TH')} บาท`} /><Line k="จุดที่จอง" v={b.ward || '–'} />
      {canAct && <Line k="ประเภทห้อง" v={map[b.room_type]?.name || (b.room_type === 'doctor' ? 'ให้แพทย์พิจารณา' : b.room_type)} />}
      <Line k="ห้องที่จัดให้" v={b.room_id || 'ยังไม่จัดห้อง'} /><Line k="วันที่จะเข้ารักษา" v={fmtDate(b.expected_date)} />
      {canAct && <Line k="ประมาณการพัก" v={b.los_days ? `${b.los_days} คืน` : `ยังไม่ระบุ (ปฏิทินแสดง ${LOS_DEFAULT} คืน)`} />}
      <Line k="จองโดย" v={bookedBy(b)} />
      <Line k="ส่งคำขอเมื่อ" v={fmtT(b.created_at)} />
      <Line k="ความยินยอมข้อมูลส่วนบุคคล" v={b.consent_version ? <span className="inline-flex items-center gap-1 text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" />{b.consent_version}</span> : 'ไม่มีบันทึก'} />
      {b.reason && <Line k="หมายเหตุ" v={b.reason} />}
      {(editable || deletable) && <div className="mt-3 flex flex-wrap gap-2">
        {editable && <Button variant="outline" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> แก้ไขรายละเอียด</Button>}
        {deletable && <Button variant="ghost" className="text-rose-600" onClick={() => setDel(true)}><Trash2 className="h-4 w-4" /> ลบรายการจอง</Button>}
      </div>}
      {mine && beforeStay && <p className="mt-2 text-xs text-muted-foreground">ผู้ป่วยต้องรอที่หอสามัญก่อน? แก้ “จุดที่จอง” และวันที่ให้ตรงกับความจริง เพื่อให้ผู้จัดการเตียง (F6) เตรียมจัดห้องได้ถูกต้อง</p>}
      <ElectivePanel b={b} />{canAct && <CallPanel b={b} />}
      {canAct && ['pending', 'approved', 'assigned', 'admitted'].includes(b.status) && <BookingManage b={b} />}
      {del && <DeleteBookingDialog b={b} onClose={() => setDel(false)} />}
    </div>)

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <F l="ชื่อผู้ป่วย (รวมคำนำหน้า)" span><input name="patient" required defaultValue={b.patient} maxLength={120} className="afld" /></F>
      <F l="HN ผู้ป่วย (ถ้าทราบ)"><input name="hn" defaultValue={b.hn || ''} maxLength={20} pattern={HN_PATTERN} title={HN_ERR} autoComplete="off" className="afld" /></F>
      <F l="การวินิจฉัยโรค"><input name="diagnosis" defaultValue={b.diagnosis || ''} maxLength={300} className="afld" /></F>
      <F l="ประเภทผู้ป่วย (ไม่บังคับ)"><select name="ptype" defaultValue={b.patient_type || ''} className="afld"><option value="">ไม่ระบุ</option>{opts(b.patient_type && !PATIENT_TYPES.includes(b.patient_type) ? [...PATIENT_TYPES, b.patient_type] : PATIENT_TYPES)}</select></F>
      <F l="แพทย์เจ้าของไข้ (ไม่บังคับ)"><input name="doctor" defaultValue={b.doctor || ''} maxLength={120} placeholder="เช่น นพ.สมชาย ใจดี" className="afld" /></F>
      <F l="วันที่จะเข้ารักษา"><CalendarDateField name="date" required defaultISO={b.expected_date} min={b.expected_date < iso(new Date()) ? undefined : iso(new Date())} max={addDays(iso(new Date()), 365)} className="afld" /></F>
      <F l="สิทธิการรักษา"><select name="ins" defaultValue={b.insurance || INSURANCE[0]} className="afld">{opts(INSURANCE)}</select></F>
      <F l="จุดที่จอง"><PointField defaultValue={b.ward || ''} /></F>
      {canAct && <F l="เบอร์โทร (10 หลัก ถ้ามี)"><input name="phone" defaultValue={b.phone || ''} pattern="[0-9]{10}" maxLength={10} inputMode="numeric" className="afld" /></F>}
      {canAct && <F l="ประมาณการพัก (คืน)"><input name="los" type="number" min={1} max={90} defaultValue={b.los_days ?? ''} placeholder={`ว่าง = ${LOS_DEFAULT}`} className="afld" /></F>}
      {canAct && <F l="ผู้จอง"><input name="booker" defaultValue={b.booker_name || ''} maxLength={120} className="afld" /></F>}
      <F l="หมายเหตุ" span><input name="reason" defaultValue={b.reason || ''} maxLength={200} className="afld" /></F>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</Button><Button type="button" variant="ghost" onClick={() => setEdit(false)}>ยกเลิก</Button></div>
    </form>)
}

/** จัดการรายการจองจากหน้าต่างรายละเอียด: อัปเดตสถานะ (อนุมัติ → จัดห้อง → รับเข้าพัก / ยกเลิก) และย้ายวัน/ห้อง — ใช้ร่วมกับปฏิทิน คิว และการ์ดเตียง */
function BookingManage({ b }: { b: Booking }) {
  const { rooms, allRooms, wardLocked, bookings, reload } = useStaffData(); const { map } = useRoomTypes(); const { confirm, node } = useConfirm()
  /* ผู้จัดการเตียง (ไม่ล็อกหอ) เลือกได้ทุกตึก/ทุกเตียง ไม่ขึ้นกับตัวกรองหอด้านบน */
  const pool = wardLocked ? rooms : allRooms
  const [busy, setBusy] = React.useState(''); const [date, setDate] = React.useState(b.expected_date); const [room, setRoom] = React.useState(b.room_id || '')
  const today = iso(new Date()); const doctor = b.room_type === 'doctor'
  const admitted = b.status === 'admitted'
  const primary: [string, string] | null = b.status === 'pending' ? ['approve', 'อนุมัติ'] : b.status === 'approved' ? ['assign', 'จัดห้องให้อัตโนมัติ'] : b.status === 'assigned' ? ['admit', 'รับเข้าพัก'] : null

  async function act(k: string) {
    if (k === 'cancel' && !(await confirm(`ยกเลิกการจอง ${b.code} ของ ${b.patient}?`, 'ยกเลิกการจอง', true))) return
    setBusy(k)
    const { data, error } = await sb.rpc('staff_action', { p_action: k, p_id: b.code })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    if (data === 'no_room') return toast('ไม่มีห้องว่างที่ตรงกับสาขา/สิทธิ ลองเลือกห้องเองด้านล่าง', 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว' : 'อัปเดตสถานะแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  async function discharge() {
    if (!(await confirm(`ผู้ป่วยออก (จำหน่าย) ${withHn(b.patient, b.hn)}${b.room_id ? ` · ห้อง ${b.room_id} จะเข้าสถานะเตรียมห้อง` : ''}?`, 'ผู้ป่วยออก'))) return
    setBusy('discharge')
    const { data, error } = await sb.rpc('staff_discharge_booking', { p_code: b.code })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว' : 'บันทึกผู้ป่วยออกแล้ว ห้องเข้าสถานะเตรียมห้อง', data === 'stale' ? 'warn' : 'success'); reload()
  }
  async function setType(t: string) {
    if (!t) return
    const { data, error } = await sb.rpc('staff_set_booking_type', { p_code: b.code, p_type: t })
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว' : 'กำหนดประเภทห้องแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  async function move() {
    if (!date) return toast('กรอกวันที่ให้ถูกต้อง (วว/ดด/ปปปป)', 'warn')
    const dChg = date !== b.expected_date, rChg = !!room && room !== (b.room_id || '')
    if (!dChg && !rChg) return toast('ยังไม่ได้เปลี่ยนวันหรือห้อง', 'warn')
    setBusy('move')
    const { data, error } = await sb.rpc('staff_reschedule_booking', { p_code: b.code, p_date: date, p_room: rChg ? room : null })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว ย้ายไม่ได้' : 'ย้ายการจองแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  const heldDirect = (r: Room) => r.status === 'reserved' && !bookings.some((x) => x.room_id === r.id && x.status === 'assigned' && x.code !== b.code)
  return (
    <div className="mt-4 grid gap-4 border-t pt-4">
      {node}
      <div>
        <div className="mb-2 text-sm font-semibold">อัปเดตสถานะ</div>
        {doctor && <div className="mb-2 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">ผู้ป่วยเลือก “ให้แพทย์พิจารณา” — กำหนดประเภทห้องก่อน
          <select className="afld !min-h-8 !w-auto !py-1" defaultValue="" onChange={(e) => setType(e.target.value)} aria-label="กำหนดประเภทห้อง"><option value="">เลือกประเภท…</option>{Object.values(map).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></div>}
        <div className="flex flex-wrap gap-2">
          {primary && <Button disabled={(doctor && b.status !== 'assigned') || busy === primary[0]} onClick={() => act(primary[0])}><Check className="h-4 w-4" /> {primary[1]}</Button>}
          {!admitted && <Button variant="ghost" className="text-rose-600" disabled={busy === 'cancel'} onClick={() => act('cancel')}>ยกเลิกการจอง</Button>}
          {admitted && <Button disabled={busy === 'discharge'} onClick={discharge}><LogOut className="h-4 w-4" /> {busy === 'discharge' ? 'กำลังบันทึก…' : 'ผู้ป่วยออก (จำหน่าย)'}</Button>}
          <Button variant="outline" onClick={() => openChain(b.code)}><CalendarPlus className="h-4 w-4" /> {admitted ? 'ขยายวันเข้าพัก / พักต่อ' : 'พักต่อ'}</Button>
        </div>
      </div>
      {!admitted && <div>
        <div className="mb-2 text-sm font-semibold">ย้ายวัน / ย้ายห้อง</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <F l="วันที่จะเข้ารักษา"><DateField name="mvdate" min={today} max={addDays(today, 365)} defaultISO={b.expected_date} className="afld" onChange={setDate} /></F>
          <F l="ตึก / เตียงที่จะจัดให้">
            <select className="afld" value={room} onChange={(e) => setRoom(e.target.value)} disabled={b.status === 'pending'} aria-label="ย้ายไปห้อง">
              <option value="">{b.room_id ? `ห้องเดิม ${b.room_id}` : 'ยังไม่จัดห้อง'}</option>
              {[...WARD_LIST, null].map((w) => { const rs = pool.filter((r) => r.id !== b.room_id && wardOf(r.id) === w); if (!rs.length) return null
                const opt = rs.map((r) => <option key={r.id} value={r.id} disabled={r.status === 'occupied' || isClosed(r.status) || heldDirect(r)}>{r.id} · {map[r.type]?.name || r.type} · {ROOM_STATUS[r.status].label}{heldDirect(r) ? ' (จองไว้โดยตรง)' : ''}</option>)
                return w ? <optgroup key={w} label={wardName(w + '-') || w}>{opt}</optgroup> : <React.Fragment key="other">{opt}</React.Fragment> })}
            </select>
            {b.status === 'pending' && <p className="mt-1 text-xs text-muted-foreground">ต้องอนุมัติก่อนจึงจะเลือกห้องได้ (ย้ายวันได้เลย)</p>}
          </F>
        </div>
        <Button className="mt-3" variant="outline" disabled={busy === 'move'} onClick={move}><ArrowRightLeft className="h-4 w-4" /> {busy === 'move' ? 'กำลังย้าย…' : 'ย้ายการจอง'}</Button>
      </div>}
    </div>)
}

/** หน้าต่างกรอกข้อมูลผู้ขอจอง ก่อนย้ายเตียงว่างไปสถานะ "จองไว้": ต้องมีเบอร์โทรผู้ขอ หรือติ๊กว่าเจ้าหน้าที่รับประสาน */
function HoldDialog({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const { rooms, moveRoom } = useStaffData(); const room = rooms.find((r) => r.id === roomId)
  const [staff, setStaff] = React.useState(false); const [phone, setPhone] = React.useState(''); const [patient, setPatient] = React.useState(''); const [hn, setHn] = React.useState('')
  const [busy, setBusy] = React.useState(false); const [tried, setTried] = React.useState(false)
  const phoneOk = /^[0-9]{10}$/.test(phone), hnOk = hnValid(hn)
  const contactErr = !staff && !phoneOk ? 'ต้องกรอกเบอร์โทร 10 หลักของผู้ขอ หรือติ๊ก “เจ้าหน้าที่รับประสาน”' : phone && !phoneOk ? 'เบอร์โทรต้องเป็นตัวเลข 10 หลัก' : ''
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setTried(true)
    if (contactErr || !hnOk) return
    setBusy(true)
    const ok = await moveRoom(roomId, 'reserved', { phone: phoneOk ? phone : undefined, staff, patient: patient.trim(), hn: normHn(hn) })
    setBusy(false)
    if (ok) { toast(`ย้ายเตียง ${roomId} ไปสถานะ “จองไว้” แล้ว`); onClose() }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>จองไว้ — เตียง {roomId}{room ? ` (${ROOM_STATUS[room.status].label} → จองไว้)` : ''}</DialogTitle>
          <DialogDescription>ระบุผู้ขอจองเตียงนี้ เพื่อให้ติดต่อกลับได้ ต้องมีเบอร์โทรผู้ขอ หรือติ๊กว่าเจ้าหน้าที่รับประสานเอง</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-3" noValidate>
          <F l="เบอร์โทรผู้ขอจอง (10 หลัก)"><input name="hold_phone" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" maxLength={10} placeholder="08xxxxxxxx" autoComplete="off" className="afld" aria-invalid={tried && !!contactErr} /></F>
          <label className="flex items-center gap-2 rounded-lg bg-accent/60 p-3 text-sm font-medium"><input type="checkbox" checked={staff} onChange={(e) => setStaff(e.target.checked)} className="h-4 w-4" /> เจ้าหน้าที่รับประสาน (ไม่มีเบอร์ผู้ขอ)</label>
          {tried && contactErr && <p role="alert" className="text-sm font-medium text-rose-600">{contactErr}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <F l="ชื่อผู้ป่วย (ถ้าทราบ)"><input name="hold_patient" value={patient} onChange={(e) => setPatient(e.target.value)} maxLength={120} className="afld" /></F>
            <F l="HN ผู้ป่วย (ถ้าทราบ)"><input name="hold_hn" value={hn} onChange={(e) => setHn(e.target.value)} maxLength={20} autoComplete="off" className="afld" aria-invalid={!hnOk} /></F>
          </div>
          {!hnOk && <p role="alert" className="text-sm font-medium text-rose-600">{HN_ERR}</p>}
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={busy}><BedDouble className="h-4 w-4" /> {busy ? 'กำลังบันทึก…' : 'ยืนยันจองไว้'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>)
}

/** ข้อมูลผู้ขอจอง ของเตียงที่ “จองไว้” โดยตรง */
function HoldInfoView({ room }: { room: Room }) {
  if (room.status !== 'reserved' || !(room.hold_phone || room.hold_staff || room.hold_patient || room.hold_hn)) return null
  return (
    <div className="rounded-xl border p-4"><div className="mb-1 text-sm font-semibold text-muted-foreground">ผู้ขอจองเตียงนี้</div>
      {room.hold_patient && <Line k="ผู้ป่วย" v={room.hold_patient} />}
      {room.hold_hn && <Line k="HN" v={<span className="font-mono">{room.hold_hn}</span>} />}
      <Line k="ผู้ขอ" v={room.hold_staff ? 'เจ้าหน้าที่รับประสาน' : room.hold_phone ? <a className="inline-flex items-center gap-1 text-primary" href={`tel:${room.hold_phone}`}><Phone className="h-3.5 w-3.5" />{room.hold_phone}</a> : '–'} />
      {room.hold_staff && room.hold_phone && <Line k="เบอร์โทร" v={room.hold_phone} />}
      {room.hold_at && <Line k="ขอจองเมื่อ" v={fmtT(room.hold_at)} />}
    </div>)
}

/** หน้าต่างเปลี่ยนสถานะที่ต้องระบุรายละเอียด/ยืนยัน: เตรียมห้อง (รอทำความสะอาด/รอซ่อม) · อยู่ระหว่างปรับปรุง · ปิดการใช้งาน · ยืนยันพร้อมใช้งาน */
function RoomStateDialog({ roomId, to, onClose }: { roomId: string; to: RoomStatus; onClose: () => void }) {
  const { rooms, moveRoom } = useStaffData(); const room = rooms.find((r) => r.id === roomId)
  const [sub, setSub] = React.useState<CleanSub>(room?.sub || 'wait_clean'); const [note, setNote] = React.useState(room?.note || '')
  const [sure, setSure] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const ready = to === 'free', needSure = ready
  const title = ready ? (room?.status === 'cleaning' ? 'ยืนยัน: ทำความสะอาดและพร้อมใช้งาน' : 'เปิดใช้งานห้อง (กลับเป็นว่าง)') : to === 'cleaning' ? 'ตั้งสถานะ: เตรียมห้อง' : to === 'maintenance' ? 'ตั้งสถานะ: อยู่ระหว่างปรับปรุง' : 'ตั้งสถานะ: ปิดการใช้งาน'
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (needSure && !sure) return
    setBusy(true); const ok = await moveRoom(roomId, to, undefined, { sub: to === 'cleaning' ? sub : undefined, note: ready ? undefined : note.trim() || undefined }); setBusy(false)
    if (ok) { toast(ready ? `ห้อง ${roomId} พร้อมใช้งานแล้ว (ว่าง)` : `ตั้งห้อง ${roomId} เป็น “${to === 'cleaning' ? CLEAN_SUB[sub].label : ROOM_STATUS[to].label}” แล้ว`); onClose() }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{title} — ห้อง {roomId}</DialogTitle>
          <DialogDescription>{ready ? 'การยืนยันนี้เป็นการรับรองว่าห้องสะอาด เรียบร้อย พร้อมรับผู้ป่วยรายถัดไป ระบบจะบันทึกเวลาเตรียมห้องและผู้ยืนยัน' : 'ระบบจะบันทึกสถานะนี้และเวลาที่เริ่ม ห้องจะไม่ถูกจัดให้ผู้ป่วยจนกว่าจะกลับเป็นว่าง'}</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          {to === 'cleaning' && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="สถานะย่อยของเตรียมห้อง">
              {(Object.keys(CLEAN_SUB) as CleanSub[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={sub === k} onClick={() => setSub(k)}
                  className={cn('flex items-center justify-center gap-2 rounded-xl border-2 p-3 text-[15px] font-semibold transition', sub === k ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent')}>
                  {k === 'wait_clean' ? <SprayCan className="h-4 w-4" /> : <Wrench className="h-4 w-4" />}{CLEAN_SUB[k].label}</button>))}
            </div>)}
          {!ready && <F l={to === 'cleaning' ? 'หมายเหตุ (ถ้ามี) เช่น รายการที่ต้องซ่อม' : 'เหตุผล/กำหนดเสร็จ (ถ้ามี)'}><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="afld" placeholder={to === 'maintenance' ? 'เช่น ปรับปรุงห้องน้ำ เสร็จประมาณวันที่ …' : to === 'disabled' ? 'เช่น งดใช้ชั่วคราวตามนโยบาย' : 'เช่น ก๊อกน้ำรั่ว'} /></F>}
          {ready && <label className="flex items-start gap-2 rounded-xl border-2 border-emerald-500/60 bg-emerald-500/10 p-3 text-[15px] font-medium">
            <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1 h-4 w-4" />
            <span>{room?.status === 'cleaning' ? <>ยืนยันว่าห้อง {roomId} ได้รับการทำความสะอาด{room.sub === 'wait_repair' ? ' และซ่อมแซม' : ''}เรียบร้อยแล้ว พร้อมใช้งาน</> : <>ยืนยันว่าห้อง {roomId} พร้อมใช้งานแล้ว</>}</span></label>}
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button>
            <Button type="submit" disabled={busy || (needSure && !sure)}>{ready ? <Check className="h-4 w-4" /> : <BedDouble className="h-4 w-4" />} {busy ? 'กำลังบันทึก…' : ready ? 'ทำความสะอาดแล้ว · พร้อมใช้งาน' : 'บันทึกสถานะ'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>)
}

/** ส่วนจัดการสถานะห้องในหน้าต่างรายละเอียดเตียง */
function RoomStateSection({ room }: { room: Room }) {
  const { canAct } = useAuth(); const { moveRoom } = useStaffData()
  const sub = room.status === 'cleaning' ? CLEAN_SUB[room.sub || 'wait_clean'] : null
  const go = (to: RoomStatus) => openRoomState(room.id, to)
  return (
    <div className="grid gap-2">
      {(sub || room.note) && <div className={cn('rounded-xl p-3 text-[15px]', sub?.bg || 'bg-muted')}>{sub && <div className="flex items-center gap-2 font-semibold"><span className={cn('h-2.5 w-2.5 rounded-full', sub.dot)} />{sub.label}</div>}{room.note && <div className="mt-0.5 text-muted-foreground">หมายเหตุ: {room.note}</div>}</div>}
      {canAct && room.status === 'cleaning' && (<>
        <Button type="button" className="h-12 bg-emerald-600 text-base hover:bg-emerald-700" onClick={() => go('free')}><Check className="h-5 w-5" /> ทำความสะอาดและพร้อมใช้งาน</Button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => moveRoom(room.id, 'cleaning', undefined, { sub: room.sub === 'wait_repair' ? 'wait_clean' : 'wait_repair', note: room.note || undefined })}>
            {room.sub === 'wait_repair' ? <SprayCan className="h-4 w-4" /> : <Wrench className="h-4 w-4" />} เปลี่ยนเป็น “{room.sub === 'wait_repair' ? CLEAN_SUB.wait_clean.label : CLEAN_SUB.wait_repair.label}”</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => go('maintenance')}><Hammer className="h-4 w-4" /> อยู่ระหว่างปรับปรุง</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => go('disabled')}><Ban className="h-4 w-4" /> ปิดการใช้งาน</Button></div>
      </>)}
      {canAct && room.status === 'free' && <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => go('cleaning')}><SprayCan className="h-4 w-4" /> เตรียมห้อง</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => go('maintenance')}><Hammer className="h-4 w-4" /> อยู่ระหว่างปรับปรุง</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => go('disabled')}><Ban className="h-4 w-4" /> ปิดการใช้งาน</Button></div>}
      {canAct && isClosed(room.status) && <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={() => go('free')}><Check className="h-4 w-4" /> เปิดใช้งาน (ว่าง)</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => go('cleaning')}><SprayCan className="h-4 w-4" /> ส่งไปเตรียมห้อง</Button>
        <Button type="button" variant="outline" size="sm" onClick={() => go(room.status === 'maintenance' ? 'disabled' : 'maintenance')}>{room.status === 'maintenance' ? <Ban className="h-4 w-4" /> : <Hammer className="h-4 w-4" />} {room.status === 'maintenance' ? 'ปิดการใช้งาน' : 'อยู่ระหว่างปรับปรุง'}</Button></div>}
    </div>)
}

/** หัวหน้าต่างรายละเอียดเตียง: รูปประจำห้อง + สถานะ + จองโดย + ปุ่มอัปโหลดรูป (เฉพาะผู้มีสิทธิ์แก้ไข) */
function RoomHeader({ room, by }: { room: Room; by: string | null }) {
  const { canAct } = useAuth(); const { reload } = useStaffData()
  const inp = React.useRef<HTMLInputElement>(null); const [busy, setBusy] = React.useState(false)
  const setUrl = async (url: string | null) => { const { error } = await sb.rpc('staff_set_room_image', { p_room: room.id, p_url: url }); if (error) throw error }
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    if (!f.type.startsWith('image/')) return toast('เลือกไฟล์รูปภาพเท่านั้น', 'error')
    if (f.size > 15e6) return toast('รูปใหญ่เกิน 15 MB', 'error')
    setBusy(true)
    try {
      const blob = await shrinkImage(f), path = `beds/${room.id}-${Date.now()}.jpg`
      const up = await sb.storage.from('room-images').upload(path, blob, { contentType: 'image/jpeg' })
      if (up.error) throw up.error
      await setUrl(sb.storage.from('room-images').getPublicUrl(path).data.publicUrl)
      toast('บันทึกรูปห้องแล้ว'); await reload()
    } catch { toast('อัปโหลดรูปไม่สำเร็จ ตรวจสิทธิ์ผู้ใช้ และว่าได้รัน migration 010 แล้ว', 'error') }
    setBusy(false)
  }
  async function remove() {
    setBusy(true)
    try { await setUrl(null); toast('ลบรูปห้องแล้ว'); await reload() } catch { toast('ลบรูปไม่สำเร็จ', 'error') }
    setBusy(false)
  }
  return (
    <div className="flex gap-4 rounded-xl border p-3">
      <div className="h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-muted">
        {room.image_url
          ? <a href={room.image_url} target="_blank" rel="noreferrer" aria-label={`ดูรูปห้อง ${room.id} ขนาดเต็ม`}><img src={room.image_url} alt={`รูปห้อง ${room.id}`} className="h-full w-full object-cover" /></a>
          : <div className="grid h-full place-items-center content-center gap-1 text-xs text-muted-foreground"><Camera className="h-6 w-6" aria-hidden />ยังไม่มีรูป</div>}
      </div>
      <div className="grid min-w-0 flex-1 content-start gap-1.5">
        <div className="flex flex-wrap items-center gap-2"><RoomBadge s={room.status} /><span className="text-xs text-muted-foreground">ตั้งแต่ {fmtT(room.since)}</span></div>
        {by && <div className="flex items-start gap-1.5 text-[15px]"><UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /><span><span className="text-muted-foreground">จองโดย </span><b>{by}</b></span></div>}
        {canAct && <div className="flex flex-wrap gap-2 pt-1">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => inp.current?.click()}><Camera className="h-4 w-4" /> {busy ? 'กำลังอัปโหลด…' : room.image_url ? 'เปลี่ยนรูป' : 'อัปโหลดรูป'}</Button>
          {room.image_url && <Button type="button" size="sm" variant="ghost" className="text-rose-600" disabled={busy} onClick={remove}>ลบรูป</Button>}
          <input ref={inp} type="file" accept="image/*" className="sr-only" onChange={pick} aria-label="เลือกรูปห้อง" /></div>}
      </div>
    </div>)
}

/** ตัวรับเหตุการณ์เปิดหน้าต่าง — วางไว้ครั้งเดียวใน AdminApp */
export function DialogHost() {
  /* ใช้ข้อมูลทั้งโรงพยาบาล (ไม่ผูกกับตัวกรองหอ) เพื่อให้เปิดจากผลค้นหา/ลิงก์ได้ทุกเตียง */
  const { allRooms: rooms, allBookings: bookings } = useStaffData(); const { map } = useRoomTypes(); const { isAdmin, canAct, isBooker } = useAuth(); const { reload } = useStaffData()
  const [code, setCode] = React.useState<string | null>(null); const [roomId, setRoomId] = React.useState<string | null>(null); const [staff, setStaff] = React.useState(false); const [prefill, setPrefill] = React.useState<StaffBookPrefill | null>(null); const [chainCode, setChainCode] = React.useState<string | null>(null); const [holdId, setHoldId] = React.useState<string | null>(null); const [rs, setRs] = React.useState<{ id: string; to: RoomStatus } | null>(null)
  React.useEffect(() => {
    const a = (e: Event) => setCode((e as CustomEvent).detail), r = (e: Event) => setRoomId((e as CustomEvent).detail), s = (e: Event) => { setPrefill((e as CustomEvent).detail ?? null); setStaff(true) }, c = (e: Event) => setChainCode((e as CustomEvent).detail), h = (e: Event) => setHoldId((e as CustomEvent).detail), t = (e: Event) => setRs((e as CustomEvent).detail)
    addEventListener(openRoomStateEvent, t); addEventListener(openBookingEvent, a); addEventListener(openBedEvent, r); addEventListener(openStaffBookEvent, s); addEventListener(openHoldEvent, h); addEventListener(openChainEvent, c)
    return () => { removeEventListener(openBookingEvent, a); removeEventListener(openBedEvent, r); removeEventListener(openStaffBookEvent, s); removeEventListener(openHoldEvent, h); removeEventListener(openRoomStateEvent, t); removeEventListener(openChainEvent, c) }
  }, [])
  const b = code ? bookings.find((x) => x.code === code) : null
  const room: Room | undefined = roomId ? rooms.find((x) => x.id === roomId) : undefined
  const rb = room ? bookings.filter((x) => x.room_id === room.id && ['assigned', 'admitted'].includes(x.status)).sort((p, q) => +new Date(q.created_at) - +new Date(p.created_at))[0] : undefined
  const upcoming = room ? bookings.filter((x) => x.room_id === room.id && ['assigned', 'admitted'].includes(x.status) && x.code !== rb?.code) : []
  const [type, setType] = React.useState('')
  React.useEffect(() => setType(room?.type || ''), [room?.id, room?.type])

  async function changeType() {
    if (!room || !type || type === room.type) return
    const { error } = await sb.rpc('admin_set_room_type', { p_id: room.id, p_type: type })
    if (error) return toast(errMsg(error), 'error'); toast('เปลี่ยนประเภทห้องแล้ว'); reload()
  }
  async function changeReserve(v: string) {
    if (!room) return
    const { error } = await sb.rpc('staff_set_room_reserve', { p_id: room.id, p_reserve: v })
    if (error) return toast(errMsg(error), 'error'); toast('บันทึกห้องสำรองแล้ว'); reload()
  }
  return (<>
    <Dialog open={!!b} onOpenChange={(o) => !o && setCode(null)}>
      <DialogContent className="max-w-xl"><DialogHeader><DialogTitle>รายละเอียดการจอง</DialogTitle><DialogDescription>{canAct ? 'ตรวจสอบและแก้ไขข้อมูลได้ ทุกการแก้ไขบันทึกในประวัติการใช้งานระบบ' : isBooker ? 'แก้ไขหรือลบได้เฉพาะรายการที่ท่านจอง และก่อนผู้ป่วยเข้าพักเท่านั้น' : 'บทบาทนี้ดูได้อย่างเดียว'}</DialogDescription></DialogHeader>
        {b && <BookingEditor key={b.code + b.status + b.expected_date + b.room_id} b={b} onSaved={() => {}} />}</DialogContent>
    </Dialog>
    <Dialog open={!!room} onOpenChange={(o) => !o && setRoomId(null)}>
      <DialogContent className="max-w-xl"><DialogHeader><DialogTitle>เตียง/ห้อง {room?.id}</DialogTitle><DialogDescription>ข้อมูลห้องและผู้ป่วยที่ผูกกับห้องนี้</DialogDescription></DialogHeader>
        {room && (<div className="grid gap-4">
          <RoomHeader room={room} by={rb ? bookedBy(rb) : room.status === 'reserved' ? heldBy(room) : null} />
          <div><Line k="หอ" v={wardName(room.id) || '–'} /><Line k="ประเภทห้อง" v={map[room.type]?.name || room.type} /><Line k="ราคา/คืน" v={map[room.type] ? map[room.type].price.toLocaleString('th-TH') + ' บาท' : '–'} /></div>
          {canAct && <F l="ห้องสำรอง"><select className="afld" value={room.reserve || ''} onChange={(e) => changeReserve(e.target.value)}><option value="">ไม่สำรอง (ใช้ทั่วไป)</option>{Object.entries(RESERVE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></F>}
          {!canAct && room.reserve && <Line k="ห้องสำรอง" v={RESERVE[room.reserve]} />}
          {isAdmin && room.status === 'free' && Object.keys(map).length > 1 && <div className="flex items-end gap-2"><F l="เปลี่ยนประเภทห้อง (ทำได้เฉพาะห้องว่าง)"><select className="afld" value={type} onChange={(e) => setType(e.target.value)}>{Object.values(map).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></F><Button onClick={changeType} disabled={type === room.type}>บันทึก</Button></div>}
          <RoomStateSection room={room} />
          {canAct && !rb && <HoldInfoView room={room} />}
          {rb ? <div className="rounded-xl border p-4"><div className="mb-2 text-sm font-semibold text-muted-foreground">ผู้ป่วยในห้องนี้</div><BookingEditor key={rb.code + rb.status + rb.expected_date + rb.room_id} b={rb} onSaved={() => {}} /></div>
            : room.status === 'reserved' && (room.hold_phone || room.hold_staff || room.hold_patient || room.hold_hn) ? null : <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">ยังไม่มีผู้ป่วยผูกกับห้องนี้</p>}
          {upcoming.length > 0 && <div className="text-sm text-muted-foreground">รายการอื่นที่ผูกห้องนี้: {upcoming.map((u) => <button key={u.code} className="mr-2 underline" onClick={() => { setRoomId(null); setCode(u.code) }}>{u.patient}</button>)}</div>}
        </div>)}
      </DialogContent>
    </Dialog>
    {staff && <StaffBookDialog prefill={prefill} onClose={() => setStaff(false)} />}
    {chainCode && <ChainDialog code={chainCode} onClose={() => setChainCode(null)} />}
    {holdId && <HoldDialog key={holdId} roomId={holdId} onClose={() => setHoldId(null)} />}
    {rs && <RoomStateDialog key={rs.id + rs.to} roomId={rs.id} to={rs.to} onClose={() => setRs(null)} />}
  </>)
}

export function StaffBookButton({ className }: { className?: string }) {
  const { canBook } = useAuth(); if (!canBook) return null
  return <Button className={className} onClick={() => dispatchEvent(new Event(openStaffBookEvent))}><UserPlus className="h-4 w-4" /> จองให้ผู้ป่วย</Button>
}

/** รายชื่อผู้ที่อยู่ในคิว (รอตรวจสอบ/อนุมัติแล้วรอจัดห้อง) ให้เลือกจัดเข้าห้องได้เลย ไม่ต้องเลื่อนหาในปฏิทิน */
function WaitingPicker({ prefill, onClose }: { prefill: StaffBookPrefill | null; onClose: () => void }) {
  const { allBookings, reload } = useStaffData(); const [q, setQ] = React.useState(''); const [busy, setBusy] = React.useState('')
  const rows = React.useMemo(() => {
    const s = q.trim().toLowerCase()
    return allBookings.filter((b) => (b.status === 'pending' || b.status === 'approved') && !b.room_id && (!s || [b.patient, b.hn, b.code, b.phone].some((v) => (v || '').toLowerCase().includes(s))))
      .sort(byQueue)
  }, [allBookings, q])
  if (!allBookings.some((b) => (b.status === 'pending' || b.status === 'approved') && !b.room_id)) return null
  async function place(b: Booking) {
    if (!prefill?.room) { onClose(); openBooking(b.code); return }
    if (b.room_type === 'doctor') return toast('รายการนี้ยังเป็น “ให้แพทย์พิจารณา” กำหนดประเภทห้องก่อนจึงจะจัดห้องได้', 'warn')
    if (asmGate(b, allBookings) === 'block') return toast('โควตา อสม. เต็มแล้ว (สูงสุด 5 ห้อง) จัดห้องเพิ่มไม่ได้', 'error')
    setBusy(b.code)
    if (b.status === 'pending') {
      const a = await sb.rpc('staff_action', { p_action: 'approve', p_id: b.code })
      if (a.error) { setBusy(''); return toast(errMsg(a.error), 'error') }
    }
    const r = await sb.rpc('staff_reschedule_booking', { p_code: b.code, p_date: prefill.date || b.expected_date, p_room: prefill.room })
    setBusy('')
    if (r.error) return toast(errMsg(r.error), 'error')
    toast(r.data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว จัดห้องไม่ได้' : `จัดเข้าห้อง ${prefill.room} แล้ว`, r.data === 'stale' ? 'warn' : 'success')
    reload(); onClose()
  }
  return (
    <div className="mb-3 rounded-xl border bg-muted/30 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><b className="text-sm">รายชื่อที่รอจัดห้อง ({rows.length}){prefill?.room ? ` · เลือกเพื่อจัดเข้า ${prefill.room}` : ''}</b>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ / HN / รหัส" className="afld !h-8 max-w-[220px]" /></div>
      <ul className="max-h-44 divide-y overflow-y-auto rounded-lg border bg-background">
        {rows.map((b) => (
          <li key={b.code} className="flex items-center gap-2 px-3 py-2 text-sm">
            <div className="min-w-0 flex-1"><b className="block truncate">{withHn(b.patient, b.hn)}</b>
              <small className="text-muted-foreground"><b className={cn('mr-1 rounded-full px-1.5 py-0.5 text-[10px]', PRIORITY[priorityOf(b)].tone)}>ลำดับ {priorityOf(b)}</b>{BOOKING_STATUS[b.status]?.[0] || b.status} · นัด {fmtDate(b.expected_date)}{b.patient_type ? ` · ${b.patient_type}` : ''}{b.room_type === 'doctor' ? ' · รอแพทย์พิจารณา' : ''}</small></div>
            <Button type="button" size="sm" variant={prefill?.room ? 'default' : 'outline'} disabled={busy === b.code} onClick={() => place(b)}>{prefill?.room ? `จัดเข้า ${prefill.room}` : 'เปิดรายการ'}</Button>
          </li>))}
        {!rows.length && <li className="px-3 py-4 text-center text-sm text-muted-foreground">ไม่พบรายชื่อที่ค้นหา</li>}
      </ul>
      <p className="mt-1.5 text-[11px] text-muted-foreground">ไม่มีชื่อในรายการ? กรอกแบบฟอร์มด้านล่างเพื่อจองใหม่</p>
    </div>)
}

/** จองห้องให้ผู้ป่วย — ใช้ได้ทั้งผู้จัดการเตียง/แอดมิน และจุดจอง (จุดจองจองได้อย่างเดียว ส่วนการอนุมัติ/จัดห้องเป็นหน้าที่ผู้จัดการเตียง F6) */
function StaffBookDialog({ onClose, prefill }: { onClose: () => void; prefill: StaffBookPrefill | null }) {
  const { reload } = useStaffData(); const { canAct } = useAuth(); const [busy, setBusy] = React.useState(false); const [done, setDone] = React.useState('')
  const [ptype, setPtype] = React.useState(''); const [bdate, setBdate] = React.useState(prefill?.date || ''); const [override, setOverride] = React.useState(false)
  const today = iso(new Date())
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    if (!hnValid(g('hn'))) return toast(HN_ERR, 'error')
    if (!g('date')) return toast('เลือกวันที่จะเข้ารักษาจากปฏิทิน', 'warn')
    const elective = g('ptype') === ELECTIVE_TYPE
    if (elective && electiveWindow(g('date'), today) !== 'ok' && !override) return toast(`เคสผ่าตัดต้องจอง ${ELECTIVE_WINDOW[0]}–${ELECTIVE_WINDOW[1]} วันก่อนเข้าพัก — ติ๊กว่าได้รับอนุญาตหากต้องการจองนอกกรอบ`, 'warn')
    if (elective && (!g('surgery') || !g('mode'))) return toast('กรอกชื่อการผ่าตัดและรูปแบบการเข้าพักของเคสผ่าตัด', 'warn')
    setBusy(true)
    const approve = canAct && f.get('approve') === 'on'
    const { data, error } = await sb.rpc('staff_create_booking_v4', { p_title: g('title'), p_fname: g('fname'), p_lname: g('lname'), p_insurance: g('ins'), p_point: pointOf(g), p_date: g('date'),
      p_diagnosis: g('diagnosis') || null, p_reason: g('reason') || null, p_approve: approve, p_hn: g('hn') || null, p_ptype: g('ptype') || null, p_doctor: g('doctor') || null })
    if (error) { setBusy(false); return toast(errMsg(error), 'error') }
    if (elective) {
      const at = g('surgery_at') ? `${g('surgery_at')}:00+07:00` : null
      const el = await sb.rpc('staff_set_elective', { p_code: String(data), p_surgery: g('surgery'), p_mode: g('mode'), p_surgery_at: at, p_age: g('age') ? +g('age') : null, p_phone2: g('phone2') || null, p_fee: f.get('fee') === 'on', p_override: override })
      if (el.error) toast(`บันทึกการจองแล้ว แต่บันทึกข้อมูลเคสผ่าตัดไม่ได้: ${errMsg(el.error)} (เปิดรายการเพื่อกรอกซ้ำ)`, 'warn')
    }
    /* คลิกจากช่องห้องในปฏิทิน: อนุมัติแล้วจัดเข้าห้องนั้นทันที (เฉพาะผู้จัดการเตียง/แอดมิน) */
    if (prefill?.room && approve) {
      const r = await sb.rpc('staff_reschedule_booking', { p_code: String(data), p_date: g('date'), p_room: prefill.room })
      if (r.error) toast(`บันทึกการจองแล้ว แต่จัดเข้าห้อง ${prefill.room} ไม่ได้: ${errMsg(r.error)}`, 'warn')
    }
    setBusy(false); setDone(String(data)); reload()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-5xl">
        <DialogHeader><DialogTitle>จองห้องให้ผู้ป่วย</DialogTitle><DialogDescription>{canAct ? 'ใช้เมื่อผู้ป่วยหรือญาติติดต่อทางโทรศัพท์/เคาน์เตอร์ หรือจองแทนจุดจอง ระบบบันทึกว่าเจ้าหน้าที่เป็นผู้จอง' : 'จุดจองจองได้อย่างเดียว ผู้จัดการเตียง (F6) จะเป็นผู้จัดห้องให้ ติดตามสถานะได้ที่เมนู “รายการจองของฉัน”'}</DialogDescription></DialogHeader>
        {done ? (<div className="grid gap-3 text-center"><ShieldCheck className="mx-auto h-12 w-12 text-emerald-500" /><b className="text-lg">บันทึกการจองแล้ว</b><div className="text-4xl font-bold tracking-[.2em]">{done}</div>
          <p className="text-sm text-muted-foreground">{canAct ? 'ติดตามสถานะได้ที่เมนู “คิวจองห้อง”' : 'ติดตามสถานะ แก้ไข หรือลบรายการ ได้ที่เมนู “รายการจองของฉัน”'}</p><DialogFooter><Button onClick={onClose}>เสร็จสิ้น</Button></DialogFooter></div>) : (
          <div className="max-h-[75vh] overflow-y-auto">{canAct && <WaitingPicker prefill={prefill} onClose={onClose} />}
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
            <F l="คำนำหน้า *"><select name="title" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{opts(TITLES)}</select></F>
            <F l="ชื่อ *"><input name="fname" required maxLength={60} className="afld" /></F><F l="นามสกุล *"><input name="lname" required maxLength={60} className="afld" /></F>
            <F l="HN ผู้ป่วย (ถ้าทราบ)"><input name="hn" maxLength={20} pattern={HN_PATTERN} title={HN_ERR} autoComplete="off" className="afld" /></F>
            <F l="สิทธิการรักษา *"><select name="ins" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{opts(INSURANCE)}</select></F>
            <F l="จุดที่จอง *"><PointField /><p className="mt-1 text-xs text-muted-foreground">ไม่มีในรายการ? เลือก “อื่น ๆ” แล้วพิมพ์ชื่อจุดเอง</p></F>
            <F l="วันที่จะเข้ารักษา *"><CalendarDateField name="date" required min={today} max={addDays(today, 365)} defaultISO={prefill?.date} className="afld" onChange={setBdate} /></F>
            <F l="ประเภทผู้ป่วย (ไม่บังคับ)"><select name="ptype" value={ptype} onChange={(e) => setPtype(e.target.value)} className="afld"><option value="">ไม่ระบุ</option>{opts(PATIENT_TYPES)}</select></F>
            <F l="แพทย์เจ้าของไข้ (ไม่บังคับ)"><input name="doctor" maxLength={120} placeholder="เช่น นพ.สมชาย ใจดี" className="afld" /></F>
            <F l="การวินิจฉัยโรค" span><input name="diagnosis" maxLength={300} className="afld" /></F>
            <F l="หมายเหตุ"><input name="reason" maxLength={200} className="afld" /></F>
            {ptype === ELECTIVE_TYPE && <div className="grid gap-3 rounded-xl border p-3 sm:col-span-3 sm:grid-cols-3">
              <b className="text-sm sm:col-span-3">ข้อมูลเคสผ่าตัดล่วงหน้า (จองได้ {ELECTIVE_WINDOW[0]}–{ELECTIVE_WINDOW[1]} วันก่อนเข้าพัก)</b>
              <F l="ชื่อการผ่าตัด/หัตถการ *" span><input name="surgery" required maxLength={160} className="afld" /></F>
              <F l="รูปแบบการเข้าพัก *"><select name="mode" required defaultValue="" className="afld"><option value="" disabled>เลือก</option><option value="preop">พักก่อนผ่าตัด (Pre-op)</option><option value="postop">พักหลังผ่าตัด (Post-op)</option><option value="both">พักทั้งก่อนและหลัง</option></select></F>
              <F l="วัน-เวลาผ่าตัด"><input name="surgery_at" type="datetime-local" className="afld" /></F>
              <F l="อายุ (ปี)"><input name="age" type="number" min={0} max={130} className="afld" /></F>
              <F l="เบอร์โทรสำรอง"><input name="phone2" maxLength={20} inputMode="tel" className="afld" /></F>
              <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="fee" className="h-4 w-4" /> แจ้งค่าห้อง/ส่วนต่างให้ผู้ป่วยหรือญาติรับทราบแล้ว</label>
              {bdate && electiveWindow(bdate, today) !== 'ok' && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200 sm:col-span-3"><input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" /> วันนัดอยู่นอกกรอบ {ELECTIVE_WINDOW[0]}–{ELECTIVE_WINDOW[1]} วัน — ติ๊กยืนยันว่าได้รับอนุญาตให้จองนอกกรอบ</label>}
            </div>}
            {canAct && <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="approve" defaultChecked={!!prefill?.room} className="h-4 w-4" /> อนุมัติทันที (ข้ามขั้นรอตรวจสอบ){prefill?.room ? ` และจัดเข้าห้อง ${prefill.room}` : ''}</label>}
            <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200 sm:col-span-3"><input type="checkbox" required className="mt-0.5 h-4 w-4 shrink-0" /> ข้าพเจ้าได้แจ้งวัตถุประสงค์การเก็บข้อมูลส่วนบุคคลแก่ผู้ป่วย/ผู้ติดต่อแล้ว และได้รับความยินยอมให้บันทึกข้อมูล</label>
            <DialogFooter className="sm:col-span-3"><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกการจอง'}</Button></DialogFooter>
          </form></div>)}
      </DialogContent>
    </Dialog>)
}
