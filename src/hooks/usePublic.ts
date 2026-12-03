import * as React from 'react'
import { sb } from '@/lib/supabase'
import { DEFAULT_TYPES } from '@/lib/constants'
import type { RoomType } from '@/lib/types'

const fallback = (): RoomType[] => Object.entries(DEFAULT_TYPES).map(([code, v], i) => ({ code, name: v.n, price: v.p, detail: null, image_url: null, sort: i + 1, active: true }))
let rtCache: RoomType[] | null = null
const rtSubs = new Set<(v: RoomType[]) => void>()
export async function refreshRoomTypes() {
  const { data } = await sb.from('room_types').select('*').eq('active', true).order('sort')
  rtCache = data && data.length ? (data as RoomType[]) : fallback()
  rtSubs.forEach((f) => f(rtCache!))
}
/** Sandbox: ใช้ประเภทห้องมาตรฐาน ไม่อ่านฐานข้อมูลจริง */
export const RoomTypesOverride = React.createContext<RoomType[] | null>(null)
export function useRoomTypes() {
  const over = React.useContext(RoomTypesOverride)
  const [list0, setList] = React.useState<RoomType[]>(rtCache || fallback())
  React.useEffect(() => { if (over) return; rtSubs.add(setList); if (!rtCache) refreshRoomTypes(); return () => { rtSubs.delete(setList) } }, [over])
  const list = over || list0
  const map = React.useMemo(() => Object.fromEntries(list.map((t) => [t.code, t])) as Record<string, RoomType>, [list])
  return { list, map, refresh: refreshRoomTypes }
}

export interface PublicSettings { booking_window_days: number; booking_open: boolean; hotline: string; hospital_name: string; occupancy_target: number }
export const DEFAULT_SETTINGS: PublicSettings = { booking_window_days: 7, booking_open: true, hotline: '', hospital_name: 'โรงพยาบาลสันทราย', occupancy_target: 80 }
export function parseSettings(rows: { key: string; value: string }[]): PublicSettings {
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return {
    booking_window_days: Math.max(1, Math.min(60, parseInt(m.booking_window_days) || 7)),
    booking_open: m.booking_open !== 'false', hotline: m.hotline || '',
    hospital_name: m.hospital_name || DEFAULT_SETTINGS.hospital_name, occupancy_target: parseInt(m.occupancy_target) || 80,
  }
}
/** Sandbox: ใช้ค่าตั้งต้น ไม่อ่านฐานข้อมูลจริง */
export const SettingsOverride = React.createContext<PublicSettings | null>(null)
export function usePublicSettings() {
  const over = React.useContext(SettingsOverride)
  const [s, setS] = React.useState<PublicSettings>(DEFAULT_SETTINGS)
  React.useEffect(() => {
    if (over) return
    sb.from('app_settings').select('key,value').then(({ data, error }) => { if (!error && data) setS(parseSettings(data)) })
  }, [over])
  return over || s
}

/** ฟังก์ชันเรียกฐานข้อมูลฝั่งผู้ป่วย — ปกติคือ Supabase, ใน Sandbox คือเอนจินในเบราว์เซอร์ */
export type PublicRpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>
export const PublicRpcCtx = React.createContext<PublicRpc | null>(null)
const realRpc: PublicRpc = (fn, args) => sb.rpc(fn, args) // ต้องคงที่ (ใช้เป็น dependency ของ hook)
export function usePublicRpc(): PublicRpc { return React.useContext(PublicRpcCtx) || realRpc }
