import * as React from 'react'
import { Star, Send } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { SURVEY_Q } from '@/lib/constants'
import { SURVEY_Q_EN, optLabel, useLang } from '@/lib/i18n'
import { Modal } from '@/components/ui/modal'
import { Slot } from './parts'

export const openSurveyEvent = 'open-survey'

export function SurveySection() {
  const { t, lang } = useLang(); const QS = lang === 'en' ? SURVEY_Q_EN : SURVEY_Q
  const [open, setOpen] = React.useState(false); const [busy, setBusy] = React.useState(false)
  React.useEffect(() => { const f = () => setOpen(true); addEventListener(openSurveyEvent, f); return () => removeEventListener(openSurveyEvent, f) }, [])
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true)
    const { error } = await sb.rpc('submit_survey', { p_user_type: String(f.get('ut')), p_ratings: SURVEY_Q.map((_, i) => +String(f.get('q' + i))), p_comment: String(f.get('comment') || '') })
    setBusy(false)
    if (error) { toast(t('sv.fail'), 'error'); return }
    toast(t('sv.thanks')); setOpen(false)
  }
  return (
    <Slot id="survey">
      <div className="stt-glass mx-auto flex max-w-4xl flex-col items-center gap-4 p-8 text-center sm:flex-row sm:text-left" data-stt-reveal="">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-800"><Star className="h-7 w-7" /></span>
        <div className="flex-1"><h3 className="text-xl font-semibold">{t('sv.title')}</h3><p className="text-slate-600">{t('sv.text')}</p></div>
        <button className="stt-btn stt-btn-light" onClick={() => setOpen(true)}>{t('sv.open')}</button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title={t('sv.title')} closeLabel={t('common.close')} wide>
        <form onSubmit={submit} className="grid gap-4 text-sm">
          <p className="text-muted-foreground">{t('sv.intro')}</p>
          <div><b className="mb-1 block">{t('sv.userType')} <span className="text-rose-600">*</span></b>
            <div className="flex flex-wrap gap-x-5 gap-y-1">{['บุคลากรภายใน', 'บุคคลทั่วไป', 'นักศึกษา/นักเรียน', 'อื่น ๆ'].map((x, i) => <label key={x} className="flex items-center gap-2"><input type="radio" name="ut" value={x} required={i === 0} className="accent-blue-800" /> {optLabel(x, lang)}</label>)}</div></div>
          <div className="overflow-x-auto">
            <p className="mb-1"><b>{t('sv.rate')}</b> <span className="text-muted-foreground">{t('sv.scale')}</span></p>
            <table className="w-full min-w-[520px] border-collapse">
              <thead><tr><th></th>{[1, 2, 3, 4, 5].map((i) => <th key={i} className="px-2 py-1 text-center">{i}</th>)}</tr></thead>
              <tbody>{QS.map((q, i) => <tr key={q} className="border-t"><td className="py-2 pr-2">{q}</td>{[1, 2, 3, 4, 5].map((v) => <td key={v} className="text-center"><input type="radio" name={'q' + i} value={v} required aria-label={`${q} ${v}`} className="h-4 w-4 accent-blue-800" /></td>)}</tr>)}</tbody>
            </table>
          </div>
          <div><label className="albl">{t('sv.comment')}</label><textarea name="comment" rows={3} maxLength={1000} className="afld" /></div>
          <button disabled={busy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-60"><Send className="h-4 w-4" /> {busy ? t('sv.sending') : t('sv.send')}</button>
        </form>
      </Modal>
    </Slot>)
}
