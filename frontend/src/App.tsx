import { CircleX, Download, Eye, EyeOff, Info, Layers, MessageSquareText, TriangleAlert } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, CLIENT, detail, type Mode, type Preset, type SliceResult } from '@/api/client'
import { SettingsSidebar, type Source, type Values } from '@/components/SettingsSidebar'
import { SheetViewer } from '@/components/SheetViewer'
import { SliceStatus, useStage } from '@/components/SliceStatus'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { LANGUAGES, sentence, setLanguage, ui, type Language } from '@/i18n'
import type { Plan } from '@/lib/plan'
import { cn } from '@/lib/utils'

// three.js is most of the page's weight: the 3D view and its tools come in their own file, after the page shows
const Editor = lazy(() => import('@/components/Editor'))

const KINDS = [['errors', CircleX, 'text-destructive'], ['warnings', TriangleAlert, 'text-warning'], ['notes', Info, 'text-muted-foreground']] as const

export default function App() {
  const { t, i18n } = useTranslation()
  const [modes, setModes] = useState<Mode[]>([])
  const [examples, setExamples] = useState<string[]>([])
  const [presets, setPresets] = useState<Record<string, Preset>>({})
  const [modeName, setModeName] = useState('stacked')
  const [values, setValues] = useState<Values>({})     // the settings changed from their defaults
  const [source, setSource] = useState<Source>({ example: 'bunny' })
  const [ghost, setGhost] = useState(true)             // the model, see-through behind the parts
  const [result, setResult] = useState<SliceResult | null>(null)
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false })
  const seq = useRef(0)
  const stage = useStage(state.busy)
  // what the slice under way has finished with, before the rest of it: its model, then its parts before nesting
  const [early, setEarly] = useState<{ model?: string; plan?: Plan }>({})
  useEffect(() => { if (!state.busy) setEarly({}) }, [state.busy])
  useEffect(() => { if (stage?.model) setEarly(e => (e.model === stage.model ? e : { ...e, model: stage.model! })) }, [stage?.model])
  useEffect(() => {
    const url = stage?.parts, my = seq.current
    if (!url) return
    fetch(url).then(r => (r.ok ? r.json() : null)).then(p => { if (p && my === seq.current) setEarly(e => ({ ...e, plan: p })) }).catch(() => {})
      .finally(() => { if (url.startsWith('blob:')) URL.revokeObjectURL(url) })   // the browser build hands the parts over as a blob
  }, [stage?.parts])

  useEffect(() => {
    api.GET('/api/modes').then(r => r.data && setModes(r.data))
    api.GET('/api/examples').then(r => r.data && setExamples(r.data as string[]))
    api.GET('/api/presets').then(r => r.data && setPresets(r.data as Record<string, Preset>))
  }, [])

  const mode = modes.find(m => m.name === modeName)
  const params = useMemo(() => (mode ? [...mode.params, ...mode.common] : []), [mode])

  // every change slices again, half a second after the last one; an answer to an older slice is dropped
  useEffect(() => {
    if (!mode) return
    const my = ++seq.current
    const timer = setTimeout(async () => {
      const fd = new FormData()
      fd.append('client', CLIENT); fd.append('mode', mode.name); fd.append('params', JSON.stringify(values))
      if ('example' in source) fd.append('example', source.example)
      else if (source.job) fd.append('job', source.job)
      else fd.append('model', source.file)
      setState({ busy: true })
      try {
        const r = await fetch('api/slice', { method: 'POST', body: fd })
        const j = await r.json().catch(() => ({}))
        if (my !== seq.current) return
        if (!r.ok) return setState({ busy: false, error: detail(j, r.status) })
        setResult(j as SliceResult); setState({ busy: false })
        if ('file' in source && !source.job) setSource({ ...source, job: (j as SliceResult).job })   // the upload is a job now
      } catch (e) {
        if (my === seq.current) setState({ busy: false, error: String(e) })
      }
    }, 500)
    return () => clearTimeout(timer)
    // a job id arriving is not a change to slice again for
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, values, 'example' in source ? source.example : source.file])

  const pickExample = (name: string) => {
    const preset = presets[name]
    if (preset) { setModeName(preset.mode); setValues(preset.params as Values) } else setValues({})
    setSource({ example: name })
  }
  const pickMode = (name: string) => { setModeName(name); setValues({}) }
  const [selected, setSelected] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const setOne = useCallback((name: string, v: unknown) => setValues(vs => ({ ...vs, [name]: v })), [])
  const setMany = useCallback((changes: Values) => setValues(vs => ({ ...vs, ...changes })), [])

  const plan = result?.plan as unknown as Plan | undefined
  const messages = result?.messages ?? {}
  const said = (text: string) => sentence(text, messages[text])
  // every message, as the original page lists them: the plan's own, then each part's with its name, which selects it
  const listed = plan ? {
    errors: [...plan.errors.map(text => ({ text })), ...(plan.dropped ?? []).flatMap(s => s.errors.map(text => ({ text, label: s.label }))),
      ...plan.slices.flatMap(s => s.errors.map(text => ({ text, label: s.label, pick: true })))],
    warnings: [...plan.warnings.map(text => ({ text })), ...plan.slices.flatMap(s => s.warnings.map(text => ({ text, label: s.label, pick: true })))],
    notes: plan.notes.map(text => ({ text })),
  } as Record<typeof KINDS[number][0], { text: string; label?: string; pick?: boolean }[]> : null
  const counts = listed ? KINDS.map(([k]) => listed[k].length) : [0, 0, 0]
  const base = result && `api/job/${CLIENT}/${result.job}`

  return (
    <SidebarProvider style={{ '--sidebar-width': '24rem' } as React.CSSProperties} className="h-svh">
      <SettingsSidebar modes={modes} mode={mode} onMode={pickMode} examples={examples} source={source}
        onExample={pickExample} onFile={f => setSource({ file: f })} values={values} set={setOne} />
      <SidebarInset className="min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3">
          <Tooltip>
            <TooltipTrigger asChild><SidebarTrigger aria-label={t('toggleSidebar')} /></TooltipTrigger>
            <TooltipContent>{t('toggleSidebar')} <kbd className="ml-1 opacity-70">Ctrl B</kbd></TooltipContent>
          </Tooltip>
          <Separator orientation="vertical" className="mr-1 h-5!" />
          <div className="min-w-0 flex-1">
            <SliceStatus busy={state.busy} stage={stage} done={state.error || !plan ? '' : t('ready', {
              parts: t('nParts', { count: plan.counts.parts }), sheets: t('nSheets', { count: plan.sheets }), took: result!.took })} />
          </div>

          {/* errors, warnings and notes: counted on the button, read in the popover */}
          <Popover open={reading} onOpenChange={setReading}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" disabled={!plan} aria-label={t('messages')} className={cn(counts[0] > 0 && 'border-destructive/60')}>
                <MessageSquareText aria-hidden />
                {KINDS.map(([k, Icon, color], i) => counts[i] > 0 && (
                  <span key={k} className={cn('flex items-center gap-0.5 tabular-nums', color)}><Icon className="size-3.5" aria-hidden />{counts[i]}</span>
                ))}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="max-h-[70vh] w-[min(36rem,90vw)] overflow-y-auto">
              <h2 className="mb-2 font-semibold">{t('messages')}</h2>
              {plan && counts.every(n => !n) && <p className="text-sm text-muted-foreground">{t('nothingToSay')}</p>}
              {listed && KINDS.map(([k, Icon, color], i) => counts[i] > 0 && (
                <section key={k} className="mb-3 last:mb-0">
                  <h3 className={cn('mb-1 flex items-center gap-1.5 text-sm font-medium', color)}><Icon className="size-4" aria-hidden />{t(k)} ({counts[i]})</h3>
                  <ul className="grid gap-1.5 pl-6 text-sm">{listed[k].map((x, j) => (
                    <li key={j} className="list-disc">
                      {x.label && (x.pick
                        ? <button type="button" className="mr-1 cursor-pointer font-medium text-primary underline-offset-2 hover:underline"
                            title={t('selectPart')} onClick={() => { setSelected(x.label!); setReading(false) }}>{x.label}:</button>
                        : <span className="mr-1 font-medium">{x.label}:</span>)}
                      {said(x.text)}
                    </li>
                  ))}</ul>
                </section>
              ))}
            </PopoverContent>
          </Popover>

          {/* the sheets: a drawer from below, the 3D view stays where it is behind it */}
          <Drawer>
            <DrawerTrigger asChild>
              <Button variant="outline" size="sm" disabled={!result}><Layers aria-hidden /> {t('sheets')}{plan ? ` (${plan.sheets})` : ''}</Button>
            </DrawerTrigger>
            <DrawerContent className="h-[80vh]">
              <DrawerHeader className="text-left">
                <DrawerTitle>{t('sheets')}{plan ? ` (${plan.sheets})` : ''}</DrawerTitle>
                <DrawerDescription className="line-clamp-2" title={ui(`${modeName}.legend`)}>{ui(`${modeName}.legend`)}</DrawerDescription>
              </DrawerHeader>
              <div className="overflow-y-auto px-4 pb-4">{result && <SheetViewer sheets={result.sheets} />}</div>
            </DrawerContent>
          </Drawer>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" disabled={!result}><Download aria-hidden /> {t('download')}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {[['zip', 'export?fmt=svg,dxf'], ['pdf', 'export?fmt=pdf'], ['eps', 'export?fmt=eps'], ['stl', 'stl']].map(([k, path]) => (
                <DropdownMenuItem key={k} asChild><a href={`${base}/${path}`} download>{t(`format.${k}`)}</a></DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <Tooltip>
            <TooltipTrigger asChild>
              <Toggle size="sm" pressed={ghost} onPressedChange={setGhost} aria-label={t('showModel')}>{ghost ? <Eye /> : <EyeOff />}</Toggle>
            </TooltipTrigger>
            <TooltipContent>{t('showModel')}</TooltipContent>
          </Tooltip>
          <Select value={i18n.language} onValueChange={l => setLanguage(l as Language)}>
            <SelectTrigger size="sm" aria-label={t('language')} className="w-auto"><SelectValue /></SelectTrigger>
            <SelectContent align="end">{Object.entries(LANGUAGES).map(([k, name]) => <SelectItem key={k} value={k}>{name}</SelectItem>)}</SelectContent>
          </Select>
        </header>

        <main className="relative min-h-0 flex-1">
          {state.error && (
            <Alert variant="destructive" className="absolute top-3 left-1/2 z-10 w-auto max-w-xl -translate-x-1/2 shadow-lg">
              <CircleX aria-hidden /><AlertTitle className="line-clamp-none">{t('failed', { detail: state.error })}</AlertTitle>
            </Alert>
          )}
          <Suspense fallback={null}>
            <Editor plan={early.plan ?? plan ?? null} model={early.model ?? result?.model} showModel={ghost}
              mode={modeName} params={params} values={values} set={setMany} messages={messages}
              selected={selected} onSelect={setSelected} />
          </Suspense>
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
