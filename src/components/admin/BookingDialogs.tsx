import * as React from 'react'
import { UserPlus, Pencil, Phone, ShieldCheck, UserCheck } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData, openReserveEvent, rpcCompat } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DateField } from '@/components/ui/date-field'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'
import { useConfirm } from '@/components/ui/modal'
import { BookingBadge, RoomBadge, errMsg } from '@/components/admin/common'
import { INSURANCE, TITLES, WARDS, LOS_DEFAULT } from '@/lib/constants'
import { fmtDate, fmtT, iso, addDays } from '@/lib/format'
import type { Booking, Room } from '@/lib/types'

export const openBookingEvent = 'sansai:open-booking'
export const openBedEvent = 'sansai:open-bed'
export const openStaffBookEvent = 'sansai:open-staff-book'
export const openBooking = (code: string) => dispatchEvent(new CustomEvent(openBookingEvent, { detail: code }))
export const openBed = (id: string) => dispatchEvent(new CustomEvent(openBedEvent, { detail: id }))

const F = ({ l, children, span }: { l: string; children: React.ReactNode; span?: boolean }) => <div className={span ? 'sm:col-span-2' : ''}><label className="albl !text-sm">{l}</label>{children}</div>
const opts = (a: string[]) => a.map((x) => <option key={x}>{x}</option>)
const Line = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex justify-between gap-4 border-b py-2 text-[15px] last:border-0"><span className="text-muted-foreground">{k}</span><span className="text-right font-medium">{v}</span></div>

/** ปุ่มเปลี่ยนสถานะการจอง (อนุมัติ → จัดห้อง → รับเข้าพัก / ยกเลิก / จำหน่าย) — ใช้ในหน้าต่างรายละเอียดที่เปิดจากปฏิทิน คิว และการ์ดเตียง */
function StatusActions({ b }: { b: Booking }) {
  const { canAct } = useAuth(); const { rpc, reload, rooms } = useStaffData(); const { map } = useRoomTypes(); const { confirm, node } = useConfirm()
  const [busy, setBusy] = React.useState('')
  if (!canAct) return null
  const open = ['pending', 'approved', 'assigned'].includes(b.status)
  const room = b.room_id ? rooms.find((r) => r.id === b.room_id) : undefined
  const primary: [string, string] | null = b.status === 'pending' ? ['approve', 'อนุมัติ'] : b.status === 'approved' ? ['assign', 'จัดห้อง'] : b.status === 'assigned' ? ['admit', 'รับเข้าพัก'] : null
  const canOut = b.status === 'admitted' && room?.status === 'occupied'
  const doctor = b.room_type === 'doctor' && ['pending', 'approved'].includes(b.status)
  if (!primary && !canOut && !open && !doctor) return null
  async function act(k: string, id: string, msg?: string) {
    if (msg && !(await confirm(msg, k === 'cancel' ? 'ยกเลิกการจอง' : 'ยืนยัน', k === 'cancel'))) return
    setBusy(k)
    const { data, error } = await rpc('staff_action', { p_action: k, p_id: id })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    if (data === 'no_room') return toast('ไม่มีห้องว่างประเภทนี้', 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว' : 'อัปเดตสถานะแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  async function setType(t: string) {
    if (!t) return
    const { data, error } = await rpc('staff_set_booking_type', { p_code: b.code, p_type: t })
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว' : 'กำหนดประเภทห้องแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  return (
    <div className="mt-4 rounded-xl border bg-muted/30 p-3">{node}
      <div className="mb-2 text-xs font-semibold text-muted-foreground">อัปเดตสถานะ</div>
      {doctor && <select className="afld mb-2" defaultValue="" onChange={(e) => setType(e.target.value)} aria-label="กำหนดประเภทห้อง"><option value="">ให้แพทย์พิจารณา — เลือกประเภทห้องก่อนจัดห้อง…</option>{Object.values(map).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>}
      <div className="flex flex-wrap gap-2">
        {primary && <Button disabled={!!busy || b.room_type === 'doctor'} onClick={() => act(primary[0], b.code)}>{busy === primary[0] ? 'กำลังบันทึก…' : primary[1]}</Button>}
        {canOut && room && <Button variant="outline" disabled={!!busy} onClick={() => act('out', room.id, `จำหน่ายผู้ป่วยออกจากห้อง ${room.id} (เปลี่ยนห้องเป็น “เตรียมห้อง”)?`)}>จำหน่าย / เตรียมห้อง</Button>}
        {open && <Button variant="ghost" className="text-rose-600" disabled={!!busy} onClick={() => act('cancel', b.code, `ยกเลิกการจอง ${b.code} ของ ${b.patient}?`)}>ยกเลิกการจอง</Button>}
      </div>
    </div>)
}

/** ย้ายวัน/ห้องของการจองจากหน้าต่างรายละเอียด (ใช้แทนการลากบนมือถือ) — ฐานข้อมูลตรวจประเภทห้องและเวลาชนอีกครั้ง */
function MoveBox({ b }: { b: Booking }) {
  const { canAct } = useAuth(); const { rooms, moveBooking } = useStaffData()
  const [date, setDate] = React.useState(b.expected_date); const [roomId, setRoomId] = React.useState(''); const [busy, setBusy] = React.useState(false)
  if (!canAct || !['pending', 'approved', 'assigned'].includes(b.status)) return null
  const canRoom = b.status !== 'pending' && b.room_type !== 'doctor'
  const choices = canRoom ? rooms.filter((r) => r.type === b.room_type && r.status === 'free' && r.id !== b.room_id) : []
  const changed = (date && date !== b.expected_date) || !!roomId
  async function go() {
    if (!date) return toast('เลือกวันที่ให้ถูกต้องก่อน', 'warn')
    setBusy(true); const ok = await moveBooking(b.code, date, roomId || null); setBusy(false); if (ok) setRoomId('')
  }
  const today = iso(new Date())
  return (
    <div className="mt-3 rounded-xl border bg-muted/30 p-3">
      <div className="mb-2 text-xs font-semibold text-muted-foreground">ย้ายวัน / ห้อง (หรือลากแถบในปฏิทินห้อง)</div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div><label className="albl">วันที่เข้ารักษาใหม่</label><DateField key={b.expected_date} name="mv" className="afld" min={today} max={addDays(today, 365)} defaultISO={b.expected_date} onChange={setDate} /></div>
        <div><label className="albl">ย้ายไปห้อง</label>
          <select className="afld" value={roomId} onChange={(e) => setRoomId(e.target.value)} disabled={!canRoom} aria-label="ย้ายไปห้อง">
            <option value="">{b.room_id ? `คงห้อง ${b.room_id}` : canRoom ? 'ยังไม่จัดห้อง' : b.status === 'pending' ? 'อนุมัติก่อนจึงเลือกห้องได้' : 'กำหนดประเภทห้องก่อน'}</option>
            {choices.map((r) => <option key={r.id} value={r.id}>{r.id} (ว่าง)</option>)}</select></div>
        <Button onClick={go} disabled={busy || !changed}>{busy ? 'กำลังย้าย…' : 'ย้าย'}</Button>
      </div>
    </div>)
}

/** ดู/แก้ไขรายละเอียดรายการจอง (ใช้ร่วมกันทั้งจากการ์ดเตียง ปฏิทิน และคิว) */
function BookingEditor({ b, onSaved }: { b: Booking; onSaved: () => void }) {
  const { canAct } = useAuth(); const { reload, rpc } = useStaffData(); const { map } = useRoomTypes()
  const [edit, setEdit] = React.useState(false); const [busy, setBusy] = React.useState(false)
  const editable = canAct && ['pending', 'approved', 'assigned', 'admitted'].includes(b.status)

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    setBusy(true)
    const base = { p_code: b.code, p_patient: g('patient'), p_phone: g('phone'), p_insurance: g('ins'), p_ward: g('ward'), p_date: g('date'), p_los: g('los') ? +g('los') : null, p_reason: g('reason'), p_booker: g('booker') }
    const { data, error } = await rpcCompat(rpc, 'staff_update_booking_v2', { ...base, p_hn: g('hn') || null }, ['staff_update_booking', base])
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว แก้ไขไม่ได้' : 'บันทึกการแก้ไขแล้ว', data === 'stale' ? 'warn' : 'success'); reload(); setEdit(false); onSaved()
  }

  if (!edit) return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2"><b className="text-lg">{b.patient}</b><BookingBadge s={b.status} />{b.is_demo && <Badge variant="gray">ข้อมูลจำลอง</Badge>}</div>
      <Line k="รหัสอ้างอิง" v={<span className="font-mono">{b.code}</span>} />
      <Line k="HN" v={b.hn ? <span className="font-mono">{b.hn}</span> : <span className="text-muted-foreground">ยังไม่ระบุ</span>} />
      <Line k="เบอร์โทร" v={<a className="inline-flex items-center gap-1 text-primary" href={`tel:${b.phone}`}><Phone className="h-3.5 w-3.5" />{b.phone}</a>} />
      <Line k="สิทธิการรักษา" v={b.insurance || '–'} /><Line k="อาคารที่พักรักษา" v={b.ward || '–'} />
      <Line k="ประเภทห้อง" v={map[b.room_type]?.name || (b.room_type === 'doctor' ? 'ให้แพทย์พิจารณา' : b.room_type)} />
      <Line k="ห้องที่จัดให้" v={b.room_id || '–'} /><Line k="วันที่จะเข้ารักษา" v={fmtDate(b.expected_date)} />
      <Line k="ประมาณการพัก" v={b.los_days ? `${b.los_days} คืน` : `ยังไม่ระบุ (ปฏิทินแสดง ${LOS_DEFAULT} คืน)`} />
      <Line k="ผู้จอง" v={b.booker_name || '–'} /><Line k="ช่องทาง" v={b.source === 'staff' ? 'เจ้าหน้าที่จองให้' : 'จองออนไลน์'} />
      <Line k="ส่งคำขอเมื่อ" v={fmtT(b.created_at)} />
      <Line k="ความยินยอมข้อมูลส่วนบุคคล" v={b.consent_version ? <span className="inline-flex items-center gap-1 text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" />{b.consent_version}</span> : 'ไม่มีบันทึก'} />
      {b.reason && <Line k="หมายเหตุ" v={b.reason} />}
      {editable && <Button className="mt-3" variant="outline" onClick={() => setEdit(true)}><Pencil className="h-4 w-4" /> แก้ไขรายละเอียด</Button>}
      <StatusActions b={b} /><MoveBox b={b} />
    </div>)

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
      <F l="ชื่อผู้ป่วย (รวมคำนำหน้า)"><input name="patient" required defaultValue={b.patient} maxLength={120} className="afld" /></F>
      <F l="HN (เลขประจำตัวผู้ป่วย)"><input name="hn" defaultValue={b.hn || ''} maxLength={20} pattern="[0-9A-Za-z/\-]{1,20}" placeholder="ถ้าทราบ" className="afld" /></F>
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
  const { rooms, bookings, reload, rpc } = useStaffData(); const { map } = useRoomTypes(); const { isAdmin, canAct } = useAuth()
  const [code, setCode] = React.useState<string | null>(null); const [roomId, setRoomId] = React.useState<string | null>(null); const [staff, setStaff] = React.useState(false); const [reserveId, setReserveId] = React.useState<string | null>(null)
  React.useEffect(() => {
    const a = (e: Event) => setCode((e as CustomEvent).detail), r = (e: Event) => setRoomId((e as CustomEvent).detail), s = () => setStaff(true), v = (e: Event) => setReserveId((e as CustomEvent).detail)
    addEventListener(openBookingEvent, a); addEventListener(openBedEvent, r); addEventListener(openStaffBookEvent, s); addEventListener(openReserveEvent, v)
    return () => { removeEventListener(openBookingEvent, a); removeEventListener(openBedEvent, r); removeEventListener(openStaffBookEvent, s); removeEventListener(openReserveEvent, v) }
  }, [])
  const b = code ? bookings.find((x) => x.code === code) : null
  const room: Room | undefined = roomId ? rooms.find((x) => x.id === roomId) : undefined
  const rb = room ? bookings.filter((x) => x.room_id === room.id && ['assigned', 'admitted'].includes(x.status)).sort((p, q) => +new Date(q.created_at) - +new Date(p.created_at))[0] : undefined
  const upcoming = room ? bookings.filter((x) => x.room_id === room.id && ['assigned', 'admitted'].includes(x.status) && x.code !== rb?.code) : []
  const [type, setType] = React.useState('')
  React.useEffect(() => setType(room?.type || ''), [room?.id, room?.type])

  async function changeType() {
    if (!room || !type || type === room.type) return
    const { error } = await rpc('admin_set_room_type', { p_id: room.id, p_type: type })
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
            {room.status === 'reserved' && (room.hold_phone || room.hold_staff) && <Line k="ผู้ขอจอง" v={room.hold_staff ? <span className="inline-flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" />เจ้าหน้าที่รับประสาน{room.hold_phone ? ` · ${room.hold_phone}` : ''}</span> : <a className="inline-flex items-center gap-1 text-primary" href={`tel:${room.hold_phone}`}><Phone className="h-3.5 w-3.5" />{room.hold_phone}</a>} />}</div>
          {isAdmin && room.status === 'free' && <div className="flex items-end gap-2"><F l="เปลี่ยนประเภทห้อง (ทำได้เฉพาะห้องว่าง)"><select className="afld" value={type} onChange={(e) => setType(e.target.value)}>{Object.values(map).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></F><Button onClick={changeType} disabled={type === room.type}>บันทึก</Button></div>}
          {rb ? <div className="rounded-xl border p-4"><div className="mb-2 text-sm font-semibold text-muted-foreground">ผู้ป่วยในห้องนี้</div><BookingEditor key={rb.code + rb.status} b={rb} onSaved={() => {}} /></div>
            : <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">ยังไม่มีผู้ป่วยผูกกับห้องนี้</p>}
          {upcoming.length > 0 && <div className="text-sm text-muted-foreground">รายการอื่นที่ผูกห้องนี้: {upcoming.map((u) => <button key={u.code} className="mr-2 underline" onClick={() => { setRoomId(null); setCode(u.code) }}>{u.patient}</button>)}</div>}
        </div>)}
      </DialogContent>
    </Dialog>
    {staff && <StaffBookDialog onClose={() => setStaff(false)} />}
    {reserveId && <ReserveDialog roomId={reserveId} onClose={() => setReserveId(null)} />}
  </>)
}

export function StaffBookButton({ className }: { className?: string }) {
  const { canAct } = useAuth(); if (!canAct) return null
  return <Button className={className} onClick={() => dispatchEvent(new Event(openStaffBookEvent))}><UserPlus className="h-4 w-4" /> จองให้ผู้ป่วย</Button>
}

/** เจ้าหน้าที่จองให้ผู้ป่วยที่ติดต่อผ่านโทรศัพท์/หน้าเคาน์เตอร์ */
function StaffBookDialog({ onClose }: { onClose: () => void }) {
  const { reload, rpc } = useStaffData(); const { list } = useRoomTypes(); const [busy, setBusy] = React.useState(false); const [done, setDone] = React.useState('')
  const today = iso(new Date())
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? '').trim()
    setBusy(true)
    const base = { p_title: g('title'), p_fname: g('fname'), p_lname: g('lname'), p_insurance: g('ins'), p_ward: g('ward'), p_date: g('date'),
      p_type: g('type'), p_bname: g('booker'), p_phone: g('phone'), p_los: g('los') ? +g('los') : null, p_reason: g('reason'), p_approve: f.get('approve') === 'on' }
    const { data, error } = await rpcCompat(rpc, 'staff_create_booking_v2', { ...base, p_hn: g('hn') || null }, ['staff_create_booking', base])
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
            <F l="HN (เลขประจำตัวผู้ป่วย)"><input name="hn" maxLength={20} pattern="[0-9A-Za-z/\-]{1,20}" placeholder="ถ้าทราบ / ผู้ป่วยใหม่เว้นว่าง" className="afld" /></F>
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

/** ย้ายเตียงว่างไปสถานะ “จองไว้” — ต้องระบุเบอร์โทรผู้ขอจอง หรือติ๊กว่าเจ้าหน้าที่รับประสานเอง */
function ReserveDialog({ roomId, onClose }: { roomId: string; onClose: () => void }) {
  const { moveRoom } = useStaffData()
  const [phone, setPhone] = React.useState(''); const [staff, setStaff] = React.useState(false); const [busy, setBusy] = React.useState(false); const [tried, setTried] = React.useState(false)
  const phoneOk = /^[0-9]{10}$/.test(phone), valid = staff ? phone === '' || phoneOk : phoneOk
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setTried(true); if (!valid) return
    setBusy(true); const ok = await moveRoom(roomId, 'reserved', { phone: phone || undefined, staff }); setBusy(false)
    if (ok) { toast(`ย้ายเตียง ${roomId} ไป “จองไว้” แล้ว`); onClose() }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>ย้ายเตียง {roomId} ไปสถานะ “จองไว้”</DialogTitle><DialogDescription>ระบุผู้ที่ขอจองเตียงนี้ เพื่อให้ติดต่อกลับได้ — ใส่เบอร์โทรของผู้ขอ หรือติ๊กว่าเจ้าหน้าที่เป็นผู้รับประสานเอง</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <F l={staff ? 'เบอร์โทรผู้ขอจอง (ไม่บังคับเมื่อเจ้าหน้าที่รับประสาน)' : 'เบอร์โทรผู้ขอจอง (10 หลัก) *'}>
            <input autoFocus value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength={10} placeholder="08xxxxxxxx" aria-invalid={tried && !valid} className="afld" />
            {tried && !valid && <p role="alert" className="mt-1 text-sm font-medium text-rose-600">{staff ? 'เบอร์โทรต้องมี 10 หลัก หรือเว้นว่างไว้' : 'กรอกเบอร์โทร 10 หลัก หรือติ๊ก “เจ้าหน้าที่รับประสาน”'}</p>}
          </F>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-[15px]"><input type="checkbox" checked={staff} onChange={(e) => setStaff(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" /><span><b className="block">เจ้าหน้าที่รับประสาน</b><span className="text-sm text-muted-foreground">เจ้าหน้าที่เป็นผู้ประสานงานเตียงนี้เอง (ไม่มีเบอร์โทรผู้ขอ)</span></span></label>
          <DialogFooter><Button type="button" variant="ghost" onClick={onClose}>ยกเลิก</Button><Button type="submit" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'ยืนยันย้ายไป “จองไว้”'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>)
}
