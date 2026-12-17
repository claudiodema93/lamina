import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Param } from '@/api/client'
import { ParamField } from '@/components/ParamField'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

type Values = Record<string, unknown>
type Props = { scale: Param; size: Param; values: Values; set: (name: string, v: unknown) => void; hint?: number[]; axes?: number[] }

// How big the model is cut: by a factor (scale), or to fixed measures (size: fill one box and the others follow the
// model's proportions). One of the two at a time: choosing one puts the other back to its default, so the two never
// multiply unseen. A size already set (an example's, a project's) means fixed measures.
export function SizingField({ scale, size, values, set, hint, axes }: Props) {
  const { t } = useTranslation()
  const sized = Array.isArray(values.size) && (values.size as number[]).some(Boolean)
  const [chosen, setChosen] = useState<'scale' | 'size'>(sized ? 'size' : 'scale')
  const how = sized ? 'size' : chosen
  const pick = (v: string) => {
    setChosen(v as 'scale' | 'size')
    if (v === 'scale') set('size', size.default); else set('scale', scale.default)
  }
  return (
    <div className="grid gap-3">
      <RadioGroup value={how} onValueChange={pick} aria-label={t('sizing')} className="grid grid-cols-2 gap-2">
        {(['scale', 'size'] as const).map(k => (
          <Label key={k} htmlFor={`sizing_${k}`}
            className="flex cursor-pointer items-start gap-2 rounded-md border p-2.5 font-normal has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/10">
            <RadioGroupItem id={`sizing_${k}`} value={k} className="mt-0.5" />
            <span className="grid gap-0.5">
              <span className="text-sm font-medium">{t(`sizingBy.${k}`)}</span>
              <span className="text-xs leading-snug text-muted-foreground">{t(`sizingHelp.${k}`)}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      {how === 'scale'
        ? <ParamField scope="common" param={scale} value={values.scale} onChange={v => set('scale', v)} plain />
        : <ParamField scope="common" param={size} value={values.size} onChange={v => set('size', v)} hint={hint} axes={axes} />}
    </div>
  )
}
