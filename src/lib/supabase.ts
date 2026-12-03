import { createClient } from '@supabase/supabase-js'
import { sandboxClient } from '@/lib/sandbox/engine'
/* publishable key เท่านั้น — ห้ามใส่ service_role */
export const CFG = {
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || 'https://zkvjkbwveynakoylkbxp.supabase.co',
  SUPABASE_KEY: import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_UbAPPH9NDun4Vbxmgjq0Ug_L1opxeY4',
  TURNSTILE_SITEKEY: (import.meta.env.VITE_TURNSTILE_SITEKEY as string) || '',
  USERNAME_DOMAIN: 'bed.sansai.local',
  TARGET: 80,
}
const real = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 10 } } })

/** อยู่ในโหมดจำลอง (Sandbox) หรือไม่ — ดูจากเส้นทาง #/sandbox */
export const isSandbox = () => typeof location !== 'undefined' && location.hash.startsWith('#/sandbox')

/** ตัวแปร sb ชี้ไปฐานข้อมูลจริงตามปกติ แต่เมื่ออยู่ใน #/sandbox จะชี้ไปที่ระบบจำลองในเบราว์เซอร์แทน
 *  (ไม่มีการเรียก Supabase เลย) จึงแยกจากข้อมูลจริงโดยสมบูรณ์ */
export const sb = new Proxy(real, {
  get(_t, prop) {
    const target = (isSandbox() ? sandboxClient : real) as unknown as Record<string | symbol, unknown>
    const v = target[prop]
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v
  },
}) as typeof real
