import { act, cleanup, render, waitFor } from '@testing-library/react'
import { type MutableRefObject, useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/hermes', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getProfiles: vi.fn(async () => ({ profiles: [{ name: 'default' }] })),
  setApiRequestProfile: vi.fn()
}))

vi.mock('@/store/gateway', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  requestGatewayForAgent: vi.fn(),
  retainGatewayForAgent: vi.fn(async () => () => undefined)
}))

vi.mock('@/store/profile', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  ensureGatewayAgent: vi.fn().mockResolvedValue(undefined),
  ensureGatewayProfile: vi.fn().mockResolvedValue(undefined)
}))

vi.mock('@/components/pane-shell/tree/store', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  noteActiveTreeGroup: vi.fn(),
  revealTreePane: vi.fn()
}))

import { createClientSessionState } from '@/lib/chat-runtime'
import { $draftTabFolders } from '@/store/fresh-draft-cwd'
import { requestGatewayForAgent } from '@/store/gateway'
import { $activeGatewayProfile, $newChatProfile, $profiles } from '@/store/profile'
import { $projectScope, ALL_PROJECTS } from '@/store/project-scope'
import { setConnection } from '@/store/session'
import { $sessionTiles } from '@/store/session-states'

import type { ClientSessionState } from '../../../types'

import { useSessionActions } from './index'

const RUNTIME_SESSION_ID = 'rt-owner-route'

type Actions = ReturnType<typeof useSessionActions>

function Harness({
  onReady,
  requestGateway
}: {
  onReady: (handle: Actions) => void
  requestGateway: <T>(method: string, params?: Record<string, unknown>) => Promise<T>
}) {
  const ref = <T,>(value: T): MutableRefObject<T> => ({ current: value })

  const actions = useSessionActions({
    activeSessionId: null,
    activeSessionIdRef: ref(null),
    busyRef: ref(false),
    creatingSessionRef: ref(false),
    ensureSessionState: () => createClientSessionState(null),
    getRouteToken: () => 'token',
    getRoutedStoredSessionId: () => null,
    navigate: vi.fn() as never,
    requestGateway,
    resetViewSync: vi.fn(),
    routedSessionId: null,
    runtimeIdByStoredSessionIdRef: ref(new Map<string, string>()),
    selectedStoredSessionId: null,
    selectedStoredSessionIdRef: ref(null),
    sessionStateByRuntimeIdRef: ref(new Map<string, ClientSessionState>()),
    syncSessionStateToView: vi.fn(),
    updateSessionState: () => createClientSessionState(null)
  })

  useEffect(() => {
    onReady(actions)
  }, [actions, onReady])

  return null
}

describe('openNewSessionTile owner route', () => {
  beforeEach(() => {
    $sessionTiles.set([])
    $profiles.set([])
    $newChatProfile.set(null)
    $activeGatewayProfile.set('default')
    $projectScope.set(ALL_PROJECTS)
    setConnection(null)
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
    $sessionTiles.set([])
    $newChatProfile.set(null)
    $activeGatewayProfile.set('default')
    $projectScope.set(ALL_PROJECTS)
    setConnection(null)
    vi.restoreAllMocks()
  })

  it('keeps a remote secondary agent’s create route on its new tab', async () => {
    const storedSessionId = 'stored-remote-secondary-tab'
    const route = { connectionId: 'workbox', mode: 'remote' as const, profile: 'ops' }

    vi.mocked(requestGatewayForAgent).mockImplementation(async (_connectionId, _profile, method) => {
      if (method === 'session.create') {
        return {
          info: { cwd: '', model: 'test-model', skills: {}, tools: {} },
          session_id: RUNTIME_SESSION_ID,
          stored_session_id: storedSessionId
        } as never
      }

      return {} as never
    })

    const requestGateway = vi.fn(async () => ({}) as never)
    let handle: Actions | null = null
    render(<Harness onReady={value => (handle = value)} requestGateway={requestGateway} />)
    await waitFor(() => expect(handle).not.toBeNull())

    await act(async () => {
      await handle!.openNewSessionTile('center', { listed: false, route })
    })

    expect($sessionTiles.get()).toContainEqual(expect.objectContaining({ ownerRoute: route, storedSessionId }))
  })

  it('creates a project chat tab on its local owner with the selected folder', async () => {
    const cwd = 'C:/Work/Report'
    const route = { connectionId: 'local', profile: 'default' }
    const onCreated = vi.fn()
    const runtimeId = 'rt-local-folder'
    const storedSessionId = 'stored-local-folder'
    const previousFolders = $draftTabFolders.get()
    try {
      vi.mocked(requestGatewayForAgent).mockResolvedValue({
        info: { cwd, model: 'test-model', skills: {}, tools: {} },
        session_id: runtimeId,
        stored_session_id: storedSessionId
      } as never)
      const requestGateway = vi.fn(async () => ({}) as never)
      let handle: Actions | null = null
      render(<Harness onReady={value => (handle = value)} requestGateway={requestGateway} />)
      await waitFor(() => expect(handle).not.toBeNull())

      await act(async () => {
        await handle!.openNewSessionTile('center', { cwd, listed: false, onCreated, profile: route.profile, route })
      })

      const request = vi.mocked(requestGatewayForAgent).mock.calls.find(call => call[2] === 'session.create')
      expect(request?.slice(0, 4)).toEqual([
        'local', 'default', 'session.create', expect.objectContaining({ cwd, cwd_explicit: true })
      ])
      expect(onCreated).toHaveBeenCalledWith(storedSessionId)
      expect($draftTabFolders.get()[runtimeId]).toBe(cwd)
      expect($sessionTiles.get()).toContainEqual(expect.objectContaining({ ownerRoute: route, storedSessionId }))
    } finally {
      $draftTabFolders.set(previousFolders)
    }
  })
})
