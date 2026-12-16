import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, RotateCcw, Sparkles, Trash2, Waves } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addPoint, closed, type Curve, follow, type Shape, SHAPES, smooth, spline } from '@/lib/spacing'
import { inU } from '@/lib/units'
import { useUnit } from '@/lib/unit-context'

// The spacing curve's graph: the distance between neighbouring slices (up) against the way along the model (across),
// or the angle round the axis for radial. Drag a point (arrow keys when it has focus), double-click the line to add one;
// the upright lines are where the last cut put the slices. A drag is kept on release only, so it cuts once.
// Under it, when the plan tells the slices' widths, the model drawn from them: one bar a slice, as wide as the slice.
const W = 360, L = 44, R = 10, T = 10, B = 160, STRIP = 44
const gx = (t: number) => L + t * (W - L - R), gy = (f: number) => B - f * (B - T)

type Props = {
  label: string; value: Curve; fallback: Curve; onChange: (v: Curve) => void
  lo: number; hi: number; deg: boolean; positions?: number[]; length?: number; widths?: number[] | null
}
export function SpacingGraph({ label, value, fallback, onChange, lo, hi, deg, positions, length, widths }: Props) {
  const H = widths ? 190 + STRIP : 190, wmax = widths ? Math.max(...widths, 1e-6) : 1
  const { t } = useTranslation(), u = useUnit()
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<Curve | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const pts = drag ?? value, span = Math.max(1e-6, hi - lo)
  const frac = (s: number) => Math.min(1, Math.max(0, (s - lo) / span))
  const shown = (s: number) => (deg ? `${+s.toFixed(1)}°` : `${inU(s, u)} ${u}`)
  const put = (next: Curve) => onChange(closed(next, deg))
  const at = (f: number) => +(lo + span * f).toFixed(3)

  const f = spline(pts, deg), line = Array.from({ length: 61 }, (_, k) => k / 60).map(x => `${gx(x).toFixed(1)},${gy(frac(f(x))).toFixed(1)}`).join(' ')
  const where = (e: { clientX: number; clientY: number }) => {   // the pointer in the graph's own units: [t, spacing]
    const r = svg.current!.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H
    return [Math.min(1, Math.max(0, (x - L) / (W - L - R))), lo + span * Math.min(1, Math.max(0, (B - y) / (B - T)))]
  }
  const moved = (now: Curve, i: number, tt: number, s: number) => now.map((p, k) => k !== i ? p : [
    i === 0 || i === now.length - 1 ? p[0] : +Math.min(now[i + 1][0] - 0.02, Math.max(now[i - 1][0] + 0.02, tt)).toFixed(4),
    +Math.min(hi, Math.max(lo, s)).toFixed(3),
  ])
  const removable = sel != null && sel > 0 && sel < pts.length - 1 && pts.length > 2

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-muted-foreground">{t('spacing.startFrom')}</span>
        {(Object.keys(SHAPES) as Shape[]).filter(k => !(deg && k === 'start')).map(k => (
          <Button key={k} variant="outline" size="sm" className="h-7 cursor-pointer px-2 text-xs" onClick={() => { setSel(null); put(SHAPES[k](at)) }}>{t(`spacing.shape.${k}`)}</Button>
        ))}
        {!deg && widths && positions && length && (
          <Button variant="outline" size="sm" className="h-7 cursor-pointer px-2 text-xs" onClick={() => {
            const c = follow(at, { param: '', positions, length }, widths); if (c) { setSel(null); put(c) }
          }}><Sparkles />{t('spacing.shape.model')}</Button>
        )}
      </div>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none rounded-md border bg-card select-none" role="group" aria-label={label}
        onDoubleClick={e => { const [tt] = where(e), i = pts.findIndex(p => p[0] > tt); if (i <= 0) return
          const next = pts.map(p => [...p]); next.splice(i, 0, [+tt.toFixed(4), +f(tt).toFixed(3)]); setSel(i); put(next) }}>
        {[0, 0.5, 1].map(y => <line key={y} x1={L} x2={W - R} y1={gy(y)} y2={gy(y)} className="stroke-border" strokeDasharray={y === 0.5 ? '3 3' : undefined} />)}
        {positions?.map((q, k) => <line key={k} x1={gx(q / (length || 1))} x2={gx(q / (length || 1))} y1={T} y2={B} className="stroke-muted-foreground/25" />)}
        <text x={L - 4} y={gy(1) + 4} textAnchor="end" className="fill-muted-foreground text-[9px]">{shown(hi)}</text>
        <text x={L - 4} y={gy(0) + 4} textAnchor="end" className="fill-muted-foreground text-[9px]">{shown(lo)}</text>
        <text x={L} y={B + 16} className="fill-muted-foreground text-[9px]">{deg ? '0°' : t('spacing.start')}</text>
        <text x={W - R} y={B + 16} textAnchor="end" className="fill-muted-foreground text-[9px]">{deg ? '180°' : length ? `${inU(length, u)} ${u}` : t('spacing.end')}</text>
        {positions && <text x={(L + W - R) / 2} y={B + 16} textAnchor="middle" className="fill-muted-foreground text-[9px]">{t('spacing.count', { count: positions.length })}</text>}
        {widths && positions && positions.map((q, k) => {   // the model strip: a bar a slice, as wide as the slice
          const h = (widths[k] / wmax) * (STRIP - 8), y = B + 24 + (STRIP - 8 - h) / 2
          return <rect key={k} x={gx(q / (length || 1)) - 1.5} y={y} width={3} height={Math.max(1, h)} rx={1} className="fill-muted-foreground/60" />
        })}
        <polyline points={line} fill="none" className="stroke-primary" strokeWidth={2} />
        {pts.map(([tt, s], i) => (
          <circle key={i} cx={gx(tt)} cy={gy(frac(s))} r={sel === i ? 7 : 5.5} tabIndex={0} role="slider"
            aria-label={t('spacing.point', { n: i + 1 })} aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={s} aria-valuetext={shown(s)}
            className={`cursor-grab stroke-background outline-none focus-visible:stroke-ring ${sel === i ? 'fill-primary' : 'fill-foreground'}`} strokeWidth={2}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setSel(i); setDrag(pts) }}
            onPointerMove={e => { if (!drag) return; const [a, b] = where(e); setDrag(moved(drag, i, a, b)) }}
            onPointerUp={() => { if (drag && drag !== value) put(drag); setDrag(null) }}
            onFocus={() => setSel(i)}
            onKeyDown={e => {
              const step = span / 50, dt = 0.02
              const by: Record<string, [number, number]> = { ArrowUp: [0, step], ArrowDown: [0, -step], ArrowLeft: [-dt, 0], ArrowRight: [dt, 0] }
              if (by[e.key]) { e.preventDefault(); put(moved(pts, i, tt + by[e.key][0], s + by[e.key][1])) }
              else if ((e.key === 'Delete' || e.key === 'Backspace') && i > 0 && i < pts.length - 1 && pts.length > 2) { setSel(null); put(pts.filter((_, k) => k !== i)) }
            }} />
        ))}
      </svg>
      <div className="flex flex-wrap gap-1">
        <Button variant="ghost" size="sm" className="h-7 cursor-pointer text-xs" disabled={pts.length < 2} onClick={() => { const [next, i] = addPoint(pts, deg); setSel(i); put(next) }}><Plus />{t('spacing.add')}</Button>
        <Button variant="ghost" size="sm" className="h-7 cursor-pointer text-xs" onClick={() => put(smooth(pts))}><Waves />{t('spacing.smooth')}</Button>
        <Button variant="ghost" size="sm" className="h-7 cursor-pointer text-xs" disabled={!removable} onClick={() => { put(pts.filter((_, k) => k !== sel)); setSel(null) }}><Trash2 />{t('spacing.remove')}</Button>
        <Button variant="ghost" size="sm" className="h-7 cursor-pointer text-xs" onClick={() => { setSel(null); onChange(fallback) }}><RotateCcw />{t('spacing.reset')}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t(deg ? 'spacing.helpDeg' : 'spacing.help')}</p>
    </div>
  )
}
