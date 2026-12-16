import { Info, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Param } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldContent, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ui } from '@/i18n'
import { useUnit } from '@/lib/unit-context'
import { bounds, inU, inUnit, toMM } from '@/lib/units'

// A setting: its label, unit and help from the catalogue under `scope` (the technique's name, or "common").
// The kinds drawn here are the ones a form holds; those set in the 3D view (IN_VIEW) say how many there are; the rest
// (curves, points, lines, labels) are not in this page yet.
const FORM = new Set(['number', 'int', 'bool', 'choice', 'text', 'color', 'vec2', 'vec3'])
const IN_VIEW: Record<string, string> = { edges: 'edges', faces: 'faces', facesets: 'facesets', map: 'map' }
const LISTS: Record<string, true> = { labels: true, chips: true, points: true, lines3: true }   // lists, also set in the 3D view
const UNIT: Record<string, string> = { mm: ' (mm)', deg: ' (°)' }

type Props = { scope: string; param: Param; value: unknown; onChange: (v: unknown) => void; hint?: number[]; plain?: boolean; axes?: number[]; onDrop?: (i: number) => void }   // onDrop: a row taken away, when more than the list changes   // axes: the stored index each box shows (lib/size.ts)   // plain: the box without its slider

export function ParamField({ scope, param: p, value, onChange, hint, plain, axes, onDrop }: Props) {
  const { t } = useTranslation()
  const key = `${scope}.${p.name}`, id = `p_${p.name}`
  const v = value === undefined ? p.default : value
  const u = useUnit(), len = p.unit === 'mm'                  // a length: held in mm, shown and typed in the unit
  const shown = (mm: number) => (len ? inU(mm, u) : mm), typed = (x: number) => (len ? toMM(x, u) : x)
  const b = len ? bounds(p, u) : { min: p.min ?? null, max: p.max ?? null, step: p.step ?? null }
  const label = ui(`${key}.label`, p.name.replace(/_/g, ' ')) + (len ? ` (${u})` : UNIT[p.unit] ?? '')
  const help = inUnit(ui(`${key}.help`), u)
  const described = help ? `${id}_help` : undefined
  const num = (x: string) => (x === '' ? p.default : p.type === 'int' ? Math.round(+x) : typed(+x))
  let input
  if (p.type in IN_VIEW) {                          // set in the 3D view: here, how many there are, and a way to clear them
    const n = Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0
    input = (
      <div className="flex items-start gap-2">
        <p className="flex-1 text-xs text-muted-foreground">{t(`inView.${IN_VIEW[p.type]}`, { count: n })}</p>
        {n > 0 && <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onChange(p.default)}>{t('clear')}</Button>}
      </div>
    )
  } else if (p.type === 'file') {   // kept as the file's text, as the original page did
    input = (
      <div className="grid gap-1">
        <Input id={id} type="file" accept=".svg,.dxf" className="h-8 cursor-pointer text-xs"
          onChange={e => { const f = e.target.files?.[0]; if (f) f.text().then(onChange) }} />
        <span className="text-xs text-muted-foreground">{t(v ? 'fileLoaded' : 'noFileYet')}</span>
      </div>
    )
  } else if (p.type in LISTS) {
    input = <ListField kind={p.type} value={(Array.isArray(v) ? v : []) as unknown[]} onChange={onChange} onDrop={onDrop} shown={shown} typed={typed} label={label} />
  } else if (!FORM.has(p.type)) input = <p className="text-xs text-muted-foreground">{t('notYet')}</p>
  else if (p.type === 'bool') input = <Switch id={id} aria-describedby={described} checked={!!v} onCheckedChange={onChange} />
  else if (p.type === 'choice')
    input = (
      <Select value={String(v)} onValueChange={onChange}>
        <SelectTrigger id={id} aria-describedby={described} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {p.choices.map(c => <SelectItem key={String(c)} value={String(c)}>{ui(`${key}.choice.${c}`, String(c))}</SelectItem>)}
        </SelectContent>
      </Select>
    )
  else if (p.type === 'text') input = <Input id={id} aria-describedby={described} value={String(v ?? '')} onChange={e => onChange(e.target.value)} />
  else if (p.type === 'color') input = <Input id={id} aria-describedby={described} type="color" className="h-8 w-16 p-1" value={String(v)} onChange={e => onChange(e.target.value)} />
  else if (p.type === 'vec2' || p.type === 'vec3') {
    const xs = Array.isArray(v) ? (v as number[]) : [], at = (i: number) => axes?.[i] ?? i
    input = (
      <div className="flex gap-1.5" role="group" aria-labelledby={`${id}_label`}>
        {[...Array(p.type === 'vec2' ? 2 : 3).keys()].map(i => (
          <InputGroup key={i}>
            <InputGroupAddon><span className="font-mono text-xs font-semibold uppercase">{'xyz'[i]}</span></InputGroupAddon>
            <InputGroupInput id={i ? undefined : id} aria-describedby={described} type="number" step={b.step ?? 'any'} aria-label={`${label} ${'xyz'[i]}`}
              value={hint && !xs[at(i)] ? '' : shown(xs[at(i)] ?? 0)} placeholder={hint ? String(+shown(hint[i]).toPrecision(3)) : undefined}
              onChange={e => onChange(Object.assign([0, 0, 0].slice(0, p.type === 'vec2' ? 2 : 3).map((z, k) => xs[k] ?? z), { [at(i)]: typed(+e.target.value || 0) }))} />
          </InputGroup>
        ))}
      </div>
    )
  } else {
    const box = <Input id={id} aria-describedby={described} type="number" className="w-24" min={b.min ?? undefined} max={b.max ?? undefined}
      step={b.step ?? (p.type === 'int' ? 1 : 'any')} value={v == null ? '' : shown(Number(v))} onChange={e => onChange(num(e.target.value))} />
    input = b.min != null && b.max != null && !plain ? (
      <div className="flex items-center gap-3">
        <Slider min={b.min} max={b.max} step={b.step ?? (p.type === 'int' ? 1 : (b.max - b.min) / 100)}
          value={[shown(Number(v ?? p.min))]} onValueChange={([x]) => onChange(typed(x))} aria-label={label} />
        {box}
      </div>
    ) : box
  }
  // the catalogue's labels are lower case; the help is a tooltip on the sign beside the label, read by hovering or
  // focusing it (and by a screen reader, as the field's description)
  const text = (
    <div className="flex items-center gap-1">
      <FieldLabel id={`${id}_label`} htmlFor={id}><span className="inline-block first-letter:uppercase">{label}</span></FieldLabel>
      {help && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" className="cursor-help rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={t('aboutSetting', { name: label })}>
              <Info className="size-3.5" aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" className="max-w-xs text-xs leading-relaxed">{help}</TooltipContent>
        </Tooltip>
      )}
      <span id={`${id}_help`} className="sr-only">{help}</span>
    </div>
  )
  return p.type === 'bool' ? (
    <Field orientation="horizontal" data-param={p.name} className="items-center">
      {input}
      <FieldContent>{text}</FieldContent>
    </Field>
  ) : (
    <Field data-param={p.name} className="gap-1.5">
      {text}
      {input}
    </Field>
  )
}

// A list a form can show whole: part names (labels), positions (chips), points [u, v] and lines [[x, y, z], [x, y, z]].
// Each entry can be taken out; a position, a point or a line can be typed in. Lengths in the unit on show.
function ListField({ kind, value, onChange, onDrop, shown, typed, label }: {
  kind: string; value: unknown[]; onChange: (v: unknown) => void; onDrop?: (i: number) => void; shown: (mm: number) => number; typed: (x: number) => number; label: string
}) {
  const { t } = useTranslation()
  const drop = (i: number) => (onDrop ? onDrop(i) : onChange(value.filter((_, k) => k !== i)))
  const cross = (i: number, what: string) => (
    <Button variant="ghost" size="icon" className="size-6 shrink-0 cursor-pointer" aria-label={t('removeItem', { item: what })} onClick={() => drop(i)}><X className="size-3.5" /></Button>
  )
  const box = (v: number, set: (x: number) => void, name: string) => (
    <Input type="number" step="any" className="h-7 min-w-0 px-1.5 text-xs" aria-label={name} value={shown(v)} onChange={e => set(typed(+e.target.value || 0))} />
  )
  if (kind === 'labels' || kind === 'chips') return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!value.length && <span className="text-xs text-muted-foreground">{t('noneYet')}</span>}
      {value.map((x, i) => (
        <span key={i} className="flex items-center gap-0.5 rounded-md border bg-card py-0.5 pr-0.5 pl-2 font-mono text-xs">
          {kind === 'chips' ? shown(x as number) : String(x)}{cross(i, String(x))}
        </span>
      ))}
      {kind === 'chips' && (
        <Input type="number" step="any" className="h-7 w-20 px-1.5 text-xs" placeholder={t('addValue')} aria-label={`${label}: ${t('addValue')}`}
          onKeyDown={e => { const el = e.currentTarget; if (e.key === 'Enter' && el.value !== '') { onChange([...value, typed(+el.value)]); el.value = '' } }} />
      )}
    </div>
  )
  const rows = value as number[][] | number[][][]
  const blank = kind === 'points' ? [0, 0] : [[0, 0, 0], [0, 0, 0]]
  return (
    <div className="grid gap-1">
      {!rows.length && <span className="text-xs text-muted-foreground">{t('noneYet')}</span>}
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-1">
          <span className="w-5 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{i + 1}</span>
          {kind === 'points'
            ? (row as number[]).map((c, j) => <span key={j} className="flex-1">{box(c, x => onChange(rows.map((r, k) => k === i ? Object.assign([...(r as number[])], { [j]: x }) : r)), `${label} ${i + 1} ${'uv'[j]}`)}</span>)
            : (row as number[][]).map((end, e) => (
              <span key={e} className="flex flex-1 gap-0.5">
                {end.map((c, j) => <span key={j} className="flex-1">{box(c, x => onChange(rows.map((r, k) => k === i ? (r as number[][]).map((q, f) => f === e ? Object.assign([...q], { [j]: x }) : q) : r)), `${label} ${i + 1} ${e ? '→' : '←'} ${'xyz'[j]}`)}</span>)}
              </span>
            ))}
          {cross(i, `${i + 1}`)}
        </div>
      ))}
      <Button variant="ghost" size="sm" className="h-7 w-fit cursor-pointer text-xs" onClick={() => onChange([...rows, blank])}><Plus className="size-3.5" />{t('addRow')}</Button>
    </div>
  )
}
