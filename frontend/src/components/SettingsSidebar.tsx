import { Check, ChevronDown, ChevronsUpDown, Search, Upload } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Mode, Param } from '@/api/client'
import { ParamField } from '@/components/ParamField'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TechniqueIcon } from '@/components/TechniqueIcon'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInput,
} from '@/components/ui/sidebar'
import { Switch } from '@/components/ui/switch'
import { ui } from '@/i18n'
import { cn } from '@/lib/utils'

export const GROUPS = ['technique', 'model', 'slices', 'sheet', 'fit', 'checks'] as const
export type Values = Record<string, unknown>
// What is sliced: an example by name, or a model of your own (its file until the server has it as a job).
export type Source = { example: string } | { file: File; job?: string }

// a setting shows when the one it depends on has one of the values it names: show_if = [name, value | values]
const shown = (p: Param, values: Values, all: Param[]) => {
  if (!p.show_if) return true
  const [name, want] = p.show_if as [string, unknown]
  const v = name in values ? values[name] : all.find(q => q.name === name)?.default
  return ([] as unknown[]).concat(want).map(String).includes(String(v))
}
export const changed = (p: Param, values: Values) => p.name in values && JSON.stringify(values[p.name]) !== JSON.stringify(p.default)

type Props = {
  modes: Mode[]; mode?: Mode; onMode: (name: string) => void
  examples: string[]; source: Source; onExample: (name: string) => void; onFile: (f: File) => void
  values: Values; set: (name: string, v: unknown) => void
}

export function SettingsSidebar({ modes, mode, onMode, examples, source, onExample, onFile, values, set }: Props) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const [find, setFind] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({ technique: true })
  const [picking, setPicking] = useState(false)
  const params = mode ? [...mode.params, ...mode.common] : []
  const scope = (p: Param) => (mode!.params.includes(p) ? mode!.name : 'common')
  const words = find.trim().toLowerCase().split(/\s+/).filter(Boolean)
  // find a setting: every word in its name, label or help, in any group, the fine ones too
  const found = (p: Param) => {
    const k = `${scope(p)}.${p.name}`, text = `${p.name} ${ui(`${k}.label`)} ${ui(`${k}.help`)}`.toLowerCase()
    return words.every(w => text.includes(w))
  }
  const inGroup = (g: string) => (g === 'technique'
    ? [...(mode?.params ?? []), ...(mode?.common ?? []).filter(p => p.group === 'technique')]
    : (mode?.common ?? []).filter(p => p.group === g))
  const visible = (g: string) => inGroup(g).filter(p => shown(p, values, params) && (words.length ? found(p) : all || !p.advanced || changed(p, values)))

  const fields = (list: Param[]) => {
    let section = ''
    return list.map(p => {
      const s = ui(`${scope(p)}.${p.name}.section`)
      const head = s && s !== section ? (section = s) : ''
      const [title, line] = head.split(' — ')
      return (
        <div key={p.name} className="grid gap-3">
          {head && <div className="pt-1"><h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h4>{line && <p className="text-xs text-muted-foreground">{line}</p>}</div>}
          <ParamField scope={scope(p)} param={p} value={values[p.name]} onChange={v => set(p.name, v)} />
        </div>
      )
    })
  }
  const exampleName = (e: string) => t(`examples.${e}`, { defaultValue: e.replace(/_/g, ' ') })
  const groups = GROUPS.map(g => [g, visible(g)] as const).filter(([, list]) => list.length)

  return (
    <Sidebar collapsible="offcanvas" className="w-[var(--sidebar-width)]">
      <SidebarHeader className="gap-3 border-b p-3">
        <div className="flex items-center gap-2 px-1">
          <img src="./static/logo.svg" alt="" className="size-6" />
          <span className="text-base font-semibold">Lamina</span>
        </div>
        <div className="grid gap-1.5">
          <Label id="mode-label">{t('technique')}</Label>
          <ToggleGroup aria-labelledby="mode-label" type="single" variant="outline" spacing={1} value={mode?.name ?? ''}
            onValueChange={v => v && onMode(v)} className="grid w-full grid-cols-3 gap-1.5">
            {modes.map(m => (
              <ToggleGroupItem key={m.name} value={m.name}
                className="group/item h-auto w-full cursor-pointer flex-col gap-1.5 px-1 py-2.5 text-xs leading-tight whitespace-normal data-[state=on]:border-primary data-[state=on]:bg-primary/15 data-[state=on]:text-foreground">
                <TechniqueIcon name={m.name} className="size-[unset] h-10 w-16 shrink-0 text-foreground group-data-[state=on]/item:text-primary" />
                <span className="text-center">{ui(`${m.name}.title`, m.title)}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {mode && <p className="line-clamp-3 text-xs text-muted-foreground" title={ui(`${mode.name}.description`)}>{ui(`${mode.name}.description`)}</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="example">{t('example')}</Label>
          <div className="flex gap-2">
            <Popover open={picking} onOpenChange={setPicking}>
              <PopoverTrigger asChild>
                <Button id="example" variant="outline" role="combobox" aria-expanded={picking} className="min-w-0 flex-1 justify-between font-normal">
                  <span className="truncate">{'example' in source ? exampleName(source.example) : source.file.name}</span>
                  <ChevronsUpDown className="opacity-50" aria-hidden />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command>
                  <CommandInput placeholder={t('searchExample')} />
                  <CommandList>
                    <CommandEmpty>{t('noExample')}</CommandEmpty>
                    {examples.map(e => (
                      <CommandItem key={e} value={`${e} ${exampleName(e)}`} onSelect={() => { onExample(e); setPicking(false) }}>
                        <Check className={cn('mr-1', 'example' in source && source.example === e ? 'opacity-100' : 'opacity-0')} aria-hidden />
                        {exampleName(e)}
                      </CommandItem>
                    ))}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <Button variant="outline" size="icon" aria-label={t('upload')} title={t('upload')} onClick={() => document.getElementById('file')?.click()}><Upload /></Button>
            <input id="file" type="file" hidden accept=".stl,.obj,.ply,.off,.glb,.gltf,.3mf,.step,.stp"
              onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-0">
        <div className="sticky top-0 z-10 bg-sidebar p-3 pb-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <SidebarInput value={find} onChange={e => setFind(e.target.value)} placeholder={t('findSetting')} aria-label={t('findSetting')} className="pl-8" />
          </div>
        </div>
        {!groups.length && <p className="p-4 text-sm text-muted-foreground">{t('noSetting')}</p>}
        {groups.map(([g, list]) => {
          const n = inGroup(g).filter(p => changed(p, values)).length, isOpen = words.length > 0 || !!open[g]
          return (
            <Collapsible key={g} open={isOpen} onOpenChange={o => setOpen(s => ({ ...s, [g]: o }))}>
              <SidebarGroup>
                <SidebarGroupLabel asChild className="h-9 text-sm text-sidebar-foreground hover:bg-sidebar-accent">
                  <CollapsibleTrigger className="flex w-full items-center gap-2">
                    {t(`group.${g}`)}
                    {n > 0 && <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">{t('nChanged', { count: n })}</Badge>}
                    <ChevronDown className={cn('ml-auto size-4 transition-transform', isOpen && 'rotate-180')} aria-hidden />
                  </CollapsibleTrigger>
                </SidebarGroupLabel>
                <CollapsibleContent>
                  <SidebarGroupContent className="grid gap-4 px-2 pt-2 pb-3">{fields(list)}</SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          )
        })}
      </SidebarContent>
      <SidebarFooter className="border-t p-3">
        <div className="flex items-center gap-2">
          <Switch id="all" checked={all} onCheckedChange={setAll} />
          <Label htmlFor="all">{t('advanced')}</Label>
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}
