import { ChevronLeft, ChevronRight, Maximize, Scissors, ZoomIn, ZoomOut } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Toggle } from '@/components/ui/toggle'
import { EDGE, edgeKind, sameEnds } from '@/lib/edges'
import type { Plan, Pt } from '@/lib/plan'

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
const ZOOMS = [1, 1.5, 2, 3, 4, 6, 8]

const box = (svg: string) => (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? '0 0 100 100').split(/[\s,]+/).map(Number)

type Seams = { plan: Plan; seams: Pt[][]; onSeams: (s: Pt[][]) => void }   // a folded job's seams, chosen on its sheets too

// The sheets as small pictures; a click opens one large, to zoom into and to step through with the arrow keys. On a
// folded job, "seams" lays its panels' edges over the sheet: a click on one makes it a seam of yours or gives it back,
// as on the model (web/static/js/seams.js sheetSeams).
export function SheetViewer({ sheets, folded }: { sheets: string[]; folded?: Seams }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<number | null>(null)
  const [zoom, setZoom] = useState(0)                   // an index into ZOOMS: 1 = the sheet fits the window
  const go = (d: number) => { setOpen(i => (i === null ? i : (i + d + sheets.length) % sheets.length)); setZoom(0) }
  const n = open ?? 0
  const [picking, setPicking] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const edges = useMemo(() => new Map((folded?.plan.edges3d ?? []).map(e => [e[0], e])), [folded?.plan])
  // each panel edge on each sheet, y flipped: the sheet is drawn y up
  const lines = useMemo(() => sheets.map((svg, i) => {
    const H = box(svg)[3]
    return (folded?.plan.slices ?? []).flatMap(s => s.pieces.filter(pc => pc.place?.[0] === i)
      .flatMap(pc => (pc.edges ?? []).map(([k, x0, y0, x1, y1]) => ({ k, x1: x0, y1: H - y0, x2: x1, y2: H - y1 }))))
  }), [sheets, folded?.plan])
  const toggle = (k: number) => {
    const e = edges.get(k); if (!e || !folded) return
    const mine = folded.seams.some(l => sameEnds(l, e))
    folded.onSeams(mine ? folded.seams.filter(l => !sameEnds(l, e)) : [...folded.seams, [e[2], e[3]]])
  }
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-3">
        {sheets.map((svg, i) => (
          <button key={i} type="button" onClick={() => { setOpen(i); setZoom(0) }} aria-label={t('open', { n: i + 1 })}
            className="rounded-md border bg-white transition-shadow hover:ring-2 hover:ring-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <img alt="" loading="lazy" decoding="async" className="w-full rounded-md" src={url(svg)} />
          </button>
        ))}
      </div>
      <Dialog open={open !== null} onOpenChange={o => !o && setOpen(null)}>
        <DialogContent className="flex h-[92vh] max-w-[96vw]! flex-col gap-3 sm:max-w-[96vw]"
          onKeyDown={e => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1) }}>
          <div className="flex items-center gap-2 pr-8">
            <DialogTitle className="mr-auto">{t('sheet', { n: n + 1 })} / {sheets.length}</DialogTitle>
            <Button variant="outline" size="icon" aria-label={t('prev')} disabled={sheets.length < 2} onClick={() => go(-1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon" aria-label={t('next')} disabled={sheets.length < 2} onClick={() => go(1)}><ChevronRight /></Button>
            {folded?.plan.edges3d && (
              <Toggle variant="outline" pressed={picking} onPressedChange={setPicking} className="cursor-pointer" title={t('sheetSeamsHelp')}>
                <Scissors aria-hidden />{t('sheetSeams')}
              </Toggle>
            )}
            <Button variant="outline" size="icon" aria-label={t('zoomOut')} disabled={zoom === 0} onClick={() => setZoom(z => z - 1)}><ZoomOut /></Button>
            <span className="w-12 text-center tabular-nums">{ZOOMS[zoom] * 100}%</span>
            <Button variant="outline" size="icon" aria-label={t('zoomIn')} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(z => z + 1)}><ZoomIn /></Button>
            <Button variant="outline" size="icon" aria-label={t('zoomFit')} onClick={() => setZoom(0)}><Maximize /></Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-md bg-white">
            {open !== null && (() => {
              const [x, y, w, h] = box(sheets[n])
              return (
                <svg viewBox={`${x} ${y} ${w} ${h}`} role="img" aria-label={t('sheet', { n: n + 1 })} className="max-w-none"
                  style={zoom === 0 ? { width: '100%', height: '100%' } : { width: `${ZOOMS[zoom] * 100}%`, height: 'auto' }}>
                  <image href={url(sheets[n])} x={x} y={y} width={w} height={h} />
                  {folded && lines[n].map((l, j) => {
                    const e = edges.get(l.k), kind = e ? edgeKind(e, folded.seams) : 'fold', lit = l.k === hover
                    return (
                      <g key={j}>
                        {(kind === 'chosen' || lit) && <line {...l} stroke={lit ? EDGE.hover : EDGE.chosen} strokeWidth={lit ? 4 : 3} vectorEffect="non-scaling-stroke" strokeLinecap="round" />}
                        {picking && <line {...l} stroke="transparent" strokeWidth={12} vectorEffect="non-scaling-stroke" className="cursor-pointer"
                          onPointerEnter={() => setHover(l.k)} onPointerLeave={() => setHover(null)} onClick={() => toggle(l.k)} />}
                      </g>
                    )
                  })}
                </svg>
              )
            })()}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
