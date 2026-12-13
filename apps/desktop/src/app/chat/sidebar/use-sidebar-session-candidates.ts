import { useStore } from '@nanostores/react'
import { useMemo } from 'react'

import type { SessionInfo } from '@/hermes'
import { $connectionsRegistry } from '@/store/connection-registry-state'
import { $portalNonExplicitShelfSessions, $portalProjectSessions } from '@/store/portal-projects'
import {
  $portalCarriedSessions,
  $portalNoProjectPreviewSessions,
  sidebarPortalCarriedRows,
  sidebarPortalNoProjectPreviewRows,
  withPortalCarriedMembership
} from '@/store/portal-projects-carried'
import { $cronSessions, $messagingSessions, $sessions, sessionPinId } from '@/store/session'
import { $removedSessionIds } from '@/store/session-removal'

import { isDelegatedSubagent } from './portal/portal-branch-groups'
import { sessionRowKey } from './simplified-session-identity'

/** One owner-aware conversation inventory for the navigation rail and the session pane. */
export function useSidebarSessionCandidates(owner: string | null, pinnedRows: readonly SessionInfo[]) {
  const sessions = useStore($sessions)
  const messaging = useStore($messagingSessions)
  const cron = useStore($cronSessions)
  const removed = useStore($removedSessionIds)
  const carried = useStore($portalCarriedSessions)
  const portalProjectSessions = useStore($portalProjectSessions)
  const portalNonExplicitShelf = useStore($portalNonExplicitShelfSessions)
  const portalNoProjectPreview = useStore($portalNoProjectPreviewSessions)
  const connectionsRegistry = useStore($connectionsRegistry)

  return useMemo(() => {
    const keyFor = (row: SessionInfo) => sessionRowKey(row, sessionPinId(row))
    const carriedRows = sidebarPortalCarriedRows(carried, owner)
    const liveConnectionIds = connectionsRegistry
      ? new Set(connectionsRegistry.connections.map(connection => connection.id))
      : null
    const shelfRowAllowed = (row: SessionInfo) => {
      if (!liveConnectionIds) {
        return true
      }

      const cid = row.connection_id?.trim()

      return !cid || cid === 'local' || liveConnectionIds.has(cid)
    }
    const shelfRows: SessionInfo[] = []

    for (const entry of Object.values(portalProjectSessions)) {
      if (entry.shelfSessions?.length) {
        for (const row of entry.shelfSessions) {
          if (shelfRowAllowed(row)) {
            shelfRows.push(row)
          }
        }
      }
    }

    for (const rows of Object.values(portalNonExplicitShelf)) {
      if (rows.length) {
        for (const row of rows) {
          if (shelfRowAllowed(row)) {
            shelfRows.push(row)
          }
        }
      }
    }

    const noProjectPreviewRows = sidebarPortalNoProjectPreviewRows(portalNoProjectPreview, owner).filter(
      shelfRowAllowed
    )

    // Older chats this window moved or pinned/running/loose-preview rows come first, so a loaded row for the same chat replaces them.
    const pinned = withPortalCarriedMembership(pinnedRows, carriedRows, keyFor)

    return [
      ...new Map(
        [...noProjectPreviewRows, ...shelfRows, ...carriedRows, ...pinned, ...cron, ...messaging, ...sessions].map(
          row => [keyFor(row), row]
        )
      ).values()
    ]
      .filter(
        row => !row.hidden && !isDelegatedSubagent(row) && !removed.has(row.id) && !removed.has(sessionRowKey(row))
      )
      .sort((a, b) => (b.last_active ?? b.started_at) - (a.last_active ?? a.started_at))
  }, [
    carried,
    connectionsRegistry,
    portalNoProjectPreview,
    portalNonExplicitShelf,
    portalProjectSessions,
    owner,
    sessions,
    messaging,
    cron,
    removed,
    pinnedRows
  ])
}
