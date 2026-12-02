export const H = 36e5
export const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)
export const ts = (t?: string | null) => (t ? new Date(t).getTime() : 0)
export const fmtH = (h: number) => (h < 1 ? Math.round(h * 60) + ' นาที' : h < 48 ? h.toFixed(1) + ' ชม.' : (h / 24).toFixed(1) + ' วัน')
export const fmtT = (t?: string | null) => (t ? new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–')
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
export function fmtDate(d?: string | Date | null): string {
  if (!d) return '–'
  const dt = typeof d === 'string' ? new Date(d.length === 10 ? d + 'T00:00:00' : d) : d
  if (isNaN(dt.getTime())) return '–'
  return `${p2(dt.getDate())}/${p2(dt.getMonth() + 1)}/${dt.getFullYear() + (USE_BE ? 543 : 0)}`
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
