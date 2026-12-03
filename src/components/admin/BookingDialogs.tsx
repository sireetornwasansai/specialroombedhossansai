import * as React from 'react'
import { UserPlus, Pencil, Phone, ShieldCheck, ArrowRightLeft, User } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData, needHoldEvent } from '@/hooks/useStaffData'
import { HN_PATTERN, cleanHn, validHn } from '@/lib/hn'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DateField } from '@/components/ui/date-field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { BookingBadge, RoomBadge, errMsg } from '@/components/admin/common'
import { INSURANCE, TITLES, WARDS, LOS_DEFAULT } from '@/lib/constants'
import { fmtDate, fmtT, iso, addDays } from '@/lib/format'
import { withHn } from '@/lib/hn'
import type { Booking, Room } from '@/lib/types'

export const openBookingEvent = 'sansai:open-booking'
export const openBedEvent = 'sansai:open-bed'
export const openStaffBookEvent = 'sansai:open-staff-book'
export const openBooking = (code: string) => dispatchEvent(new CustomEvent(openBookingEvent, { detail: code }))
export const openBed = (id: string) => dispatchEvent(new CustomEvent(openBedEvent, { detail: id }))

const F = ({ l, children, span }: { l: string; children: React.ReactNode; span?: boolean }) => <div className={span ? 'sm:col-span-2' : ''}><label className="albl !text-sm">{l}</label>{children}</div>
const opts = (a: string[]) => a.map((x) => <option key={x}>{x}</option>)
const Line = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 border-b py-2 text-[15px] last:border-0"><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div>

/** ดู/แก้ไขรายละเอียดรายการจอง (ใช้ร่วมกันทั้งจากการ์ดเตียง ปฏิทิน และคิว) */
function BookingEditor({ b, onSaved }: { b: Booking; onSaved: () => void }) {
  const { canAct } = useAuth(); const { reload } = useStaffData(); const { map } = useRoomTypes()
  const [edit, setEdit] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const editable = canAct && ['pending', 'approved', 'assigned', 'admitted'].includes(b.status)

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    setBusy(true)
    if (!validHn(g('hn'))) { setBusy(false); return toast(errMsg({ message: 'bad hn' }), 'error') }
    setBusy(true)
    const { data, error } = await sb.rpc('staff_update_booking_v2', { p_hn: cleanHn(g('hn')) || null, p_code: b.code, p_patient: g('patient'), p_phone: g('phone'), p_insurance: g('ins'), p_ward: g('ward'),
      p_date: g('date'), p_los: g('los') ? +g('los') : null, p_reason: g('reason'), p_booker: g('booker') })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว แก้ไขไม่ได้' : 'บันทึกการแก้ไขแล้ว', data === 'stale' ? 'warn' : 'success'); reload(); setEdit(false); onSaved()
  }

  if (!edit) return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2"><b className="text-lg">{b.patient}</b><BookingBadge s={b.status} />{b.is_demo && <Badge variant="gray">ข้อมูลจำลอง</Badge>}</div>
      <Line k="รหัสอ้างอิง" v={<span className="font-mono">{b.code}</span>} /><Line k="HN" v={b.hn ? <span className="font-mono">{b.hn}</span> : '–'} />
      <Line k="เบอร์โทร" v={<a className="inline-flex items-center gap-1 text-primary" href={`tel:${b.phone}`}><Phone className="h-3.5 w-3.5" />{b.phone}</a>} />
      <Line k="สิทธิการรักษา" v={b.insurance || '–'} /><Line k="อาคารที่พักรักษา" v={b.ward || '–'} />
      <Line k="ประเภทห้อง" v={map[b.room_type]?.name || (b.room_type === 'doctor' ? 'ให้แพทย์พิจารณา' : b.room_type)} />
      <Line k="ห้องที่จัดให้" v={b.room_id || '–'} /><Line k="วันที่จะเข้ารักษา" v={fmtDate(b.expected_date)} />
      <Line k={b.status === 'discharged' ? 'จำนวนคืนที่พักจริง' : 'ประมาณการพัก'} v={b.los_days ? `${b.los_days} คืน` : `ยังไม่ระบุ (ปฏิทินแสดง ${LOS_DEFAULT} คืน)`} />{b.discharged_at && <Line k="จำหน่าย (ออกจากห้อง) เมื่อ" v={fmtT(b.discharged_at)} />}
      <Line k="ผู้จอง" v={b.booker_name || '–'} /><Line k="ช่องทาง" v={b.source === 'staff' ? 'เจ้าหน้าที่จองให้' : 'จองออนไลน์'} />
      <Line k="ส่งคำขอเมื่อ" v={fmtT(b.created_at)} />
      <Line k="ความยินยอมข้อมูลส่วนบุคคล" v={b.consent_version ? <span className="inline-flex items-center gap-1 text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" />{b.consent_version}</span> : 'ไม่มีบันทึก'} />
      {b.reason && <Line k="หมายเหตุ" v={b.reason} />}
      {editable && <Button className="mt-3" variant="outline" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> แก้ไขรายละเอียด</Button>}
      {canAct && <StatusActions b={b} onDone={onSaved} />}
      {canAct && ['pending', 'approved', 'assigned'].includes(b.status) && <MoveBox b={b} onDone={onSaved} />}
    </div>)

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <F l="ชื่อผู้ป่วย (รวมคำนำหน้า)" span><input name="patient" required defaultValue={b.patient} maxLength={120} className="afld" /></F>
      <F l="HN (ถ้ามี)"><input name="hn" defaultValue={b.hn || ''} maxLength={20} pattern={HN_PATTERN} placeholder="เช่น 12-345678" className="afld" /></F>
      <F l="เบอร์โทร (10 หลัก)"><input name="phone" required defaultValue={b.phone} pattern="[0-9]{10}" maxLength={10} inputMode="numeric" className="afld" /></F>
      <F l="วันที่จะเข้ารักษา (วว/ดด/ปปปป)"><DateField name="date" required defaultISO={b.expected_date} className="afld" /></F>
      <F l="สิทธิการรักษา"><select name="ins" defaultValue={b.insurance || INSURANCE[0]} className="afld">{opts(INSURANCE)}</select></F>
      <F l="อาคารที่พักรักษา"><select name="ward" defaultValue={b.ward || WARDS[0]} className="afld">{opts(WARDS)}</select></F>
      <F l="ประมาณการพัก (คืน)"><input name="los" type="number" min={1} max={90} defaultValue={b.los_days ?? ''} placeholder={`ว่าง = ${LOS_DEFAULT}`} className="afld" /></F>
      <F l="ผู้จอง"><input name="booker" defaultValue={b.booker_name || ''} maxLength={120} className="afld" /></F>
      <F l="หมายเหตุ" span><input name="reason" defaultValue={b.reason || ''} maxLength={200} className="afld" /></F>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</Button><Button type="button" variant="ghost" onClick={() => setEdit(false)}>ยกเลิก</Button></div>
    </form>)
}

/** ตัวรับเหตุการณ์เปิดหน้าต่าง — วางไว้ครั้งเดียวใน AdminApp */
export function DialogHost() {
  const { rooms, bookings } = useStaffData(); const { map } = useRoomTypes(); const { isAdmin, canAct } = useAuth(); const { reload } = useStaffData()
  const [code, setCode] = React.useState<string | null>(null); const [roomId, setRoomId] = React.useState<string | null>(null); const [staff, setStaff] = React.useState(false); const [holdId, setHoldId] = React.useState<string | null>(null)
  React.useEffect(() => {
    const a = (e: Event) => setCode((e as CustomEvent).detail), r = (e: Event) => setRoomId((e as CustomEvent).detail), s = () => setStaff(true), h = (e: Event) => setHoldId((e as CustomEvent).detail)
    addEventListener(openBookingEvent, a); addEventListener(openBedEvent, r); addEventListener(openStaffBookEvent, s); addEventListener(needHoldEvent, h)
    return () => { removeEventListener(openBookingEvent, a); removeEventListener(openBedEvent, r); removeEventListener(openStaffBookEvent, s); removeEventListener(needHoldEvent, h) }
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
  return (<>
    <Dialog open={!!b} onOpenChange={(o) => !o && setCode(null)}>
      <DialogContent className="max-w-xl"><DialogHeader><DialogTitle>รายละเอียดการจอง</DialogTitle><DialogDescription>{canAct ? 'ตรวจสอบและแก้ไขข้อมูลได้ ทุกการแก้ไขบันทึกในประวัติการใช้งานระบบ' : 'บทบาทนี้ดูได้อย่างเดียว'}</DialogDescription></DialogHeader>
        {b && <BookingEditor key={b.code + b.status} b={b} onSaved={() => {}} />}</DialogContent>
    </Dialog>
    <Dialog open={!!room} onOpenChange={(o) => !o && setRoomId(null)}>
      <DialogContent className="max-w-xl"><DialogHeader><DialogTitle>เตียง/ห้อง {room?.id}</DialogTitle><DialogDescription>ข้อมูลห้องและผู้ป่วยที่ผูกกับห้องนี้</DialogDescription></DialogHeader>
        {room && (<div className="grid gap-4">
          <div><Line k="สถานะ" v={<RoomBadge s={room.status} />} /><Line k="ประเภทห้อง" v={map[room.type]?.name || room.type} /><Line k="ราคา/คืน" v={map[room.type] ? map[room.type].price.toLocaleString('th-TH') + ' บาท' : '–'} /><Line k="อยู่ในสถานะนี้ตั้งแต่" v={fmtT(room.since)} />
            {room.status === 'reserved' && !rb && (room.hold_phone || room.hold_staff || room.hold_patient || room.hold_hn) && <>
              <Line k="ผู้ป่วยที่จองไว้" v={room.hold_patient || room.hold_hn ? withHn(room.hold_patient || '–', room.hold_hn) : '–'} />
              <Line k="ผู้ขอจอง / ติดต่อ" v={room.hold_staff ? 'เจ้าหน้าที่รับประสาน' : <a className="inline-flex items-center gap-1 text-primary" href={`tel:${room.hold_phone}`}><Phone className="h-3.5 w-3.5" />{room.hold_phone}</a>} /></>}</div>
          {isAdmin && room.status === 'free' && <div className="flex items-end gap-2"><F l="เปลี่ยนประเภทห้อง (ทำได้เฉพาะห้องว่าง)"><select className="afld" value={type} onChange={(e) => setType(e.target.value)}>{Object.values(map).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></F><Button onClick={changeType} disabled={type === room.type}>บันทึก</Button></div>}
          {rb ? <div className="rounded-xl border p-4"><div className="mb-2 text-sm font-semibold text-muted-foreground">ผู้ป่วยในห้องนี้</div><BookingEditor key={rb.code + rb.status} b={rb} onSaved={() => {}} /></div>
            : <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">ยังไม่มีผู้ป่วยผูกกับห้องนี้</p>}
          {upcoming.length > 0 && <div className="text-sm text-muted-foreground">รายการอื่นที่ผูกห้องนี้: {upcoming.map((u) => <button key={u.code} className="mr-2 underline" onClick={() => { setRoomId(null); setCode(u.code) }}>{u.patient}</button>)}</div>}
        </div>)}
      </DialogContent>
    </Dialog>
    {staff && <StaffBookDialog onClose={() => setStaff(false)} />}
    {holdId && <HoldDialog id={holdId} onClose={() => setHoldId(null)} />}
  </>)
}

export function StaffBookButton({ className }: { className?: string }) {
  const { canAct } = useAuth(); if (!canAct) return null
  return <Button className={className} onClick={() => dispatchEvent(new Event(openStaffBookEvent))}><UserPlus className="h-4 w-4" /> จองให้ผู้ป่วย</Button>
}

/** เจ้าหน้าที่จองให้ผู้ป่วยที่ติดต่อผ่านโทรศัพท์/หน้าเคาน์เตอร์ */
function StaffBookDialog({ onClose }: { onClose: () => void }) {
  const { reload } = useStaffData(); const { list } = useRoomTypes(); const [busy, setBusy] = React.useState(false); const [done, setDone] = React.useState('')
  const today = iso(new Date())
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    setBusy(true)
    if (!validHn(g('hn'))) { setBusy(false); return toast(errMsg({ message: 'bad hn' }), 'error') }
    setBusy(true)
    const { data, error } = await sb.rpc('staff_create_booking_v2', { p_hn: cleanHn(g('hn')) || null, p_title: g('title'), p_fname: g('fname'), p_lname: g('lname'), p_insurance: g('ins'), p_ward: g('ward'), p_date: g('date'),
      p_type: g('type'), p_bname: g('booker'), p_phone: g('phone'), p_los: g('los') ? +g('los') : null, p_reason: g('reason'), p_approve: f.get('approve') === 'on' })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    setDone(String(data)); reload()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>จองห้องให้ผู้ป่วย (ผ่านเจ้าหน้าที่)</DialogTitle><DialogDescription>ใช้เมื่อผู้ป่วยหรือญาติติดต่อทางโทรศัพท์/เคาน์เตอร์ ระบบบันทึกว่าเจ้าหน้าที่เป็นผู้จอง</DialogDescription></DialogHeader>
        {done ? (<div className="grid gap-3 text-center"><ShieldCheck className="mx-auto h-12 w-12 text-emerald-500" /><b className="text-lg">บันทึกการจองแล้ว</b><div className="text-4xl font-bold tracking-[.2em]">{done}</div>
          <p className="text-sm text-muted-foreground">แจ้งผู้ป่วยให้ติดตามสถานะด้วยเบอร์โทรที่จองไว้ในหน้าเว็บของโรงพยาบาล</p><DialogFooter><Button onClick={onClose}>เสร็จสิ้น</Button></DialogFooter></div>) : (
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
            <F l="คำนำหน้า *"><select name="title" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{opts(TITLES)}</select></F>
            <F l="ชื่อ *"><input name="fname" required maxLength={60} className="afld" /></F><F l="นามสกุล *"><input name="lname" required maxLength={60} className="afld" /></F>
            <F l="HN (ถ้ามี)"><input name="hn" maxLength={20} pattern={HN_PATTERN} placeholder="เช่น 12-345678" className="afld" /></F>
            <F l="สิทธิการรักษา *"><select name="ins" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{opts(INSURANCE)}</select></F>
            <F l="อาคารที่พักรักษา *"><select name="ward" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{opts(WARDS)}</select></F>
            <F l="วันที่จะเข้ารักษา (วว/ดด/ปปปป) *"><DateField name="date" required min={today} max={addDays(today, 365)} className="afld" /></F>
            <F l="ประเภทห้อง *"><select name="type" required defaultValue="" className="afld"><option value="" disabled>เลือก</option>{list.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}<option value="doctor">ให้แพทย์พิจารณา</option></select></F>
            <F l="เบอร์โทร (10 หลัก) *"><input name="phone" required pattern="[0-9]{10}" maxLength={10} inputMode="numeric" className="afld" /></F>
            <F l="ประมาณการพัก (คืน)"><input name="los" type="number" min={1} max={90} className="afld" /></F>
            <F l="ชื่อผู้ติดต่อ (ถ้าไม่ใช่ผู้ป่วย)" span><input name="booker" maxLength={120} className="afld" /></F><F l="หมายเหตุ"><input name="reason" maxLength={200} className="afld" /></F>
            <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" name="approve" className="h-4 w-4" /> อนุมัติทันที (ข้ามขั้นรอตรวจสอบ)</label>
            <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200 sm:col-span-3"><input type="checkbox" required className="mt-0.5 h-4 w-4 shrink-0" /> ข้าพเจ้าได้แจ้งวัตถุประสงค์การเก็บข้อมูลส่วนบุคคลแก่ผู้ป่วย/ผู้ติดต่อแล้ว และได้รับความยินยอมให้บันทึกข้อมูล</label>
            <DialogFooter className="sm:col-span-3"><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกการจอง'}</Button></DialogFooter>
          </form>)}
      </DialogContent>
    </Dialog>)
}

/** ปุ่มอัปเดตสถานะรายการจอง (อนุมัติ → จัดห้อง → รับเข้าพัก / ยกเลิก) ใช้ได้จากปฏิทิน คิว และการ์ดเตียง */
function StatusActions({ b, onDone }: { b: Booking; onDone: () => void }) {
  const { reload } = useStaffData(); const [busy, setBusy] = React.useState('')
  const next: [string, string] | null = b.status === 'pending' ? ['approve', 'อนุมัติ'] : b.status === 'approved' ? ['assign', 'จัดห้อง'] : b.status === 'assigned' ? ['admit', 'รับเข้าพัก'] : null
  const open = ['pending', 'approved', 'assigned'].includes(b.status)
  const stay = b.status === 'admitted'
  if (!next && !open && !stay) return null
  async function discharge() {
    if (!window.confirm(`ผู้ป่วยออก (จำหน่าย) ${withHn(b.patient, b.hn)}${b.room_id ? ` · ห้อง ${b.room_id} จะเข้าสถานะเตรียมห้อง` : ''}?`)) return
    setBusy('discharge')
    const { data, error } = await sb.rpc('staff_discharge_booking', { p_code: b.code })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว' : 'บันทึกผู้ป่วยออกแล้ว ห้องเข้าสถานะเตรียมห้อง', data === 'stale' ? 'warn' : 'success'); reload(); onDone()
  }
  async function act(k: string) {
    if (k === 'cancel' && !window.confirm(`ยกเลิกการจอง ${b.code} ของ ${withHn(b.patient, b.hn)}?`)) return
    setBusy(k)
    const { data, error } = await sb.rpc('staff_action', { p_action: k, p_id: b.code })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    if (data === 'no_room') return toast('ไม่มีห้องว่างประเภทนี้', 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว' : 'อัปเดตสถานะแล้ว', data === 'stale' ? 'warn' : 'success'); reload(); onDone()
  }
  return (
    <div className="mt-4 rounded-xl border p-3">
      <div className="mb-2 text-xs font-semibold text-muted-foreground">อัปเดตสถานะ</div>
      <div className="flex flex-wrap gap-2">
        {next && <Button disabled={!!busy || (b.room_type === 'doctor' && b.status !== 'assigned')} title={b.room_type === 'doctor' ? 'กำหนดประเภทห้องก่อน (หน้าคิวจองห้อง)' : undefined} onClick={() => act(next[0])}>{busy === next[0] ? 'กำลังบันทึก…' : next[1]}</Button>}
        {open && <Button variant="ghost" className="text-rose-600" disabled={!!busy} onClick={() => act('cancel')}>ยกเลิกการจอง</Button>}
        {stay && <Button variant="outline" disabled={!!busy} onClick={discharge}>{busy === 'discharge' ? 'กำลังบันทึก…' : 'ผู้ป่วยออก (จำหน่าย)'}</Button>}
      </div>
      {stay && <ExtendStay b={b} onDone={onDone} />}
    </div>)
}

/** ขยายวันเข้าพัก: นอนต่อเพิ่มอีก N คืน (ผู้ป่วยเข้าพักอยู่แล้ว) */
function ExtendStay({ b, onDone }: { b: Booking; onDone: () => void }) {
  const { reload } = useStaffData(); const [n, setN] = React.useState(1); const [busy, setBusy] = React.useState(false)
  async function go(force = false) {
    setBusy(true)
    const { data, error } = await sb.rpc('staff_extend_stay', { p_code: b.code, p_days: n, p_force: force })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    const r = String(data)
    if (r.startsWith('conflict:')) { if (window.confirm(`ห้องนี้มีผู้จองต่อ (รหัส ${r.slice(9)}) ซ้อนกับช่วงที่ขยาย ขยายต่อหรือไม่?`)) void go(true); return }
    toast(r === 'stale' ? 'สถานะเปลี่ยนไปแล้ว ขยายไม่ได้' : `ขยายวันเข้าพักอีก ${n} คืนแล้ว`, r === 'stale' ? 'warn' : 'success'); reload(); onDone()
  }
  return (
    <div className="mt-3 border-t pt-3">
      <div className="mb-2 text-xs font-semibold text-muted-foreground">ขยายวันเข้าพัก (นอนต่อ)</div>
      <div className="flex flex-wrap items-center gap-2">
        {[1, 2, 3, 7].map((d) => <button key={d} type="button" onClick={() => setN(d)} className={'rounded-lg border px-3 py-1.5 text-sm ' + (n === d ? 'border-primary bg-primary/10 font-semibold text-primary' : 'hover:bg-accent')}>+{d} คืน</button>)}
        <input type="number" min={1} max={60} value={n} onChange={(e) => setN(Math.max(1, Math.min(60, +e.target.value || 1)))} className="afld !w-20" aria-label="จำนวนคืนที่ขยาย" />
        <Button disabled={busy} onClick={() => go()}>{busy ? 'กำลังบันทึก…' : `ขยายอีก ${n} คืน`}</Button>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">ปัจจุบัน {b.los_days ? `${b.los_days} คืน` : 'ยังไม่ระบุ'} · แถบในปฏิทินจะยาวขึ้นตามจำนวนคืน</p>
    </div>)
}

/** ย้ายวันนัด / ย้ายห้อง (ทางเลือกแทนการลากกล่องในปฏิทิน — ใช้ได้บนมือถือ) */
function MoveBox({ b, onDone }: { b: Booking; onDone: () => void }) {
  const { rooms, reload } = useStaffData(); const [date, setDate] = React.useState(b.expected_date); const [room, setRoom] = React.useState(''); const [busy, setBusy] = React.useState(false)
  const freeRooms = rooms.filter((r) => r.type === b.room_type && r.status === 'free' && r.id !== b.room_id)
  const canRoom = b.room_type !== 'doctor' && b.status !== 'pending'
  const changed = date !== b.expected_date || !!room
  async function go() {
    setBusy(true)
    const { data, error } = await sb.rpc('staff_reschedule_booking', { p_code: b.code, p_date: date, p_room: room || null })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว ย้ายไม่ได้' : 'ย้ายรายการแล้ว', data === 'stale' ? 'warn' : 'success'); reload(); onDone()
  }
  return (
    <div className="mt-3 rounded-xl border p-3">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground"><ArrowRightLeft className="h-3.5 w-3.5" /> ย้ายวัน / ย้ายห้อง</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <F l="วันที่จะเข้ารักษา"><DateField key={b.code + b.expected_date} name="mdate" required defaultISO={b.expected_date} min={iso(new Date())} max={addDays(iso(new Date()), 365)} className="afld" onChange={(v) => v && setDate(v)} /></F>
        <F l={b.status === 'assigned' ? `ย้ายไปห้อง (ปัจจุบัน ${b.room_id || '–'})` : 'จัดเข้าห้อง (ไม่บังคับ)'}><select className="afld" value={room} disabled={!canRoom} onChange={(e) => setRoom(e.target.value)}>
          <option value="">{canRoom ? 'ไม่เปลี่ยนห้อง' : b.room_type === 'doctor' ? 'กำหนดประเภทห้องก่อน' : 'อนุมัติก่อนจึงเลือกห้องได้'}</option>{freeRooms.map((r) => <option key={r.id} value={r.id}>{r.id}</option>)}</select></F>
      </div>
      <Button className="mt-3" variant="outline" disabled={!changed || busy} onClick={go}>{busy ? 'กำลังย้าย…' : 'ย้ายรายการ'}</Button>
    </div>)
}

/** เตียงว่าง → จองไว้: ต้องระบุเบอร์โทรผู้ขอจอง หรือติ๊กว่าเจ้าหน้าที่รับประสาน */
function HoldDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { moveRoom } = useStaffData(); const [staff, setStaff] = React.useState(false); const [phone, setPhone] = React.useState(''); const [patient, setPatient] = React.useState(''); const [hn, setHn] = React.useState(''); const [busy, setBusy] = React.useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!staff && !/^[0-9]{10}$/.test(phone)) return toast('กรอกเบอร์โทรผู้ขอจอง 10 หลัก หรือติ๊ก “เจ้าหน้าที่รับประสาน”', 'warn')
    if (!validHn(cleanHn(hn))) return toast(errMsg({ message: 'bad hn' }), 'error')
    setBusy(true); const ok = await moveRoom(id, 'reserved', { phone, staff, patient: patient.trim(), hn: cleanHn(hn) }); setBusy(false)
    if (ok) onClose()
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>จองเตียง {id} ไว้</DialogTitle><DialogDescription>ระบุผู้ที่ขอจองห้องนี้ เพื่อให้ทีมติดต่อกลับได้</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <F l={staff ? 'เบอร์โทรผู้ขอจอง (ไม่ต้องกรอก)' : 'เบอร์โทรผู้ขอจอง (10 หลัก) *'}><input className="afld" inputMode="numeric" pattern="[0-9]{10}" maxLength={10} value={phone} disabled={staff} required={!staff} placeholder="08xxxxxxxx" onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} autoFocus /></F>
          <label className="flex items-center gap-2 rounded-lg bg-accent/60 p-3 text-sm font-medium"><input type="checkbox" className="h-4 w-4" checked={staff} onChange={(e) => setStaff(e.target.checked)} /> <User className="h-4 w-4" /> เจ้าหน้าที่รับประสาน (ไม่มีเบอร์ผู้ขอจอง)</label>
          <div className="grid gap-3 sm:grid-cols-2">
            <F l="ชื่อผู้ป่วย (ถ้ามี)"><input className="afld" maxLength={120} value={patient} onChange={(e) => setPatient(e.target.value)} /></F>
            <F l="HN (ถ้ามี)"><input className="afld" maxLength={20} pattern={HN_PATTERN} value={hn} onChange={(e) => setHn(e.target.value)} /></F>
          </div>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'ยืนยันจองไว้'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>)
}
