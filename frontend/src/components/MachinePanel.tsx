import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Cog, Hexagon, Minus, Plus, Scissors, Share2 } from 'lucide-react'
import { askFeedback } from '@/lib/feedback'
import type { Param } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { MACHINES, MATERIALS } from '@/lib/catalog'
import {
  applyMachine, baseOf, changed, density, family, keep, kindOf, type Kind, type Last, machineOf, machinesOfKind, materials, matOf,
  mine, pickMaterial, type S, sameSheet, setKind, settle, sheets, thicknesses, pickMachine,
} from '@/lib/machine'
import { inU } from '@/lib/units'
import { useUnit } from '@/lib/unit-context'
import type { Values } from './SettingsSidebar'

// What you make with, at the top of Sheet & fit: the kind of machine, the machine itself, the material, its stock
// thickness and sheet, and the manufacturing presets kept in this browser (lib/machine.ts has the rules).
const KINDS: [Kind, ReactNode][] = [['laser', <Scissors />], ['router', <Cog />], ['printer', <Hexagon />], ['mix', <span className="flex"><Scissors /><Hexagon /></span>]]
const last: Last = {}   // what each kind had on this visit, to come back to

type Props = { params: Param[]; values: Values; set: (name: string, v: unknown) => void; standoff: boolean }
export function MachinePanel({ params, values, set, standoff }: Props) {
  const { t } = useTranslation(), u = useUnit()
  const [, redraw] = useState(0)   // after a change to what this browser keeps
  const m = mine()
  const s: S = useMemo(() => { const x: S = { ...Object.fromEntries(params.map(p => [p.name, p.default])), ...values }; settle(x, m); return x }, [params, values]) // eslint-disable-line react-hooks/exhaustive-deps
  const gap = params.find(p => p.name === 'gap')?.default as number ?? 3
  const connect = params.find(p => p.name === 'connect')?.default
  const apply = (f: (x: S) => void) => { const x = structuredClone(s), was = structuredClone(s); f(x); for (const [k, v] of Object.entries(changed(x, was))) set(k, v) }
  const kind = kindOf(s, m, standoff), len = (mm: number) => `${inU(mm, u)} ${u}`
  const sh = sheets(s, m), sheetNow = sh.findIndex(([, z]) => sameSheet(z, s.sheet))
  const presets: Record<string, S> = JSON.parse(localStorage.getItem('slicer_presets') ?? '{}')
  const pkeys = ['material', 'density', 'machine', ...params.filter(p => p.group === 'sheet' || p.group === 'fit').map(p => p.name)]
  const thick = thicknesses(s.material, m), mineThick = m.thick[s.material] ?? []

  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{t('make.with')}</span>
        <ToggleGroup type="single" variant="outline" className="grid w-full grid-cols-2" value={kind}
          onValueChange={k => k && apply(x => setKind(k as Kind, x, m, last, gap, standoff, connect))}>
          {KINDS.map(([k, icon]) => (
            <ToggleGroupItem key={k} value={k} disabled={k === 'mix' && !standoff} className="h-auto cursor-pointer gap-1.5 py-2 text-xs" aria-label={t(`make.kind.${k}`)}>
              {icon}<span className="leading-tight">{t(`make.kind.${k}`)}</span>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <Row label={t('make.machine')} help={t('make.machineHelp')} share={{ label: t('make.shareMachine'), on: () => askFeedback('machine') }}
        add={<NameIt title={t('make.saveMachine')} onName={n => {
          if (MACHINES[n]) return t('make.builtIn')
          const b = machineOf(s.machine, m)!
          m.machines[n] = { name: n, base: m.machines[s.machine]?.base ?? s.machine, kerf: s.kerf, slot: s.slot_offset, relief: s.relief, tool: s.tool_d, cuts: b.cuts,
            beds: [[`${n} · ${len(s.sheet[0])} × ${len(s.sheet[1])}`, [...s.sheet] as [number, number]]] }
          keep('slicer_machines', m.machines); set('machine', n)
        }} />}
        remove={m.machines[s.machine] ? () => { delete m.machines[s.machine]; keep('slicer_machines', m.machines); apply(x => applyMachine(matOf(x.material, m).machine, x, m, gap)) } : undefined}>
        <Select value={s.machine} onValueChange={k => apply(x => pickMachine(k, x, m, gap))}>
          <SelectTrigger size="sm" className="w-full min-w-0"><SelectValue /></SelectTrigger>
          <SelectContent>{machinesOfKind(s.machine, m).map(k => <SelectItem key={k} value={k}>{t(`make.machines.${k}`, { defaultValue: machineOf(k, m)!.name })}</SelectItem>)}</SelectContent>
        </Select>
      </Row>

      <Row label={t('make.material')} help={t('make.materialHelp')} share={{ label: t('make.shareMaterial'), on: () => askFeedback('material') }}
        add={<NameIt title={t('make.saveMaterial')} onName={n => {
          if (MATERIALS[n]) return t('make.builtIn')
          const b = matOf(s.material, m), d = density(s, m)
          m.materials[n] = { base: baseOf(s.material, m), t: [...(m.materials[n]?.t ?? []), [s.thickness]], family: b.family, look: b.look, machine: b.machine, density: d }
          keep('slicer_materials', m.materials); apply(x => { x.material = n; x.density = { ...x.density, [n]: d } })
        }} />}
        remove={m.materials[s.material] ? () => { const b = m.materials[s.material].base!; delete m.materials[s.material]; keep('slicer_materials', m.materials); set('material', b) } : undefined}>
        <Select value={s.material} onValueChange={n => apply(x => pickMaterial(n, x, m, gap))}>
          <SelectTrigger size="sm" className="w-full min-w-0"><SelectValue /></SelectTrigger>
          <SelectContent>{materials(s, m).map(n => <SelectItem key={n} value={n}>{t(`make.materials.${n}`, { defaultValue: n })}</SelectItem>)}</SelectContent>
        </Select>
      </Row>

      <div className="grid grid-cols-2 gap-2">
        <Row label={t('make.thickness')} help={t('make.thicknessHelp')}
          add={<Button variant="ghost" size="icon" className="size-7 cursor-pointer" aria-label={t('make.keepThickness')} title={t('make.keepThickness')}
            onClick={() => { m.thick[s.material] = [...new Set([...mineThick, s.thickness])]; keep('slicer_thick', m.thick); redraw(n => n + 1) }}><Plus /></Button>}
          remove={mineThick.includes(s.thickness) ? () => { m.thick[s.material] = mineThick.filter(x => x !== s.thickness); keep('slicer_thick', m.thick); redraw(n => n + 1) } : undefined}>
          <Select value={thick.some(e => Math.abs(e[0] - s.thickness) < 1e-6) ? String(thick.find(e => Math.abs(e[0] - s.thickness) < 1e-6)![0]) : ''} onValueChange={v => set('thickness', +v)}>
            <SelectTrigger size="sm" className="w-full min-w-0"><SelectValue placeholder={len(s.thickness)} /></SelectTrigger>
            <SelectContent>{thick.map(([mm, name]) => <SelectItem key={mm} value={String(mm)}>{name ? `${name} · ${len(mm)}` : len(mm)}</SelectItem>)}</SelectContent>
          </Select>
        </Row>
        <div className="grid gap-1.5">
          <Label htmlFor="density" className="text-sm">{t('make.density')}</Label>
          <Input id="density" type="number" step="any" min={0} className="h-8" defaultValue={density(s, m)} key={`${s.material}`}
            onChange={e => { const d = +e.target.value; if (!(d > 0)) return
              set('density', { ...s.density, [s.material]: d })
              if (m.materials[s.material]) { m.materials[s.material].density = d; keep('slicer_materials', m.materials) } }} />
        </div>
      </div>

      <Row label={t('make.sheet')} help={t('make.sheetHelp', { family: family(s, m) })}
        add={<NameIt title={t('make.saveSheet')} onName={n => { m.sheets.push([n, [...s.sheet] as [number, number], family(s, m)]); keep('slicer_sheets', m.sheets); redraw(x => x + 1) }} />}
        remove={sheetNow >= 0 && m.sheets.some(x => x === sh[sheetNow]) ? () => { m.sheets.splice(m.sheets.indexOf(sh[sheetNow]), 1); keep('slicer_sheets', m.sheets); redraw(x => x + 1) } : undefined}>
        <Select value={sheetNow >= 0 ? String(sheetNow) : ''} onValueChange={i => set('sheet', [...sh[+i][1]])}>
          <SelectTrigger size="sm" className="w-full min-w-0"><SelectValue placeholder={`${len(s.sheet[0])} × ${len(s.sheet[1])}`} /></SelectTrigger>
          <SelectContent>{sh.map(([n], i) => <SelectItem key={i} value={String(i)}>{n}</SelectItem>)}</SelectContent>
        </Select>
      </Row>

      <Row label={t('make.preset')} help={t('make.presetHelp')}
        add={<NameIt title={t('make.savePreset')} onName={n => { presets[n] = Object.fromEntries(pkeys.map(k => [k, s[k]])); keep('slicer_presets', presets); redraw(x => x + 1) }} />}>
        <Select value="" onValueChange={n => { if (presets[n]) for (const [k, v] of Object.entries(changed({ ...s, ...structuredClone(presets[n]) }, s))) set(k, v) }}>
          <SelectTrigger size="sm" className="w-full min-w-0"><SelectValue placeholder={Object.keys(presets).length ? t('make.pickPreset') : t('make.noPresets')} /></SelectTrigger>
          <SelectContent>{Object.keys(presets).sort().map(n => <SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent>
        </Select>
      </Row>
      {Object.keys(presets).length > 0 && (
        <div className="flex flex-wrap gap-1">
          {Object.keys(presets).sort().map(n => (
            <span key={n} className="flex items-center gap-0.5 rounded-md border py-0.5 pr-0.5 pl-2 text-xs">{n}
              <Button variant="ghost" size="icon" className="size-5 cursor-pointer" aria-label={t('removeItem', { item: n })} onClick={() => { delete presets[n]; keep('slicer_presets', presets); redraw(x => x + 1) }}><Minus className="size-3" /></Button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

// a choice with its name, what it does in a tooltip, and + / − beside it
// share: send this one in to ship with Lamina (lib/feedback.ts)
function Row({ label, help, children, add, remove, share }: { label: string; help: string; children: ReactNode; add?: ReactNode; remove?: () => void; share?: { label: string; on: () => void } }) {
  const { t } = useTranslation()
  return (
    <div className="grid min-w-0 gap-1.5">
      <Tooltip>
        <TooltipTrigger asChild><span className="w-fit cursor-help text-sm font-medium">{label}</span></TooltipTrigger>
        <TooltipContent className="max-w-xs">{help}</TooltipContent>
      </Tooltip>
      <div className="flex min-w-0 items-center gap-1">
        <div className="min-w-0 flex-1">{children}</div>
        {add}
        {remove && <Button variant="ghost" size="icon" className="size-7 cursor-pointer" aria-label={t('make.removeMine')} title={t('make.removeMine')} onClick={remove}><Minus /></Button>}
        {share && <Button variant="ghost" size="icon" className="size-7 cursor-pointer" aria-label={share.label} title={share.label} onClick={share.on}><Share2 /></Button>}
      </div>
    </div>
  )
}

// + : a name asked for in place (not the browser's prompt); `onName` answers a problem, or nothing when it kept it
function NameIt({ title, onName }: { title: string; onName: (name: string) => string | void }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false), [problem, setProblem] = useState('')
  const box = useRef<HTMLInputElement>(null)
  const save = () => { const n = box.current?.value.trim(); if (!n) return; const p = onName(n); if (p) setProblem(p); else { setOpen(false); setProblem('') } }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="ghost" size="icon" className="size-7 cursor-pointer" aria-label={title} title={title}><Plus /></Button></PopoverTrigger>
      <PopoverContent align="end" className="grid w-64 gap-2">
        <Label htmlFor="name_it" className="text-sm">{title}</Label>
        <Input id="name_it" ref={box} autoFocus placeholder={t('make.name')} onKeyDown={e => { if (e.key === 'Enter') save() }} />
        {problem && <p className="text-xs text-destructive">{problem}</p>}
        <Button size="sm" className="cursor-pointer" onClick={save}>{t('make.keep')}</Button>
      </PopoverContent>
    </Popover>
  )
}
