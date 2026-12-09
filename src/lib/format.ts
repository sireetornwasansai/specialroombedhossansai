export const H = 36e5
export const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
export const ts = (t?: string | null) => (t ? new Date(t).getTime() : 0)
export const fmtH = (h: number) => fmtDur(h * H) // ชั่วโมง → ข้อความอ่านง่ายเหมือน fmtDur (เช่น 2 ชม. 15 นาที)
export const fmtT = (t?: string | null, lang: 'th' | 'en' = 'th') => (t ? new Date(t).toLocaleString(lang === 'en' ? 'en-GB' : 'th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–')
export const iso = (dt: Date) => new Date(dt.getTime() - dt.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const baht = (n: number) => n.toLocaleString('th-TH')
export function toCSV(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n')
}
export function downloadCSV(name: string, rows: Record<string, unknown>[]) {
  const blob = new Blob(['\ufeff' + toCSV(rows)], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

/* ===== วันที่แบบ วว/ดด/ปปปป (พ.ศ.) — เปลี่ยน USE_BE เป็น false หากต้องการ ค.ศ. ===== */
export const USE_BE = true
const p2 = (n: number) => String(n).padStart(2, '0')
/** ce = true → แสดงเป็น ค.ศ. (ใช้กับหน้าภาษาอังกฤษ) */
export function fmtDate(d?: string | Date | null, ce = false): string {
  if (!d) return '–'
  const dt = typeof d === 'string' ? new Date(d.length === 10 ? d + 'T00:00:00' : d) : d
  if (isNaN(dt.getTime())) return '–'
  return `${p2(dt.getDate())}/${p2(dt.getMonth() + 1)}/${dt.getFullYear() + (USE_BE && !ce ? 543 : 0)}`
}
/** "05/12/2569" → "2026-12-05" (รับได้ทั้ง พ.ศ./ค.ศ.) คืน null ถ้าไม่ถูกต้อง */
export function parseDMY(s: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s); if (!m) return null
  let y = +m[3]; if (y >= 2400) y -= 543
  const dt = new Date(y, +m[2] - 1, +m[1])
  if (dt.getFullYear() !== y || dt.getMonth() !== +m[2] - 1 || dt.getDate() !== +m[1]) return null
  return `${y}-${p2(+m[2])}-${p2(+m[1])}`
}
export const isoToDMY = (iso: string) => (iso ? fmtDate(iso) : '')
export const addDays = (isoDate: string, n: number) => { const d = new Date(isoDate + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d) }

/** ระยะเวลาแบบอ่านง่าย: “45 นาที”, “2 ชม. 15 นาที”, “3 วัน 4 ชม.” */
export function fmtDur(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 6e4))
  if (m < 1) return 'ไม่ถึง 1 นาที'
  if (m < 60) return `${m} นาที`
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${h} ชม. ${m % 60} นาที` : `${h} ชม.`
  const d = Math.floor(h / 24)
  return h % 24 ? `${d} วัน ${h % 24} ชม.` : `${d} วัน`
}
/** เวลาเริ่ม: “วันนี้ 14:20” / “เมื่อวาน 09:05” / “28 พ.ย. 14:20” */
export function fmtSince(t?: string | null): string {
  if (!t) return '–'
  const d = new Date(t), hm = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false })
  const day0 = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day0(new Date()) - day0(d)) / 864e5)
  if (diff === 0) return `วันนี้ ${hm} น.`
  if (diff === 1) return `เมื่อวาน ${hm} น.`
  return `${d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} ${hm} น.`
}
