import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bug, Camera, CircleHelp, ExternalLink, Footprints, Sparkles } from 'lucide-react'
import { startTour } from '@/components/Tour'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { askFeedback, LINKS } from '@/lib/feedback'
import { md2html, news, unseen, type Version } from '@/lib/news'

// The header's help: what is new, report a problem, show what you made, and where people who cut with Lamina talk.
// What's new opens itself once when this browser has not seen the newest version (lib/news.ts)
export function HelpMenu() {
  const { t } = useTranslation()
  const [shown, setShown] = useState<Version[] | null>(null)
  const show = async (n?: number) => { const vs = await news(); if (vs.length) setShown(vs.slice(0, n ?? vs.length)) }
  useEffect(() => { unseen().then(n => { if (n) show(n) }) }, [])
  return (
    <>
      <DropdownMenu>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="cursor-pointer" aria-label={t('help.menu')} data-tour="help"><CircleHelp /></Button></DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>{t('help.menu')}</TooltipContent>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem className="cursor-pointer" onSelect={() => setTimeout(startTour, 150)}><Footprints />{t('help.tour')}</DropdownMenuItem>
          <DropdownMenuItem className="cursor-pointer" onSelect={() => show()}><Sparkles />{t('help.news')}</DropdownMenuItem>
          <DropdownMenuItem className="cursor-pointer" onSelect={() => askFeedback('bug')}><Bug />{t('help.report')}</DropdownMenuItem>
          <DropdownMenuItem className="cursor-pointer" onSelect={() => askFeedback('made')}><Camera />{t('help.made')}</DropdownMenuItem>
          <DropdownMenuSeparator />
          {(Object.keys(LINKS) as (keyof typeof LINKS)[]).map(k => (
            <DropdownMenuItem key={k} asChild className="cursor-pointer">
              <a href={LINKS[k]} target="_blank" rel="noopener"><ExternalLink />{t(`help.${k}`)}</a>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={!!shown} onOpenChange={o => { if (!o) setShown(null) }}>
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{shown?.length === 1 ? t('help.newsIn', { v: shown[0].v }) : t('help.news')}</DialogTitle>
            <DialogDescription>{t('help.newsHelp')}</DialogDescription>
          </DialogHeader>
          {/* the notes are this repo's own CHANGELOG.md, every character escaped by md2html */}
          <div className="news -mx-1 overflow-y-auto px-1 text-sm [&_a]:underline [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_h4]:mt-3 [&_h4]:font-semibold [&_h5]:mt-4 [&_h5]:text-base [&_h5]:font-semibold [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-md [&_li]:my-1 [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: (shown ?? []).map(s => (shown!.length > 1 ? `<h5>${md2html(t('help.version', { v: s.v })).replace(/^<p>|<\/p>$/g, '')}</h5>` : '') + md2html(s.body)).join('') }} />
        </DialogContent>
      </Dialog>
    </>
  )
}
