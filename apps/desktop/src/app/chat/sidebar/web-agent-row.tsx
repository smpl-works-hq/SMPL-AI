import { useStore } from '@nanostores/react'
import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, isOverlayView, NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { findGroupOfPane } from '@/components/pane-shell/tree/model'
import { $layoutTree } from '@/components/pane-shell/tree/store'
import { hostHas } from '@/lib/host-capabilities'
import { openRouteTile, ROUTE_TILE_PREFIX } from '@/store/route-tiles'
import { $selectedStoredSessionId } from '@/store/session'
import { DOTS, MUSE_AI, WEB_AGENTS, type WebAgent } from '@/store/web-agents'

export function useWebAgents() {
  const muse = useStore(MUSE_AI.enabled)
  const dots = useStore(DOTS.enabled)
  if (!hostHas('webviewPreview')) return []
  return WEB_AGENTS.filter(agent => agent === MUSE_AI ? muse : dots)
}

export function WebAgentRow({ agent, onPick }: { agent: WebAgent; onPick?: () => void }) {
  const paneId = ROUTE_TILE_PREFIX + ':' + agent.path
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const tree = useStore($layoutTree)
  const active = tree && findGroupOfPane(tree, paneId)?.active === paneId && !isOverlayView(appViewForPath(pathname))
  const open = () => {
    if (onPick) {
      onPick()
    } else if (isOverlayView(appViewForPath(pathname))) {
      const id = $selectedStoredSessionId.get()
      void navigate(id ? sessionRoute(id) : NEW_CHAT_ROUTE)
    }
    openRouteTile(agent.path, 'center')
  }

  return (
    <button aria-current={active ? 'page' : undefined} className="smpl-nav-chat smpl-web-agent" onClick={open} type="button">
      <span>{agent.label}</span>
    </button>
  )
}
