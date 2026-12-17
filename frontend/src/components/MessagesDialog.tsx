import { Search, Wrench } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { entries, grouped, type Kind } from '@/lib/messages'
import type { Plan } from '@/lib/plan'
import { cn } from '@/lib/utils'
import { KINDS } from '@/lib/kinds'

type Props = {
  plan: Plan; open: boolean; onOpenChange: (open: boolean) => void
  said: (text: string) => string; onSelect: (label: string) => void; onFix: (sets: Record<string, unknown>[]) => void
}

// The messages of the slice: what kind to show, a search, the same message from many parts as one; each with the
// changes that fix it, one click each, and the names of its parts, which select them in the 3D view.
const SHOWN = 12   // part names on show before "+N"

export function MessagesDialog({ plan, open, onOpenChange, said, onSelect, onFix }: Props) {
  const { t } = useTranslation()
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [query, setQuery] = useState('')
  const [together, setTogether] = useState(true)
  const [wide, setWide] = useState<Set<number>>(new Set())   // entries showing all their part names

  const all = useMemo(() => entries(plan), [plan])
  const count = (k: Kind) => all.filter(e => e.kind === k).length
  const q = query.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = all.filter(e => (kind === 'all' || e.kind === kind)
      && (!q || said(e.text).toLowerCase().includes(q) || e.parts.some(p => p.label.toLowerCase().includes(q))))
    return together ? grouped(list) : list
  }, [all, kind, q, together, said])

  return (
    <Dialog open={open} onOpenChange={v => { onOpenChange(v); setWide(new Set()) }}>
      <DialogContent className="flex h-[85vh] max-h-[85vh] flex-col gap-3 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('messages')}</DialogTitle>
          <DialogDescription>{t('messagesHelp')}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup type="single" variant="outline" size="sm" value={kind} onValueChange={v => v && setKind(v as Kind | 'all')} aria-label={t('messagesKind')}>
            <ToggleGroupItem value="all" className="cursor-pointer">{t('allMessages')} <span className="tabular-nums">{all.length}</span></ToggleGroupItem>
            {KINDS.map(([k, Icon, color]) => (
              <ToggleGroupItem key={k} value={k} disabled={!count(k)} className="cursor-pointer">
                <Icon className={cn('size-3.5', color)} aria-hidden />{t(k)} <span className="tabular-nums">{count(k)}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={e => setQuery(e.target.value)} placeholder={t('searchMessages')} aria-label={t('searchMessages')} className="h-8 pl-8" />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="together" checked={together} onCheckedChange={setTogether} />
            <Label htmlFor="together" className="cursor-pointer text-sm font-normal">{t('groupSame')}</Label>
          </div>
        </div>

        <ul className="-mx-1 grid min-h-0 flex-1 content-start gap-2 overflow-y-auto px-1">
          {!all.length && <li className="text-sm text-muted-foreground">{t('nothingToSay')}</li>}
          {!!all.length && !shown.length && <li className="text-sm text-muted-foreground">{t('noMatch')}</li>}
          {shown.map((e, i) => {
            const [, Icon, color] = KINDS.find(([k]) => k === e.kind)!
            const parts = wide.has(i) ? e.parts : e.parts.slice(0, SHOWN)
            return (
              <li key={i} className={cn('grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-2 rounded-md border bg-card p-3',
                e.kind === 'errors' && 'border-destructive/40')}>
                <Icon className={cn('mt-0.5 size-4', color)} aria-label={t(e.kind)} />
                <p className="text-sm leading-relaxed">{said(e.text)}</p>
                {e.parts.length > 0 && (
                  <div className="col-start-2 flex flex-wrap items-center gap-1">
                    {e.parts.length > 1 && <span className="mr-1 text-xs text-muted-foreground">{t('nParts', { count: e.parts.length })}:</span>}
                    {parts.map(p => p.pick
                      ? <Button key={p.label} variant="secondary" size="sm" className="h-6 cursor-pointer px-2 font-mono text-xs"
                          title={t('selectPart')} onClick={() => { onSelect(p.label); onOpenChange(false) }}>{p.label}</Button>
                      : <span key={p.label} className="rounded-md border px-2 py-0.5 font-mono text-xs">{p.label}</span>)}
                    {e.parts.length > SHOWN && (
                      <Button variant="link" size="sm" className="h-6 cursor-pointer px-1 text-xs"
                        onClick={() => setWide(w => { const n = new Set(w); if (n.has(i)) n.delete(i); else n.add(i); return n })}>
                        {wide.has(i) ? t('fewerParts') : t('moreParts', { count: e.parts.length - SHOWN })}
                      </Button>
                    )}
                  </div>
                )}
                {e.options.length > 0 && (
                  <div className="col-start-2 flex flex-wrap gap-1.5">
                    {e.options.map((o, j) => {
                      const b = (
                        <Button key={j} size="sm" variant={e.kind === 'errors' ? 'default' : 'outline'} className="h-7 cursor-pointer"
                          onClick={() => { onFix(o.sets); onOpenChange(false) }}>
                          <Wrench aria-hidden />{said(o.title)}
                        </Button>
                      )
                      return o.note ? <Tooltip key={j}><TooltipTrigger asChild>{b}</TooltipTrigger><TooltipContent className="max-w-sm">{said(o.note)}</TooltipContent></Tooltip> : b
                    })}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
