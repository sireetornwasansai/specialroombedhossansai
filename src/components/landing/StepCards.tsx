import * as React from 'react'
import { CalendarDays, Bed, KeyRound, Activity, UserRound, Check } from 'lucide-react'
import { useRoomTypes } from '@/hooks/usePublic'
import { baht } from '@/lib/format'

const Top = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => (<div className="mb-3 flex items-center gap-2 text-[13px] font-medium text-slate-700">{icon}<span>{children}</span></div>)
const Row = ({ children, on }: { children: React.ReactNode; on?: boolean }) => (<div className={'flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13.5px] ring-1 ' + (on ? 'bg-blue-100 ring-blue-300' : 'bg-slate-50 ring-slate-200')}>{children}</div>)

export function StepFill() {
  return (<>
    <Top icon={<UserRound size={15} />}>ข้อมูลผู้ป่วย</Top>
    <div className="grid gap-2">
      <Row><span className="text-slate-500">ชื่อ-นามสกุล</span><b className="ml-auto">นาง สมศรี ใจดี</b></Row>
      <Row><span className="text-slate-500">สิทธิการรักษา</span><b className="ml-auto">ประกันสังคม</b></Row>
      <Row><CalendarDays size={14} className="text-slate-500" /><span className="text-slate-500">วันที่เข้ารักษา</span><b className="ml-auto">พรุ่งนี้</b></Row>
    </div>
    <p className="mt-3 text-[12.5px] text-slate-500">ไม่เก็บเลขบัตรประชาชน · ไม่ต้องสมัครสมาชิก</p>
  </>)
}
export function StepRoom() {
  const { list } = useRoomTypes()
  return (<>
    <Top icon={<Bed size={15} />}>เลือกห้องพิเศษ</Top>
    <div className="grid gap-2">{list.slice(0, 3).map((t, i) => (
      <Row key={t.code} on={i === 1}><span className={'grid h-4 w-4 place-items-center rounded-full ring-1 ' + (i === 1 ? 'bg-blue-800 text-white ring-blue-900' : 'ring-slate-400')}>{i === 1 && <Check size={11} />}</span>{t.name}<b className="ml-auto">{baht(t.price)}฿</b></Row>))}</div>
  </>)
}
export function StepCode() {
  return (<>
    <Top icon={<KeyRound size={15} />}>รหัสจองของคุณ</Top>
    <div className="rounded-xl bg-slate-50 py-5 text-center ring-1 ring-slate-200"><div className="text-4xl font-bold tracking-[.3em]">A1B2C</div><div className="mt-1 text-[12.5px] text-slate-500">ใช้คู่กับเบอร์โทรเพื่อติดตามสถานะ</div></div>
  </>)
}
export function StepTrack() {
  const s = [['ส่งคำขอ', true], ['อนุมัติ', true], ['จัดห้อง', false], ['เข้าพัก', false]] as const
  return (<>
    <Top icon={<Activity size={15} />}>สถานะการจอง</Top>
    <div className="grid gap-1.5">{s.map(([n, d]) => <Row key={n} on={d}><span className={'grid h-4 w-4 place-items-center rounded-full ' + (d ? 'bg-emerald-600 text-white' : 'ring-1 ring-slate-400')}>{d && <Check size={11} />}</span><span className={d ? '' : 'text-slate-500'}>{n}</span></Row>)}</div>
  </>)
}
