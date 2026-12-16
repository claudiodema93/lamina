import { useTranslation } from 'react-i18next'
import type { Param } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Field, FieldContent, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { ui } from '@/i18n'

// A setting: its label, unit and help from the catalogue under `scope` (the technique's name, or "common").
// The kinds drawn here are the ones a form holds; those set in the 3D view (IN_VIEW) say how many there are; the rest
// (curves, points, lines, labels) are not in this page yet.
const FORM = new Set(['number', 'int', 'bool', 'choice', 'text', 'color', 'vec2', 'vec3'])
const IN_VIEW: Record<string, string> = { edges: 'edges', faces: 'faces', facesets: 'facesets', map: 'map' }
const UNIT: Record<string, string> = { mm: ' (mm)', deg: ' (°)' }

type Props = { scope: string; param: Param; value: unknown; onChange: (v: unknown) => void }

export function ParamField({ scope, param: p, value, onChange }: Props) {
  const { t } = useTranslation()
  const key = `${scope}.${p.name}`, id = `p_${p.name}`
  const v = value === undefined ? p.default : value
  const label = ui(`${key}.label`, p.name.replace(/_/g, ' ')) + (UNIT[p.unit] ?? '')
  const num = (x: string) => (x === '' ? p.default : p.type === 'int' ? Math.round(+x) : +x)
  let input
  if (p.type in IN_VIEW) {                          // set in the 3D view: here, how many there are, and a way to clear them
    const n = Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0
    input = (
      <div className="flex items-start gap-2">
        <p className="flex-1 text-xs text-muted-foreground">{t(`inView.${IN_VIEW[p.type]}`, { count: n })}</p>
        {n > 0 && <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onChange(p.default)}>{t('clear')}</Button>}
      </div>
    )
  } else if (!FORM.has(p.type)) input = <p className="text-xs text-muted-foreground">{t('notYet')}</p>
  else if (p.type === 'bool') input = <Switch id={id} checked={!!v} onCheckedChange={onChange} />
  else if (p.type === 'choice')
    input = (
      <Select value={String(v)} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {p.choices.map(c => <SelectItem key={String(c)} value={String(c)}>{ui(`${key}.choice.${c}`, String(c))}</SelectItem>)}
        </SelectContent>
      </Select>
    )
  else if (p.type === 'text') input = <Input id={id} value={String(v ?? '')} onChange={e => onChange(e.target.value)} />
  else if (p.type === 'color') input = <Input id={id} type="color" className="h-8 w-16 p-1" value={String(v)} onChange={e => onChange(e.target.value)} />
  else if (p.type === 'vec2' || p.type === 'vec3') {
    const xs = Array.isArray(v) ? (v as number[]) : []
    input = (
      <div className="flex gap-1">
        {[...Array(p.type === 'vec2' ? 2 : 3).keys()].map(i => (
          <Input key={i} type="number" step={p.step ?? 'any'} aria-label={`${label} ${'xyz'[i]}`} value={xs[i] ?? 0}
            onChange={e => onChange(Object.assign([...xs], { [i]: +e.target.value || 0 }))} />
        ))}
      </div>
    )
  } else {
    const box = <Input id={id} type="number" className="w-24" min={p.min ?? undefined} max={p.max ?? undefined}
      step={p.step ?? (p.type === 'int' ? 1 : 'any')} value={v == null ? '' : Number(v)} onChange={e => onChange(num(e.target.value))} />
    input = p.min != null && p.max != null ? (
      <div className="flex items-center gap-3">
        <Slider min={p.min} max={p.max} step={p.step ?? (p.type === 'int' ? 1 : (p.max - p.min) / 100)}
          value={[Number(v ?? p.min)]} onValueChange={([x]) => onChange(x)} aria-label={label} />
        {box}
      </div>
    ) : box
  }
  const help = ui(`${key}.help`)
  // the catalogue's labels are lower case; a long help is cut at two lines and read whole in the label's title
  const text = (
    <>
      <FieldLabel htmlFor={id} title={help}><span className="inline-block first-letter:uppercase">{label}</span></FieldLabel>
      {help && <FieldDescription className="line-clamp-2 text-xs" title={help}>{help}</FieldDescription>}
    </>
  )
  return p.type === 'bool' ? (
    <Field orientation="horizontal" data-param={p.name}>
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
