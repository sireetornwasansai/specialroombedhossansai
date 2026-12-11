import * as React from 'react'
import { Search, Download } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes } from '@/hooks/usePublic'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { useConfirm } from '@/components/ui/modal'
import { BookingBadge, Demo, Empty, PageHead, TableCard, Tabs, errMsg, inputCls, td, th } from '@/components/admin/common'
import { downloadCSV, fmtH, fmtT, fmtDate, H, iso, ts } from '@/lib/format'
import { StaffBookButton, openBooking } from '@/components/admin/BookingDialogs'
import { withHn } from '@/lib/hn'
import { cn } from '@/lib/utils'
import type { Booking } from '@/lib/types'
import { PRIORITY, asmGate, byQueue, priorityOf, type Priority } from '@/lib/policy'

const TABS: [string, string][] = [['open', 'รอดำเนินการ'], ['pending', 'รอตรวจสอบ'], ['approved', 'รอจัดห้อง'], ['assigned', 'รอเข้าพัก'], ['admitted', 'เข้าพักแล้ว'], ['discharged', 'จำหน่ายแล้ว'], ['cancelled', 'ยกเลิก'], ['all', 'ทั้งหมด']]
const OPEN = ['pending', 'approved', 'assigned']

/** เวลาที่รอมาแล้ว (มิลลิวินาที) — ถ้าเข้าพักแล้วนับถึงเวลาเข้าพัก */
const waited = (b: Booking) => (b.admitted_at ? ts(b.admitted_at) : Date.now()) - ts(b.created_at)

export default function Queue() {
  const { canAct, isBooker } = useAuth()
  const { bookings, allBookings, reload, loading } = useStaffData()
  const { map } = useRoomTypes()
  const { confirm, node } = useConfirm()
  const [tab, setTab] = React.useState('open'); const [q, setQ] = React.useState(''); const [busy, setBusy] = React.useState('')

  const count = (k: string) => bookings.filter((b) => (k === 'all' ? true : k === 'open' ? OPEN.includes(b.status) : b.status === k)).length
  const rows = React.useMemo(() => {
    const s = q.trim().toLowerCase()
    return bookings.filter((b) => (tab === 'all' ? true : tab === 'open' ? OPEN.includes(b.status) : b.status === tab) &&
      (!s || [b.code, b.patient, b.hn, b.phone, b.booker_name, b.room_id, b.diagnosis, b.ward].some((v) => (v || '').toLowerCase().includes(s))))
      .sort((a, b) => (['open', 'pending', 'approved', 'assigned'].includes(tab) ? byQueue(a, b) : waited(b) - waited(a))) /* คิวที่ยังเปิดอยู่: เรียงตามลำดับความสำคัญ แล้วตามเวลาจอง */
  }, [bookings, tab, q])

  async function act(k: string, b: Booking) {
    if (k === 'assign') {
      const g = asmGate(b, allBookings)
      if (g === 'block') return toast('โควตา อสม. เต็มแล้ว (สูงสุด 5 ห้อง) จัดห้องเพิ่มไม่ได้จนกว่าจะมีรายเดิมจำหน่าย', 'error')
      if (g === 'warn' && !(await confirm('ขณะนี้ อสม. ใช้ห้องครบโควตาปกติ 4 ห้องแล้ว จัดเพิ่มเป็นห้องที่ 5 (เพดานสูงสุด)?', 'จัดห้อง'))) return
    }
    if (k === 'cancel' && !(await confirm(`ยกเลิกการจอง ${b.code} ของ ${withHn(b.patient, b.hn)}?`, 'ยกเลิกการจอง', true))) return
    setBusy(b.code + k)
    const { data, error } = await sb.rpc('staff_action', { p_action: k, p_id: b.code })
    setBusy('')
    if (error) return toast(errMsg(error), 'error')
    if (data === 'no_room') return toast('ไม่มีห้องว่างที่ตรงกับสาขา/สิทธิ เปิดรายการเพื่อเลือกห้องเอง', 'error')
    if (data === 'stale') toast('สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว', 'warn'); else toast('บันทึกแล้ว')
    reload()
  }
  async function setPriority(b: Booking, v: string) {
    const { data, error } = await sb.rpc('staff_set_booking_priority', { p_code: b.code, p_priority: v ? +v : null })
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว' : 'กำหนดลำดับความสำคัญแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  async function setType(b: Booking, type: string) {
    if (!type) return
    const { data, error } = await sb.rpc('staff_set_booking_type', { p_code: b.code, p_type: type })
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'stale' ? 'สถานะเปลี่ยนไปแล้ว' : 'กำหนดประเภทห้องแล้ว', data === 'stale' ? 'warn' : 'success'); reload()
  }
  const primary = (b: Booking): [string, string] | null => b.status === 'pending' ? ['approve', 'อนุมัติ'] : b.status === 'approved' ? ['assign', 'จัดห้อง'] : b.status === 'assigned' ? ['admit', 'รับเข้าพัก'] : null
  const exportRows = () => downloadCSV(`คิวจองห้อง-${iso(new Date())}.csv`, rows.map((b) => ({ รหัส: b.code, ผู้ป่วย: b.patient, HN: b.hn || '', ประเภทผู้ป่วย: b.patient_type || '', แพทย์เจ้าของไข้: b.doctor || '', โทร: b.phone || '', การวินิจฉัย: b.diagnosis || '', จุดที่จอง: b.ward || '', ผู้จอง: b.booker_name || '', ประเภทห้อง: map[b.room_type]?.name || (b.room_type === 'doctor' ? 'ให้แพทย์พิจารณา' : b.room_type), ห้อง: b.room_id || '', วันนัด: fmtDate(b.expected_date), สถานะ: b.status, สร้างเมื่อ: b.created_at })))

  if (loading) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    {node}<Demo show={bookings.some((b) => b.is_demo)} />
    <PageHead title={isBooker ? 'รายการจองของฉัน' : 'คิวจองห้อง'} sub={isBooker ? 'รายการที่ท่านจอง · ติดตามสถานะได้ที่นี่ (ผู้จัดการเตียง F6 เป็นผู้จัดห้อง) · แก้ไขหรือลบได้ก่อนผู้ป่วยเข้าพัก' : 'เรียงรายการที่รอมานานที่สุดไว้บนสุด · อนุมัติ → จัดห้อง → รับเข้าพัก ตามลำดับ รายการที่ผู้ป่วยเลือก “ให้แพทย์พิจารณา” ต้องกำหนดประเภทห้องก่อนจัดห้อง'}
      right={<div className="flex gap-2"><StaffBookButton />{!isBooker && <Button variant="outline" onClick={exportRows} disabled={!rows.length}><Download className="h-4 w-4" /> ส่งออก CSV</Button>}</div>} />
    <Tabs value={tab} onChange={setTab} tabs={TABS.map(([k, l]) => [k, l, count(k)])} />
    <div className="relative mb-3 max-w-sm"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input className={inputCls + ' !pl-9'} placeholder="ค้นหา รหัส / ชื่อ / HN / จุดจอง / ห้อง" value={q} onChange={(e) => setQ(e.target.value)} aria-label="ค้นหา" /></div>
    {!rows.length ? <Empty>ไม่มีรายการ</Empty> : (
      <TableCard><table className="w-full"><thead className="border-b bg-muted/40"><tr>{['ลำดับ', 'รหัส', 'ผู้ป่วย', 'ห้อง', 'วันนัด', 'สถานะ', 'รอมาแล้ว', ''].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
        <tbody className="divide-y">{rows.map((b) => { const p = primary(b); const doctor = b.room_type === 'doctor'; return (
          <tr key={b.code} className="hover:bg-muted/30">
            <td className={td}>{OPEN.includes(b.status) ? (() => { const pr = priorityOf(b); return canAct
              ? <select className={cn(inputCls, '!min-h-8 !py-1 !pr-6 font-semibold', PRIORITY[pr].tone)} value={b.priority ?? ''} onChange={(e) => setPriority(b, e.target.value)} aria-label="ลำดับความสำคัญ" title={`${PRIORITY[pr].name} — ${PRIORITY[pr].hint}`}><option value="">{pr} (อัตโนมัติ)</option>{([1, 2, 3, 4] as Priority[]).map((n) => <option key={n} value={n}>{n} · {PRIORITY[n].name}</option>)}</select>
              : <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', PRIORITY[pr].tone)} title={PRIORITY[pr].name}>{pr}</span> })() : <span className="text-muted-foreground">–</span>}</td>
            <td className={td + ' font-mono text-xs'}><button className="underline decoration-dotted underline-offset-4 hover:text-primary" onClick={() => openBooking(b.code)}>{b.code}</button></td>
            <td className={td}><b>{[b.title, b.patient].filter(Boolean).join('')}</b><div className="text-xs text-muted-foreground">{b.hn ? `HN ${b.hn} · ` : ''}{b.phone}{b.booker_name ? ` · ผู้จอง ${b.booker_name}` : ''}</div>{b.insurance && <div className="text-xs text-muted-foreground">{b.insurance}{b.ward ? ` · จุดจอง ${b.ward}` : ''}</div>}{b.diagnosis && <div className="text-xs text-muted-foreground">Dx: {b.diagnosis}</div>}{(b.patient_type || b.doctor) && <div className="text-xs text-muted-foreground">{[b.patient_type, b.doctor && `แพทย์ ${b.doctor}`].filter(Boolean).join(' · ')}</div>}{b.reason && <div className="text-xs text-muted-foreground">{b.reason}</div>}</td>
            <td className={td}>{doctor ? (
              canAct && ['pending', 'approved'].includes(b.status)
                ? <select className={inputCls + ' !min-h-8 !py-1'} defaultValue="" onChange={(e) => setType(b, e.target.value)} aria-label="กำหนดประเภทห้อง"><option value="">ให้แพทย์พิจารณา — เลือกประเภท…</option>{Object.values(map).map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select>
                : <span className="text-amber-600">ให้แพทย์พิจารณา</span>) : (map[b.room_type]?.name || b.room_type)}{b.room_id && <div className="text-xs text-muted-foreground">ห้อง {b.room_id}</div>}</td>
            <td className={td + ' whitespace-nowrap'}>{fmtDate(b.expected_date)}</td>
            <td className={td}><BookingBadge s={b.status} /></td>
            <td className={td + ' whitespace-nowrap'}>{fmtH(((b.admitted_at ? ts(b.admitted_at) : Date.now()) - ts(b.created_at)) / H)}<div className="text-xs text-muted-foreground">{fmtT(b.created_at)}</div></td>
            <td className={td + ' whitespace-nowrap text-right'}>{isBooker ? <Button size="sm" variant="outline" onClick={() => openBooking(b.code)}>ดู/แก้ไข</Button> : canAct && <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="outline" onClick={() => openBooking(b.code)}>ดู/แก้ไข</Button>{p && <Button size="sm" className={p[0] === 'assign' ? 'bg-amber-500 text-amber-950 hover:bg-amber-600' : p[0] === 'admit' ? 'bg-emerald-600 text-white hover:bg-emerald-700' : undefined} disabled={doctor || busy === b.code + p[0]} title={doctor ? 'กำหนดประเภทห้องก่อน' : undefined} onClick={() => act(p[0], b)}>{p[1]}</Button>}
              {OPEN.includes(b.status) && <Button size="sm" variant="ghost" className="text-rose-600" disabled={busy === b.code + 'cancel'} onClick={() => act('cancel', b)}>ยกเลิก</Button>}</div>}</td>
          </tr>) })}</tbody></table></TableCard>)}
  </>)
}
