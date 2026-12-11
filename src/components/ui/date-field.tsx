import * as React from 'react'
import { fmtDate, parseDMY } from '@/lib/format'
import { makeT, useLang } from '@/lib/i18n'

/** ช่องวันที่แบบ วว/ดด/ปปปป (พ.ศ.) พิมพ์ตัวเลขแล้วเติม / ให้เอง — ส่งค่า ISO (yyyy-mm-dd) ผ่าน name ที่ซ่อนไว้ ใช้ได้กับ FormData
 *  i18n = true (หน้าผู้ป่วย/ญาติ): ตามภาษาที่เลือก — อังกฤษแสดง dd/mm/yyyy แบบ ค.ศ. · ไม่ใส่ = ไทย/พ.ศ. เสมอ (หน้าเจ้าหน้าที่) */
export function DateField({ name, min, max, required, className, defaultISO = '', onChange, i18n = false }: {
  name: string; min?: string; max?: string; required?: boolean; className?: string; defaultISO?: string; onChange?: (iso: string) => void; i18n?: boolean
}) {
  const ctx = useLang(); const lang = i18n ? ctx.lang : 'th'; const en = lang === 'en'; const t = makeT(lang)
  const [txt, setTxt] = React.useState(defaultISO ? fmtDate(defaultISO, en) : '')
  const ref = React.useRef<HTMLInputElement>(null)
  const isoV = parseDMY(txt) || ''
  /* สลับภาษา: แปลงปีที่แสดง พ.ศ. ↔ ค.ศ. (ค่า ISO ไม่เปลี่ยน) */
  React.useEffect(() => { const v = parseDMY(txtRef.current); if (v) setTxt(fmtDate(v, en)) }, [en])
  const txtRef = React.useRef(txt); txtRef.current = txt
  let err = ''
  if (txt.length === 10) {
    if (!isoV) err = t('df.invalid')
    else if (min && isoV < min) err = t('df.past')
    else if (max && isoV > max) err = t('df.max', { d: fmtDate(max, en) })
  } else if (txt.length > 0 || required) err = txt.length ? t('df.incomplete') : ''
  React.useEffect(() => { ref.current?.setCustomValidity(err || (required && !isoV ? t('df.required') : '')) }, [err, required, isoV, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  const fmt = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 8); return d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }
  return (
    <>
      <input ref={ref} value={txt} inputMode="numeric" autoComplete="off" placeholder={t('df.placeholder')} aria-invalid={!!err} maxLength={10} required={required} className={className}
        onChange={(e) => { const v = fmt(e.target.value); setTxt(v); onChange?.(parseDMY(v) || '') }} />
      <input type="hidden" name={name} value={isoV} />
      {err && <p role="alert" className="mt-1 text-sm font-medium text-rose-500">{err}</p>}
    </>)
}

/** ช่องวันที่แบบปฏิทิน (date picker ของเบราว์เซอร์) — คลิกที่ช่องแล้วปฏิทินเด้งขึ้นมาให้เลือกวัน ส่งค่า ISO (yyyy-mm-dd) ผ่าน name
 *  การแสดงปี พ.ศ./ค.ศ. ในช่องเป็นไปตามภาษาของเบราว์เซอร์/ระบบปฏิบัติการ (เครื่องภาษาไทย = พ.ศ.) */
export function CalendarDateField({ name, min, max, required, className, defaultISO = '', onChange }: {
  name: string; min?: string; max?: string; required?: boolean; className?: string; defaultISO?: string; onChange?: (iso: string) => void
}) {
  const ref = React.useRef<HTMLInputElement>(null)
  return <input ref={ref} type="date" name={name} min={min} max={max} required={required} defaultValue={defaultISO} className={className}
    onClick={() => { try { ref.current?.showPicker?.() } catch { /* ต้องมาจากการคลิกจริงเท่านั้น */ } }} onChange={(e) => onChange?.(e.target.value)} />
}
