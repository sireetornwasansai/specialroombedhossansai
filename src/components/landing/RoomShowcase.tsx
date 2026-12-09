import * as React from 'react'
import { Maximize2 } from 'lucide-react'
import { useRoomTypes, roomName, roomDetail } from '@/hooks/usePublic'
import { useLang } from '@/lib/i18n'
import { baht } from '@/lib/format'
import { roomImage } from '@/lib/constants'
import { Slot, SlotHead } from './parts'
import { Lightbox, type LightboxItem } from './Lightbox'

export function RoomShowcase({ onPick }: { onPick: (code: string) => void }) {
  const { list } = useRoomTypes(); const { t: tr, lang } = useLang()
  const [open, setOpen] = React.useState<number | null>(null)
  const items: LightboxItem[] = list.map((t) => ({ key: t.code, src: roomImage(t).full, title: roomName(t, lang), subtitle: `${roomName(t, lang)} · ${tr('rooms.perNight', { p: baht(t.price) })}`, detail: roomDetail(t, lang) }))
  /* มีห้องประเภทเดียว: การ์ดแนวนอนเต็มความกว้าง */
  const wide = list.length === 1
  const close = React.useCallback(() => setOpen(null), [])
  return (
    <Slot id="rooms">
      <SlotHead label={tr('rooms.label')} title={tr('rooms.title')} text={tr('rooms.text')} id="rooms-t" />
      <ul className={`mt-12 grid list-none grid-cols-1 gap-6 p-0 ${wide ? '' : 'md:grid-cols-2 lg:grid-cols-3'}`} data-stt-reveal="">
        {list.map((t, i) => (
          <li key={t.code} className={`flex flex-col ${wide ? 'lg:flex-row' : ''} overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_rgba(15,36,71,.14),0_10px_30px_-18px_rgba(15,36,71,.35)]`}>
            <button type="button" onClick={() => setOpen(i)} aria-label={tr('rooms.viewFullAria', { n: roomName(t, lang) })} className={`group relative block aspect-[3/2] w-full overflow-hidden bg-slate-100 ${wide ? 'lg:w-2/3 lg:shrink-0' : ''}`}>
              <img src={wide ? roomImage(t).full : roomImage(t).thumb} alt={tr('rooms.posterAlt', { n: roomName(t, lang), p: baht(t.price) })} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
              <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-3 py-1.5 text-sm font-medium text-white"><Maximize2 className="h-4 w-4" /> {tr('rooms.viewFull')}</span>
            </button>
            <div className={`flex flex-1 flex-col gap-1 p-5 ${wide ? 'lg:justify-center lg:gap-3 lg:p-8' : ''}`}>
              <h3 className="text-xl font-semibold text-slate-900">{roomName(t, lang)}</h3>
              <p className="text-lg font-semibold text-blue-900">{tr('rooms.perNight', { p: baht(t.price) })}</p>
              {roomDetail(t, lang) && (wide
                ? <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed text-slate-600">{roomDetail(t, lang)!.split(' · ').map((x) => <li key={x}>{x}</li>)}</ul>
                : <p className="text-base leading-relaxed text-slate-600">{roomDetail(t, lang)}</p>)}
              <div className={`grid grid-cols-2 gap-3 pt-4 ${wide ? '' : 'mt-auto'}`}>
                <button type="button" className="stt-btn stt-btn-ghost" onClick={() => setOpen(i)}>{tr('rooms.viewFull')}</button>
                <button type="button" className="stt-btn stt-btn-light" onClick={() => onPick(t.code)}>{tr('rooms.bookThis')}</button>
              </div>
            </div>
          </li>))}
      </ul>
      {open !== null && items[open] && <Lightbox items={items} index={open} onIndex={setOpen} onClose={close} onPick={(code) => { setOpen(null); onPick(code) }} />}
    </Slot>)
}
