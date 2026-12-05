import * as React from 'react'
import { Maximize2 } from 'lucide-react'
import { useRoomTypes } from '@/hooks/usePublic'
import { baht } from '@/lib/format'
import { roomImage } from '@/lib/constants'
import { Slot, SlotHead } from './parts'
import { Lightbox, type LightboxItem } from './Lightbox'

export function RoomShowcase({ onPick }: { onPick: (code: string) => void }) {
  const { list } = useRoomTypes()
  const [open, setOpen] = React.useState<number | null>(null)
  const items: LightboxItem[] = list.map((t) => ({ key: t.code, src: roomImage(t).full, title: t.name, subtitle: `${t.name} · ${baht(t.price)} บาท / คืน`, detail: t.detail }))
  const close = React.useCallback(() => setOpen(null), [])
  return (
    <Slot id="rooms">
      <SlotHead label="ห้องพิเศษ" title="ดูภาพห้อง แล้วกดจองได้ทันที" text="กดที่รูปเพื่อดูภาพเต็มและขยายอ่านรายละเอียด แล้วกด “จองห้องนี้” เพื่อเลือกห้องลงในแบบฟอร์มด้านล่าง" id="rooms-t" />
      <ul className="mt-12 grid list-none grid-cols-1 gap-6 p-0 md:grid-cols-2 lg:grid-cols-3" data-stt-reveal="">
        {list.map((t, i) => (
          <li key={t.code} className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_rgba(15,36,71,.14),0_10px_30px_-18px_rgba(15,36,71,.35)]">
            <button type="button" onClick={() => setOpen(i)} aria-label={`ดูภาพเต็ม ${t.name}`} className="group relative block aspect-[3/2] w-full overflow-hidden bg-slate-100">
              <img src={roomImage(t).thumb} alt={`โปสเตอร์${t.name} ราคา ${baht(t.price)} บาทต่อคืน`} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-3 py-1.5 text-sm font-medium text-white"><Maximize2 className="h-4 w-4" /> ดูภาพเต็ม</span>
            </button>
            <div className="flex flex-1 flex-col gap-1 p-5">
              <h3 className="text-xl font-semibold text-slate-900">{t.name}</h3>
              <p className="text-lg font-semibold text-blue-900">{baht(t.price)} บาท / คืน</p>
              {t.detail && <p className="text-base leading-relaxed text-slate-600">{t.detail}</p>}
              <div className="mt-auto grid grid-cols-2 gap-3 pt-4">
                <button type="button" className="stt-btn stt-btn-ghost" onClick={() => setOpen(i)}>ดูภาพเต็ม</button>
                <button type="button" className="stt-btn stt-btn-light" onClick={() => onPick(t.code)}>จองห้องนี้</button>
              </div>
            </div>
          </li>))}
      </ul>
      {open !== null && items[open] && <Lightbox items={items} index={open} onIndex={setOpen} onClose={close} onPick={(code) => { setOpen(null); onPick(code) }} />}
    </Slot>)
}
