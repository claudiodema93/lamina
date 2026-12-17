import { Search, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Mode, Preset } from '@/api/client'
import type { Source } from '@/components/SettingsSidebar'
import { TechniqueIcon } from '@/components/TechniqueIcon'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ui } from '@/i18n'
import { cn } from '@/lib/utils'

export const ACCEPT = '.stl,.obj,.3mf,.ply,.off,.glb,.gltf,.step,.stp,.brep,.json'   // .lamina.json: a project, opened whole

type Props = {
  open: boolean; onOpenChange: (open: boolean) => void
  onDismiss: () => void   // closed without a choice (Esc, the cross, a click outside)
  examples: string[]; presets: Record<string, Preset>; modes: Mode[]; source: Source | null
  onExample: (name: string) => void; onFile: (f: File) => void
}

// What to slice, the first thing the page asks: a file of your own (dropped here or picked), or one of the bundled
// examples, each with its picture and the technique it opens with, found by name or by technique.
export function ModelDialog({ open, onOpenChange, onDismiss, examples, presets, modes, source, onExample, onFile }: Props) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [technique, setTechnique] = useState('all')
  const [over, setOver] = useState(false)
  const name = (e: string) => t(`examples.${e}`, { defaultValue: e.replace(/_/g, ' ') })
  const q = query.trim().toLowerCase()
  const shown = useMemo(() => examples.filter(e => (technique === 'all' || presets[e]?.mode === technique)
    && (!q || `${e} ${name(e)}`.toLowerCase().includes(q))), [examples, presets, technique, q]) // eslint-disable-line react-hooks/exhaustive-deps
  const file = (f?: File) => { if (f) { onFile(f); onOpenChange(false) } }

  return (
    <Dialog open={open} onOpenChange={o => { onOpenChange(o); if (!o) onDismiss() }}>
      <DialogContent className="flex h-[88vh] max-h-[88vh] flex-col gap-4 sm:max-w-5xl"
        onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={e => { if (e.currentTarget === e.target) setOver(false) }}
        onDrop={e => { e.preventDefault(); setOver(false); file(e.dataTransfer.files[0]) }}>
        <DialogHeader>
          <DialogTitle>{t('chooseModel')}</DialogTitle>
          <DialogDescription>{t('chooseModelHelp')}</DialogDescription>
        </DialogHeader>

        <label className={cn('flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-4 transition-colors hover:border-primary hover:bg-primary/5 focus-within:ring-2 focus-within:ring-ring',
          over && 'border-primary bg-primary/10')}>
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/15 text-primary"><Upload className="size-5" aria-hidden /></span>
          <span className="grid">
            <span className="text-sm font-medium">{t('dropFile')}</span>
            <span className="text-xs text-muted-foreground">STL · OBJ · 3MF · PLY · OFF · GLB · STEP</span>
          </span>
          <input type="file" className="sr-only" accept={ACCEPT} onChange={e => { file(e.target.files?.[0]); e.target.value = '' }} />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('searchExample')} aria-label={t('searchExample')} className="h-9 pl-8" />
          </div>
          <ToggleGroup type="single" variant="outline" size="sm" value={technique} onValueChange={v => v && setTechnique(v)} aria-label={t('technique')}>
            <ToggleGroupItem value="all" className="cursor-pointer px-3">{t('allTechniques')}</ToggleGroupItem>
            {modes.map(m => (
              <Tooltip key={m.name}>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value={m.name} aria-label={ui(`${m.name}.title`, m.title)} className="cursor-pointer px-2">
                    <TechniqueIcon name={m.name} className="size-[unset] h-5 w-7" />
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent>{ui(`${m.name}.title`, m.title)}</TooltipContent>
              </Tooltip>
            ))}
          </ToggleGroup>
        </div>

        <ul className="-mx-1 grid min-h-0 flex-1 grid-cols-2 content-start gap-3 overflow-y-auto px-1 pb-1 sm:grid-cols-4 lg:grid-cols-5">
          {!shown.length && <li className="col-span-full text-sm text-muted-foreground">{t('noExample')}</li>}
          {shown.map(e => {
            const m = presets[e]?.mode, on = !!source && 'example' in source && source.example === e
            return (
              <li key={e}>
                <button type="button" onClick={() => { onExample(e); onOpenChange(false) }} aria-pressed={on}
                  className={cn('group grid w-full cursor-pointer overflow-hidden rounded-lg border bg-card text-left transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    on && 'border-primary ring-1 ring-primary')}>
                  <img src={`./static/examples/${e}.webp`} alt="" loading="lazy" decoding="async"
                    className="aspect-square w-full bg-muted object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transition-none" />
                  <span className="grid gap-0.5 p-2">
                    <span className="truncate text-sm font-medium first-letter:uppercase">{name(e)}</span>
                    {m && <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <TechniqueIcon name={m} className="h-3.5 w-5 shrink-0" />{ui(`${m}.title`, m)}
                    </span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
