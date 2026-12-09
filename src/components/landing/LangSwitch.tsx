import { useLang, type Lang } from '@/lib/i18n'

/** ปุ่มสลับภาษา TH | EN ในแถบเมนูบน — ใช้เฉพาะหน้าผู้ป่วย/ญาติ */
export function LangSwitch() {
  const { lang, setLang, t } = useLang()
  const opt = (l: Lang, label: string, title: string) => (
    <button type="button" lang={l} aria-pressed={lang === l} title={title} aria-label={title} onClick={() => setLang(l)}>{label}</button>)
  return <div className="stt-lang" role="group" aria-label={t('lang.label') + ' / Language'}>{opt('th', 'TH', 'ภาษาไทย')}{opt('en', 'EN', 'English')}</div>
}
