import * as React from 'react'
import { sb, isSandbox } from '@/lib/supabase'
import { DEFAULT_TYPES } from '@/lib/constants'
import type { RoomType } from '@/lib/types'

const fallback = (): RoomType[] => Object.entries(DEFAULT_TYPES).map(([code, v], i) => ({ code, name: v.n, price: v.p, detail: null, image_url: null, sort: i + 1, active: true }))
let rtCache: RoomType[] | null = null
let rtMode = false
const modeCheck = () => { if (rtMode !== isSandbox()) { rtMode = isSandbox(); rtCache = null } }
const rtSubs = new Set<(v: RoomType[]) => void>()
export async function refreshRoomTypes() {
  modeCheck()
  const { data } = await sb.from('room_types').select('*').eq('active', true).order('sort')
  rtCache = data && data.length ? (data as RoomType[]) : fallback()
  rtSubs.forEach((f) => f(rtCache!))
}
export function useRoomTypes() {
  const [list, setList] = React.useState<RoomType[]>(rtCache || fallback())
  React.useEffect(() => { modeCheck(); rtSubs.add(setList); if (!rtCache) refreshRoomTypes(); else setList(rtCache); return () => { rtSubs.delete(setList) } }, [])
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
export function usePublicSettings() {
  const [s, setS] = React.useState<PublicSettings>(DEFAULT_SETTINGS)
  React.useEffect(() => {
    sb.from('app_settings').select('key,value').then(({ data, error }) => { if (!error && data) setS(parseSettings(data)) })
  }, [])
  return s
}
