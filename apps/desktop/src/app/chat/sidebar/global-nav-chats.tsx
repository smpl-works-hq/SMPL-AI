import { LOCAL_CONNECTION_ID } from '@hermes/shared'
import { useStore } from '@nanostores/react'
import { useMemo, useState } from 'react'

import { useLocation, useNavigate } from 'react-router'

import { appViewForPath, isOverlayView, NEW_CHAT_ROUTE, sessionRoute } from '@/app/routes'
import { $sidebarChats } from '@/components/pane-shell/tree/store'
import type { SessionInfo } from '@/hermes'
import { useI18n } from '@/i18n'
import { sessionTitle } from '@/lib/chat-runtime'
import { normalizeSessionSource } from '@/lib/session-source'
import { $hiddenSidebarAgents } from '@/store/agent-sidebar-preferences'
import { $pinnedSessionIds, $sidebarStatusFilter } from '@/store/layout'
import { $connectionsRegistry } from '@/store/connection-registry-state'
import { $localFolderProjects, groupFolderChats, localChatKey, type LocalFolderProject } from '@/store/local-folder-projects'
import { $activeGatewayProfile, type AgentProfileRoute } from '@/store/profile'
import { $connection, $selectedStoredSessionId, $sessionProfilesTruncated, $sessionsLoading, sessionOwnerRouteFromRow } from '@/store/session'
import { $unconfirmedPinWrites } from '@/store/session-pin-sync'
import { $sessionDotStateById, sessionStatusBucket } from '@/store/session-dot-state'
import { $focusedStoredSessionId } from '@/store/session-focus'
import { canOpenSessionOwner } from '@/store/session-owner-open'
import { $sidebarEffectiveHideMessaging } from '@/store/sidebar-messaging'

import {
  FolderProjectRow, ProjectHeading, ProjectSection, ProjectSettings, type ProjectSort, type ProjectFilter
} from './local-folder-projects'
import { ProjectChatRow, type ProjectChatActions } from './project-chat-row'
import { filterPortalSessions } from './portal/portal-session-filter'
import { openProvisionalChat, useProvisionalChats } from './provisional-chats'
import { simplifiedPins, ambiguousSessionIds } from './simplified-session-model'
import { sessionRowKey, useAmbientOwnerConnectionId } from './simplified-session-identity'
import { useFocusedOwner } from './simplified-session-list'
import { useSidebarSessionCandidates } from './use-sidebar-session-candidates'
import { sessionAgentKey, useSimplifiedOwner } from './use-simplified-agents'
import { useSimplifiedPinWrites } from './use-simplified-pin-writes'

const noop = () => {}

interface Props {
  actions?: ProjectChatActions
  onNewProjectChat: (path: string | undefined, owner: AgentProfileRoute, projectId: string) => void
  onLoadMore: () => Promise<void> | void
  onResumeSession: (id: string, row: SessionInfo) => void
}

export function GlobalNavChats({ actions, onNewProjectChat, onLoadMore, onResumeSession }: Props) {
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
  const [sort, setSort] = useState<ProjectSort>('updated')
  const [view, setView] = useState<ProjectFilter>('all')
  const [creating, setCreating] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [folded, setFolded] = useState(new Set<string>())
  const allFolded = projects.length > 0 && projects.every(project => folded.has(project.id))
  const pinWrites = useSimplifiedPinWrites(owner, actions?.onRetrySessions ?? noop)
  const saved = useSidebarSessionCandidates(owner, pinWrites.rows)
  const ambient = useAmbientOwnerConnectionId()
  const pinIds = useStore($pinnedSessionIds)
  const pending = useStore($unconfirmedPinWrites)
  const pinned = useMemo(() => new Set(simplifiedPins(saved, pinIds, pending, pinWrites.value, ambient)
    .map(row => sessionRowKey(row))), [saved, pinIds, pending, pinWrites.value, ambient])
  const ambiguous = useMemo(() => ambiguousSessionIds(saved, ambient), [saved, ambient])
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

  function isPinned(row: SessionInfo) {
    return pinned.has(sessionRowKey(row))
  }

  function isUnread(row: SessionInfo) {
    return row.unread === true || dots[row.id] === 'unread'
  }

  function matches(row: SessionInfo) {
    if (view === 'pinned') return isPinned(row)
    if (view === 'unread') return isUnread(row)
    if (view === 'working') return sessionStatusBucket(dots[row.id] ?? (row.is_active ? 'working' : 'idle')) === 'working'
    return true
  }

  function compare(a: SessionInfo, b: SessionInfo) {
    const priority = Number(isPinned(b)) - Number(isPinned(a))
    if (priority) return priority
    if (sort === 'name') return sessionTitle(a).localeCompare(sessionTitle(b))
    return sort === 'created' ? b.started_at - a.started_at : b.last_active - a.last_active
  }

  function renderChat(row: SessionInfo, project?: LocalFolderProject) {
    const key = sessionRowKey(row)
    const title = sessionTitle(row)
    const button = (
      <button
        aria-current={isSelected(row) ? 'page' : undefined}
        className="smpl-nav-chat"
        data-unread={isUnread(row) || undefined}
        key={key}
        onClick={() => openChat(row)}
        title={title}
        type="button"
      >
        <span>{title}</span>
      </button>
    )
    if (!actions || row.provisional || ambiguous.has(row.id)) return button
    const source = row.connection_id || owner
    return (
      <ProjectChatRow key={key} row={row} title={title} project={project} actions={actions}
        chatKey={(source ? localConnections.has(source) : localServing) ? localChatKey(row, owner) : undefined}
        pinned={isPinned(row)} pinWrites={pinWrites}>
        {button}
      </ProjectChatRow>
    )
  }

  return (
    <>
      <section aria-label={t.sidebar.projects.sectionLabel} className="smpl-nav-chats">
        <ProjectHeading collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)}
          onCreate={() => setCreating(true)} sort={sort} filter={view} onSort={setSort} onFilter={setView}
          folded={allFolded} toggleAll={() => {
            setCollapsed(false)
            setFolded(new Set(allFolded ? [] : projects.map(project => project.id)))
          }} />
        {creating && <ProjectSettings onClose={() => setCreating(false)} onSaved={() => setCollapsed(false)} />}
        {!collapsed && projects.map(project => {
          const chats = (grouped.get(project.id) ?? []).filter(matches).sort(compare)
          const sections = project.sections ?? []
          const sectionIds = new Map(sections.flatMap(s => s.chats.map(key => [key, s.id] as const)))
          const lists = new Map<string | undefined, SessionInfo[]>()
          for (const chat of chats) {
            const id = sectionIds.get(localChatKey(chat, owner))
            if (!lists.has(id)) lists.set(id, [])
            lists.get(id)!.push(chat)
          }
          return (
            <FolderProjectRow expanded={!folded.has(project.id)} key={project.id}
              setExpanded={open => setFolded(previous => {
                const next = new Set(previous)
                if (open) next.delete(project.id)
                else next.add(project.id)
                return next
              })}
              onNewChat={path => startProjectChat(project.id, path)} project={project}>
              {lists.get(undefined)?.map(row => renderChat(row, project))}
              {sections.map(section => (view === 'all' || lists.has(section.id)) && (
                <ProjectSection project={project} section={section} key={section.id}>
                  {lists.get(section.id)?.map(row => renderChat(row, project))}
                </ProjectSection>
              ))}
              {!chats.length && !loading && !sections.length && <p>{view === 'all' ? t.simplifiedAgents.noChats : 'No matching chats'}</p>}
            </FolderProjectRow>
          )
        })}
      </section>
      {showLooseChats && (
        <section aria-label={t.simplifiedAgents.chats} className="smpl-nav-chats">
          <div className="smpl-nav-chats-heading">{t.simplifiedAgents.chats}</div>
          {recent.map(row => renderChat(row))}
          {!recent.length && !loading && <p>{t.sidebar.noSessions}</p>}
        </section>
      )}
      {(projects.length > 0 || showLooseChats) && Object.values(truncated).some(Boolean) && (
        <button className="smpl-nav-chat" disabled={loading} onClick={() => void onLoadMore()} type="button">{t.sidebar.loadMore}</button>
      )}
    </>
  )
}
