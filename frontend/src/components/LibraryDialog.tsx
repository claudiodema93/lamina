import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, ChevronDown, Download, FolderOpen, FolderSymlink, HardDrive, Import, Link2Off, RefreshCw, Search, Server, Trash2, Upload } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import * as lib from '@/lib/library/library'

// The library: the projects saved in this browser, in a linked folder, or in the server's folder, as cards with their
// revisions. What save, open, import and delete do is lib/library (the original page's rules, unchanged); this draws
// its listing and asks before anything is lost.

type Rev = { file: string; rev: string; saved: string; preview?: string; size: number; mtime: number; bad?: boolean }
type Project = { name: string; revs: Rev[] }
type Clash = { name: string; rev: string; next: string }
type Moved = { moved: string[]; skipped: string[]; changed: string[]; refused: { file: string; why: string }[] }
type Imported = { imported: string[]; bad: string[]; skipped: string[]; kept: { rev: string; as: string }[] }
export type Answer = 'replace' | 'keep' | null
export type Ask = (c: Clash) => Promise<Answer | { answer: Answer; rest: true }>
type How = 'save' | 'import' | 'link'

// The question a save, import or link asks when its revision is already there; `many` (an import, a link) offers to
// answer the rest the same way
export function useClash() {
  const [q, setQ] = useState<{ c: Clash; how: How; many: boolean; done: (a: Answer, rest: boolean) => void } | null>(null)
  const [rest, setRest] = useState(false)
  const ask = useCallback((how: How, many: boolean): Ask => c => new Promise(ok => {
    setRest(false); setQ({ c, how, many, done: (a, r) => ok(many && r ? { answer: a, rest: true } : a) })
  }), [])
  const close = (a: Answer) => { q?.done(a, rest); setQ(null) }
  const { t } = useTranslation()
  const el = (
    <Dialog open={!!q} onOpenChange={o => { if (!o) close(null) }}>
      {q && <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t(`library.clash.${q.how}.title`)}</DialogTitle>
          <DialogDescription>{t(`library.clash.${q.how}.text`, { name: q.c.name, rev: q.c.rev })}</DialogDescription>
        </DialogHeader>
        {q.many && <div className="flex items-center gap-2">
          <Switch id="clash_rest" checked={rest} onCheckedChange={setRest} />
          <Label htmlFor="clash_rest">{t('library.clash.rest')}</Label>
        </div>}
        <DialogFooter>
          <Button variant="ghost" className="cursor-pointer" onClick={() => close(null)}>{t('library.cancel')}</Button>
          <Button variant="outline" className="cursor-pointer" onClick={() => close('replace')}>{t('library.clash.replace', { rev: q.c.rev })}</Button>
          <Button className="cursor-pointer" onClick={() => close('keep')}>{t(`library.clash.${q.how}.keep`, { next: q.c.next })}</Button>
        </DialogFooter>
      </DialogContent>}
    </Dialog>
  )
  return [ask, el] as const
}

// a download the page's way: a link to the blob, clicked
function down({ name, blob }: { name: string; blob: Blob }) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
const few = (l: string[], more: (n: number) => string) => l.length > 5 ? `${l.slice(0, 5).join(', ')} ${more(l.length - 5)}` : l.join(', ')
const named = (f: string) => { const m = /^(.*)_v(.+)\.lamina\.json$/.exec(f); return m ? `${m[1]} v${m[2]}` : f }

type Props = { open: boolean; onOpenChange: (o: boolean) => void; ask: (how: How, many: boolean) => Ask; unsaved: () => boolean }
export function LibraryDialog({ open, onOpenChange, ask, unsaved }: Props) {
  const { t, i18n } = useTranslation()
  const [ps, setPs] = useState<Project[] | null>(null)
  const [find, setFind] = useState('')
  const [wide, setWide] = useState<Set<string>>(new Set())
  const [note, setNote] = useState<{ text: string; err?: boolean } | null>(null)
  const [busy, setBusy] = useState(0)
  const [, redraw] = useState(0)
  const listing = useRef(0)
  const pick = useRef<HTMLInputElement>(null)
  const when = (iso: string) => new Date(iso).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  // listed again on every show and change; a listing that finishes after a newer one started is dropped
  const render = useCallback(async () => {
    const k = ++listing.current
    const got = await lib.entries().catch((e: Error) => {
      const s = lib.storeState(); if (s.state !== 'needs-permission' && !s.problem) setNote({ text: t('library.notListed', { why: e.message }), err: true })
      return null
    })
    if (k === listing.current) { setPs(got as Project[] | null); redraw(n => n + 1) }
  }, [t])
  useEffect(() => { if (open) { setNote(null); setWide(new Set()); render() } else listing.current++ }, [open, render])
  // the library tells every change (a save, an open, a store switched): listed again while the dialog shows
  const onChange = useRef(() => {})
  onChange.current = () => { if (open) render() }
  useEffect(() => { lib.onChange(() => onChange.current()) }, [])

  const hold = async <T,>(f: () => Promise<T>) => { setBusy(b => b + 1); try { return await f() } finally { setBusy(b => b - 1) } }
  const leave = () => !unsaved() || confirm(t('library.leave'))
  const openRev = async (file: string) => {
    if (!leave()) return
    onOpenChange(false)
    try { await lib.openRevision(file) } catch (e) { setNote({ text: t('library.notOpened', { why: (e as Error).message }), err: true }); onOpenChange(true) }
  }
  const act = async (f: () => Promise<unknown>) => { try { await f() } catch (e) { setNote({ text: t('library.notDeleted', { why: (e as Error).message }), err: true }) } render() }
  const exp = async (f: () => Promise<{ name: string; blob: Blob; skipped?: string[] }>) => {
    try {
      const r = await f(); down(r)
      if (r.skipped?.length) setNote({ text: t('library.skippedExport', { files: few(r.skipped, n => t('library.more', { count: n })) }), err: true })
    } catch (e) { setNote({ text: t('library.notExported', { why: (e as Error).message }), err: true }) }
  }
  const importNow = async (files: File[]) => {
    if (!files.length) return
    setNote({ text: t('library.importing', { count: files.length }) })
    try {
      const { imported, bad, skipped, kept } = await hold(() => lib.importFiles(files, ask('import', true)) as Promise<Imported>)
      const more = (n: number) => t('library.more', { count: n })
      setNote({ err: bad.length > 0, text: [t('library.imported', { count: imported.length }),
        bad.length && t('library.importBad', { files: few(bad, more) }),
        kept.length && t('library.importKept', { files: few(kept.map(k => `${k.rev} → v${k.as}`), more) }),
        skipped.length && t('library.importSkipped', { files: few(skipped, more) })].filter(Boolean).join('. ') })
    } catch (e) { setNote({ text: (e as Error).message, err: true }) }
    render()
  }
  // the browser's prompt needs the click it came from: lib.reconnect() asks at once, before anything here waits
  const reconnect = async () => {
    const { label } = lib.storeState(), ok = await hold(() => lib.reconnect()).catch(() => false)
    setNote(ok ? { text: t('library.reconnected', { label }) } : { text: t('library.notReconnected', { label }), err: true }); render()
  }
  const told = (r: Moved) => {
    const more = (n: number) => t('library.more', { count: n })
    return [t('library.moved', { count: r.moved.length }),
      r.skipped.length && t('library.stayed', { files: few(r.skipped.map(named), more) })].filter(Boolean).join(' ')
  }
  const link = async () => {
    let dir: FileSystemDirectoryHandle
    try { dir = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ mode: 'readwrite' }) }
    catch (e) { if ((e as Error).name !== 'AbortError') setNote({ text: t('library.notLinked', { why: (e as Error).message }), err: true }); return }
    setNote({ text: t('library.linking', { label: dir.name }) })
    try { const r = await hold(() => lib.linkFolder(dir, ask('link', true)) as Promise<Moved>); setNote({ text: `${t('library.linked', { label: dir.name })} ${told(r)}`, err: r.skipped.length > 0 }) }
    catch (e) { setNote({ text: t('library.notLinked', { why: (e as Error).message }), err: true }) }
    render()
  }
  const toServer = async () => {
    try { const r = await hold(() => lib.moveToServer(ask('link', true)) as Promise<Moved>); setNote({ text: told(r), err: r.skipped.length > 0 }) }
    catch (e) { setNote({ text: t('library.notMoved', { why: (e as Error).message }), err: true }) }
    render()
  }
  const unlink = async () => {
    try { await hold(lib.unlink); setNote({ text: t('library.unlinked', { label: lib.storeState().left }) }) }
    catch (e) { setNote({ text: t('library.notUnlinked', { why: (e as Error).message }), err: true }) }
    render()
  }

  const s = lib.storeState(), now = lib.inHand() as { file: string } | null
  const q = find.trim().toLowerCase(), shown = (ps ?? []).filter(p => p.name.toLowerCase().includes(q) || p.revs[0].file.toLowerCase().includes(q))
  const b = (label: string, icon: React.ReactNode, on: () => void, disabled = false) =>
    <Button variant="outline" size="sm" className="cursor-pointer" disabled={!!busy || disabled} onClick={on}>{icon}{label}</Button>
  const left = s.left ? ` ${t('library.left', { label: s.left })}` : ''
  const inBrowser = s.browser ? ` ${t('library.inBrowser', { count: s.browser })}` : ''
  const [icon, line, buttons] = s.problem ? [<AlertTriangle className="text-destructive" />, s.problem, null]
    : s.state === 'server' ? [<Server />, t('library.where.server', { label: s.label, count: s.files }) + inBrowser + left,
      s.browser ? b(t('library.toServer'), <Upload />, toServer) : null]
    : s.state === 'folder' ? [<FolderOpen />, t('library.where.folder', { label: s.label, count: s.files }) + inBrowser + left,
      <>{b(t('library.change'), <FolderSymlink />, link)}{b(t('library.unlink'), <Link2Off />, unlink)}</>]
    : s.state === 'needs-permission' ? [<AlertTriangle className="text-destructive" />, t('library.where.lost', { label: s.label }) + inBrowser,
      <>{b(t('library.reconnect'), <RefreshCw />, reconnect)}{b(t('library.pickAnother'), <FolderSymlink />, link)}{b(t('library.unlink'), <Link2Off />, unlink)}</>]
    : [<HardDrive />, t('library.where.browser') + left,
      b(lib.canLink() ? t('library.link') : t('library.linkNeeds'), <FolderSymlink />, link, !lib.canLink())]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-4 sm:max-w-4xl" onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); importNow([...e.dataTransfer.files]) }}>
        <DialogHeader>
          <DialogTitle>{t('library.title')}</DialogTitle>
          <DialogDescription>{t('library.help')}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2.5 text-sm [&>svg]:size-4 [&>svg]:shrink-0">
          {icon}<span className="min-w-0 flex-1">{line}</span>{buttons}
          {note && <p role="status" className={cn('basis-full text-xs', note.err ? 'text-destructive' : 'text-muted-foreground')}>{note.text}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={find} onChange={e => setFind(e.target.value)} placeholder={t('library.find')} aria-label={t('library.find')} className="pl-8" />
          </div>
          <Button variant="outline" size="sm" className="cursor-pointer" disabled={!!busy} onClick={() => pick.current?.click()}><Import />{t('library.import')}</Button>
          <Button variant="outline" size="sm" className="cursor-pointer" disabled={!ps?.length} onClick={() => exp(lib.exportAll)}><Download />{t('library.exportAll')}</Button>
          <input ref={pick} type="file" multiple accept=".json,.zip" className="sr-only" tabIndex={-1}
            onChange={e => { importNow([...e.target.files ?? []]); e.target.value = '' }} />
        </div>
        <div className="-mx-1 min-h-40 overflow-y-auto px-1">
          {ps && !ps.length && <p className="py-10 text-center text-sm text-muted-foreground">{t('library.empty')}</p>}
          {ps === null && s.state === 'needs-permission' && <p className="py-10 text-center text-sm text-muted-foreground">{t('library.reconnectToSee', { label: s.label })}</p>}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
            {shown.map(p => {
              const r = p.revs[0], on = p.revs.some(v => v.file === now?.file), isWide = wide.has(p.name)
              if (r.bad) return (
                <li key={r.file} className="grid place-items-center gap-1 rounded-lg border border-destructive/50 p-3 text-center text-xs">
                  <AlertTriangle className="size-5 text-destructive" /><span className="font-mono break-all">{r.file}</span><span className="text-destructive">{t('library.bad')}</span>
                </li>)
              return (
                <li key={p.name} className={cn('flex flex-col overflow-hidden rounded-lg border bg-card transition-shadow hover:shadow-md', on && 'ring-2 ring-primary', isWide && 'col-span-full sm:flex-row')}>
                  <button type="button" className={cn('group relative block cursor-pointer text-left', isWide && 'sm:w-56 sm:shrink-0')} onClick={() => openRev(r.file)} aria-label={t('library.openLatest', { name: p.name, rev: r.rev })}>
                    {r.preview?.startsWith('data:image/')
                      ? <img src={r.preview} alt="" className="aspect-4/3 w-full bg-muted object-cover" />
                      : <div className="grid aspect-4/3 w-full place-items-center bg-muted px-2 text-center text-sm text-muted-foreground">{p.name}</div>}
                    {on && <Badge className="absolute top-2 left-2">{t('library.openNow')}</Badge>}
                    <div className="px-3 pt-2">
                      <div className="truncate font-medium group-hover:underline">{p.name}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">v{r.rev} · {when(r.saved)}</div>
                    </div>
                  </button>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Button variant="ghost" size="sm" className="m-1 cursor-pointer justify-between self-stretch" aria-expanded={isWide}
                      onClick={() => setWide(w => { const n = new Set(w); if (n.has(p.name)) n.delete(p.name); else n.add(p.name); return n })}>
                      {t('library.revisions', { count: p.revs.length })}<ChevronDown className={cn('transition-transform', isWide && 'rotate-180')} />
                    </Button>
                    {isWide && <div className="grid gap-1 px-3 pb-3">
                      {p.revs.map(v => (
                        <div key={v.file} className="flex items-center gap-2 border-b py-1 text-sm last:border-0">
                          <b className="font-mono tabular-nums">v{v.rev}</b>
                          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{when(v.saved)}{v.file === now?.file && ` · ${t('library.openNow')}`}</span>
                          <Button variant="ghost" size="sm" className="cursor-pointer" onClick={() => openRev(v.file)}><FolderOpen />{t('library.open')}</Button>
                          <Button variant="ghost" size="icon-sm" className="cursor-pointer" aria-label={t('library.export')} title={t('library.export')} onClick={() => exp(() => lib.exportRevision(v.file))}><Download /></Button>
                          <Confirm text={t('library.deleteRev', { name: p.name, rev: v.rev })} onYes={() => act(() => lib.removeRevision(v.file, v))} label={t('library.delete')} />
                        </div>))}
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <span className="flex-1 text-xs text-muted-foreground">{t('library.whole')}</span>
                        <Button variant="outline" size="sm" className="cursor-pointer" onClick={() => exp(() => lib.exportProject(p.name))}><Download />{t('library.exportProject', { count: p.revs.length })}</Button>
                        <Confirm text={t('library.deleteProject', { name: p.name, count: p.revs.length })} onYes={() => act(() => lib.removeProject(p.name, p.revs))} label={t('library.deleteAll')} wide />
                      </div>
                    </div>}
                  </div>
                </li>)
            })}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}

// a delete asks first, next to the button it came from
function Confirm({ text, onYes, label, wide }: { text: string; onYes: () => void; label: string; wide?: boolean }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {wide ? <Button variant="outline" size="sm" className="cursor-pointer text-destructive"><Trash2 />{label}</Button>
          : <Button variant="ghost" size="icon-sm" className="cursor-pointer text-destructive" aria-label={label} title={label}><Trash2 /></Button>}
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-64 gap-3 text-sm">
        <p>{text}</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" className="cursor-pointer" onClick={() => setOpen(false)}>{t('library.cancel')}</Button>
          <Button variant="destructive" size="sm" className="cursor-pointer" onClick={() => { setOpen(false); onYes() }}>{t('library.delete')}</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
