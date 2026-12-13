import { LOCAL_CONNECTION_ID } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useMemo } from 'react'

import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, isOverlayView, NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { $sidebarChats } from '@/components/pane-shell/tree/store'
import type { SessionInfo } from '@/hermes'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { MessageCircle } from '@/lib/icons'
import { normalizeSessionSource } from '@/lib/session-source'
import { $hiddenSidebarAgents } from '@/store/agent-sidebar-preferences'
import { $sidebarStatusFilter } from '@/store/layout'
import { $connectionsRegistry } from '@/store/connection-registry-state'
import { $localFolderProjects, groupFolderChats } from '@/store/local-folder-projects'
import { $activeGatewayProfile, type AgentProfileRoute } from '@/store/profile'
import { $connection, $selectedStoredSessionId, $sessionProfilesTruncated, $sessionsLoading, sessionOwnerRouteFromRow } from '@/store/session'
import { $sessionDotStateById } from '@/store/session-dot-state'
import { $focusedStoredSessionId } from '@/store/session-focus'
import { canOpenSessionOwner } from '@/store/session-owner-open'
import { $sidebarEffectiveHideMessaging } from '@/store/sidebar-messaging'

import { AddFolderProject, FolderProjectRow } from './local-folder-projects'
import { filterPortalSessions } from './portal/portal-session-filter'
import { openProvisionalChat, useProvisionalChats } from './provisional-chats'
import { sessionRowKey } from './simplified-session-identity'
import { useFocusedOwner } from './simplified-session-list'
import { useSidebarSessionCandidates } from './use-sidebar-session-candidates'
import { sessionAgentKey, useSimplifiedOwner } from './use-simplified-agents'
import { useSidebarPinRows } from './use-simplified-pin-writes'

interface Props {
  onNewProjectChat: (path: string | undefined, owner: AgentProfileRoute, projectId: string) => void
  onLoadMore: () => Promise<void> | void
  onResumeSession: (id: string, row: SessionInfo) => void
}

export function GlobalNavChats({ onNewProjectChat, onLoadMore, onResumeSession }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const showLooseChats = useStore($sidebarChats) === true
  const projects = useStore($localFolderProjects)
  const registry = useStore($connectionsRegistry)
  const connection = useStore($connection)
  const truncated = useStore($sessionProfilesTruncated)
  const owner = useSimplifiedOwner()
  const localConnections = useMemo(() => new Set([
    LOCAL_CONNECTION_ID, ...(registry?.connections.filter(item => item.kind === 'local').map(item => item.id) ?? [])
  ]), [registry])
  const localServing = owner ? localConnections.has(owner) : connection?.mode !== 'remote'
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
    return [...(filter.length ? [] : drafts), ...visible]
  }, [saved, drafts, filter, dots, hideMessaging])
  const { grouped, loose } = useMemo(
    () => groupFolderChats(projects, rows, owner, localConnections, localServing),
    [projects, rows, owner, localConnections, localServing]
  )
  const recent = loose.filter(row => !hiddenAgents.includes(sessionAgentKey(row, owner)))

  function uncoverChat() {
    if (isOverlayView(appViewForPath(pathname))) {
      const main = $selectedStoredSessionId.get()
      void navigate(main ? sessionRoute(main) : NEW_CHAT_ROUTE)
    }
  }

  function startProjectChat(id: string, path?: string) {
    uncoverChat()
    onNewProjectChat(path, {
      connectionId: localServing && owner ? owner : LOCAL_CONNECTION_ID,
      profile: localServing ? $activeGatewayProfile.get() || 'default' : 'default'
    }, id)
  }

  function openChat(row: SessionInfo) {
    if (row.provisional) {
      uncoverChat()
      openProvisionalChat(row.id)
    } else if (canOpenSessionOwner(row.id, sessionOwnerRouteFromRow(row))) {
      uncoverChat()
      onResumeSession(row.id, row)
    }
  }

  function renderChat(row: SessionInfo) {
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
  }

  return (
    <>
      <section aria-label={t.sidebar.projects.sectionLabel} className="smpl-nav-chats">
        <div className="smpl-nav-chats-heading"><span>{t.sidebar.projects.sectionLabel}</span><AddFolderProject /></div>
        {projects.map(project => {
          const chats = grouped.get(project.id) ?? []
          return (
            <FolderProjectRow count={chats.length} key={project.id} onNewChat={path => startProjectChat(project.id, path)} project={project}>
              {chats.map(renderChat)}
            </FolderProjectRow>
          )
        })}
      </section>
      {showLooseChats && (
        <section aria-label={t.simplifiedAgents.chats} className="smpl-nav-chats">
          <div className="smpl-nav-chats-heading">{t.simplifiedAgents.chats}</div>
          {recent.map(renderChat)}
          {!recent.length && !loading && <p>{t.sidebar.noSessions}</p>}
        </section>
      )}
      {(projects.length > 0 || showLooseChats) && Object.values(truncated).some(Boolean) && (
        <button className="smpl-nav-chat" disabled={loading} onClick={() => void onLoadMore()} type="button">{t.sidebar.loadMore}</button>
      )}
    </>
  )
}
