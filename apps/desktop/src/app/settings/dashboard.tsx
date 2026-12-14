import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { useI18n } from '@/i18n'
import { ChevronLeft, ChevronRight, ExternalLink, RefreshCw, Settings2, X } from '@/lib/icons'
import { admitPreviewExternalUrl, PREVIEW_EXTERNAL_CHANNEL } from '@/lib/preview-external'

import { SETTINGS_ROUTE } from '../routes'
import { useSettingsHomeCopy } from './settings-home-copy'

import './dashboard.css'

interface DashboardGuest extends HTMLElement {
  getWebContentsId(): number
  canGoBack(): boolean
  canGoForward(): boolean
  goBack(): void
  goForward(): void
  reload(): void
}

export function Dashboard() {
  const { t } = useI18n()
  const copy = useSettingsHomeCopy()
  const navigate = useNavigate()
  const host = useRef<HTMLDivElement>(null)
  const guest = useRef<DashboardGuest | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [popup, setPopup] = useState<URL | null>(null)
  const [history, setHistory] = useState({ back: false, forward: false })

  useEffect(() => {
    const open = window.hermesDesktop?.openLocalDashboard
    if (!host.current || !open) {
      setState('error')
      return
    }

    // Only the isolated guest receives the original dashboard. Its web app owns every
    // route, style, plugin, profile change, and API call, just as in an ordinary tab.
    const view = document.createElement('webview') as DashboardGuest
    guest.current = view
    view.setAttribute('partition', 'persist:smpl-dashboard')
    view.setAttribute('webpreferences', 'contextIsolation=yes,nodeIntegration=no,sandbox=yes')
    view.setAttribute('src', 'about:blank')
    setPopup(null)
    setState('loading')
    setHistory({ back: false, forward: false })

    const fail = () => {
      if (guest.current === view) setState('error')
    }
    const start = async () => {
      try {
        if (!(await open(view.getWebContentsId()))) fail()
      } catch {
        fail()
      }
    }
    const navigated = (event: Event) => {
      const url = (event as Event & { url?: string }).url
      if (!url || url === 'about:blank') return
      setPopup(null)
      setHistory({ back: view.canGoBack(), forward: view.canGoForward() })
      if (new URL(url).pathname !== '/webapp/launch') setState('ready')
    }
    const loadFailed = (event: Event) => {
      const { errorCode, isMainFrame } = event as Event & { errorCode: number; isMainFrame: boolean }
      if (isMainFrame && errorCode !== -3) fail()
    }
    const external = (event: Event) => {
      const { args, channel } = event as Event & { args?: unknown[]; channel?: string }
      const url = String(args?.[0] ?? '')
      if (!admitPreviewExternalUrl(url)) return
      if (channel === PREVIEW_EXTERNAL_CHANNEL) {
        void window.hermesDesktop?.openExternal?.(url)
      } else if (channel === 'smpl-dashboard-popup') {
        const destination = new URL(url)
        if (!destination.username && !destination.password) setPopup(destination)
      }
    }
    view.addEventListener('dom-ready', start, { once: true })
    view.addEventListener('did-navigate', navigated)
    view.addEventListener('did-navigate-in-page', navigated)
    view.addEventListener('did-fail-load', loadFailed)
    view.addEventListener('render-process-gone', fail)
    view.addEventListener('ipc-message', external)
    host.current.appendChild(view)

    return () => {
      guest.current = null
      view.removeEventListener('dom-ready', start)
      view.removeEventListener('did-navigate', navigated)
      view.removeEventListener('did-navigate-in-page', navigated)
      view.removeEventListener('did-fail-load', loadFailed)
      view.removeEventListener('render-process-gone', fail)
      view.removeEventListener('ipc-message', external)
      view.remove()
    }
  }, [attempt])

  useEffect(() => {
    if (state !== 'loading') return
    const timeout = window.setTimeout(() => setState('error'), 90000)
    return () => window.clearTimeout(timeout)
  }, [state, attempt])

  return (
    <section aria-label={copy.dashboardLabel} className="smpl-dashboard">
      <div className="smpl-dashboard-toolbar">
        <button type="button" onClick={() => void navigate(SETTINGS_ROUTE)}>
          <Settings2 size={16} aria-hidden />
          {t.commandCenter.settings}
        </button>
        <button
          type="button"
          aria-label={t.preview.web.goBack}
          title={t.preview.web.goBack}
          disabled={!history.back || state !== 'ready'}
          onClick={() => guest.current?.goBack()}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t.preview.web.goForward}
          title={t.preview.web.goForward}
          disabled={!history.forward || state !== 'ready'}
          onClick={() => guest.current?.goForward()}
        >
          <ChevronRight size={16} aria-hidden />
        </button>
        <button
          type="button"
          aria-label={t.common.refresh}
          title={t.common.refresh}
          disabled={state !== 'ready'}
          onClick={() => guest.current?.reload()}
        >
          <RefreshCw size={15} aria-hidden />
        </button>
        {popup && state === 'ready' && (
          <>
            <button
              type="button"
              className="smpl-dashboard-link"
              onClick={() => {
                void window.hermesDesktop?.openExternal?.(popup.href)
                setPopup(null)
              }}
            >
              <ExternalLink size={15} aria-hidden />
              <span className="truncate">
                {t.preview.openInBrowser} · {popup.origin}
              </span>
            </button>
            <button type="button" aria-label={t.common.close} onClick={() => setPopup(null)}>
              <X size={15} aria-hidden />
            </button>
          </>
        )}
      </div>
      <div className="smpl-dashboard-viewport">
        <div className="smpl-dashboard-guest" ref={host} />
        {state === 'loading' && (
          <div className="smpl-dashboard-status" role="status">
            {t.common.loading}
          </div>
        )}
        {state === 'error' && (
          <div className="smpl-dashboard-status" role="alert">
            {copy.dashboardError}
            <button type="button" onClick={() => setAttempt(n => n + 1)}>
              {t.common.retry}
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
