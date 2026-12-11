import * as React from 'react'
import type { Session } from '@supabase/supabase-js'
import { sb, CFG } from '@/lib/supabase'
import type { Profile } from '@/lib/types'

export interface Ctx { user: Profile | null; ready: boolean; canAct: boolean; isAdmin: boolean
  /** จุดจอง: จอง/แก้ไข/ลบรายการของตนเองได้ แต่จัดห้องไม่ได้ */ isBooker: boolean; /** จองได้ (แอดมิน/ผู้จัดการเตียง/จุดจอง) */ canBook: boolean
  signIn: (id: string, pw: string, captchaToken?: string) => Promise<string | null>; signOut: () => Promise<void>
  /** โหลดโปรไฟล์ของตัวเองใหม่ (ใช้หลังแก้ข้อมูล/รูป) */ reload: () => Promise<void> }
export const AuthCtx = React.createContext<Ctx>(null as unknown as Ctx)
export const useAuth = () => React.useContext(AuthCtx)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<Profile | null>(null)
  const [ready, setReady] = React.useState(false)

  const load = React.useCallback(async (session: Session | null): Promise<string | null> => {
    if (!session) { setUser(null); return null }
    const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
    if (!data) { await sb.auth.signOut(); setUser(null); return 'บัญชีนี้ยังไม่ได้รับอนุญาตให้ใช้งาน' }
    if (data.active === false) { await sb.auth.signOut(); setUser(null); return 'บัญชีนี้ถูกระงับการใช้งาน' }
    setUser(data as Profile); return null
  }, [])

  React.useEffect(() => {
    let alive = true
    sb.auth.getSession().then(async ({ data: { session } }) => { await load(session); if (alive) setReady(true) })
    const { data: sub } = sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') setUser(null) })
    return () => { alive = false; sub.subscription.unsubscribe() }
  }, [load])

  const signIn = React.useCallback(async (id: string, pw: string, captchaToken?: string) => {
    const key = id.trim().toLowerCase()
    /* พิมพ์ username → username@โดเมนภายใน ; พิมพ์อีเมล → ให้ฐานข้อมูลหา username ของอีเมลนั้น (ถ้าไม่พบ ใช้อีเมลที่พิมพ์ตรง ๆ เช่นบัญชีเก่าที่ล็อกอินด้วยอีเมลจริง) */
    let email = `${key}@${CFG.USERNAME_DOMAIN}`
    if (key.includes('@')) {
      email = key
      try { const { data: un } = await sb.rpc('resolve_login_username', { p_email: key }); if (typeof un === 'string' && un) email = `${un}@${CFG.USERNAME_DOMAIN}` } catch { /* ใช้อีเมลที่พิมพ์ตรง ๆ */ }
    }
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pw, options: captchaToken ? { captchaToken } : undefined })
    if (error) return 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'
    const msg = await load(data.session)
    if (!msg) sb.rpc('log_event', { p_action: 'เข้าสู่ระบบ', p_detail: '' }).then(() => {}, () => {})
    return msg
  }, [load])

  const signOut = React.useCallback(async () => {
    await sb.rpc('log_event', { p_action: 'ออกจากระบบ', p_detail: '' }).then(() => {}, () => {})
    await sb.auth.signOut(); setUser(null)
  }, [])

  const reload = React.useCallback(async () => {
    const { data: { session } } = await sb.auth.getSession(); if (!session) return
    const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle(); if (data) setUser(data as Profile)
  }, [])

  const value: Ctx = { user, ready, signIn, signOut, reload, canAct: !!user && (user.role === 'admin' || user.role === 'staff'), isAdmin: user?.role === 'admin', isBooker: user?.role === 'booker', canBook: !!user && (user.role === 'admin' || user.role === 'staff' || user.role === 'booker') }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}
