import { ChevronLeft, ChevronRight, Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'

const url = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
const ZOOMS = [1, 1.5, 2, 3, 4, 6, 8]

// The sheets as small pictures; a click opens one large, to zoom into and to step through with the arrow keys.
export function SheetViewer({ sheets }: { sheets: string[] }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<number | null>(null)
  const [zoom, setZoom] = useState(0)                   // an index into ZOOMS: 1 = the sheet fits the window
  const go = (d: number) => { setOpen(i => (i === null ? i : (i + d + sheets.length) % sheets.length)); setZoom(0) }
  const n = open ?? 0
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
            <Button variant="outline" size="icon" aria-label={t('zoomOut')} disabled={zoom === 0} onClick={() => setZoom(z => z - 1)}><ZoomOut /></Button>
            <span className="w-12 text-center tabular-nums">{ZOOMS[zoom] * 100}%</span>
            <Button variant="outline" size="icon" aria-label={t('zoomIn')} disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(z => z + 1)}><ZoomIn /></Button>
            <Button variant="outline" size="icon" aria-label={t('zoomFit')} onClick={() => setZoom(0)}><Maximize /></Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto rounded-md bg-white">
            {open !== null && (
              <img alt={t('sheet', { n: n + 1 })} src={url(sheets[n])} className="max-w-none"
                style={zoom === 0 ? { width: '100%', height: '100%', objectFit: 'contain' } : { width: `${ZOOMS[zoom] * 100}%` }} />
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
