import * as React from 'react'
import { Search, X } from 'lucide-react'
import { useStaffData, normQ } from '@/hooks/useStaffData'
import { openBed, openBooking } from '@/lib/events'
import { BOOKING_STATUS } from '@/lib/constants'

/** ช่องค้นหาผู้ป่วยด้วย HN / ชื่อ-นามสกุล / รหัสจอง — ใช้บนหน้า จัดการสถานะเตียง · มอนิเตอร์เตียง · ปฏิทินห้อง
 *  หน้าเหล่านั้นจะแสดง/เน้นเฉพาะเตียงที่ตรง (ค่า matchIds) และรายการที่ยังไม่ได้จัดห้องจะแสดงเป็นปุ่มด้านล่าง */
export function PatientSearch() {
  const { search, setSearch, matchIds, allBookings, allRooms } = useStaffData()
  const q = normQ(search)
  const hits = React.useMemo(() => {
    if (!q) return []
    const open = ['pending', 'approved', 'assigned', 'admitted']
    return allBookings.filter((b) => open.includes(b.status) && [b.patient, b.hn, b.code].some((v) => normQ(v).includes(q))).slice(0, 8)
  }, [q, allBookings])
  const holds = React.useMemo(() => (q ? allRooms.filter((r) => matchIds?.has(r.id) && !hits.some((b) => b.room_id === r.id)).slice(0, 4) : []), [q, allRooms, matchIds, hits])
  const none = !!q && hits.length === 0 && holds.length === 0
  return (
    <div className="mb-3 rounded-2xl border bg-card p-2.5" role="search">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} className="afld !pl-9 !pr-9" placeholder="ค้นหาผู้ป่วย: HN หรือ ชื่อ-นามสกุล หรือรหัสจอง" aria-label="ค้นหาผู้ป่วยด้วย HN หรือชื่อนามสกุล" autoComplete="off" />
        {search && <button type="button" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted" aria-label="ล้างคำค้นหา"><X className="h-4 w-4" /></button>}
      </div>
      {q && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
          {none && <span className="text-muted-foreground">ไม่พบผู้ป่วยที่ตรงกับ “{search.trim()}”</span>}
          {hits.map((b) => (
            <button key={b.code} type="button" className="rounded-full border bg-muted/40 px-3 py-1 text-left hover:bg-muted" onClick={() => (b.room_id ? openBed(b.room_id) : openBooking(b.code))}>
              <b>{b.patient}</b>{b.hn ? <span className="text-muted-foreground"> · HN {b.hn}</span> : null} · {b.room_id ? `เตียง ${b.room_id}` : 'ยังไม่ได้จัดห้อง'} <span className="text-muted-foreground">({BOOKING_STATUS[b.status]?.[0] ?? b.status})</span>
            </button>))}
          {holds.map((r) => (
            <button key={r.id} type="button" className="rounded-full border bg-muted/40 px-3 py-1 text-left hover:bg-muted" onClick={() => openBed(r.id)}>
              <b>{r.hold_patient || 'ผู้ขอจอง'}</b>{r.hold_hn ? <span className="text-muted-foreground"> · HN {r.hold_hn}</span> : null} · เตียง {r.id} <span className="text-muted-foreground">(จองไว้)</span>
            </button>))}
          {matchIds && matchIds.size > 0 && <span className="text-muted-foreground">· พบ {matchIds.size} เตียง</span>}
        </div>)}
    </div>)
}
