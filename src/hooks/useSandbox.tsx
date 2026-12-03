import * as React from 'react'
import { AuthCtx, type AuthValue } from '@/hooks/useAuth'
import { Ctx, MOVE_ERR, openReserveEvent, type RpcFn, type ReserveExtra, type StaffData } from '@/hooks/useStaffData'
import { RoomTypesOverride, SettingsOverride, PublicRpcCtx, DEFAULT_SETTINGS } from '@/hooks/usePublic'
import { DEFAULT_TYPES } from '@/lib/constants'
import { clearSandbox, runRpc, seedSandbox, simStep, type SandboxRole, type SandboxState } from '@/lib/sandbox-engine'
import { toast } from '@/components/ui/toast'
import { errMsg } from '@/components/admin/common'
import type { Profile, RoomStatus, RoomType } from '@/lib/types'

/* ===== Sandbox: ระบบจำลองแยกจากระบบจริงทั้งหมด เก็บในเบราว์เซอร์เครื่องนี้ (localStorage) ไม่มีการเรียก Supabase ===== */
const KEY = 'sansai-sandbox-v1', ROLE_KEY = 'sansai-sandbox-role'
export const SANDBOX_ROLES: Record<SandboxRole, { label: string; desc: string }> = {
  admin: { label: 'แอดมิน', desc: 'ทำได้ทุกอย่างในโหมดทดลอง รวมถึงเปลี่ยนประเภทห้องว่าง' },
  staff: { label: 'เจ้าหน้าที่ประสานงาน', desc: 'อนุมัติ จัดห้อง รับเข้าพัก ย้ายเตียง ย้ายการจองในปฏิทิน' },
  director: { label: 'ผู้บริหาร', desc: 'ดูภาพรวมและข้อมูลได้อย่างเดียว ไม่สามารถแก้ไขหรือย้ายรายการ' },
  patient: { label: 'ผู้ป่วย/ญาติ', desc: 'จองห้องและติดตามสถานะด้วยเบอร์โทรเหมือนหน้าเว็บจริง (เข้าคิวใน Sandbox)' },
}
export type StaffRole = Exclude<SandboxRole, 'patient'>
export interface SandboxCtl {
  role: StaffRole; setRole: (r: StaffRole) => void; patient: boolean
  seed: () => void; clear: () => void; step: () => void; auto: boolean; setAuto: (v: boolean) => void
  seeded: boolean; log: SandboxState['log']
}
const CtlCtx = React.createContext<SandboxCtl | null>(null)
/** คืน null เมื่อไม่ได้อยู่ใน Sandbox */
export const useSandbox = () => React.useContext(CtlCtx)

const TYPES: RoomType[] = Object.entries(DEFAULT_TYPES).map(([code, v], i) => ({ code, name: v.n, price: v.p, detail: null, image_url: null, sort: i + 1, active: true }))

function load(): SandboxState | null {
  try { const raw = localStorage.getItem(KEY); if (!raw) return null; const s = JSON.parse(raw) as SandboxState; return Array.isArray(s.rooms) && Array.isArray(s.bookings) ? s : null } catch { return null }
}
function loadRole(): StaffRole { const r = localStorage.getItem(ROLE_KEY); return r === 'staff' || r === 'director' || r === 'admin' ? r : 'admin' }

export function SandboxProvider({ patient, children }: { patient: boolean; children: React.ReactNode }) {
  const [state, setState] = React.useState<SandboxState>(() => load() || seedSandbox())
  const [role, setRoleState] = React.useState<StaffRole>(loadRole)
  const [auto, setAuto] = React.useState(false)
  const ref = React.useRef(state); const effRole = React.useRef<SandboxRole>(patient ? 'patient' : role)
  effRole.current = patient ? 'patient' : role
  const commit = React.useCallback((s: SandboxState) => { ref.current = s; setState(s) }, [])
  React.useEffect(() => { const t = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* เต็ม: ข้าม */ } }, 250); return () => clearTimeout(t) }, [state])
  React.useEffect(() => { try { localStorage.setItem(ROLE_KEY, role) } catch { /* ข้าม */ } }, [role])

  const rpc: RpcFn = React.useCallback(async (fn, args = {}) => {
    const out = runRpc(ref.current, fn, args, effRole.current)
    if (out.state !== ref.current) commit(out.state)
    return { data: out.res.data ?? null, error: out.res.error ?? null }
  }, [commit])

  const canAct = !patient && (role === 'admin' || role === 'staff')
  const user: Profile | null = React.useMemo(() => ({ id: 'sandbox-' + role, role, name: SANDBOX_ROLES[role].label + ' (ทดลอง)', username: 'sandbox' }), [role])
  const auth: AuthValue = React.useMemo(() => ({ user, ready: true, canAct, isAdmin: !patient && role === 'admin', signIn: async () => null, signOut: async () => {} }), [user, canAct, role, patient])

  const moveRoom = React.useCallback(async (id: string, to: RoomStatus, extra?: ReserveExtra) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const prev = ref.current.rooms.find((r) => r.id === id); if (!prev || prev.status === to) return false
    if (to === 'reserved' && prev.status === 'free' && !extra) { dispatchEvent(new CustomEvent(openReserveEvent, { detail: id })); return false }
    const { error } = await rpc('staff_move_room_v2', { p_room: id, p_to: to, p_phone: extra?.phone || null, p_staff: !!extra?.staff })
    if (error) { toast(MOVE_ERR[error.message] || 'ย้ายไม่สำเร็จ', 'error'); return false }
    return true
  }, [canAct, rpc])
  const moveBooking = React.useCallback(async (code: string, date: string, room: string | null) => {
    if (!canAct) { toast('บทบาทนี้ดูได้อย่างเดียว', 'error'); return false }
    const { data, error } = await rpc('staff_reschedule_booking', { p_code: code, p_date: date, p_room: room })
    if (error) { toast(errMsg(error), 'error'); return false }
    if (data === 'stale') { toast('สถานะเปลี่ยนไปแล้ว ย้ายไม่ได้', 'warn'); return false }
    toast('ย้ายการจองแล้ว'); return true
  }, [canAct, rpc])

  const data: StaffData = React.useMemo(() => ({ rooms: state.rooms, bookings: state.bookings, prep: state.prep, occ: state.occ, loading: false, reload: async () => {}, moveRoom, moveBooking, rpc, sandbox: true }), [state, moveRoom, moveBooking, rpc])

  const ctl: SandboxCtl = React.useMemo(() => ({
    role, setRole: setRoleState, patient, auto, setAuto, seeded: state.seeded, log: state.log,
    seed: () => { commit(seedSandbox()); toast('โหลดข้อมูลตัวอย่างแล้ว') },
    clear: () => { setAuto(false); commit(clearSandbox(ref.current)); toast('ล้างข้อมูลจำลองทั้งหมดแล้ว (ห้องทุกห้องกลับเป็นว่าง)', 'info') },
    step: () => commit(simStep(ref.current)),
  }), [role, patient, auto, state.seeded, state.log, commit])

  React.useEffect(() => { if (!auto) return; const id = window.setInterval(() => commit(simStep(ref.current)), 2500); return () => clearInterval(id) }, [auto, commit])

  return (
    <CtlCtx.Provider value={ctl}><AuthCtx.Provider value={auth}><RoomTypesOverride.Provider value={TYPES}><SettingsOverride.Provider value={DEFAULT_SETTINGS}>
      <PublicRpcCtx.Provider value={rpc}><Ctx.Provider value={data}>{children}</Ctx.Provider></PublicRpcCtx.Provider>
    </SettingsOverride.Provider></RoomTypesOverride.Provider></AuthCtx.Provider></CtlCtx.Provider>)
}
