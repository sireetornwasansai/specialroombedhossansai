import { LayoutDashboard, KanbanSquare, Move, ListChecks, ImageIcon, Star, FlaskConical, QrCode, Users, FileBarChart, ShieldCheck, Settings, CalendarRange, type LucideIcon } from 'lucide-react'
import type { Role } from '@/lib/types'

export interface NavItem { id: string; label: string; icon: LucideIcon; roles?: Role[]; /** ชื่อเมนูที่แสดงแทนสำหรับบางบทบาท */ alt?: Partial<Record<Role, string>> }
export interface NavGroup { title: string; items: NavItem[]; roles?: Role[] }

/* โครงเมนูตามระบบ SANSAI Strategy & Plan: แบ่งหมวด + หมวด ADMIN เฉพาะแอดมิน (ผู้ใช้งาน · ตั้งค่า/ข้อมูลหลัก · รายงาน/ส่งออก · ประวัติการใช้งาน) */
export const NAV: NavGroup[] = [
  { title: 'WORKSPACE', items: [
    { id: 'dash', label: 'ภาพรวมผู้บริหาร', icon: LayoutDashboard, roles: ['admin', 'director', 'staff'] },
    { id: 'kanban', label: 'จัดการสถานะเตียง', icon: KanbanSquare, roles: ['admin', 'director', 'staff'] },
    { id: 'monitor', label: 'มอนิเตอร์เตียง', icon: Move },
    { id: 'queue', label: 'คิวจองห้อง', icon: ListChecks, alt: { booker: 'รายการจองของฉัน' } },
    { id: 'calendar', label: 'ปฏิทินห้อง', icon: CalendarRange },
  ] },
  { title: 'INSIGHTS', items: [
    { id: 'surveys', label: 'ผลแบบสำรวจ', icon: Star, roles: ['admin', 'director', 'staff'] },
    { id: 'roomtypes', label: 'ห้อง/รูปภาพ', icon: ImageIcon, roles: ['admin'] },
  ] },
  { title: 'ทดลองใช้', roles: ['admin', 'staff'], items: [
    { id: 'sim', label: 'ทดลองใช้ (โหมดจำลอง)', icon: FlaskConical },
  ] },
  { title: 'ADMIN', roles: ['admin'], items: [
    { id: 'users', label: 'ผู้ใช้งาน', icon: Users },
    { id: 'settings', label: 'ข้อมูลหลัก / ตั้งค่าระบบ', icon: Settings },
    { id: 'reports', label: 'รายงาน/ส่งออก', icon: FileBarChart },
    { id: 'audit', label: 'ประวัติการใช้งานระบบ', icon: ShieldCheck },
    { id: 'qr', label: 'QR สำหรับผู้ป่วย', icon: QrCode },
  ] },
]
export const allowed = (role: Role, i: { roles?: Role[] }, g?: { roles?: Role[] }) => (!g?.roles || g.roles.includes(role)) && (!i.roles || i.roles.includes(role))
/** ชื่อเมนูตามบทบาท */
export const labelOf = (i: NavItem, role: Role) => i.alt?.[role] ?? i.label
export const flat = (role: Role) => NAV.flatMap((g) => g.items.filter((i) => allowed(role, i, g)))
