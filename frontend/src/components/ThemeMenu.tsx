import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { setTheme, type Theme, useResolvedTheme, useTheme } from '@/lib/theme'

const ICON = { light: Sun, dark: Moon, system: Monitor }

// The theme: light, dark or the system's, from the header's right end.
export function ThemeMenu() {
  const { t } = useTranslation()
  const theme = useTheme(), shown = useResolvedTheme()
  const Now = theme === 'system' ? Monitor : ICON[shown]
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 cursor-pointer" aria-label={t('theme.label')}><Now /></Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{t('theme.label')}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup value={theme} onValueChange={v => setTheme(v as Theme)}>
          {(['light', 'dark', 'system'] as const).map(k => {
            const I = ICON[k]
            return <DropdownMenuRadioItem key={k} value={k} className="cursor-pointer"><I />{t(`theme.${k}`)}</DropdownMenuRadioItem>
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
