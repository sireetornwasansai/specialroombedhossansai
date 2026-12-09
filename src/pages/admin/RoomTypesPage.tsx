import * as React from 'react'
import { ImageIcon, Plus, Save } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { toast } from '@/components/ui/toast'
import { Empty, PageHead, errMsg } from '@/components/admin/common'
import { refreshRoomTypes } from '@/hooks/usePublic'
import type { RoomType } from '@/lib/types'

function TypeForm({ t, isNew, onSaved }: { t: RoomType; isNew?: boolean; onSaved: () => void }) {
  const [v, setV] = React.useState(t); const [file, setFile] = React.useState<File | null>(null); const [busy, setBusy] = React.useState(false)
  const preview = React.useMemo(() => (file ? URL.createObjectURL(file) : v.image_url), [file, v.image_url])
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!/^[a-z0-9_-]{2,20}$/.test(v.code)) return toast('รหัสห้องใช้ a-z 0-9 - _ ความยาว 2–20 ตัวอักษร', 'error')
    setBusy(true); const row = { ...v, price: Math.max(0, +v.price || 0) }
    if (file) {
      if (file.size > 5e6) { setBusy(false); return toast('รูปใหญ่เกิน 5 MB', 'error') }
      const path = `${v.code}-${Date.now()}.${(file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')}`
      const up = await sb.storage.from('room-images').upload(path, file, { contentType: file.type })
      if (up.error) { setBusy(false); return toast('อัปโหลดรูปไม่สำเร็จ', 'error') }
      row.image_url = sb.storage.from('room-images').getPublicUrl(path).data.publicUrl
    }
    const { error } = await sb.from('room_types').upsert(row)
    setBusy(false); if (error) return toast(errMsg(error), 'error')
    sb.rpc('log_event', { p_action: isNew ? 'เพิ่มประเภทห้อง' : 'แก้ไขประเภทห้อง', p_detail: row.name, p_entity: 'room_type', p_entity_id: row.code }).then(() => {}, () => {})
    toast('บันทึกแล้ว'); setFile(null); await refreshRoomTypes(); onSaved()
  }
  return (
    <Card className="p-4"><form onSubmit={save} className="flex flex-wrap gap-4">
      <label className="grid h-32 w-44 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed bg-muted/40 text-muted-foreground hover:bg-muted">
        {preview ? <img src={preview} alt={v.name} className="h-full w-full object-cover" /> : <span className="grid place-items-center gap-1 text-xs"><ImageIcon className="h-6 w-6" />แนบรูป</span>}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
      <div className="grid min-w-[240px] flex-1 gap-2">
        <div className="grid gap-2 sm:grid-cols-[1fr_140px_90px]">
          <div><label className="albl">ชื่อห้อง</label><input className="afld" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
          <div><label className="albl">ราคา/คืน (บาท)</label><input className="afld" type="number" min={0} required value={v.price} onChange={(e) => setV({ ...v, price: +e.target.value })} /></div>
          <div><label className="albl">ลำดับ</label><input className="afld" type="number" value={v.sort} onChange={(e) => setV({ ...v, sort: +e.target.value })} /></div></div>
        {isNew && <div><label className="albl">รหัสห้อง (a-z 0-9)</label><input className="afld font-mono" required value={v.code} onChange={(e) => setV({ ...v, code: e.target.value.toLowerCase() })} /></div>}
        <div><label className="albl">รายละเอียด</label><textarea className="afld" rows={2} value={v.detail || ''} onChange={(e) => setV({ ...v, detail: e.target.value })} /></div>
        {'name_en' in v ? <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <div><label className="albl">ชื่อห้อง (English)</label><input className="afld" placeholder="Special room" value={v.name_en ?? ''} onChange={(e) => setV({ ...v, name_en: e.target.value })} /></div>
          <div><label className="albl">รายละเอียด (English)</label><textarea className="afld" rows={2} value={v.detail_en ?? ''} onChange={(e) => setV({ ...v, detail_en: e.target.value })} /></div></div> : null}
        <div className="flex items-center justify-between"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> แสดงในหน้าจอง</label>
          <Button type="submit" disabled={busy}><Save className="h-4 w-4" />{busy ? 'กำลังบันทึก…' : 'บันทึก'}</Button></div>
      </div></form></Card>)
}

export default function RoomTypesPage() {
  const [rows, setRows] = React.useState<RoomType[] | null>(null); const [adding, setAdding] = React.useState(false)
  const load = React.useCallback(() => { sb.from('room_types').select('*').order('sort').then(({ data }) => setRows((data || []) as RoomType[])) }, [])
  React.useEffect(load, [load])
  if (!rows) return <div className="h-60 animate-pulse rounded-2xl bg-muted" />
  return (<>
    <PageHead title="จัดการห้องและรูปภาพ" sub="แนบรูป แก้ไขชื่อ/ราคา/รายละเอียด ของแต่ละประเภทห้อง รูปจะแสดงในหน้าจองของผู้ป่วยทันที (รูปไม่เกิน 5 MB)"
      right={<Button variant="outline" size="sm" onClick={() => setAdding(!adding)}><Plus className="h-4 w-4" /> เพิ่มประเภทห้อง</Button>} />
    <div className="grid gap-3">
      {adding && <TypeForm isNew t={{ code: '', name: '', price: 0, detail: '', image_url: null, sort: rows.length + 1, active: true }} onSaved={() => { setAdding(false); load() }} />}
      {rows.length ? rows.map((t) => <TypeForm key={t.code + (t.image_url || '')} t={t} onSaved={load} />) : <Empty>ยังไม่มีประเภทห้อง</Empty>}</div>
  </>)
}
