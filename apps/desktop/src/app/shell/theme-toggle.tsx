import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import { Moon, Sun } from '@/lib/icons'
import { useTheme } from '@/themes/context'

/** One profile preference for the window controls, the chat header and Appearance. */
export function ThemeToggle({ className }: { className: string }) {
  const { t } = useI18n()
  const { renderedMode, setMode } = useTheme()
  const next = renderedMode === 'dark' ? 'light' : 'dark'
  const Icon = next === 'light' ? Sun : Moon
  const label = `${t.commandCenter.changeColorMode.replace(/…$/, '')} · ${t.settings.modeOptions[next].label}`

  return (
    <Tip label={label} placement="toolbar">
      <button
        aria-label={label}
        className={`${className} [-webkit-app-region:no-drag]`}
        data-slot="smpl-theme-toggle"
        onClick={() => setMode(next)}
        onPointerDown={event => event.stopPropagation()}
        type="button"
      >
        <Icon aria-hidden size="1.0625rem" strokeWidth={1.75} />
      </button>
    </Tip>
  )
}
