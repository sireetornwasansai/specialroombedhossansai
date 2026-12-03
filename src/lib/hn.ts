/** HN = Hospital Number (เลขประจำตัวผู้ป่วย) — ตัวเลข/อังกฤษ/ขีด/ทับ 1–20 ตัว (ตรงกับกติกาในฐานข้อมูล) */
export const HN_PATTERN = '[0-9A-Za-z/\\-]{1,20}'
export const HN_RE = /^[0-9A-Za-z/-]{1,20}$/
export const normHn = (s: string | null | undefined) => (s ?? '').trim()
export const hnValid = (s: string | null | undefined) => !normHn(s) || HN_RE.test(normHn(s))
export const HN_ERR = 'HN ใช้ได้เฉพาะตัวเลข/ตัวอักษรอังกฤษ/ขีด (-)/ทับ (/) ไม่เกิน 20 ตัว'
/** แสดงชื่อผู้ป่วยพร้อม HN เช่น "นายสมชาย ใจดี · HN 12345" */
export const withHn = (name: string, hn?: string | null) => (hn ? `${name} · HN ${hn}` : name)
