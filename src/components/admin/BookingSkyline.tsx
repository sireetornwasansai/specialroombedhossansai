import * as React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import ContributionSkyline from '@/components/ui/contribution-skyline'
import { sb } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { bookingInWard } from '@/lib/wards'
import type { Booking } from '@/lib/types'

type Row = Pick<Booking, 'code' | 'created_at' | 'room_id' | 'patient_type'>
const PAGE = 1000
const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const firstOf = (y: number, m: number) => new Date(y, m, 1)

/** คำขอจองรายวัน แสดงทีละเดือน (เลือกเดือนได้ ค่าเริ่มต้น = เดือนปัจจุบัน) · ดึงเอง เพราะรายการในหน้าเจ้าหน้าที่จำกัด 500 รายการล่าสุด · กรองตามหอ/ห้องสำรองเหมือนหน้าอื่น */
export function BookingSkyline() {
  const { ward, onlyReserve, allRooms, allBookings } = useStaffData()
  const now = new Date()
  const [ym, setYm] = React.useState({ y: now.getFullYear(), m: now.getMonth() })
  const [rows, setRows] = React.useState<Row[] | null>(null); const [failed, setFailed] = React.useState(false)
  const isCurrent = ym.y === now.getFullYear() && ym.m === now.getMonth()
  const go = (d: number) => setYm((p) => { const n = new Date(p.y, p.m + d, 1); return { y: n.getFullYear(), m: n.getMonth() } })
  React.useEffect(() => {
    let alive = true
    setRows(null)
    ;(async () => {
      try {
        const since = firstOf(ym.y, ym.m).toISOString(), until = new Date(firstOf(ym.y, ym.m + 1).getTime() - 1).toISOString()
        const all: Row[] = []
        for (let from = 0; ; from += PAGE) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          let q: any = sb.from('bookings').select('code,created_at,room_id,patient_type').gte('created_at', since).lte('created_at', until).order('created_at', { ascending: true })
          const paged = typeof q.range === 'function' // ตัวจำลองรุ่นเก่าไม่มี range → ดึงครั้งเดียว
          if (paged) q = q.range(from, from + PAGE - 1)
          const { data, error } = await q
          if (error) throw error
          all.push(...((data || []) as Row[]))
          if (!paged || !data || data.length < PAGE) break
        }
        if (alive) { setRows(all); setFailed(false) }
      } catch { if (alive) setFailed(true) }
    })()
    return () => { alive = false }
  }, [allBookings, ym.y, ym.m])
  const dim = new Date(ym.y, ym.m + 1, 0).getDate(), lead = firstOf(ym.y, ym.m).getDay()
  const weeks = Math.ceil((lead + dim) / 7)
  const data = React.useMemo(() => {
    const res = new Set(allRooms.filter((r) => r.reserve).map((r) => r.id))
    const out = new Array<number>(lead + dim).fill(0) // ช่องว่างหน้าเดือน = วันของเดือนก่อนในสัปดาห์แรก (ไม่นับ)
    for (const b of rows || []) {
      if (ward !== 'all' && !bookingInWard(b as Booking, ward)) continue
      if (onlyReserve && !(b.room_id && res.has(b.room_id))) continue
      out[lead + new Date(b.created_at).getDate() - 1]++
    }
    return out
  }, [rows, ward, onlyReserve, allRooms, lead, dim])
  const label = `${MONTHS[ym.m]} ${ym.y + 543}`
  const btn = 'inline-flex h-9 w-9 items-center justify-center rounded-full border bg-white transition hover:bg-accent disabled:opacity-40 disabled:hover:bg-white'
  return (
    <div className="mt-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2" role="group" aria-label="เลือกเดือน">
          <button className={btn} onClick={() => go(-1)} aria-label="เดือนก่อนหน้า"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[10rem] text-center text-base font-semibold">{label}</span>
          <button className={btn} onClick={() => go(1)} disabled={isCurrent} aria-label="เดือนถัดไป"><ChevronRight className="h-4 w-4" /></button>
        </div>
        {!isCurrent && <button className="rounded-full border px-3 py-1.5 text-sm hover:bg-accent" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })}>กลับเดือนนี้</button>}
      </div>
      {failed ? <p className="rounded-2xl border p-4 text-sm text-muted-foreground">โหลดกราฟคำขอจองรายเดือนไม่สำเร็จ</p>
        : !rows ? <div className="h-64 animate-pulse rounded-2xl bg-muted" />
        : <ContributionSkyline key={ym.y + '-' + ym.m} className="!max-w-none" title="คำขอจองรายเดือน" periodLabel={`ใน${label} (แยกรายวัน)`} noun={['คำขอ', 'คำขอ']} data={data} endDate={new Date(ym.y, ym.m, dim)} weeks={weeks} maxPitch={52} sound={false} />}
    </div>)
}
