import * as React from 'react'
import { X } from 'lucide-react'
import { InteractiveTravelCard } from '@/components/ui/3d-card'
import { useRoomTypes } from '@/hooks/usePublic'
import { baht } from '@/lib/format'
import { IMG } from '@/lib/constants'
import { Slot, SlotHead } from './parts'
import type { RoomType } from '@/lib/types'

const FALLBACK = [IMG.front, IMG.aerial, IMG.front]

export function RoomShowcase({ onPick }: { onPick: (code: string) => void }) {
  const { list } = useRoomTypes()
  const [view, setView] = React.useState<RoomType | null>(null)
  const img = (t: RoomType, i: number) => t.image_url || FALLBACK[i % FALLBACK.length]
  return (
    <Slot id="rooms">
      <SlotHead label="ห้องพิเศษ" title="ดูภาพห้อง แล้วกดจองได้ทันที" text="เลื่อนเมาส์ไปบนการ์ดเพื่อดูภาพแบบ 3 มิติ กดปุ่มจองเพื่อเลือกห้องนั้นลงในแบบฟอร์มด้านล่าง" id="rooms-t" />
      <div className="mt-12 flex flex-wrap items-start justify-center gap-x-10 gap-y-14" data-stt-reveal="">
        {list.map((t, i) => (
          <div key={t.code} style={{ perspective: '1000px' }}>
            <InteractiveTravelCard title={t.name} subtitle={`${baht(t.price)} บาท / คืน`} description={t.detail || undefined} imageUrl={img(t, i)}
              actionText="จองห้องนี้" onLinkClick={() => setView(t)} onActionClick={() => onPick(t.code)} />
          </div>))}
      </div>
      {view && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-black/80 p-4 backdrop-blur-sm" onClick={() => setView(null)}>
          <div className="relative max-h-[92vh] w-full max-w-3xl overflow-auto rounded-2xl bg-white p-4 text-center ring-1 ring-slate-200" onClick={(e) => e.stopPropagation()}>
            <button className="absolute right-3 top-3 rounded-full bg-slate-100 p-2 hover:bg-slate-200" onClick={() => setView(null)} aria-label="ปิด"><X className="h-4 w-4" /></button>
            <img src={img(view, list.indexOf(view))} alt={view.name} className="mx-auto max-h-[60vh] w-full rounded-xl object-cover" style={{ maxWidth: '100%' }} />
            <h3 className="mt-4 text-2xl font-semibold">{view.name}</h3>
            {view.detail && <p className="mt-1 text-slate-600">{view.detail}</p>}
            <p className="mt-2 text-lg font-semibold">{baht(view.price)} บาท / คืน</p>
            <div className="mt-4 flex justify-center gap-3">
              <button className="stt-btn stt-btn-light" onClick={() => { onPick(view.code); setView(null) }}>เลือกห้องนี้</button>
              <button className="stt-btn stt-btn-ghost" onClick={() => setView(null)}>ปิด</button>
            </div>
          </div>
        </div>)}
    </Slot>)
}
