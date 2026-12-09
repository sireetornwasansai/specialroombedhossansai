import * as React from 'react'
import { sb } from '@/lib/supabase'
import { DEFAULT_TYPES } from '@/lib/constants'
import type { RoomType } from '@/lib/types'

const fallback = (): RoomType[] => Object.entries(DEFAULT_TYPES).map(([code, v], i) => ({ code, name: v.n, price: v.p, detail: null, image_url: null, sort: i + 1, active: true }))
let rtCache: RoomType[] | null = null
/** ล้างแคชประเภทห้อง เมื่อสลับระหว่างระบบจริง/ระบบจำลอง */
export const resetPublicCache = () => { rtCache = null }
const rtSubs = new Set<(v: RoomType[]) => void>()
export async function refreshRoomTypes() {
  const { data } = await sb.from('room_types').select('*').eq('active', true).order('sort')
  rtCache = data && data.length ? (data as RoomType[]) : fallback()
  rtSubs.forEach((f) => f(rtCache!))
}
export function useRoomTypes() {
  const [list, setList] = React.useState<RoomType[]>(rtCache || fallback())
  React.useEffect(() => { rtSubs.add(setList); if (!rtCache) refreshRoomTypes(); return () => { rtSubs.delete(setList) } }, [])
  const map = React.useMemo(() => Object.fromEntries(list.map((t) => [t.code, t])) as Record<string, RoomType>, [list])
  return { list, map, refresh: refreshRoomTypes }
}

export interface PublicSettings { booking_window_days: number; booking_open: boolean; hotline: string; hospital_name: string; hospital_name_en: string; occupancy_target: number }
export const DEFAULT_SETTINGS: PublicSettings = { booking_window_days: 7, booking_open: true, hotline: '', hospital_name: 'โรงพยาบาลสันทราย', hospital_name_en: 'Sansai Hospital', occupancy_target: 80 }
export function parseSettings(rows: { key: string; value: string }[]): PublicSettings {
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  return {
    booking_window_days: Math.max(1, Math.min(60, parseInt(m.booking_window_days) || 7)),
    booking_open: m.booking_open !== 'false', hotline: m.hotline || '',
    hospital_name: m.hospital_name || DEFAULT_SETTINGS.hospital_name, hospital_name_en: m.hospital_name_en || DEFAULT_SETTINGS.hospital_name_en, occupancy_target: parseInt(m.occupancy_target) || 80,
  }
}
/** ชื่อ/รายละเอียดห้องตามภาษา (อังกฤษ: ใช้ name_en/detail_en ถ้ามี ไม่มีใช้ไทย) */
export const roomName = (t: RoomType, lang: 'th' | 'en') => (lang === 'en' && t.name_en?.trim()) || t.name
export const roomDetail = (t: RoomType, lang: 'th' | 'en') => (lang === 'en' && t.detail_en?.trim()) || t.detail
export function usePublicSettings() {
  const [s, setS] = React.useState<PublicSettings>(DEFAULT_SETTINGS)
  React.useEffect(() => {
    sb.from('app_settings').select('key,value').then(({ data, error }) => { if (!error && data) setS(parseSettings(data)) })
  }, [])
  return s
}
