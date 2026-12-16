import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink, Mail } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { asText, issueUrl, type Kind, mailto, type Report } from '@/lib/feedback'

// What the page can attach to a report of each kind: the bug, with the model or without it; the machine or material
// in use, as JSON and nothing else. null: nothing to attach (the description alone goes)
export type Gather = (kind: Kind, withModel: boolean) => Promise<Pick<Report, 'technique' | 'summary' | 'file'> | null>

const save = (f: File) => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) }
// a mailto: in this tab is not safe: with a web mail handler the tab goes to the compose page and the job is gone. A
// new tab instead; a desktop mail program leaves it blank, and the blank one is closed again
function sendMail(url: string) {
  const w = window.open(url, '_blank', 'noopener')
  setTimeout(() => { try { if (w && w.location.href === 'about:blank') w.close() } catch { /* gone to a web mail: not ours to close */ } }, 2000)
}

export function FeedbackDialog({ kind, onClose, gather }: { kind: Kind | null; onClose: () => void; gather: Gather }) {
  const { t } = useTranslation()
  const [what, setWhat] = useState('')
  const [withModel, setWithModel] = useState(true)
  const [note, setNote] = useState('')
  const [seen, setSeen] = useState('')
  const [attachable, setAttachable] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const k = kind ?? 'bug'
  // a fresh form each time it opens; whether this page has anything to attach for this kind
  useEffect(() => {
    if (!kind) return
    setWhat(''); setNote(''); setSeen(''); setWithModel(true)
    gather(kind, false).then(g => setAttachable(!!g), () => setAttachable(false))
  }, [kind, gather])
  const build = async (): Promise<Report> => {
    const got = await gather(k, k === 'bug' && withModel)
    return { what: what.trim(), page: location.origin + location.pathname, agent: navigator.userAgent, ...got }
  }
  const hand = async (via: 'email' | 'github') => {
    if (!form.current?.reportValidity()) return
    setNote(t('feedback.gathering'))
    let r: Report
    try { r = await build() } catch (e) { setNote(t('feedback.unreadable', { why: (e as Error).message })); return }
    if (r.file) save(r.file)                                   // neither way out can carry it: it lands in Downloads
    const attach = r.file ? t('feedback.attachFile', { name: r.file.name }) : k === 'made' ? t('feedback.attachPhotos') : ''
    if (via === 'email') sendMail(mailto(k, r, attach)); else window.open(issueUrl(k, r), '_blank', 'noopener')
    setNote([t(via === 'email' ? 'feedback.mailOpening' : 'feedback.issueOpen'), attach].filter(Boolean).join(' '))
  }
  const warn = k === 'made' ? 'made' : attachable ? k : 'page'
  return (
    <Dialog open={!!kind} onOpenChange={o => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-xl">
        <form ref={form} className="grid gap-4" onSubmit={e => { e.preventDefault(); hand('email') }}>
          <DialogHeader>
            <DialogTitle>{t(`feedback.${k}.title`)}</DialogTitle>
            <DialogDescription>{t(`feedback.${k}.lead`)}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="fb_what">{t(`feedback.${k}.ask`)} <span className="font-normal text-muted-foreground">{t(`feedback.${k}.hint`)}</span></Label>
            <Textarea id="fb_what" rows={5} required value={what} onChange={e => setWhat(e.target.value)} placeholder={t(`feedback.${k}.eg`)} autoFocus />
          </div>
          {k === 'bug' && attachable && <div className="flex items-center gap-2">
            <Switch id="fb_tick" checked={withModel} onCheckedChange={setWithModel} /><Label htmlFor="fb_tick">{t('feedback.attach')}</Label>
          </div>}
          <p className="rounded-md border border-l-4 border-l-amber-500 bg-muted/40 p-3 text-xs text-muted-foreground">
            {t(`feedback.warn.${warn}`)} {t(k === 'bug' && attachable ? 'feedback.sentAll' : k === 'made' ? 'feedback.sentPhotos' : 'feedback.sent')}
          </p>
          {attachable && <details onToggle={async e => {
            if (!(e.target as HTMLDetailsElement).open) return
            setSeen(t('feedback.gathering'))
            const r = await build().catch(() => null)
            setSeen(r ? asText(r) + (r.file ? `\n\n+ ${r.file.name}` : '') : '')
          }}>
            <summary className="cursor-pointer text-xs text-muted-foreground">{t('feedback.see')}</summary>
            <pre className="mt-2 max-h-56 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px] whitespace-pre-wrap">{seen}</pre>
          </details>}
          {note && <p role="status" className="text-sm">{note}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" className="cursor-pointer" onClick={onClose}>{t('library.cancel')}</Button>
            <Button type="button" variant="outline" className="cursor-pointer" onClick={() => hand('github')}><ExternalLink />{t('feedback.github')}</Button>
            <Button type="submit" className="cursor-pointer"><Mail />{t('feedback.email')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
