import * as React from 'react'
import { ShieldAlert } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useAuth } from '@/hooks/useAuth'
import { useStaffData } from '@/hooks/useStaffData'
import { Card } from '@/components/ui/card'
import { Modal } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { errMsg } from '@/components/admin/common'
import { govReleased, wardName } from '@/lib/wards'

/** เตียงสำรองฉุกเฉิน: แอดมิน/เจ้าหน้าที่ส่วนกลางกดเปิดได้ โดยต้องใส่เหตุผลก่อน */
export function EmergencyReserve() {
  const { allRooms, reload } = useStaffData(); const { user, isAdmin } = useAuth()
  const [pick, setPick] = React.useState<string | null>(null); const [why, setWhy] = React.useState(''); const [busy, setBusy] = React.useState(false)
  const can = isAdmin || (user?.role === 'staff' && !user.unit)
  const rooms = allRooms.filter((r) => r.reserve === 'emergency')
  const night = govReleased()
  async function send(id: string, open: boolean) {
    setBusy(true)
    const { data, error } = await sb.rpc('staff_open_reserve', { p_id: id, p_open: open, p_reason: open ? why.trim() : null })
    setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    toast(data === 'ok' ? (open ? `เปิดเตียงสำรอง ${id} แล้ว` : `ปิดเตียงสำรอง ${id} แล้ว`) : 'สถานะห้องเปลี่ยนไปแล้ว กรุณาตรวจสอบอีกครั้ง', data === 'ok' ? 'success' : 'warn')
    setPick(null); setWhy(''); reload()
  }
  return (
    <Card className="mt-4 p-5">
      <h3 className="flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4" /> เตียงสำรองฉุกเฉิน ({rooms.length} ห้อง)</h3>
      <p className="text-sm text-muted-foreground">ระบบจัดให้คิวลำดับ 1–2 ได้ตลอด · คิวอื่นจัดได้เมื่อกดเปิด หรือช่วง 22.00–08.00 น.{night && ' (ขณะนี้ปลดล็อกอยู่)'}</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{rooms.map((r) => (
        <li key={r.id} className="rounded-xl border p-3 text-sm">
          <b>{r.id}</b> <span className="text-muted-foreground">{wardName(r.id)}</span>
          <div className="mt-1 text-xs">{r.status !== 'free' ? 'ไม่ว่าง' : r.reserve_opened_at ? `เปิดแล้วโดย ${r.reserve_opened_by}: ${r.reserve_open_reason}` : 'ว่าง · สำรองไว้'}</div>
          {can && r.status === 'free' && (r.reserve_opened_at
            ? <button disabled={busy} onClick={() => send(r.id, false)} className="mt-2 h-8 rounded-lg border px-3 text-xs hover:bg-accent">ปิดกลับเป็นสำรอง</button>
            : <button onClick={() => { setPick(r.id); setWhy('') }} className="mt-2 h-8 rounded-lg bg-rose-600 px-3 text-xs font-medium text-white hover:bg-rose-700">เปิดเตียงสำรองฉุกเฉิน</button>)}
        </li>))}</ul>
      {!rooms.length && <p className="mt-2 text-sm text-muted-foreground">ยังไม่มีห้องที่กำหนดเป็นสำรองฉุกเฉิน</p>}
      {pick && <Modal open onClose={() => setPick(null)} title={`เปิดเตียงสำรองฉุกเฉิน ${pick}`}
        footer={<><button className="h-9 rounded-lg border px-4 text-sm hover:bg-accent" onClick={() => setPick(null)}>ยกเลิก</button>
          <button disabled={busy || why.trim().length < 5} className="h-9 rounded-lg bg-rose-600 px-4 text-sm font-medium text-white disabled:opacity-50" onClick={() => send(pick, true)}>ยืนยันเปิดเตียง</button></>}>
        <label className="albl" htmlFor="why">เหตุผลที่เปิด (อย่างน้อย 5 ตัวอักษร)<b className="text-destructive"> *</b></label>
        <textarea id="why" autoFocus rows={3} maxLength={300} value={why} onChange={(e) => setWhy(e.target.value)} className="afld !h-auto py-2" />
      </Modal>}
    </Card>)
}
