import { useStore } from '@nanostores/react'
import { useMemo } from 'react'

import type { SessionInfo } from '@/hermes'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { MessageCircle, Plus } from '@/lib/icons'
import { normalizeSessionSource } from '@/lib/session-source'
import { $hiddenSidebarAgents } from '@/store/agent-sidebar-preferences'
import { $sidebarStatusFilter } from '@/store/layout'
import { $newChatProfile } from '@/store/profile'
import { $sessionsLoading, sessionOwnerRouteFromRow } from '@/store/session'
import { $sessionDotStateById } from '@/store/session-dot-state'
import { $focusedStoredSessionId } from '@/store/session-focus'
import { canOpenSessionOwner } from '@/store/session-owner-open'
import { $sidebarEffectiveHideMessaging } from '@/store/sidebar-messaging'

import { filterPortalSessions } from './portal/portal-session-filter'
import { openProvisionalChat, useProvisionalChats } from './provisional-chats'
import { sessionRowKey } from './simplified-session-identity'
import { useFocusedOwner } from './simplified-session-list'
import { useSidebarSessionCandidates } from './use-sidebar-session-candidates'
import { sessionAgentKey, useSimplifiedOwner } from './use-simplified-agents'
import { useSidebarPinRows } from './use-simplified-pin-writes'

interface Props {
  onNewChat: () => void
  onResumeSession: (id: string, row: SessionInfo) => void
}

export function GlobalNavChats({ onNewChat, onResumeSession }: Props) {
  const { t } = useI18n()
  const owner = useSimplifiedOwner()
  const pins = useSidebarPinRows(owner)
  const saved = useSidebarSessionCandidates(owner, pins)
  const drafts = useProvisionalChats()
  const hiddenAgents = useStore($hiddenSidebarAgents)
  const hideMessaging = useStore($sidebarEffectiveHideMessaging)
  const filter = useStore($sidebarStatusFilter)
  const dots = useStore($sessionDotStateById)
  const loading = useStore($sessionsLoading)
  const isSelected = useFocusedOwner(useStore($focusedStoredSessionId))
  const rows = useMemo(() => {
    const chats = saved.filter(row => !row.archived && normalizeSessionSource(row.source) !== 'cron')
    const visible = filterPortalSessions(chats, filter, dots, hideMessaging)
    return [...(filter.length ? [] : drafts), ...visible].filter(row => !hiddenAgents.includes(sessionAgentKey(row, owner)))
  }, [saved, drafts, hiddenAgents, owner, filter, dots, hideMessaging])

  function openChat(row: SessionInfo) {
    if (row.provisional) {
      openProvisionalChat(row.id)
    } else if (canOpenSessionOwner(row.id, sessionOwnerRouteFromRow(row))) {
      onResumeSession(row.id, row)
    }
  }

  return (
    <section aria-label={t.simplifiedAgents.chats} className="smpl-nav-chats">
      <div className="smpl-nav-chats-heading">
        <span>{t.simplifiedAgents.chats}</span>
        <button
          aria-label={t.sidebar.nav['new-session']}
          onClick={() => {
            $newChatProfile.set(null)
            onNewChat()
          }}
          title={t.sidebar.nav['new-session']}
          type="button"
        >
          <Plus aria-hidden size={15} />
        </button>
      </div>
      {rows.map(row => {
        const title = sessionTitle(row)
        return (
          <button
            aria-current={isSelected(row) ? 'page' : undefined}
            className="smpl-nav-chat"
            key={sessionRowKey(row)}
            onClick={() => openChat(row)}
            title={title}
            type="button"
          >
            <MessageCircle aria-hidden size={15} />
            <span>{title}</span>
          </button>
        )
      })}
      {!rows.length && !loading && <p>{t.sidebar.noSessions}</p>}
    </section>
  )
}
