/** HN = Hospital Number ของผู้ป่วย: ตัวเลข/อังกฤษ/ขีด/ทับ ไม่เกิน 20 ตัว (ตรงกับ check constraint ในฐานข้อมูล) */
export const HN_PATTERN = '[A-Za-z0-9/\\-]{1,20}'
export const HN_RE = /^[A-Za-z0-9/-]{1,20}$/
export const cleanHn = (s: unknown) => String(s ?? '').trim()
export const validHn = (s: string) => !s || HN_RE.test(s)
/** ชื่อผู้ป่วยพร้อม HN เช่น "นายสมชาย ใจดี (HN 12-345)" */
export const withHn = (name: string | null | undefined, hn?: string | null) => `${name ?? ''}${hn ? ` (HN ${hn})` : ''}`
export const HN_ERR = 'HN ใช้ได้เฉพาะตัวเลข ตัวอักษรอังกฤษ ขีด (-) และทับ (/) ไม่เกิน 20 ตัว'
export const hnValid = validHn
/** HN ที่ผ่านการตัดช่องว่างแล้ว (ค่าว่าง = ไม่ระบุ) */
export const normHn = (s: unknown) => cleanHn(s)
