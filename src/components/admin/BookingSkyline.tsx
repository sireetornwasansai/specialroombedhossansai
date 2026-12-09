import * as React from 'react'
import ContributionSkyline from '@/components/ui/contribution-skyline'
import { sb } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { bookingInWard } from '@/lib/wards'
import type { Booking } from '@/lib/types'

type Row = Pick<Booking, 'code' | 'created_at' | 'room_id' | 'patient_type'>
const DAYS = 380, PAGE = 1000
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** คำขอจองรายวันย้อนหลัง 1 ปี (ดึงเอง เพราะรายการในหน้าเจ้าหน้าที่จำกัด 500 รายการล่าสุด) · กรองตามหอ/ห้องสำรองเหมือนหน้าอื่น */
export function BookingSkyline() {
  const { ward, onlyReserve, allRooms, allBookings } = useStaffData()
  const [rows, setRows] = React.useState<Row[] | null>(null); const [failed, setFailed] = React.useState(false)
  React.useEffect(() => {
    let alive = true
    ;(async () => {
      const since = new Date(dayStart(new Date()) - (DAYS - 1) * 864e5).toISOString()
      const all: Row[] = []
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await sb.from('bookings').select('code,created_at,room_id,patient_type').gte('created_at', since).order('created_at', { ascending: true }).range(from, from + PAGE - 1)
        if (error) { if (alive) setFailed(true); return }
        all.push(...((data || []) as Row[]))
        if (!data || data.length < PAGE) break
      }
      if (alive) { setRows(all); setFailed(false) }
    })()
    return () => { alive = false }
  }, [allBookings])
  const data = React.useMemo(() => {
    const res = new Set(allRooms.filter((r) => r.reserve).map((r) => r.id))
    const out = new Array<number>(DAYS).fill(0), today = dayStart(new Date())
    for (const b of rows || []) {
      if (ward !== 'all' && !bookingInWard(b as Booking, ward)) continue
      if (onlyReserve && !(b.room_id && res.has(b.room_id))) continue
      const i = DAYS - 1 - Math.round((today - dayStart(new Date(b.created_at))) / 864e5)
      if (i >= 0 && i < DAYS) out[i]++
    }
    return out
  }, [rows, ward, onlyReserve, allRooms])
  if (failed) return <p className="mt-4 rounded-2xl border p-4 text-sm text-muted-foreground">โหลดกราฟคำขอจองรายวันไม่สำเร็จ</p>
  if (!rows) return <div className="mt-4 h-64 animate-pulse rounded-2xl bg-muted" />
  return <ContributionSkyline className="mt-4 !max-w-none" title="คำขอจองรายวัน" noun={['คำขอ', 'คำขอ']} data={data} sound={false} />
}
