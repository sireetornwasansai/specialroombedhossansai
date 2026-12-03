import * as React from 'react'
import { Phone, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { HN_ERR, HN_PATTERN, hnValid, normHn } from '@/lib/hn'

export interface HoldInfo { phone: string; staff: boolean; patient: string; hn: string }

/** ย้ายเตียงว่างไปสถานะ “จองไว้” — ต้องระบุเบอร์โทรผู้ขอจอง หรือติ๊กว่าเจ้าหน้าที่รับประสาน (เป็นผู้ติดต่อเอง) */
export function HoldDialog({ room, onClose, onConfirm }: { room: string | null; onClose: () => void; onConfirm: (h: HoldInfo) => void }) {
  const [phone, setPhone] = React.useState(''); const [staff, setStaff] = React.useState(false)
  const [patient, setPatient] = React.useState(''); const [hn, setHn] = React.useState(''); const [err, setErr] = React.useState('')
  React.useEffect(() => { if (room) { setPhone(''); setStaff(false); setPatient(''); setHn(''); setErr('') } }, [room])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!staff && !/^[0-9]{10}$/.test(phone)) return setErr('กรุณากรอกเบอร์โทรผู้ขอจอง 10 หลัก หรือติ๊ก “เจ้าหน้าที่รับประสาน”')
    if (!hnValid(hn)) return setErr(HN_ERR)
    onConfirm({ phone: staff ? '' : phone, staff, patient: patient.trim(), hn: normHn(hn) })
  }
  return (
    <Dialog open={!!room} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>จองเตียง {room}</DialogTitle>
            <DialogDescription>ระบุผู้ที่ขอจองเตียงนี้ เพื่อให้ทีมติดต่อประสานได้ถูกคน</DialogDescription>
          </DialogHeader>
          <label className={'flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ' + (staff ? 'border-primary bg-primary/5' : 'hover:bg-accent')}>
            <input type="checkbox" checked={staff} onChange={(e) => { setStaff(e.target.checked); setErr('') }} className="mt-1 h-5 w-5 accent-[hsl(var(--primary))]" />
            <span><b className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> เจ้าหน้าที่รับประสาน</b><span className="text-sm text-muted-foreground">เจ้าหน้าที่เป็นผู้ติดต่อเอง จึงไม่ต้องกรอกเบอร์โทรผู้ขอ</span></span>
          </label>
          <div>
            <label className="albl !text-sm">เบอร์โทรผู้ขอจอง{!staff && <span className="text-destructive"> *</span>}</label>
            <div className="relative"><Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <input value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); setErr('') }} disabled={staff} inputMode="numeric" placeholder="08xxxxxxxx" className="afld !pl-9 disabled:opacity-50" /></div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="albl !text-sm">ชื่อผู้ป่วย (ถ้ามี)</label><input value={patient} onChange={(e) => setPatient(e.target.value)} maxLength={120} className="afld" /></div>
            <div><label className="albl !text-sm">HN (ถ้ามี)</label><input value={hn} onChange={(e) => { setHn(e.target.value); setErr('') }} maxLength={20} pattern={HN_PATTERN} title={HN_ERR} className="afld" /></div>
          </div>
          {err && <p role="alert" className="text-sm font-medium text-destructive">{err}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>ยกเลิก</Button>
            <Button type="submit">ยืนยันจองเตียง</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>)
}
