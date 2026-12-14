import { useStore } from '@nanostores/react'
import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, isOverlayView, NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { findGroupOfPane } from '@/components/pane-shell/tree/model'
import { $layoutTree } from '@/components/pane-shell/tree/store'
import { hostHas } from '@/lib/host-capabilities'
import { Globe } from '@/lib/icons'
import { $museAiEnabled, MUSE_AI_LABEL, MUSE_AI_PATH } from '@/store/muse-ai'
import { openRouteTile, ROUTE_TILE_PREFIX } from '@/store/route-tiles'
import { $selectedStoredSessionId } from '@/store/session'

export const useMuseAiVisible = () => useStore($museAiEnabled) && hostHas('webviewPreview')

const paneId = ROUTE_TILE_PREFIX + ':' + MUSE_AI_PATH

export function MuseAiAgent({ onPick }: { onPick?: () => void }) {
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
    openRouteTile(MUSE_AI_PATH, 'center')
  }

  return (
    <button aria-pressed={Boolean(active)} className="smpl-muse-agent" onClick={open} type="button">
      <Globe aria-hidden size={16} />
      <span>{MUSE_AI_LABEL}</span>
    </button>
  )
}
