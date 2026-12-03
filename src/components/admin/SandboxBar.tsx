import * as React from 'react'
import { FlaskConical, Database, StepForward, Play, Square, Trash2, LogOut, UserRound, ShieldCheck, ClipboardList, Eye } from 'lucide-react'
import { useSandbox, SANDBOX_ROLES, type StaffRole } from '@/hooks/useSandbox'
import { useConfirm } from '@/components/ui/modal'
import { go } from '@/lib/router'
import { cn } from '@/lib/utils'

const ICON = { admin: ShieldCheck, staff: ClipboardList, director: Eye, patient: UserRound }
const ORDER = ['admin', 'staff', 'director', 'patient'] as const

/** แถบควบคุม Sandbox: สวมบทบาท · โหลด/สุ่ม/ล้างข้อมูล · ออกจาก Sandbox — ใช้ซ้ำทั้งหน้าเจ้าหน้าที่ (card) และหน้าผู้ป่วย (floating) */
export function SandboxBar({ variant }: { variant: 'card' | 'floating' }) {
  const c = useSandbox(); const { confirm, node } = useConfirm()
  if (!c) return null
  const active = c.patient ? 'patient' : c.role
  const pickRole = (r: (typeof ORDER)[number]) => {
    if (r === 'patient') return go('#/sandbox/patient')
    c.setRole(r as StaffRole); if (c.patient) go('#/sandbox/dash')
  }
  const roles = (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="สวมบทบาท">
      {ORDER.map((r) => { const I = ICON[r]; return (
        <button key={r} onClick={() => pickRole(r)} aria-pressed={active === r} title={SANDBOX_ROLES[r].desc}
          className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition', active === r ? 'border-amber-500 bg-amber-500 text-black shadow-sm' : 'border-amber-400/60 bg-white/70 text-amber-950 hover:bg-amber-100 dark:bg-transparent dark:text-amber-100')}>
          <I className="h-4 w-4" />{SANDBOX_ROLES[r].label}</button>) })}
    </div>)
  const clear = async () => { if (await confirm('ล้างข้อมูลจำลองทั้งหมดใน Sandbox? (ลบรายการจองและประวัติ ห้องทุกห้องกลับเป็นว่าง) ไม่กระทบระบบจริง', 'ล้างข้อมูลจำลอง', true)) c.clear() }
  const btn = 'inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-400/60 bg-white/70 px-3 text-sm text-amber-950 hover:bg-amber-100 dark:bg-transparent dark:text-amber-100'

  if (variant === 'floating') return (
    <div className="no-print fixed inset-x-3 bottom-3 z-[300] mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2 rounded-2xl border border-amber-400 bg-amber-100/95 p-2.5 text-amber-950 shadow-2xl backdrop-blur" role="region" aria-label="Sandbox">
      {node}<span className="inline-flex items-center gap-1.5 px-1 text-sm font-bold"><FlaskConical className="h-4 w-4" />SANDBOX</span>{roles}
      <button className={btn} onClick={() => go('#/')}><LogOut className="h-4 w-4" /> ออก</button>
    </div>)

  return (
    <section className="no-print mb-4 rounded-2xl border border-amber-400 bg-amber-50 p-4 text-amber-950 dark:border-amber-500/50 dark:bg-amber-500/10 dark:text-amber-100" aria-label="Sandbox">
      {node}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><div className="flex items-center gap-2 font-bold"><FlaskConical className="h-5 w-5" />โหมดทดลอง (Sandbox) — แยกจากระบบจริง</div>
          <p className="mt-0.5 text-sm opacity-85">ข้อมูลทั้งหมดอยู่ในเบราว์เซอร์เครื่องนี้เท่านั้น ไม่มีการอ่าน/เขียนฐานข้อมูลจริง · {SANDBOX_ROLES[active].desc}</p></div>
        <button className={btn} onClick={() => go('#/')}><LogOut className="h-4 w-4" /> ออกจาก Sandbox</button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex items-center gap-2"><span className="text-xs font-semibold">สวมบทบาท</span>{roles}</div>
        <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold">ข้อมูล</span>
          <button className={btn} onClick={c.seed}><Database className="h-4 w-4" /> โหลดตัวอย่าง</button>
          <button className={btn} onClick={c.step}><StepForward className="h-4 w-4" /> เกิดเหตุการณ์ 1 ครั้ง</button>
          <button className={btn} onClick={() => c.setAuto(!c.auto)}>{c.auto ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}{c.auto ? 'หยุดเล่นอัตโนมัติ' : 'เล่นอัตโนมัติ'}</button>
          <button className={cn(btn, '!border-rose-400 !text-rose-700 hover:!bg-rose-50')} onClick={clear}><Trash2 className="h-4 w-4" /> ล้างข้อมูล</button></div>
      </div>
    </section>)
}
