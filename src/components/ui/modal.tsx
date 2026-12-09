import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
export function Modal({ open, onClose, title, children, wide, footer, closeLabel = 'ปิด' }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode; closeLabel?: string }) {
  React.useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[150] grid place-items-center bg-black/55 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={cn('flex max-h-[92vh] w-full flex-col rounded-2xl border bg-card text-card-foreground shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between border-b px-5 py-3"><h3 className="text-base font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1.5 hover:bg-accent" aria-label={closeLabel}><X className="h-4 w-4" /></button></div>
        <div className="overflow-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-5 py-3">{footer}</div>}
      </div>
    </div>)
}
export function useConfirm() {
  const [st, setSt] = React.useState<{ msg: string; ok: string; danger?: boolean; res: (v: boolean) => void } | null>(null)
  const confirm = React.useCallback((msg: string, ok = 'ยืนยัน', danger = false) => new Promise<boolean>((res) => setSt({ msg, ok, danger, res })), [])
  const node = st ? (
    <Modal open onClose={() => { st.res(false); setSt(null) }} title="ยืนยันการทำรายการ"
      footer={<><button className="h-9 rounded-lg border px-4 text-sm hover:bg-accent" onClick={() => { st.res(false); setSt(null) }}>ยกเลิก</button>
        <button className={cn('h-9 rounded-lg px-4 text-sm font-medium text-white', st.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-primary hover:bg-primary/90')} onClick={() => { st.res(true); setSt(null) }}>{st.ok}</button></>}>
      <p className="text-sm">{st.msg}</p></Modal>) : null
  return { confirm, node }
}
