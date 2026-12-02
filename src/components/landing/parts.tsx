import * as React from 'react'
export function Words({ text }: { text: string }) {
  return <>{text.split(' ').map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<span className="stt-w"><span>{w}</span></span></React.Fragment>)}</>
}
export function SlotHead({ label, title, text, id }: { label: string; title: string; text: string; id?: string }) {
  return (
    <div className="stt-head stt-head-split">
      <div><span className="stt-pill" data-stt-reveal="">{label}</span><h2 className="stt-h2" id={id}><Words text={title} /></h2></div>
      <p className="stt-lede" data-stt-reveal="">{text}</p>
    </div>)
}
export function Slot({ id, children }: { id: string; children: React.ReactNode }) {
  return <section data-sec={id} className="stt-sec-slot">{children}</section>
}
export function scrollToSection(id: string) {
  const el = document.querySelector(`[data-sec="${id}"]`)
  if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
}
