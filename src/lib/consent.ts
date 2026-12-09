import { sb } from './supabase'

/** เปลี่ยนเลขเวอร์ชันเมื่อแก้ข้อความ/วัตถุประสงค์ — ผู้ใช้จะถูกถามความยินยอมใหม่ */
export const COOKIE_VERSION = 'ck-2026.12.1' /* .1 = เพิ่มการจำภาษาที่เลือกในคุกกี้การตั้งค่า → ถามความยินยอมใหม่ */
export const PRIVACY_VERSION = 'pn-2026.12'
const KEY = 'sansai_cookie_consent'
export const consentEvent = 'sansai:consent-change'

export interface CookieChoice { necessary: true; preferences: boolean; analytics: boolean }
export interface StoredConsent { v: string; at: string; c: CookieChoice }

export function getConsent(): StoredConsent | null {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null') as StoredConsent | null; return s && s.v === COOKIE_VERSION ? s : null } catch { return null }
}
export function saveConsent(c: CookieChoice) {
  const rec: StoredConsent = { v: COOKIE_VERSION, at: new Date().toISOString(), c }
  try { localStorage.setItem(KEY, JSON.stringify(rec)) } catch { /* private mode */ }
  dispatchEvent(new Event(consentEvent))
  void sb.rpc('log_consent', { p_kind: 'cookie', p_version: COOKIE_VERSION, p_choices: c, p_ref: null })
}
/** โค้ดที่จะเก็บข้อมูลเสริมในอนาคต (สถิติ ฯลฯ) ต้องเช็กตรงนี้ก่อนเสมอ */
export const hasConsent = (k: 'preferences' | 'analytics') => !!getConsent()?.c[k]
