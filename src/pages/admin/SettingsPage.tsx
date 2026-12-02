import * as React from 'react'
import { Save, Plus, Trash2, RotateCcw } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { useStaffData } from '@/hooks/useStaffData'
import { useRoomTypes, DEFAULT_SETTINGS, parseSettings, type PublicSettings } from '@/hooks/usePublic'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useConfirm } from '@/components/ui/modal'
import { toast } from '@/components/ui/toast'
import { PageHead, RoomBadge, errMsg } from '@/components/admin/common'

const log = (a: string, d = '', e?: string, id?: string) => sb.rpc('log_event', { p_action: a, p_detail: d, p_entity: e ?? null, p_entity_id: id ?? null }).then(() => {}, () => {})
export default function SettingsPage() {
  const { rooms, reload } = useStaffData(); const { list: types } = useRoomTypes(); const { confirm, node } = useConfirm()
  const [s, setS] = React.useState<PublicSettings>(DEFAULT_SETTINGS); const [busy, setBusy] = React.useState(false); const [loaded, setLoaded] = React.useState(false)
  const [nid, setNid] = React.useState(''); const [ntype, setNtype] = React.useState('')
  React.useEffect(() => { sb.from('app_settings').select('key,value').then(({ data }) => { setS(parseSettings(data || [])); setLoaded(true) }) }, [])
  React.useEffect(() => { if (!ntype && types.length) setNtype(types[0].code) }, [types, ntype])

  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); const now = new Date().toISOString()
    const rows = [['hospital_name', s.hospital_name.trim() || DEFAULT_SETTINGS.hospital_name], ['hotline', s.hotline.trim()], ['booking_open', String(s.booking_open)],
      ['booking_window_days', String(Math.max(1, Math.min(60, +s.booking_window_days || 7)))], ['occupancy_target', String(Math.max(1, Math.min(100, +s.occupancy_target || 80)))]]
      .map(([key, value]) => ({ key, value, updated_at: now }))
    const { error } = await sb.from('app_settings').upsert(rows); setBusy(false)
    if (error) return toast(errMsg(error), 'error')
    log('แก้ไขการตั้งค่าระบบ', rows.map((r) => `${r.key}=${r.value}`).join(', ')); toast('บันทึกการตั้งค่าแล้ว')
  }
  async function addRoom(e: React.FormEvent) {
    e.preventDefault(); const id = nid.trim().toUpperCase()
    const { error } = await sb.rpc('admin_add_room', { p_id: id, p_type: ntype })
    if (error) return toast(errMsg(error), 'error')
    toast('เพิ่มห้องแล้ว'); setNid(''); reload()
  }
  async function delRoom(id: string) {
    if (!(await confirm(`ลบห้อง ${id}? (ลบได้เฉพาะห้องที่ว่างและไม่มีประวัติการจอง)`, 'ลบห้อง', true))) return
    const { error } = await sb.rpc('admin_delete_room', { p_id: id })
    if (error) return toast(errMsg(error), 'error'); toast('ลบห้องแล้ว'); reload()
  }
  async function resetLayout() {
    if (!(await confirm('ล้างผังมอนิเตอร์กลาง? ทุกคนจะกลับไปใช้การจัดเรียงอัตโนมัติ (ผังที่แต่ละคนบันทึกไว้ในเครื่องไม่ถูกลบ)', 'ล้างผังกลาง'))) return
    const { error } = await sb.from('app_settings').delete().like('key', 'monitor_layout%')
    if (error) return toast(errMsg(error), 'error'); log('ล้างผังมอนิเตอร์กลาง'); toast('ล้างผังกลางแล้ว')
  }
  const byType = types.map((t) => ({ t, n: rooms.filter((r) => r.type === t.code) }))
  const f = 'afld'
  if (!loaded) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>{node}
    <PageHead title="ข้อมูลหลัก / ตั้งค่าระบบ" sub="ค่าที่แก้ไขที่นี่มีผลกับหน้าจองของผู้ป่วยและแดชบอร์ดทันที" />
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="p-5"><h2 className="mb-3 font-semibold">ตั้งค่าทั่วไป</h2>
        <form onSubmit={save} className="grid gap-3">
          <div><label className="albl">ชื่อโรงพยาบาล</label><input className={f} value={s.hospital_name} onChange={(e) => setS({ ...s, hospital_name: e.target.value })} /></div>
          <div><label className="albl">เบอร์ติดต่อ (แสดงในหน้าจอง)</label><input className={f} inputMode="tel" value={s.hotline} onChange={(e) => setS({ ...s, hotline: e.target.value })} placeholder="เช่น 053-000-000" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="albl">จองล่วงหน้าได้ (วัน)</label><input className={f} type="number" min={1} max={60} value={s.booking_window_days} onChange={(e) => setS({ ...s, booking_window_days: +e.target.value })} /></div>
            <div><label className="albl">เป้าหมายอัตราครองเตียง (%)</label><input className={f} type="number" min={1} max={100} value={s.occupancy_target} onChange={(e) => setS({ ...s, occupancy_target: +e.target.value })} /></div></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.booking_open} onChange={(e) => setS({ ...s, booking_open: e.target.checked })} /> เปิดรับจองออนไลน์ <span className="text-xs text-muted-foreground">(ปิดชั่วคราวเมื่อเตียงเต็ม/ปิดปรับปรุง)</span></label>
          <div className="flex justify-end"><Button type="submit" disabled={busy}><Save className="h-4 w-4" />{busy ? 'กำลังบันทึก…' : 'บันทึกการตั้งค่า'}</Button></div></form></Card>
      <Card className="p-5"><h2 className="mb-1 font-semibold">ผังมอนิเตอร์เตียง</h2><p className="mb-3 text-sm text-muted-foreground">ผังกลางบันทึกได้จากหน้า “มอนิเตอร์เตียง” ด้วยปุ่ม “บันทึกเป็นผังกลาง” ที่นี่ใช้ล้างค่าเพื่อเริ่มจัดวางใหม่</p>
        <Button variant="outline" onClick={resetLayout}><RotateCcw className="h-4 w-4" /> ล้างผังกลาง</Button></Card>
    </div>
    <Card className="mt-4 p-5"><div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-semibold">ห้อง/เตียงทั้งหมด ({rooms.length})</h2><p className="text-sm text-muted-foreground">เพิ่มหรือลบห้องในผัง ชื่อและราคาแต่ละประเภทแก้ที่เมนู “ห้อง/รูปภาพ”</p></div>
      <form onSubmit={addRoom} className="flex flex-wrap items-end gap-2">
        <div><label className="albl">รหัสห้อง</label><input className={f + ' !w-28 font-mono uppercase'} required maxLength={12} placeholder="เช่น V05" value={nid} onChange={(e) => setNid(e.target.value)} /></div>
        <div><label className="albl">ประเภท</label><select className={f + ' !w-44'} value={ntype} onChange={(e) => setNtype(e.target.value)}>{types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></div>
        <Button type="submit"><Plus className="h-4 w-4" /> เพิ่มห้อง</Button></form></div>
      <div className="grid gap-4 md:grid-cols-3">{byType.map(({ t, n }) => (
        <div key={t.code}><div className="mb-2 flex items-center justify-between text-sm font-medium">{t.name}<Badge variant="secondary">{n.length}</Badge></div>
          <div className="flex flex-wrap gap-2">{n.map((r) => (
            <span key={r.id} className="group inline-flex items-center gap-1.5 rounded-lg border bg-background py-1 pl-2.5 pr-1 text-sm"><b>{r.id}</b><RoomBadge s={r.status} />
              <button onClick={() => delRoom(r.id)} className="rounded p-1 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-600" aria-label={`ลบห้อง ${r.id}`}><Trash2 className="h-3.5 w-3.5" /></button></span>))}
            {!n.length && <span className="text-xs text-muted-foreground">ยังไม่มีห้อง</span>}</div></div>))}</div></Card></>)
}
