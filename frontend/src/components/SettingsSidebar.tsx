import { ChevronDown, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Mode, Param } from '@/api/client'
import { ModelPanel } from '@/components/ModelPanel'
import { ParamField } from '@/components/ParamField'
import { SizingField } from '@/components/SizingField'
import { SpacingGraph } from '@/components/SpacingGraph'
import { MachinePanel } from '@/components/MachinePanel'
import { kindOf, matOf, mine } from '@/lib/machine'
import { widths } from '@/lib/spacing'
import { dropLine } from '@/lib/points'
import { TechniquePicker } from '@/components/TechniquePicker'
import { Separator } from '@/components/ui/separator'
import type { Plan } from '@/lib/plan'
import { sizeAxes } from '@/lib/size'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Label } from '@/components/ui/label'
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInput,
} from '@/components/ui/sidebar'
import { Switch } from '@/components/ui/switch'
import { ui } from '@/i18n'
import { cn } from '@/lib/utils'

export const GROUPS = ['model', 'technique', 'slices', 'sheet', 'fit', 'checks'] as const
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
  source: Source | null; plan?: Plan; onChoose: () => void
  project: ReactNode   // the project menu, above the groups
  values: Values; set: (name: string, v: unknown) => void
}

// what each kind has no use for (the original page's NOT_FOR, from the working-files inventory of 2026-11-23)
const NOT_FOR: Record<string, string[]> = { printer: ['scale_check', 'grain', 'one_sheet', 'compensate', 'kerf', 'relief', 'tool_d', 'perforate'], laser: ['relief', 'tool_d'], mix: ['relief', 'tool_d'] }

export function SettingsSidebar({ modes, mode, onMode, source, plan, onChoose, values, set, project }: Props) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const [find, setFind] = useState('')
  const [open, setOpen] = useState<Record<string, boolean>>({ model: true, technique: true })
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
  // what each kind of machine has no use for is held back, as a fine setting is, unless it was changed; `printed` is
  // What you make with's own (MachinePanel)
  const standoff = !!mode?.params.some(p => p.name === 'connect' && p.choices?.includes('standoff'))
  const off = NOT_FOR[kindOf({ ...Object.fromEntries(params.map(p => [p.name, p.default])), ...values, machine: values.machine ?? matOf(String(values.material || 'cardboard'), mine()).machine }, mine(), standoff)] ?? []
  const visible = (g: string) => inGroup(g).filter(p => p.name !== 'printed' && shown(p, values, params)
    && (words.length ? found(p) : (all || !p.advanced || changed(p, values)) && (!off.includes(p.name) || changed(p, values))))

  const value = (n: string) => (n in values ? values[n] : params.find(p => p.name === n)?.default)
  const axes = sizeAxes(String(value('up_axis') ?? 'z'), (value('rotate') as number[] | undefined) ?? [0, 0, 0])
  const spacing = (p: Param) => {   // a spacing curve: its graph, under its name
    const sp = plan?.spacing?.find(x => x.param === p.name), label = ui(`${scope(p)}.${p.name}.label`) || p.name
    return (
      <div className="grid gap-1.5" data-param={p.name}>
        <span className="text-sm font-medium">{label}</span>
        <SpacingGraph label={label} value={(value(p.name) as number[][]) ?? []} fallback={p.default as number[][]} onChange={v => set(p.name, v)}
          lo={+(value('spacing_min') as number) || 0} hi={+(value('spacing_max') as number) || 1}
          deg={params.find(q => q.name === 'spacing_min')?.unit === 'deg'} positions={sp?.positions} length={sp?.length}
          widths={plan?.spacing && widths(plan.spacing, plan.slices, p.name)} />
      </div>
    )
  }
  const fields = (list: Param[]) => {
    let section = ''
    const scale = list.find(p => p.name === 'scale'), size = list.find(p => p.name === 'size')
    return list.filter(p => !(scale && size && p === size)).map(p => {
      const s = ui(`${scope(p)}.${p.name}.section`)
      const head = s && s !== section ? (section = s) : ''
      const [title, line] = head.split(' — ')
      return (
        <div key={p.name} className="grid gap-3">
          {head && <div className="pt-1"><h4 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h4>{line && <p className="text-xs text-muted-foreground">{line}</p>}</div>}
          {p === scale && size
            ? <SizingField scale={scale} size={size} values={values} set={set} hint={plan?.bbox} axes={axes} />
            : p.type === 'curve' ? spacing(p)
            : <ParamField scope={scope(p)} param={p} value={values[p.name]} onChange={v => set(p.name, v)}
                {...(p.name === 'size' ? { hint: plan?.bbox, axes } : {})}
                {...(plan && (p.name === 'axes' || p.name === 'branches')   // its parts' own edits go with it (lib/points.ts)
                  ? { onDrop: (i: number) => { for (const [k, v] of Object.entries(dropLine(plan, value, p.name, i))) set(k, v) } } : {})} />}
        </div>
      )
    })
  }
  // the model and the technique open their groups, above the settings; a search shows the settings it finds only
  const head: Record<string, React.ReactNode> = words.length ? {} : {
    model: <ModelPanel source={source} plan={plan} params={params} values={values} set={set} onChoose={onChoose} />,
    technique: <TechniquePicker modes={modes} mode={mode} onMode={onMode} />,
    sheet: mode && <MachinePanel params={params} values={values} set={set} standoff={standoff} />,
  }
  const groups = GROUPS.map(g => [g, visible(g)] as const).filter(([g, list]) => list.length || head[g])

  return (
    <Sidebar collapsible="offcanvas" className="w-[var(--sidebar-width)]">
      <SidebarHeader className="border-b p-3">
        <div className="flex items-center gap-2 px-1">
          <img src="./static/logo.svg" alt="" className="size-6" />
          <span className="text-base font-semibold">Lamina</span>
        </div>
      </SidebarHeader>
      <SidebarContent className="gap-0">
        <div className="sticky top-0 z-10 bg-sidebar p-3 pb-1">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <SidebarInput value={find} onChange={e => setFind(e.target.value)} placeholder={t('findSetting')} aria-label={t('findSetting')} className="pl-8" />
          </div>
        </div>
        <div className="px-3 pt-2 pb-1">{project}</div>
        {!groups.length && <p className="p-4 text-sm text-muted-foreground">{t('noSetting')}</p>}
        {groups.map(([g, list]) => {
          const n = inGroup(g).filter(p => changed(p, values)).length, isOpen = words.length > 0 || !!open[g]
          return (
            <Collapsible key={g} open={isOpen} onOpenChange={o => setOpen(s => ({ ...s, [g]: o }))} data-tour={`group-${g}`}>
              <SidebarGroup>
                <SidebarGroupLabel asChild className="h-9 text-sm text-sidebar-foreground hover:bg-sidebar-accent">
                  <CollapsibleTrigger className="flex w-full items-center gap-2">
                    {t(`group.${g}`)}
                    {n > 0 && <Badge variant="secondary" className="h-5 px-1.5 text-[11px]">{t('nChanged', { count: n })}</Badge>}
                    <ChevronDown className={cn('ml-auto size-4 transition-transform', isOpen && 'rotate-180')} aria-hidden />
                  </CollapsibleTrigger>
                </SidebarGroupLabel>
                <CollapsibleContent>
                  <SidebarGroupContent className="grid gap-4 px-2 pt-2 pb-3">{head[g]}{head[g] && list.length > 0 && <Separator />}{fields(list)}</SidebarGroupContent>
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
