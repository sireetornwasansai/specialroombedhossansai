import * as React from 'react'
import { Menu, X, Moon, Sun, LogOut, ChevronRight, CalendarDays, Wifi } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { StaffDataProvider, useStaffData } from '@/hooks/useStaffData'
import { NAV, allowed, flat, labelOf } from '@/components/admin/nav'
import { ROLES, IMG } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { go } from '@/lib/router'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { MyProfile, useAvatarUrl } from '@/components/admin/MyProfile'
import { Badge } from '@/components/ui/badge'
import { WardBar } from '@/components/admin/WardBar'
import { PatientSearch } from '@/components/admin/PatientSearch'
import { DialogHost, StaffBookButton } from '@/components/admin/BookingDialogs'

const L = {
  dash: React.lazy(() => import('./admin/Dashboard')), kanban: React.lazy(() => import('./admin/BedKanbanPage')),
  monitor: React.lazy(() => import('./admin/BedMonitor')), queue: React.lazy(() => import('./admin/Queue')),
  surveys: React.lazy(() => import('./admin/Surveys')), roomtypes: React.lazy(() => import('./admin/RoomTypesPage')),
  users: React.lazy(() => import('./admin/UsersPage')), settings: React.lazy(() => import('./admin/SettingsPage')),
  reports: React.lazy(() => import('./admin/Reports')), audit: React.lazy(() => import('./admin/Audit')),
  calendar: React.lazy(() => import('./admin/CalendarPage')), sim: React.lazy(() => import('./admin/Simulation')), qr: React.lazy(() => import('./admin/QrPage')),
} as Record<string, React.LazyExoticComponent<React.ComponentType>>

/** หน้าแรกของแต่ละบทบาท: เจ้าหน้าที่ประสานงานเปิดที่ปฏิทินห้อง ส่วนบทบาทอื่นเปิดภาพรวม */
const homeOf = (role: string) => (role === 'staff' ? 'calendar' : role === 'booker' ? 'queue' : 'dash')

function Shell({ view: viewProp, base }: { view: string; base: string }) {
  const sbx = base.startsWith('#/sandbox')
  const { user, signOut } = useAuth()
  const { bookings } = useStaffData()
  const [open, setOpen] = React.useState(false)
  const [profOpen, setProfOpen] = React.useState(false); const [bust, setBust] = React.useState(0)
  const avatar = useAvatarUrl(user?.photo_path, bust)
  const [dark, setDark] = React.useState(() => localStorage.getItem('theme') === 'dark')
  const [online, setOnline] = React.useState(navigator.onLine)
  React.useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('theme', dark ? 'dark' : 'light') }, [dark])
  React.useEffect(() => { const a = () => setOnline(true), b = () => setOnline(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b) } }, [])
  React.useEffect(() => setOpen(false), [viewProp])
  React.useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = '' } }, [open])
  React.useEffect(() => { if (!open) return undefined; const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [open])
  React.useEffect(() => { if (!user) go('#/login') }, [user])
  if (!user) return null
  const home = homeOf(user.role), view = viewProp || home
  const role = user.role, items = flat(role), current = items.find((i) => i.id === view)
  const View = current ? L[view] : null
  const exists = NAV.flatMap((g) => g.items).some((i) => i.id === view)
  const pending = bookings.filter((b) => b.status === 'pending').length

  return (
    <div className="min-h-screen bg-background">
      <DialogHost />
      <MyProfile open={profOpen} onClose={() => setProfOpen(false)} bust={bust} onChanged={() => setBust((n) => n + 1)} />
      {open && <div className="fixed inset-0 z-30 bg-slate-900/35 backdrop-blur-[2px] lg:hidden" aria-hidden="true" onClick={() => setOpen(false)} />}
      <aside className={cn('no-print fixed inset-y-0 left-0 z-40 flex w-[min(18rem,86vw)] flex-col border-r bg-card pt-[env(safe-area-inset-top)] transition-transform duration-200 lg:w-64 lg:translate-x-0 lg:pt-0', open ? 'translate-x-0 shadow-2xl' : '-translate-x-full')}>
        <div className="flex items-center border-b p-4"><a href={`${base}/${home}`} className="flex min-w-0 items-center gap-3"><img src={IMG.mark} alt="SANSAI" className="h-10 w-10 object-contain" />
          <div className="leading-tight"><b className="block text-[15px]">SANSAI Hospital</b><small className="text-xs text-muted-foreground">Special Room Booking</small></div></a>
          <button type="button" onClick={() => setOpen(false)} className="ml-auto rounded-lg p-2 text-muted-foreground hover:bg-accent lg:hidden" aria-label="ปิดเมนู"><X className="h-5 w-5" /></button></div>
        <nav className="flex-1 overflow-y-auto overscroll-contain p-3" aria-label="เมนูหลัก">
          {NAV.filter((g) => !g.roles || g.roles.includes(role)).map((g) => {
            const its = g.items.filter((i) => allowed(role, i, g)); if (!its.length) return null
            return (
              <div key={g.title} className="mb-3">
                <div className="px-3 pb-1 pt-2 text-[11px] font-semibold tracking-widest text-muted-foreground">{g.title}</div>
                {its.map((i) => (
                  <a key={i.id} href={`${base}/${i.id}`} aria-current={view === i.id ? 'page' : undefined}
                    className={cn('flex items-center gap-3 rounded-lg px-3 py-3 text-sm transition-colors lg:py-2', view === i.id ? 'bg-primary text-primary-foreground shadow-sm' : 'text-foreground/80 hover:bg-accent')}>
                    <i.icon className="h-4 w-4 shrink-0" /><span className="flex-1">{labelOf(i, role)}</span>
                    {i.id === 'queue' && pending > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[11px] font-bold text-black">{pending}</span>}
                  </a>))}
              </div>)
          })}
        </nav>
        <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={() => setProfOpen(true)} title="แก้ไขโปรไฟล์/เปลี่ยนรูป" className="flex w-full items-center gap-3 rounded-lg bg-muted/60 p-2.5 text-left transition-colors hover:bg-accent">
            <Avatar className="h-9 w-9"><AvatarImage src={avatar} alt="" className="object-cover" /><AvatarFallback className="bg-primary/15 font-semibold text-primary">{(user.name || user.username || '?').charAt(0)}</AvatarFallback></Avatar>
            <div className="min-w-0 flex-1 leading-tight"><b className="block truncate text-sm">{user.name || user.username}</b><Badge variant="secondary" className="mt-0.5">{ROLES[role]}</Badge><small className="mt-0.5 block text-[11px] text-muted-foreground">แก้ไขโปรไฟล์ / รูป</small></div>
          </button>
          <button type="button" onClick={() => setDark(!dark)} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm hover:bg-accent lg:hidden">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {dark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}</button>
          <button onClick={() => { signOut().then(() => go(sbx ? '#/sandbox' : '#/')) }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-accent"><LogOut className="h-4 w-4" /> {sbx ? 'เปลี่ยนบทบาท' : 'ออกจากระบบ'}</button>
        </div>
      </aside>
      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-background/85 px-4 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            <button className="rounded-lg p-2 hover:bg-accent lg:hidden" onClick={() => setOpen(true)} aria-label="เมนู"><Menu className="h-5 w-5" /></button>
            <div className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground"><span className="hidden sm:inline">Workspace</span><ChevronRight className="hidden h-4 w-4 sm:inline" /><b className="truncate text-foreground">{current ? labelOf(current, role) : 'ไม่พบหน้า'}</b></div>
          </div>
          <div className="flex items-center gap-2">
            <StaffBookButton className="h-9" />
            <span className={cn('hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs sm:inline-flex', online ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-600')}><Wifi className="h-3.5 w-3.5" />{online ? 'Realtime' : 'ออฟไลน์'}</span>
            <span className="hidden items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs text-accent-foreground md:inline-flex"><CalendarDays className="h-3.5 w-3.5" />{new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <button onClick={() => setDark(!dark)} className="rounded-lg p-2 hover:bg-accent" aria-label="สลับธีมสว่าง/มืด">{dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</button>
            <a href={sbx ? '#/sandbox/patient' : '#/'} className="hidden rounded-lg border px-3 py-1.5 text-xs hover:bg-accent sm:inline">หน้าจองสำหรับผู้ป่วย</a>
          </div>
        </header>
        <main className="p-4 md:p-6">
          {view !== 'users' && view !== 'settings' && <WardBar />}
          {['kanban', 'monitor', 'calendar'].includes(view) && <PatientSearch />}
          <React.Suspense fallback={<div className="grid h-60 place-items-center text-sm text-muted-foreground">กำลังโหลด…</div>}>
            {View ? <View /> : (
              <div className="mx-auto max-w-md rounded-2xl border bg-card p-8 text-center"><h2 className="text-lg font-semibold">{exists ? 'เฉพาะแอดมิน' : 'ไม่พบหน้านี้'}</h2><p className="mt-1 text-sm text-muted-foreground">ท่านไม่มีสิทธิ์เข้าหน้านี้ หรือหน้านี้ไม่มีอยู่</p><a href={`${base}/dash`} className="mt-4 inline-block rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground">กลับหน้าภาพรวม</a></div>)}
          </React.Suspense>
        </main>
      </div>
    </div>)
}
export default function AdminApp({ view, base = '#/admin' }: { view: string; base?: string }) { return <StaffDataProvider><Shell view={view} base={base} /></StaffDataProvider> }
