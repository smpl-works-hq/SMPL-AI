import { useStore } from '@nanostores/react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { useI18n } from '@/i18n'
import { hostHas } from '@/lib/host-capabilities'
import { closeRouteTile } from '@/store/route-tiles'
import { DOTS, type WebAgent } from '@/store/web-agents'

import { showDotsConversation, type DotsGuest } from './dots-conversation'

export function WebAgentPage({ agent }: { agent: WebAgent }) {
  const enabled = useStore(agent.enabled) && hostHas('webviewPreview')
  const host = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const { t } = useI18n()

  useEffect(() => {
    if (!enabled) {
      closeRouteTile(agent.path)
      return
    }
    if (failed || !host.current) return

    // A standalone website, without the preview's address bar, agent tools or preload.
    // Chromium owns sign-in cookies and site storage across tab closes and app restarts.
    const view = document.createElement('webview')
    view.className = 'flex h-full w-full flex-1'
    view.setAttribute('aria-label', agent.label)
    view.setAttribute('partition', agent.partition)
    view.setAttribute('webpreferences', 'contextIsolation=yes,nodeIntegration=no,sandbox=yes')
    const fail = () => setFailed(true)
    const detach = agent === DOTS ? showDotsConversation(view as DotsGuest, fail) : undefined
    view.setAttribute('src', agent.url)
    const onFailure = (event: Event) => {
      const { errorCode, isMainFrame } = event as Event & { errorCode: number; isMainFrame: boolean }
      if (isMainFrame && errorCode !== -3) fail()
    }
    view.addEventListener('did-fail-load', onFailure)
    view.addEventListener('render-process-gone', fail)
    host.current.appendChild(view)
    return () => {
      view.removeEventListener('did-fail-load', onFailure)
      view.removeEventListener('render-process-gone', fail)
      detach?.()
      view.remove()
    }
  }, [agent, enabled, failed])

  if (!enabled) return null
  if (failed) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3" role="alert">
        <p>{agent.label} · {t.errors.genericFailure}</p>
        <Button onClick={() => setFailed(false)}>{t.common.retry}</Button>
      </div>
    )
  }
  return <div className="flex h-full min-h-0 w-full" ref={host} />
}
