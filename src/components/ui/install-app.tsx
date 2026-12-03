import * as React from 'react'
import { Download, X, Share, SquarePlus } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { parseRoute, useHash } from '@/lib/router'

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const SNOOZE = 'sansai-install-snooze'
let deferred: BIPEvent | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true)
const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)
const isIOS = () => /iPad|iPhone|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1)

/** ลงทะเบียน service worker + ดักเหตุการณ์ติดตั้ง (เรียกครั้งเดียวตอนเริ่มแอป) */
export function registerPwa() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIPEvent; emit() })
  window.addEventListener('appinstalled', () => { deferred = null; emit(); toast('ติดตั้งแอปเรียบร้อยแล้ว') })
  if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}

export function useInstall() {
  const [, tick] = React.useReducer((n: number) => n + 1, 0)
  React.useEffect(() => { subs.add(tick); return () => { subs.delete(tick) } }, [])
  const installed = isStandalone()
  const ios = isIOS()
  const canPrompt = !!deferred
  /** true = ติดตั้งได้ (ปุ่มติดตั้งของเบราว์เซอร์ หรือคู่มือ iOS) */
  const available = !installed && (canPrompt || ios)
  async function install(): Promise<'accepted' | 'dismissed' | 'ios'> {
    if (deferred) { const d = deferred; deferred = null; emit(); await d.prompt(); const r = await d.userChoice; return r.outcome }
    return 'ios'
  }
  return { installed, ios, canPrompt, available, install }
}

/** ป้ายลอยมุมจอ: ติดตั้งเป็นแอปบน PC / Android / iOS */
export default function InstallApp() {
  const staff = parseRoute(useHash()).page !== 'landing' // ติดตั้งได้เฉพาะหน้าเจ้าหน้าที่ (login/admin) ไม่ใช่หน้าผู้ป่วย/ญาติ
  React.useEffect(() => {
    const id = 'pwa-manifest'; const cur = document.getElementById(id)
    if (!staff) { cur?.remove(); return }
    if (!cur) { const l = document.createElement('link'); l.id = id; l.rel = 'manifest'; l.href = '/manifest.webmanifest'; document.head.appendChild(l) }
  }, [staff])
  const { available, ios, canPrompt, install } = useInstall()
  const [hide, setHide] = React.useState(() => { try { return Number(localStorage.getItem(SNOOZE) || 0) > Date.now() } catch { return false } })
  const [guide, setGuide] = React.useState(false)
  if (!staff || !available || hide) return null
  const close = () => { setHide(true); try { localStorage.setItem(SNOOZE, String(Date.now() + 14 * 864e5)) } catch { /* ignore */ } }
  return (
    <div className="fixed bottom-4 right-4 z-[300] max-w-[calc(100vw-2rem)] print:hidden" style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
      {guide && ios && !canPrompt ? (
        <div className="w-72 rounded-2xl border bg-white p-4 text-[15px] text-slate-800 shadow-xl">
          <div className="mb-2 flex items-start justify-between gap-2"><b>ติดตั้งบน iPhone / iPad</b><button type="button" aria-label="ปิด" onClick={() => setGuide(false)}><X className="h-4 w-4" /></button></div>
          <ol className="space-y-2">
            <li className="flex items-start gap-2">1. เปิดหน้านี้ด้วย <b>Safari</b> แล้วแตะปุ่ม <Share className="mx-0.5 inline h-4 w-4 text-sky-600" /> <b>แชร์</b></li>
            <li className="flex items-start gap-2">2. เลือก <SquarePlus className="mx-0.5 inline h-4 w-4" /> <b>เพิ่มลงในหน้าจอโฮม</b></li>
            <li>3. แตะ <b>เพิ่ม</b> ไอคอนแอปจะอยู่บนหน้าจอ</li>
          </ol>
        </div>
      ) : (
        <div className="flex items-center gap-1 rounded-full border bg-white py-1 pl-1 pr-2 shadow-lg">
          <button type="button" onClick={async () => { if (canPrompt) await install(); else setGuide(true) }}
            className="flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-[15px] font-semibold text-primary-foreground hover:opacity-90">
            <Download className="h-4 w-4" />ติดตั้งเป็นแอป
          </button>
          <button type="button" aria-label="ไม่ต้องแสดงอีก" title="ซ่อน 14 วัน" onClick={close} className="grid h-8 w-8 place-items-center rounded-full text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  )
}
