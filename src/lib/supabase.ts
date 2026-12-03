import { createClient } from '@supabase/supabase-js'
/* publishable key เท่านั้น — ห้ามใส่ service_role */
export const CFG = {
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || 'https://zkvjkbwveynakoylkbxp.supabase.co',
  SUPABASE_KEY: import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_UbAPPH9NDun4Vbxmgjq0Ug_L1opxeY4',
  TURNSTILE_SITEKEY: (import.meta.env.VITE_TURNSTILE_SITEKEY as string) || '',
  USERNAME_DOMAIN: 'bed.sansai.local',
  TARGET: 80,
}
const real = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 10 } } })
/** โหมด Sandbox: สลับ client เป็นตัวจำลองในหน่วยความจำ (ดู lib/sandbox.ts) — ไม่แตะฐานข้อมูลจริง */
let mock: object | null = null
export const setSandboxClient = (c: object | null) => { mock = c }
export const inSandbox = () => mock !== null
export const sb = new Proxy(real, {
  get(target, key) {
    /* ช่อง realtime ของระบบจริง/ระบบจำลองต้องถูกปิดด้วย client ของตัวเอง (กัน error ตอนสลับระหว่าง sandbox กับระบบจริง) */
    if (key === 'removeChannel') return (ch: { _mine?: unknown; unsubscribe?: () => unknown }) => (ch && ch._mine ? ch.unsubscribe?.() : target.removeChannel(ch as never))
    const src = (mock ?? target) as Record<string | symbol, unknown>; const v = src[key]; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(src) : v },
}) as typeof real
