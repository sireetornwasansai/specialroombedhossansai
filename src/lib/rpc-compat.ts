import { sb } from './supabase'

/** ฟังก์ชันฐานข้อมูลรุ่นใหม่ยังไม่ถูกติดตั้ง (ยังไม่ได้รัน migration 010) */
const missing = (e: { code?: string; message?: string } | null) => !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message || ''))

/** เรียกฟังก์ชันรุ่นใหม่ ถ้าฐานข้อมูลยังไม่มีให้ถอยไปใช้รุ่นเดิม (ตัดฟิลด์ใหม่ออก) เพื่อให้การจองใช้งานได้ต่อเนื่องระหว่างรอรัน migration */
export async function rpcCompat(name: string, args: Record<string, unknown>, fallback: string, dropKeys: string[]) {
  const r = await sb.rpc(name, args)
  if (!missing(r.error)) return r
  const a = { ...args }; dropKeys.forEach((k) => delete a[k])
  return sb.rpc(fallback, a)
}
