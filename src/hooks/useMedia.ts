import * as React from 'react'

/** ติดตามสื่อคิวรี (เช่น '(max-width: 767px)', '(pointer: coarse)') */
export function useMedia(query: string): boolean {
  const get = () => typeof matchMedia === 'function' && matchMedia(query).matches
  const [v, setV] = React.useState(get)
  React.useEffect(() => {
    const m = matchMedia(query), on = () => setV(m.matches)
    on(); m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return v
}
