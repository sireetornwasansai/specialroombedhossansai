import * as React from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react'
import { useLang } from '@/lib/i18n'

export interface LightboxItem { key: string; src: string; title: string; subtitle?: string; detail?: string | null }

/** หน้าต่างดูภาพเต็ม: ซูมได้ เลื่อนดูภาพก่อนหน้า/ถัดไป ใช้แป้นลูกศร/Esc และปัดซ้ายขวาบนมือถือได้ */
export function Lightbox({ items, index, onIndex, onClose, onPick }: {
  items: LightboxItem[]; index: number; onIndex: (i: number) => void; onClose: () => void; onPick: (key: string) => void
}) {
  const item = items[index]; const { t } = useLang()
  const [zoom, setZoom] = React.useState(false)
  const box = React.useRef<HTMLDivElement>(null)
  const touchX = React.useRef<number | null>(null)
  const n = items.length
  const go = React.useCallback((d: number) => { setZoom(false); onIndex((index + d + n) % n) }, [index, n, onIndex])

  React.useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    box.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => { document.body.style.overflow = overflow; prev?.focus?.() }
  }, [])

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose() }
      else if (e.key === 'ArrowLeft' && n > 1) go(-1)
      else if (e.key === 'ArrowRight' && n > 1) go(1)
      else if (e.key === 'Tab' && box.current) {
        const f = Array.from(box.current.querySelectorAll<HTMLElement>('button:not([disabled])'))
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [go, onClose, n])

  const iconBtn = 'grid h-11 w-11 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/30 transition hover:bg-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
  return createPortal(
    <div ref={box} role="dialog" aria-modal="true" aria-label={t('lb.imageOf', { n: item.title })} className="fixed inset-0 z-[400] flex flex-col bg-slate-950 font-sans"
      onClick={onClose}
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
      onTouchEnd={(e) => { const x = touchX.current; touchX.current = null; if (x == null || zoom || n < 2) return; const dx = e.changedTouches[0].clientX - x; if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1) }}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white sm:px-6" onClick={(e) => e.stopPropagation()}>
        <p className="text-base">{item.title}{n > 1 && <span className="ml-3 text-white/70">{index + 1} / {n}</span>}</p>
        <div className="flex gap-2">
          <button type="button" className={iconBtn} onClick={() => setZoom((z) => !z)} aria-label={zoom ? t('lb.zoomOut') : t('lb.zoomIn')} aria-pressed={zoom}>{zoom ? <ZoomOut className="h-5 w-5" /> : <ZoomIn className="h-5 w-5" />}</button>
          <button type="button" data-autofocus className={iconBtn} onClick={onClose} aria-label={t('lb.close')}><X className="h-5 w-5" /></button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 py-1">
        <div className={'absolute inset-0 overflow-auto px-2 sm:px-16 ' + (zoom ? '' : 'flex items-center justify-center')} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
          <img src={item.src} alt={`${t('lb.alt', { n: item.title })} ${item.subtitle ?? ''}`.trim()} draggable={false}
            onClick={(e) => { e.stopPropagation(); setZoom((z) => !z) }}
            className={'select-none ' + (zoom ? 'mx-auto block h-auto w-[max(100%,1500px)] max-w-none cursor-zoom-out rounded-lg bg-white shadow-2xl' : 'h-full w-full cursor-zoom-in object-contain')} />
        </div>
        {n > 1 && (<>
          <button type="button" className={iconBtn + ' absolute left-2 top-1/2 -translate-y-1/2 sm:left-4'} onClick={(e) => { e.stopPropagation(); go(-1) }} aria-label={t('lb.prev')}><ChevronLeft className="h-6 w-6" /></button>
          <button type="button" className={iconBtn + ' absolute right-2 top-1/2 -translate-y-1/2 sm:right-4'} onClick={(e) => { e.stopPropagation(); go(1) }} aria-label={t('lb.next')}><ChevronRight className="h-6 w-6" /></button>
        </>)}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6" onClick={(e) => e.stopPropagation()}>
        <div className="text-white">
          {item.subtitle && <p className="text-lg font-semibold">{item.subtitle}</p>}
          {item.detail && <p className="text-sm text-white/75">{item.detail}</p>}
        </div>
        <div className="flex gap-3">
          <button type="button" className="h-11 rounded-lg bg-white px-6 text-base font-semibold text-slate-900 hover:bg-slate-100" onClick={() => onPick(item.key)}>{t('rooms.bookThis')}</button>
          <button type="button" className="h-11 rounded-lg px-5 text-base font-semibold text-white ring-1 ring-inset ring-white/50 hover:bg-white/15" onClick={onClose}>{t('common.close')}</button>
        </div>
      </div>
    </div>, document.body)
}
