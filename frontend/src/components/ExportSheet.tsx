import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, CircleAlert, Download, FileDown, Info, LoaderCircle } from 'lucide-react'
import { CLIENT } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { area, different, type ExportPlan, mass, setNames, volume, weight } from '@/lib/exports'
import { density, machineKind, machineOf, mine, type S } from '@/lib/machine'
import { inU, toMM } from '@/lib/units'
import { useUnit } from '@/lib/unit-context'

// The Export panel, as the original page's Export tab (web/static/js/results.js renderDownloads): what the job is, by
// machine, before any button; then the steps in the order they happen — the fit test, the files, building it — and the
// other files folded at the end. Each file says what it is for.
type Plan = ExportPlan & {
  bbox: number[]; counts: { parts: number; slices?: number; errors: number; warnings: number }; params: S; coverage?: number
  fit_test?: boolean; standoffs?: { items: unknown[] }; sheet_stock?: string[]
}
// guide: what the assembly guide names, beside the plan: the technique, the project, whether the technique engraves slot marks
type Props = { open: boolean; onOpenChange: (o: boolean) => void; plan: Plan; job: string; s: S; mode: string; legend: string; onShowErrors: () => void
  guide: { tech: string; title: string; slotMarks: boolean } }

export function ExportSheet({ open, onOpenChange, plan, job, s, mode, legend, onShowErrors, guide }: Props) {
  const [building, setBuilding] = useState(false)
  const [guideErr, setGuideErr] = useState('')
  const { t, i18n } = useTranslation(), u = useUnit(), m = mine()
  const len = (mm: number) => `${inU(mm, u)} ${u}`
  const [labels, setLabels] = useState(true), [key, setKey] = useState(true), [grouped, setGrouped] = useState(true)
  const [step, setStep] = useState(0.1)
  const [pr, setPr] = useState({ scale: 1, size: 0, labels: 'groove', font: 5, min_thick: 1.2, offset: 0.2 })
  const printed = !!s.printed, nso = plan.standoffs?.items.length ?? 0, mix = nso > 0 && !printed
  const mk = machineKind(s.machine, m), fit = plan.fit_test !== false
  const KIND = t(`export.kind.${mk}`), base = `api/job/${CLIENT}/${job}`, U = `&units=${u}`, L = labels ? 1 : 0, K = key ? 1 : 0, G = grouped ? 1 : 0
  const pq = new URLSearchParams(Object.entries(printed ? { ...pr, scale: 1, size: 0, font: s.font, offset: s.slot_offset } : pr).map(([k, v]) => [k, String(v)]))
  const fq = new URLSearchParams(pq); fq.set('step', String(step))
  const w = useMemo(() => weight(plan, density(s, m), s.thickness), [plan, s]) // eslint-disable-line react-hooks/exhaustive-deps
  // what the print files hold, from the files themselves (asked once per plan, when the panel is open)
  const [got, setGot] = useState<{ print_set?: string[]; fit_standoffs?: number } | null>(null)
  const pqs = pq.toString()
  useEffect(() => {
    setGot(null)
    if (!open || !(printed || nso)) return
    let live = true
    fetch(`${base}/contents?${pqs}`).then(r => (r.ok ? r.json() : null)).then(j => { if (live) setGot(j) }).catch(() => {})
    return () => { live = false }
  }, [open, base, printed, nso, pqs])

  const name = t(`make.machines.${s.machine}`, { defaultValue: (machineOf(s.machine, m)?.name ?? s.machine ?? '').replace(/ \*$/, '') })
  const bed = `${plan.sheet.map(v => inU(v, u)).join(' × ')} ${u}`
  const pa = plan.params, n = plan.counts
  // the job, by machine: the stocks it is cut from (a job that mixes thicknesses has several), and what else it needs
  const stocks = new Map<string, [string, number, number]>()
  for (let i = 0; i < plan.sheets; i++) {
    const th = plan.sheet_thick?.[i] ?? pa.thickness, st = plan.sheet_stock?.[i] || s.material, k = `${st} ${th}`
    stocks.set(k, [st, th, (stocks.get(k)?.[2] ?? 0) + 1])
  }
  const mat = (x: string) => t(`make.materials.${x}`, { defaultValue: x })
  const thin = Math.min(...plan.slices.map(x => x.thickness)), scale = printed ? 1 : pr.size > 0 ? pr.size / Math.max(...plan.bbox) : pr.scale || 1

  // the print controls: under the print set on a printed job, under the prototype on a cut one
  const prOpts = (
            <div className="grid grid-cols-2 gap-2 rounded-md border p-3">
        {!printed && <>
          <Num label={t('export.pr.scale')} value={pr.scale} onChange={v => setPr({ ...pr, scale: v || 1, size: 0 })} />
          <Num label={t('export.pr.size', { unit: u })} value={pr.size ? inU(pr.size, u) : 0} onChange={v => setPr({ ...pr, size: toMM(v, u) })} />
          <Num label={t('export.pr.font', { unit: u })} value={inU(pr.font, u)} onChange={v => setPr({ ...pr, font: toMM(v, u) || 5 })} />
          <Num label={t('export.pr.offset', { unit: u })} value={inU(pr.offset, u)} onChange={v => setPr({ ...pr, offset: toMM(v, u) })} />
        </>}
        <div className="grid gap-1">
          <Label className="text-xs">{t('export.pr.labels')}</Label>
          <Select value={pr.labels} onValueChange={v => setPr({ ...pr, labels: v })}>
            <SelectTrigger size="sm"><SelectValue /></SelectTrigger>
            <SelectContent>{['groove', 'hole', 'none'].map(k => <SelectItem key={k} value={k}>{t(`export.pr.${k}`)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <Num label={t('export.pr.min', { unit: u })} value={inU(pr.min_thick, u)} onChange={v => setPr({ ...pr, min_thick: toMM(v, u) || 1.2 })} />
        {!printed && <p className={`col-span-2 text-xs ${thin * scale < pr.min_thick - 1e-9 ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}>
          {thin * scale >= pr.min_thick - 1e-9
            ? t('export.pr.thick', { t: len(thin * scale), was: len(thin), k: scale.toFixed(3) })
            : t('export.pr.thin', { t: len(thin * scale), was: len(thin), k: scale.toFixed(3), min: len(pr.min_thick), at: len(pr.min_thick / scale) })}</p>}
      </div>
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg" onOpenAutoFocus={e => e.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{t('export.title')}</SheetTitle>
          <SheetDescription>{t('export.subtitle')}</SheetDescription>
        </SheetHeader>
        <div className="grid gap-5 px-4 pb-6">
          {n.errors > 0 && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm">
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <div className="grid gap-2"><p>{t('export.hasErrors', { count: n.errors })}</p>
                <Button variant="outline" size="sm" className="w-fit cursor-pointer" onClick={onShowErrors}>{t('export.showErrors')}</Button></div>
            </div>
          )}

          <section className="grid gap-1 text-sm" aria-label={t('export.job')}>
            <p className="font-medium">{printed ? t('export.printed') : mix ? t('export.twoMachines') : mk === 'hand' ? t('export.byHand') : t('export.cut')}</p>
            {printed
              ? <p>{KIND} · {name}, {mat(s.material)} {len(pa.thickness)} · {t('export.nPlates', { count: plan.sheets })} {bed}</p>
              : [...stocks.values()].map(([st, th, k]) => (
                <p key={`${st}${th}`}>{KIND} · {name}, {mat(st)} {len(th)} · {t('export.nSheets', { count: k })} {bed}
                  {stocks.size === 1 && `, ${mode === 'stacked' ? t('export.nLayers', { count: n.slices ?? n.parts }) : t('nParts', { count: n.parts })}`}
                  {mk === 'router' && pa.tool_d > 0 && ` · ${t('export.bit', { d: len(pa.tool_d) })}`}</p>
              ))}
            {mix && <p>{t('export.kind.printer')} · {t('export.nStandoffs', { count: nso })} · {t('export.order')}</p>}
            {w.rods.n > 0 && <p>{t('export.rods', { count: w.rods.n, d: pa.dowel_d ? len(pa.dowel_d) : '' })}</p>}
          </section>

          <Stats items={[
            [mass(w.parts, u), t('export.w.parts'), t('export.w.partsHelp')], [volume(w.partsVol, u), mat(s.material)],
            ...(printed ? [] : [[mass(w.stock, u), t('export.nSheets', { count: plan.sheets }), t('export.w.stockHelp')], [area(w.buy, u), t('export.w.buy'), t('export.w.buyHelp')]] as [string, string, string][]),
            ...(w.rods.n ? [[mass(w.rodMass, u), t('export.nDowels', { count: w.rods.n })], [mass(w.assembled, u), t('export.w.assembled')]] as [string, string][] : []),
          ]} />
          <Stats items={[
            [String(n.parts), t('export.st.parts')], [String(different(plan)), t('export.st.different'), t('export.st.differentHelp')],
            ...(plan.sheet_usage != null ? [[`${Math.round(plan.sheet_usage * 100)}%`, t('export.st.used')]] as [string, string][] : []),
            ...(plan.coverage != null ? [[`${Math.round(plan.coverage * 100)}%`, t('export.st.covered'), t('export.st.coveredHelp')]] as [string, string, string][] : []),
            [plan.bbox.map(v => +inU(v, u).toPrecision(3)).join(' × '), t('export.st.model', { unit: u })],
          ]} />
          <details className="group rounded-md border px-3 py-2 text-sm">
            <summary className="cursor-pointer font-medium">{t('export.legend')}</summary>
            <p className="pt-2 text-xs whitespace-pre-line text-muted-foreground">{legend.replace(/ · /g, '\n')}{s.label_style === 'code' ? `\n${t('export.puzzle')}` : ''}</p>
          </details>

          {fit && (
            <Step n={1} title={printed ? t('export.fit.titlePrint') : mix ? t('export.fit.titleMix') : t('export.fit.titleCut')} help={printed ? t('export.fit.whatPrint') : t('export.fit.whatCut')}>
              {printed
                ? <File main href={`${base}/fit?${fq}`}>{t('export.fit.print')}</File>
                : <>
                  <File main href={`${base}/fitcut?fmt=svg,dxf&labels=${L}&step=${step}${U}`}>{t('export.fit.cut', { what: t(mode === 'stacked' && pa.connect !== 'tab' ? 'export.fit.holes' : 'export.fit.offsets') })}</File>
                  {mix && <File href={`${base}/standoffs?fit=1`}>{t('export.fit.standoffs', { count: got?.fit_standoffs ?? nso })}</File>}
                  {!(s.tool_d > 0) && <File href={`${base}/kerftest?fmt=svg,dxf&labels=${L}${U}`} use={t('export.fit.kerfUse')}>{t('export.fit.kerf')}</File>}
                  <File href={`${base}/fitcut?fmt=pdf&labels=${L}&step=${step}${U}`}>{t('export.fit.pdf')}</File>
                </>}
              <Num label={t('export.fit.step', { unit: u })} value={inU(step, u)} onChange={v => setStep(toMM(v, u) || 0.1)} />
            </Step>
          )}

          <Step n={fit ? 2 : 1} title={printed ? t('export.files.titlePrint') : t('export.files.title')}>
            {printed
              ? <File main href={`${base}/proto?${pq}`} use={t('export.files.printUse')}>{t('export.files.print')}{got?.print_set ? ` · ${setNames(got.print_set)}` : ''}</File>
              : <>
                <File main href={`${base}/export?fmt=svg,dxf&labels=${L}&key=${K}&grouped=${G}${U}`} use={t('export.files.mainUse', { key: key ? t('export.files.andKey') : '' })}>{KIND} · {t('export.files.main')}</File>
                <div className="grid gap-2 rounded-md border p-3">
                  <Toggle label={t('export.files.labels')} on={labels} set={setLabels} />
                  <Toggle label={t('export.files.grouped')} on={grouped} set={setGrouped} />
                  <Toggle label={t('export.files.key')} on={key} set={setKey} />
                </div>
                <File href={`${base}/export?fmt=pdf&labels=${L}&key=${K}&grouped=${G}${U}`} use={t('export.files.pdfUse')}>{t('export.files.pdf')}</File>
                <File href={`${base}/export?fmt=eps&labels=${L}&key=${K}${U}`} use={t('export.files.epsUse')}>{t('export.files.eps')}</File>
                <File href={`${base}/export?fmt=svg,dxf&labels=${L}&key=${K}&per_piece=1&grouped=${G}${U}`} use={t('export.files.pieceUse')}>{t('export.files.piece')}</File>
              </>}
            {mix && <File main href={`${base}/standoffs`} use={t('export.files.standoffsUse')}>{t('export.kind.printer')} · {t('export.files.standoffs', { count: nso })}</File>}
            {printed && prOpts}
            {printed && <p className="text-xs text-muted-foreground">{t('export.files.slicer', { material: mat(s.material), first: len(0.2) })}</p>}
          </Step>

          <Step n={fit ? 3 : 2} title={t('export.build.title')} help={t('export.build.help')}>
            <div className="grid gap-1">
              <Button variant="default" size="sm" className="h-auto min-h-8 cursor-pointer justify-start py-1.5 text-left whitespace-normal" disabled={building}
                onClick={async () => {
                  setBuilding(true); setGuideErr('')
                  try { const { openGuide } = await import('@/lib/guide'); await openGuide({ plan: plan as never, mode, ...guide, printed, len: mm => `${+inU(mm, u).toFixed(u === 'mm' ? 1 : 2)} ${u}`, t, lang: i18n.language }) }
                  catch (e) { setGuideErr(t('guide.failed', { why: (e as Error).message })) } finally { setBuilding(false) }
                }}>
                {building ? <LoaderCircle className="animate-spin" /> : <BookOpen />}{building ? t('guide.building') : t('guide.button')}
              </Button>
              <p className={guideErr ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'} role={guideErr ? 'alert' : undefined}>{guideErr || t('guide.use')}</p>
            </div>
            <File href={`${base}/key?units=${u}`}>{t('export.build.key', { what: t(nso ? 'export.build.standoff' : w.rods.n ? (printed ? 'export.build.pin' : 'export.build.dowel') : 'export.build.part') })}</File>
            {!printed && <>
              <File href={`${base}/proto?${pq}`} use={t('export.build.protoUse')}>{t('export.build.proto')}</File>
              {fit && <File href={`${base}/fit?${fq}`}>{t('export.build.protoFit')}</File>}
            </>}
            {!printed && prOpts}
          </Step>

          <section className="grid gap-2" aria-label={t('export.more.title')}>
            <h3 className="text-sm font-semibold">{t('export.more.title')}</h3>
            <File href={`${base}/stl`} use={t('export.more.stlUse')}>{t('export.more.stl')}</File>
            <File href={`${base}/step`} use={t('export.more.stepUse')}>{t('export.more.step')}</File>
            {!document.documentElement.dataset.static && <File href={`${base}/step?body=1`} use={t('export.more.bodyUse')}>{t('export.more.body')}</File>}
            {!document.documentElement.dataset.static && mode === 'folded' && <p className="text-xs text-amber-600 dark:text-amber-400">{t('export.more.bodyFolded')}</p>}
            <File href={`jobs/${CLIENT}/${job}/plan.json`} use={t('export.more.planUse')}>plan.json</File>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Step({ n, title, help, children }: { n: number; title: string; help?: string; children: ReactNode }) {
  return (
    <section className="grid gap-2" aria-label={title}>
      <Separator />
      <h3 className="flex items-center gap-2 pt-2 text-sm font-semibold">
        <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{n}</span>{title}
        {help && <Tooltip><TooltipTrigger asChild><Info className="size-3.5 cursor-help text-muted-foreground" aria-label={help} /></TooltipTrigger><TooltipContent className="max-w-xs">{help}</TooltipContent></Tooltip>}
      </h3>
      {children}
    </section>
  )
}

// a file: its button, and what it is for (written under the main one, in a tooltip for the others)
function File({ href, main, use, children }: { href: string; main?: boolean; use?: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-1">
        <Button asChild variant={main ? 'default' : 'outline'} size="sm" className="h-auto min-h-8 flex-1 cursor-pointer justify-start py-1.5 text-left whitespace-normal">
          <a href={href} download>{main ? <Download /> : <FileDown />}{children}</a>
        </Button>
        {use && !main && <Tooltip><TooltipTrigger asChild><Button variant="ghost" size="icon" className="size-7 shrink-0 cursor-help" aria-label={use}><Info /></Button></TooltipTrigger><TooltipContent className="max-w-xs">{use}</TooltipContent></Tooltip>}
      </div>
      {use && main && <p className="text-xs text-muted-foreground">{use}</p>}
    </div>
  )
}

function Stats({ items }: { items: ([string, string] | [string, string, string])[] }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map(([v, k, help]) => (
        <div key={k} className="rounded-md border p-2">
          <dd className="font-mono text-sm font-semibold tabular-nums">{v}</dd>
          <dt className="text-xs text-muted-foreground">{help ? <Tooltip><TooltipTrigger asChild><span className="cursor-help underline decoration-dotted">{k}</span></TooltipTrigger><TooltipContent className="max-w-xs">{help}</TooltipContent></Tooltip> : k}</dt>
        </div>
      ))}
    </dl>
  )
}

function Toggle({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  const id = `x_${label.replace(/\W+/g, '_')}`
  return <div className="flex items-center gap-2"><Switch id={id} checked={on} onCheckedChange={set} /><Label htmlFor={id} className="text-sm">{label}</Label></div>
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = `n_${label.replace(/\W+/g, '_')}`
  return (
    <div className="grid gap-1">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} type="number" step="any" min={0} className="h-8" defaultValue={value} onBlur={e => onChange(+e.target.value)} onKeyDown={e => { if (e.key === 'Enter') onChange(+e.currentTarget.value) }} />
    </div>
  )
}
