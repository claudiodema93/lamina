import { Expand, FoldVertical, Lightbulb, ListOrdered, Palette, RotateCcw, SlidersHorizontal, SquareSplitVertical } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { Toggle } from '@/components/ui/toggle'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { LOOK, type Look } from '@/components/Viewer3D'
import type { Plan } from '@/lib/plan'

// Under the view: pull the parts apart, cut the view open along an axis, and walk the build order a part at a time.
// They change how the parts are seen, never what is cut, and are not saved.
// lit: the lamp's light on (saved with the project, lib/light.ts); onLighting opens or closes its panel
export function ViewBar({ plan, look, setLook, lit, onLit, onLighting }: { plan: Plan; look: Look; setLook: (l: Look) => void; lit: boolean; onLit: (on: boolean) => void; onLighting: () => void }) {
  const { t } = useTranslation()
  const order = plan.slices.filter(s => s.group !== 'B').flatMap(s => s.pieces.map(p => p.label))   // as the 3D view numbers them
  const n = order.length, k = look.steps ?? n
  const folds = plan.slices.some(s => s.pieces.some(p => p.facets.some(f => f.hinge)))   // folded panels: they can be shown flat
  const label = (text: string, icon: React.ReactNode, tip: string) => (
    <Tooltip>
      <TooltipTrigger asChild><span className="flex cursor-help items-center gap-1.5 text-xs font-medium whitespace-nowrap">{icon}{text}</span></TooltipTrigger>
      <TooltipContent className="max-w-xs">{tip}</TooltipContent>
    </Tooltip>
  )
  return (
    <div role="toolbar" aria-label={t('look.bar')} data-tour="viewbar"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card/95 px-3 py-2 text-card-foreground shadow-lg">
      <div className="flex items-center gap-2">
        {label(t('look.explode'), <Expand className="size-3.5" aria-hidden />, t('look.explodeHelp'))}
        <Slider className="w-20" min={1} max={3} step={0.05} value={[look.explode]} onValueChange={([v]) => setLook({ ...look, explode: v })} aria-label={t('look.explode')} />
      </div>
      <div className="flex items-center gap-2">
        {label(t('look.section'), <SquareSplitVertical className="size-3.5" aria-hidden />, t('look.sectionHelp'))}
        <ToggleGroup type="single" size="sm" variant="outline" value={String(look.section.axis)} aria-label={t('look.axis')}
          onValueChange={v => v && setLook({ ...look, section: { ...look.section, axis: +v as 0 | 1 | 2 } })}>
          {[0, 1, 2].map(i => <ToggleGroupItem key={i} value={String(i)} className="h-7 cursor-pointer px-2 font-mono text-xs">{'xyz'[i]}</ToggleGroupItem>)}
        </ToggleGroup>
        <Slider className="w-20" min={0} max={100} step={1} value={[look.section.pct]} aria-label={t('look.section')}
          onValueChange={([v]) => setLook({ ...look, section: { ...look.section, pct: v } })} />
        <span className="w-9 text-right font-mono text-xs tabular-nums text-muted-foreground">{look.section.pct ? `${look.section.pct}%` : t('look.off')}</span>
      </div>
      <div className="flex items-center gap-2">
        {label(t('look.steps'), <ListOrdered className="size-3.5" aria-hidden />, t('look.stepsHelp'))}
        <Slider className="w-24" min={0} max={n} step={1} value={[k]} aria-label={t('look.steps')}
          onValueChange={([v]) => setLook({ ...look, steps: v >= n ? null : v })} />
        <span className="min-w-16 font-mono text-xs tabular-nums text-muted-foreground" aria-live="polite">
          {k}/{n}{k > 0 && k < n ? ` · ${order[k - 1]}` : ''}
        </span>
      </div>
      {folds && (
        <div className="flex items-center gap-2">
          {label(t('look.fold'), <FoldVertical className="size-3.5" aria-hidden />, t('look.foldHelp'))}
          <Slider className="w-20" min={0} max={100} step={1} value={[Math.round(look.fold * 100)]} aria-label={t('look.fold')}
            onValueChange={([v]) => setLook({ ...look, fold: v / 100 })} />
          <span className="w-9 text-right font-mono text-xs tabular-nums text-muted-foreground">{Math.round(look.fold * 100)}%</span>
        </div>
      )}
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-7 cursor-pointer gap-1.5 px-2 text-xs"><Palette aria-hidden />{t('look.view')}</Button>
        </PopoverTrigger>
        <PopoverContent side="top" collisionPadding={12} className="grid w-72 gap-3">
          {([['one', 'look.one', 'look.oneHelp'], ['ortho', 'look.ortho', 'look.orthoHelp']] as const).map(([k, name, help]) => (
            <div key={k} className="grid gap-1">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor={`look_${k}`}>{t(name)}</Label>
                <Switch id={`look_${k}`} checked={look[k]} onCheckedChange={v => setLook({ ...look, [k]: v })} />
              </div>
              <p className="text-xs text-muted-foreground">{t(help)}</p>
            </div>
          ))}
          {folds && (
            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">{t('look.panels')}</span>
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{Math.round(look.panels * 100)}%</span>
              </div>
              <Slider min={10} max={100} step={5} value={[Math.round(look.panels * 100)]} aria-label={t('look.panels')}
                onValueChange={([v]) => setLook({ ...look, panels: v / 100 })} />
              <p className="text-xs text-muted-foreground">{t('look.panelsHelp')}</p>
            </div>
          )}
        </PopoverContent>
      </Popover>
      <div className="flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Toggle size="sm" variant="outline" className="h-7 cursor-pointer gap-1.5 px-2 text-xs" pressed={lit} onPressedChange={onLit} aria-label={t('light.show')}>
              <Lightbulb aria-hidden />{t('light.title')}
            </Toggle>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">{t('light.showHelp')}</TooltipContent>
        </Tooltip>
        {lit && <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7 cursor-pointer" aria-label={t('light.settings')} onClick={onLighting}><SlidersHorizontal aria-hidden /></Button>
          </TooltipTrigger>
          <TooltipContent>{t('light.settings')}</TooltipContent>
        </Tooltip>}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="size-7 cursor-pointer" aria-label={t('look.reset')} disabled={JSON.stringify(look) === JSON.stringify({ ...LOOK, ortho: look.ortho, one: look.one })} onClick={() => setLook({ ...LOOK, ortho: look.ortho, one: look.one })}>
            <RotateCcw aria-hidden />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('look.reset')}</TooltipContent>
      </Tooltip>
    </div>
  )
}
