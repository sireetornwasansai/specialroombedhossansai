import * as React from 'react'
import { fmtDate, parseDMY } from '@/lib/format'

/** ช่องวันที่แบบ วว/ดด/ปปปป (พ.ศ.) พิมพ์ตัวเลขแล้วเติม / ให้เอง — ส่งค่า ISO (yyyy-mm-dd) ผ่าน name ที่ซ่อนไว้ ใช้ได้กับ FormData */
export function DateField({ name, min, max, required, className, defaultISO = '', onChange }: {
  name: string; min?: string; max?: string; required?: boolean; className?: string; defaultISO?: string; onChange?: (iso: string) => void
}) {
  const [txt, setTxt] = React.useState(defaultISO ? fmtDate(defaultISO) : '')
  const ref = React.useRef<HTMLInputElement>(null)
  const isoV = parseDMY(txt) || ''
  let err = ''
  if (txt.length === 10) {
    if (!isoV) err = 'วันที่ไม่ถูกต้อง'
    else if (min && isoV < min) err = 'เลือกวันที่ย้อนหลังไม่ได้'
    else if (max && isoV > max) err = `เลือกได้ไม่เกิน ${fmtDate(max)}`
  } else if (txt.length > 0 || required) err = txt.length ? 'กรอกให้ครบ วว/ดด/ปปปป' : ''
  React.useEffect(() => { ref.current?.setCustomValidity(err || (required && !isoV ? 'กรุณากรอกวันที่' : '')) }, [err, required, isoV])
  const fmt = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }
  return (
    <>
      <input ref={ref} value={txt} inputMode="numeric" autoComplete="off" placeholder="วว/ดด/ปปปป" aria-invalid={!!err} maxLength={10} required={required} className={className}
        onChange={(e) => { const t = fmt(e.target.value); setTxt(t); onChange?.(parseDMY(t) || '') }} />
      <input type="hidden" name={name} value={isoV} />
      {err && <p role="alert" className="mt-1 text-sm font-medium text-rose-500">{err}</p>}
    </>)
}
