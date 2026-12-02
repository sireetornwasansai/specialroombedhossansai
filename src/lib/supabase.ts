import { createClient } from '@supabase/supabase-js'
/* publishable key เท่านั้น — ห้ามใส่ service_role */
export const CFG = {
  SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL || 'https://zkvjkbwveynakoylkbxp.supabase.co',
  SUPABASE_KEY: import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_UbAPPH9NDun4Vbxmgjq0Ug_L1opxeY4',
  TURNSTILE_SITEKEY: (import.meta.env.VITE_TURNSTILE_SITEKEY as string) || '',
  USERNAME_DOMAIN: 'bed.sansai.local',
  TARGET: 80,
}
export const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 10 } } })
