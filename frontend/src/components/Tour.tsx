import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

// A guided tour of the page (the original page's js/tour.js): a ring round one part, the rest dimmed by the ring's
// shadow (it takes no clicks, so the page stays usable under it), and a bubble beside the part with its sentence,
// "n / N", skip, back and next. Nothing is said by colour: the part is the bright one, outlined, and the bubble sits
// beside it. A step whose part is not on the page is skipped: a tour never stops the page. Esc ends it, the arrows step.
// The parts carry data-tour="<id>"; each step's words are tour.<id>.title and .text.
const STEPS = ['group-model', 'group-technique', 'group-sheet', 'tools', 'viewbar', 'messages', 'sheets', 'download', 'project', 'help']

const bus = new EventTarget()
export const startTour = () => bus.dispatchEvent(new Event('start'))
const SEEN = 'lamina_tour_offered'

const find = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)].find(e => e.getClientRects().length)

// ready: the page has something to show (a model sliced, no dialog over it); a browser new to Lamina is offered the tour once then
export function Tour({ ready }: { ready: boolean }) {
  const { t } = useTranslation()
  const [i, setI] = useState<number | null>(null)          // the step on show; -1: the card that offers the tour
  const [rect, setRect] = useState<DOMRect | null>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLElement | null>(null)
  const [pos, setPos] = useState({ left: 0, top: 0 })
  const end = useCallback(() => { setI(null); setRect(null); back.current?.focus?.({ preventScroll: true }) }, [])
  // step to the next part that is on the page in the direction of travel; past either end the tour is over
  const go = useCallback((from: number, dir: 1 | -1) => {
    for (let k = from; k >= 0 && k < STEPS.length; k += dir) if (find(STEPS[k])) { setI(k); find(STEPS[k])!.scrollIntoView({ block: 'nearest' }); return }
    end()
  }, [end])
  const start = useCallback(() => { back.current = document.activeElement as HTMLElement; go(0, 1) }, [go])
  useEffect(() => { const f = () => start(); bus.addEventListener('start', f); return () => bus.removeEventListener('start', f) }, [start])
  useEffect(() => {
    if (!ready) return
    try { if (localStorage.getItem(SEEN)) return; localStorage.setItem(SEEN, '1') } catch { return }   // a refused store: never offered, never nagging
    setI(-1)
  }, [ready])

  // every frame while it is open, the part is looked up again and the ring and bubble follow it (scroll, resize)
  useEffect(() => {
    if (i === null || i < 0) return
    let raf = 0, last = ''
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (document.querySelector('[data-slot=dialog-content],[data-slot=sheet-content],[data-slot=drawer-content]')) { end(); return }   // a dialog over the page ends the tour
      const el = find(STEPS[i]); if (!el) return
      const r = el.getBoundingClientRect(), k = [r.left, r.top, r.width, r.height, innerWidth, innerHeight].join()
      if (k !== last) { last = k; setRect(r) }
    }
    tick(); return () => cancelAnimationFrame(raf)
  }, [i, end])
  // beside the part where the bubble fits, else inside the part at its foot
  useLayoutEffect(() => {
    const b = bubble.current; if (!b) return
    const W = innerWidth, H = innerHeight, w = b.offsetWidth, h = b.offsetHeight, g = 14, m = 8
    if (!rect) { setPos({ left: W - w - 24, top: H - h - 24 }); return }   // the card that offers the tour: in the corner
    const x = rect.left - 4, y = rect.top - 4, X = rect.right + 4, Y = rect.bottom + 4
    const fit = { right: W - X > w + g + m, below: H - Y > h + g + m, above: y > h + g + m, left: x > w + g + m }
    const side = (['right', 'below', 'above', 'left'] as const).find(q => fit[q])
    let L = side === 'right' ? X + g : side === 'left' ? x - g - w : (x + X - w) / 2
    let U = side === 'below' ? Y + g : side === 'above' ? y - g - h : side ? (y + Y - h) / 2 : Y - h - m
    L = Math.max(m, Math.min(W - w - m, L)); U = Math.max(m, Math.min(H - h - m, U))
    setPos({ left: L, top: U })
  }, [rect, i])
  // the bubble's own keys, ahead of the page's: Esc ends the tour and only the tour; the arrows step, outside a box
  useEffect(() => {
    if (i === null) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); end(); return }
      const d = ({ ArrowRight: 1, ArrowLeft: -1 } as const)[e.key as 'ArrowRight']
      if (d && i >= 0 && i + d >= 0 && !(e.target as HTMLElement).closest?.('input,select,textarea,[role=slider]')) { e.stopPropagation(); e.preventDefault(); go(i + d, d) }
    }
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true)
  }, [i, go, end])
  useEffect(() => { bubble.current?.querySelector<HTMLElement>('[data-go]')?.focus({ preventScroll: true }) }, [i])

  if (i === null) return null
  const n = STEPS.filter((s, k) => k <= i && find(s)).length, N = STEPS.filter(s => find(s)).length
  return (
    <>
      {rect && <div aria-hidden className="pointer-events-none fixed z-[60] rounded-lg ring-3 ring-primary transition-all duration-200 motion-reduce:transition-none"
        style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8, boxShadow: '0 0 0 9999px rgb(0 0 0 / 0.45)' }} />}
      <div ref={bubble} role="dialog" aria-live="polite" aria-label={t('tour.title')}
        className="fixed z-[61] grid w-80 gap-2 rounded-lg border bg-popover p-4 text-popover-foreground shadow-xl" style={pos}>
        {i < 0 ? <>
          <h2 className="font-semibold">{t('tour.offer')}</h2>
          <p className="text-sm text-muted-foreground">{t('tour.offerText')}</p>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" size="sm" className="cursor-pointer" onClick={end}>{t('tour.noThanks')}</Button>
            <Button size="sm" className="cursor-pointer" data-go onClick={start}>{t('tour.start')}</Button>
          </div>
        </> : <>
          <h2 className="font-semibold">{t(`tour.${STEPS[i]}.title`)}</h2>
          <p className="text-sm text-muted-foreground">{t(`tour.${STEPS[i]}.text`)}</p>
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs text-muted-foreground tabular-nums">{n} / {N}</span>
            <Button variant="ghost" size="sm" className="ml-auto cursor-pointer" onClick={end}>{t('tour.skip')}</Button>
            {n > 1 && <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => go(i - 1, -1)}>{t('tour.back')}</Button>}
            <Button size="sm" className="cursor-pointer" data-go onClick={() => go(i + 1, 1)}>{n < N ? t('tour.next') : t('tour.done')}</Button>
          </div>
        </>}
      </div>
    </>
  )
}
