import * as React from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Info } from 'lucide-react'
import { cn } from '@/lib/utils'
type Kind = 'success' | 'error' | 'warn' | 'info'
interface T { id: number; msg: string; kind: Kind }
let push: (msg: string, kind?: Kind) => void = () => {}
export const toast = (msg: string, kind: Kind = 'success') => push(msg, kind)
export function Toaster() {
  const [list, setList] = React.useState<T[]>([])
  React.useEffect(() => {
    let n = 0
    push = (msg, kind = 'success') => { const id = ++n; setList((l) => [...l, { id, msg, kind }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 3800) }
    return () => { push = () => {} }
  }, [])
  const ic = { success: CheckCircle2, error: XCircle, warn: AlertTriangle, info: Info }
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[200] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {list.map((t) => { const I = ic[t.kind]; return (
        <div key={t.id} className={cn('pointer-events-auto flex max-w-md items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ring-1 ring-black/10',
          t.kind === 'success' && 'bg-emerald-600 text-white', t.kind === 'error' && 'bg-rose-600 text-white', t.kind === 'warn' && 'bg-amber-500 text-black', t.kind === 'info' && 'bg-slate-800 text-white')}>
          <I className="h-4 w-4 shrink-0" /> {t.msg}</div>) })}
    </div>)
}
