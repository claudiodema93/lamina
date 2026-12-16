import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { CLIENT } from '@/api/client'
import { Progress } from '@/components/ui/progress'

// model, parts: where the slice's preview mesh and its parts before nesting are, once written (the parts are a plan
// with `partial`: true)
export type Stage = { progress: string; frac: number; model?: string | null; parts?: string | null }

// The server's stage, "sectioning · 12 of 34 · pass 2 of 3, holding the parts that float", in the page's language:
// the stage by name, the counts after it by their shape. Something it does not know stays as the server said it.
export function stageText(text: string, t: TFunction) {
  const names = t('stage', { returnObjects: true }) as Record<string, string>
  return text.split(' · ').map((part, i) => {
    if (i === 0) return names[part] ?? part
    let m = /^pass (\d+) of (\d+), holding the parts that float$/.exec(part)
    if (m) return t('pass', { i: m[1], n: m[2] })
    m = /^(\d+) of (\d+)$/.exec(part)
    return m ? t('countOf', { i: m[1], n: m[2] }) : part
  }).join(' · ')
}

// What the slice under way is doing. A server is asked every half second; the browser build's worker posts its stages
// as `lamina-progress` events (static/browser.js), so both say the same.
export function useStage(busy: boolean) {
  const [stage, setStage] = useState<Stage | null>(null)
  useEffect(() => {
    if (!busy) { setStage(null); return }
    const take = (d: Partial<Stage> | null) => d && typeof d.frac === 'number' && setStage({ progress: d.progress ?? '', frac: d.frac, model: d.model, parts: d.parts })
    const onEvent = (e: Event) => take((e as CustomEvent).detail)
    window.addEventListener('lamina-progress', onEvent)
    const timer = setInterval(() => fetch(`api/progress?client=${CLIENT}`).then(r => (r.ok ? r.json() : null)).then(take).catch(() => {}), 500)
    return () => { clearInterval(timer); window.removeEventListener('lamina-progress', onEvent) }
  }, [busy])
  return stage
}

export function SliceStatus({ busy, stage, done }: { busy: boolean; stage: Stage | null; done: string }) {
  const { t } = useTranslation()
  return (
    <div className="grid gap-1.5" role="status" aria-busy={busy}>
      <p className="flex min-h-5 min-w-0 items-center gap-2 text-muted-foreground">
        {busy && <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />}
        <span className="truncate" title={busy ? undefined : done}>{busy ? (stage?.progress ? stageText(stage.progress, t) : t('slicing')) : done}</span>
      </p>
      {busy && <Progress value={(stage?.frac ?? 0) * 100} className="h-1 max-w-md" aria-label={t('slicing')} />}
    </div>
  )
}
