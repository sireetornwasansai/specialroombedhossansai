/** ฟังก์ชันฐานข้อมูลยังไม่ถูกสร้าง (ยังไม่ได้รันไฟล์ SQL ล่าสุด) */
export const missingFn = (e?: { message?: string; code?: string } | null) => !!e && (e.code === 'PGRST202' || /Could not find the function|does not exist/i.test(e.message || ''))
