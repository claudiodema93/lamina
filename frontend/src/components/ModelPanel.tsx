import { Box, RotateCcw, Ruler, SquareDashed } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Param } from '@/api/client'
import type { Source, Values } from '@/components/SettingsSidebar'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { Plan } from '@/lib/plan'
import { number } from '@/lib/say'
import { useUnit } from '@/lib/unit-context'
import { inU } from '@/lib/units'

type Props = {
  source: Source | null; plan?: Plan; params: Param[]; values: Values
  set: (name: string, v: unknown) => void; onChoose: () => void
}
const ORIGINAL = ['up_axis', 'rotate', 'scale', 'size']   // what "original size and orientation" puts back

// The model on top of the Model group: which one, what it measures as it is cut (after turning and sizing), a quarter
// turn about each axis, the turn that squares it up when it is a few degrees off, and the way back to how it came.
export function ModelPanel({ source, plan, params, values, set, onChoose }: Props) {
  const { t } = useTranslation()
  const u = useUnit()
  const value = (name: string) => (name in values ? values[name] : params.find(p => p.name === name)?.default)
  const rotate = (value('rotate') as number[] | undefined) ?? [0, 0, 0]
  // +90° a click, -90° with Shift: kept in (-180, 180] as the original page keeps it
  const deg = (x: number) => { const n = ((x % 360) + 360) % 360; return n > 180 ? n - 360 : n }
  const turn = (i: number, by: number) => set('rotate', rotate.map((r, j) => (j === i ? deg(r + by) : r)))
  const name = !source ? t('noModel') : 'example' in source ? t(`examples.${source.example}`, { defaultValue: source.example }) : source.file.name
  const square = (plan as Plan & { square?: { rotate: number[]; off: number } } | undefined)?.square

  return (
    <div className="grid gap-3">
      <div className="flex items-center gap-3 rounded-md border bg-card p-2">
        {source && 'example' in source
          ? <img src={`./static/examples/${source.example}.webp`} alt="" className="size-12 shrink-0 rounded bg-muted object-cover" />
          : <div className="grid size-12 shrink-0 place-items-center rounded bg-muted"><Box className="size-5 text-muted-foreground" aria-hidden /></div>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={name}>{name}</p>
          <p className="text-xs text-muted-foreground">{source && 'example' in source ? t('bundled') : source ? t('yourModel') : ''}</p>
        </div>
        <Button variant="outline" size="sm" className="cursor-pointer" onClick={onChoose}>{t('changeModel')}</Button>
      </div>

      <section aria-labelledby="measures" className="grid gap-1.5">
        <h4 id="measures" className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          <Ruler className="size-3.5" aria-hidden />{t('measures')}
        </h4>
        {plan ? (
          <>
            <dl className="grid grid-cols-3 gap-1.5">
              {plan.bbox.map((v, i) => (
                <div key={i} className="rounded-md border bg-card px-2 py-1.5">
                  <dt className="text-[11px] text-muted-foreground uppercase">{'xyz'[i]}</dt>
                  <dd className="font-mono text-sm tabular-nums">{u === 'mm' ? number(v, '.1f') : inU(v, u).toFixed(2)} <span className="text-xs text-muted-foreground">{u}</span></dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted-foreground">
              {t('measuresHelp')} · {t('nTriangles', { count: (plan.counts as { faces?: number }).faces ?? 0 })}
            </p>
          </>
        ) : <Skeleton className="h-12 w-full" />}
      </section>

      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{t('turn')}</span>
        <div className="flex flex-wrap gap-1.5">
          {[0, 1, 2].map(i => (
            <Button key={i} variant="outline" size="sm" className="cursor-pointer font-mono" title={t('turnHelp')}
              onClick={e => turn(i, e.shiftKey ? -90 : 90)}>
              <RotateCcw aria-hidden />{'xyz'[i]} {rotate[i] ? `${rotate[i]}°` : ''}
            </Button>
          ))}
          <Button variant="ghost" size="sm" className="cursor-pointer" disabled={!ORIGINAL.some(n => n in values)}
            onClick={() => { for (const n of ORIGINAL) set(n, params.find(p => p.name === n)?.default) }}>{t('original')}</Button>
        </div>
        {square && (
          <Button variant="secondary" size="sm" className="w-fit cursor-pointer" onClick={() => set('rotate', square.rotate)}>
            <SquareDashed aria-hidden />{t('squareUp', { off: number(square.off, '') })}
          </Button>
        )}
      </div>
    </div>
  )
}
