import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { connectionsCopy } from '@/app/capabilities/connectors/redesign/connections-copy'
import { group, split } from '@/components/pane-shell/tree/model'
import { $layoutTree, $sidebarChats, noteActiveTreeGroup } from '@/components/pane-shell/tree/store'
import { RootTooltipProvider } from '@/components/ui/tooltip'
import type { CronJob } from '@/hermes'
import { en } from '@/i18n/en'
import { $localFolderProjects, saveFolderProject } from '@/store/local-folder-projects'
import { $cronJobs } from '@/store/cron'
import {
  $globalNavCollapsed,
  $globalNavDragWidth,
  $globalNavWidth,
  clampGlobalNavWidth,
  GLOBAL_NAV_DEFAULT_WIDTH,
  GLOBAL_NAV_MAX_WIDTH,
  globalNavRubberWidth,
  setGlobalNavWidth
} from '@/store/global-nav'
import { $inboxAvailable, $inboxUnreadCount } from '@/store/inbox'
import { $sidebarOpen, setSidebarOpen } from '@/store/layout'
import { $selectedStoredSessionId, $sessions } from '@/store/session'
import {
  $updateApply,
  $updateOverlayOpen,
  $updateOverlayTarget,
  $updateStatus,
  resetUpdateApplyState
} from '@/store/updates'

import { usePageSidebarOpen } from '../../overlays/page-sidebar'
import { $widthClass } from '../../redesign/breakpoints'
import { sessionRoute } from '../../routes'
import { $routineSelection, selectRoutine } from '../../routines/routines-store'

import { makeSessionInfo } from '@/test/session-info'

import { GlobalNavChats } from './global-nav-chats'
import { SimplifiedGlobalNav } from './simplified-global-nav'
const CONNECTIONS = connectionsCopy('en').page.title

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-renderer-animations-paused')
  $layoutTree.set(null)
  noteActiveTreeGroup(null)
  $selectedStoredSessionId.set(null)
  $globalNavDragWidth.set(null)
  $globalNavCollapsed.set(false)
  $globalNavWidth.set(GLOBAL_NAV_DEFAULT_WIDTH)
  $cronJobs.set([])
  $inboxAvailable.set(false)
  $inboxUnreadCount.set(0)
  selectRoutine(null)
  $updateStatus.set(null)
  resetUpdateApplyState()
  $updateOverlayOpen.set(false)
})

/** A page that owns a sidebar panel (Agents, Schedules, Settings) is on screen. */
function PanelPage() {
  usePageSidebarOpen()

  return null
}

function mount(route = '/', page?: ReactNode) {
  const navigate = vi.fn()
  render(
    <MemoryRouter initialEntries={[route]}>
      <RootTooltipProvider>
        <SimplifiedGlobalNav onNavigate={navigate} />
        {page}
      </RootTooltipProvider>
    </MemoryRouter>
  )

  return navigate
}

it('lists chats below Inbox and opens the stored conversation with its owner', () => {
  const local = makeSessionInfo({ id: 'one', title: 'Local chat', profile: 'default' })
  const other = makeSessionInfo({ id: 'one', title: 'Remote chat', profile: 'research', connection_id: 'lab' })
  const resume = vi.fn()
  const newChat = vi.fn()
  const previous = $sessions.get()
  const previousLayout = $sidebarChats.get()
  try {
    $sidebarChats.set(true)
    $inboxAvailable.set(true)
    $sessions.set([local, other, makeSessionInfo({ id: 'old', title: 'Archived', archived: true })])
    render(
      <MemoryRouter>
        <RootTooltipProvider>
          <SimplifiedGlobalNav
            chats={<GlobalNavChats onLoadMore={vi.fn()} onNewProjectChat={vi.fn()} onResumeSession={resume} />}
            newChatInRail
            onNavigate={newChat}
          />
        </RootTooltipProvider>
      </MemoryRouter>
    )
    const region = screen.getByRole('region', { name: en.simplifiedAgents.chats })
    const inbox = screen.getByRole('button', { name: en.sidebar.nav.inbox })
    expect(inbox.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(region).queryByText('Archived')).toBeNull()
    fireEvent.click(within(region).getByRole('button', { name: 'Remote chat' }))
    expect(resume).toHaveBeenCalledWith('one', other)
    expect(within(region).queryByRole('button', { name: en.sidebar.nav['new-session'] })).toBeNull()
    const create = screen.getByRole('button', { name: en.sidebar.nav['new-session'] })
    expect(create.compareDocumentPosition(inbox) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    fireEvent.click(create)
    expect(newChat).toHaveBeenCalledWith(expect.objectContaining({ action: 'new-session' }))
    act(() => $globalNavCollapsed.set(true))
    expect(screen.queryByRole('region', { name: en.simplifiedAgents.chats })).toBeNull()
    act(() => { $globalNavCollapsed.set(false); $inboxAvailable.set(false) })
    expect(screen.getByRole('button', { name: 'Local chat' })).toBeTruthy()
  } finally {
    $sessions.set(previous)
    $sidebarChats.set(previousLayout)
  }
})

it('sorts and filters chats within projects and creates a project without requiring a folder', async () => {
  const folders = $localFolderProjects.get()
  const previous = $sessions.get()
  try {
    $localFolderProjects.set([])
    saveFolderProject('Work', ['/work'])
    $sessions.set([
      makeSessionInfo({ id: 'later', title: 'Review', cwd: '/work', connection_id: 'local', last_active: 200 }),
      makeSessionInfo({ id: 'early', title: 'Analysis', cwd: '/work', connection_id: 'local', last_active: 100, unread: true })
    ])
    render(<MemoryRouter><RootTooltipProvider><GlobalNavChats onLoadMore={vi.fn()}
      onNewProjectChat={vi.fn()} onResumeSession={vi.fn()} /></RootTooltipProvider></MemoryRouter>)
    const options = screen.getByRole('button', { name: 'Project view options' })
    const choose = async (menu: string, value: string) => {
      fireEvent.keyDown(options, { key: 'Enter' })
      const trigger = await screen.findByText(menu)
      fireEvent.keyDown(trigger.closest('[role=menuitem]')!, { key: 'ArrowRight' })
      fireEvent.click(await screen.findByRole('menuitem', { name: value }))
    }
    const names = () => screen.getAllByRole('button', { name: /^(Review|Analysis)$/ }).map(button => button.textContent)
    expect(names()).toEqual(['Review', 'Analysis'])
    await choose('Sort chats by', 'Chat name')
    expect(names()).toEqual(['Analysis', 'Review'])
    await choose('Filter by', 'Unread')
    expect(names()).toEqual(['Analysis'])
    fireEvent.click(screen.getByRole('button', { name: en.sidebar.projects.newButton }))
    fireEvent.change(await screen.findByLabelText('Project name'), { target: { value: 'Notes' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }))
    expect($localFolderProjects.get()[1]).toMatchObject({ name: 'Notes', folders: [] })
  } finally {
    $localFolderProjects.set(folders)
    $sessions.set(previous)
  }
})

it('organizes project chats from the view menu and moves a chat from its context menu', async () => {
  const folders = $localFolderProjects.get()
  const previous = $sessions.get()
  const actions = {
    onRetrySessions: vi.fn(), onBranchSession: vi.fn(), onArchiveSession: vi.fn(), onDeleteSession: vi.fn()
  }
  try {
    $localFolderProjects.set([])
    saveFolderProject('Report', ['/report'])
    saveFolderProject('Reading', [])
    const chat = makeSessionInfo({ id: 'draft', title: 'Draft paper', cwd: '/report', connection_id: 'local' })
    $sessions.set([chat])
    render(<MemoryRouter><RootTooltipProvider><GlobalNavChats actions={actions}
      onLoadMore={vi.fn()} onNewProjectChat={vi.fn()} onResumeSession={vi.fn()} /></RootTooltipProvider></MemoryRouter>)
    const options = screen.getByRole('button', { name: 'Project view options' })
    fireEvent.keyDown(options, { key: 'Enter' })
    fireEvent.click(await screen.findByText('Collapse all projects'))
    expect(screen.queryByText('Draft paper')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Report' }))
    const button = screen.getByRole('button', { name: 'Draft paper' })
    fireEvent.contextMenu(button)
    const move = await screen.findByText(en.sidebar.projects.moveToProject)
    fireEvent.keyDown(move.closest('[role=menuitem]')!, { key: 'ArrowRight' })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Reading' }))
    await waitFor(() => expect($localFolderProjects.get()[1].chats).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'Reading' }))
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Draft paper' }))
    fireEvent.click(await screen.findByText('Branch chat'))
    expect(actions.onBranchSession).toHaveBeenCalledWith('draft', chat.profile, chat)
    expect(actions.onDeleteSession).not.toHaveBeenCalled()
  } finally {
    $localFolderProjects.set(folders)
    $sessions.set(previous)
  }
})

it('starts local project chats in the folder and opens chats from different profiles through their owners', () => {
  const previous = $sessions.get()
  const folders = $localFolderProjects.get()
  const resume = vi.fn()
  const start = vi.fn()
  const root = 'C:/Work/Report'
  const first = makeSessionInfo({ id: 'notes', title: 'Field notes', cwd: root, profile: 'research', connection_id: 'local' })
  const second = makeSessionInfo({ id: 'draft', title: 'Draft paper', cwd: root + '/writing', profile: 'writer', connection_id: 'local' })
  const remote = makeSessionInfo({ id: 'remote', title: 'On server', cwd: root, profile: 'writer', connection_id: 'server' })
  try {
    $localFolderProjects.set([])
    saveFolderProject('Report', [root])
    $sessions.set([first, second, remote])
    render(<MemoryRouter><RootTooltipProvider><GlobalNavChats onLoadMore={vi.fn()} onNewProjectChat={start} onResumeSession={resume} /></RootTooltipProvider></MemoryRouter>)
    const projects = within(screen.getByRole('region', { name: en.sidebar.projects.sectionLabel }))
    expect(projects.queryByText('On server')).toBeNull()
    fireEvent.click(projects.getByRole('button', { name: 'Report' }))
    expect(projects.queryByText('Draft paper')).toBeNull()
    fireEvent.click(projects.getByRole('button', { name: 'New chat in Report' }))
    expect(start).toHaveBeenCalledWith(root, expect.objectContaining({ connectionId: 'local', profile: expect.any(String) }), $localFolderProjects.get()[0].id)
    fireEvent.click(projects.getByRole('button', { name: 'Draft paper' }))
    expect(resume).toHaveBeenCalledWith('draft', second)
    fireEvent.click(projects.getByRole('button', { name: 'Field notes' }))
    expect(resume).toHaveBeenCalledWith('notes', first)
  } finally {
    $localFolderProjects.set(folders)
    $sessions.set(previous)
  }
})

it.each([
  [en.profiles.title, '/profiles'],
  [en.simplifiedAgents.library, '/artifacts'],
  [en.cron.title, '/cron']
])('opens %s using its existing destination', (label, route) => {
  const navigate = mount()
  fireEvent.click(screen.getByRole('button', { name: label }))
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route }))
})

it('lands Routines on its list, even when a routine is open on Routines already', () => {
  selectRoutine({ id: 'job-brief', profile: 'default' })
  const navigate = mount('/cron')

  fireEvent.click(screen.getByRole('button', { name: en.cron.title }))

  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route: '/cron' }))
  expect($routineSelection.get()).toBeNull()
})

it('opens the available Inbox and reflects its unread count', () => {
  const navigate = mount('/inbox')
  const inbox = { name: en.sidebar.nav.inbox }
  expect(screen.queryByRole('button', inbox)).toBeNull()

  act(() => {
    $inboxAvailable.set(true)
    $inboxUnreadCount.set(3)
  })
  const row = screen.getByRole('button', { ...inbox, current: 'page' })
  expect(within(row).getByText('3')).toBeTruthy()
  expect(row.getAttribute('aria-description')).toBe(en.inbox.unreadCount(3))
  fireEvent.click(row)
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route: '/inbox' }))

  act(() => $inboxUnreadCount.set(0))
  expect(within(row).queryByText('3')).toBeNull()
  expect(row.hasAttribute('aria-description')).toBe(false)
  act(() => $inboxAvailable.set(false))
  expect(screen.queryByRole('button', inbox)).toBeNull()
})

it('keeps the default destinations in order when Inbox is unavailable', () => {
  mount('/')

  const core = screen.getByRole('navigation').querySelector('[data-slot="rail-core"]') as HTMLElement
  const buttons = within(core).getAllByRole('button')
  expect(buttons.map(button => button.getAttribute('aria-label'))).toEqual([
    en.simplifiedAgents.chats,
    en.simplifiedAgents.library,
    en.cron.title,
    en.profiles.title
  ])
  expect(screen.queryByRole('button', { name: CONNECTIONS })).toBeNull()
  expect(screen.queryByRole('button', { name: 'SMPL AI Market' })).toBeNull()
})

it.each(['/', '/artifacts', '/settings'])('keeps the wide single-sidebar controls together on %s', route => {
  $widthClass.set('wide')
  const { container } = render(
    <MemoryRouter initialEntries={[route]}>
      <RootTooltipProvider>
        <SimplifiedGlobalNav singleSidebar newChatInRail onNavigate={vi.fn()} />
      </RootTooltipProvider>
    </MemoryRouter>
  )
  const header = container.querySelector('[data-slot="global-nav-header"]') as HTMLElement
  expect(within(header).getByRole('button', { name: 'Settings' })).toBeTruthy()
  expect(within(header).getByRole('button', { name: en.titlebar.layoutEditor })).toBeTruthy()
  expect(header.querySelector('[data-slot="smpl-theme-toggle"]')).toBeTruthy()
})

it('orders the single sidebar with inbox before agents and projects', () => {
  $inboxAvailable.set(true)
  $widthClass.set('medium')
  try {
    render(
      <MemoryRouter><RootTooltipProvider>
        <SimplifiedGlobalNav singleSidebar newChatInRail onNavigate={vi.fn()}
          railAgents={<div>My agents</div>} chats={<div>My projects</div>} />
      </RootTooltipProvider></MemoryRouter>
    )
    const core = screen.getByRole('navigation').querySelector('[data-slot="rail-core"]') as HTMLElement
    const names = within(core).getAllByRole('button').map(button => button.getAttribute('aria-label'))
    expect(names).toEqual([en.sidebar.nav['new-session'], en.simplifiedAgents.library, en.cron.title,
      en.sidebar.nav.inbox, 'Agents', 'Projects'])
    const line = screen.getByRole('navigation').querySelector('.smpl-sidebar-divider')!
    expect(core.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const pick = (name: string) => fireEvent.click(within(core).getByRole('button', { name }))
    expect(line.parentElement?.textContent).toBe('')
    pick('Agents')
    expect(line.parentElement?.textContent).toBe('My agents')
    pick('Projects')
    expect(line.parentElement?.textContent).toBe('My projects')
    pick(en.simplifiedAgents.library)
    expect(line.parentElement?.textContent).toBe('')
    act(() => { $cronJobs.set([failingRoutine]) })
    pick(en.cron.title)
    fireEvent.click(screen.getByRole('button', { name: failingRoutine.name! }))
    expect($routineSelection.get()).toEqual({ id: failingRoutine.id, profile: failingRoutine.profile })
    pick(en.sidebar.nav.inbox)
    expect(line.parentElement?.textContent).toBe('')
    pick('Projects')
    pick(en.sidebar.nav['new-session'])
    expect(line.parentElement?.textContent).toBe('')
  } finally {
    $inboxAvailable.set(false)
    $widthClass.set('wide')
  }
})

it.each(['/connections?tab=messaging', '/capabilities?tab=plugins'])('marks Settings on the legacy route %s', route => {
  mount(route)
  expect(screen.getByRole('button', { name: 'Settings' }).getAttribute('aria-current')).toBe('page')
})

it.each([
  ['/settings?agentProfile=research&panel=settings&tab=config:model', en.profiles.title],
  ['/settings?tab=config:appearance', 'Settings']
])('marks the owning rail destination on %s', (route, label) => {
  mount(route)
  expect(screen.getByRole('button', { current: 'page' }).getAttribute('aria-label')).toBe(label)
})

it('keeps the Settings rail row a plain navigation control, never a popover (HADESK-440)', () => {
  mount('/')

  const settings = screen.getByRole('button', { name: 'Settings' })

  expect(settings.getAttribute('aria-haspopup')).toBeNull()
  fireEvent.click(settings)
  expect(screen.queryByRole('menu')).toBeNull()
})

it('collapses to 80px and expands back to remembered width via `[` shortcut (HADESK-265)', () => {
  document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
  mount('/')
  const nav = screen.getByRole('navigation')
  expect(nav.getAttribute('data-collapsed')).toBe('false')
  expect(nav.style.width).toBe('200px')

  fireEvent.keyDown(window, { key: '[' })
  expect(nav.getAttribute('data-collapsed')).toBe('true')
  expect(nav.style.width).toBe('80px')

  fireEvent.keyDown(window, { key: '[' })
  expect(nav.getAttribute('data-collapsed')).toBe('false')
  expect(nav.style.width).toBe('200px')
})

it('toggles the rail from the wing badge, which names and announces its state', () => {
  globalThis.document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
  mount('/')
  const nav = screen.getByRole('navigation')
  const badge = screen.getByRole('button', { name: 'Collapse sidebar' })

  expect(badge.getAttribute('aria-expanded')).toBe('true')
  expect(badge.getAttribute('aria-controls')).toBe(nav.id)

  fireEvent.click(badge)
  expect(nav.getAttribute('data-collapsed')).toBe('true')
  expect(nav.style.width).toBe('80px')
  expect(screen.getByRole('button', { name: 'Expand sidebar' }).getAttribute('aria-expanded')).toBe('false')

  fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
  expect(nav.getAttribute('data-collapsed')).toBe('false')
  expect(nav.style.width).toBe('200px')
  expect(screen.getByRole('button', { name: 'Collapse sidebar' }).getAttribute('aria-expanded')).toBe('true')
})

it('collapses and expands in one layout pass instead of animating the painted width', () => {
  mount('/')
  const nav = screen.getByRole('navigation')

  fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
  expect(nav.style.width).toBe('80px')
  expect($globalNavDragWidth.get()).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
  expect(nav.style.width).toBe('200px')
  expect($globalNavDragWidth.get()).toBeNull()
})

it('settles a released drag on its target width in the same frame', () => {
  mount('/')
  const nav = screen.getByRole('navigation')

  startDrag(200)
  moveTo(400)
  expect(Number.parseFloat(nav.style.width)).toBe(370)
  fireEvent.pointerUp(window)

  expect(nav.style.width).toBe('360px')
  expect($globalNavDragWidth.get()).toBeNull()
})

it('leaves the wing badge decorative in compact, where there is no remembered width to open', () => {
  $widthClass.set('compact')
  globalThis.document.documentElement.setAttribute('data-renderer-animations-paused', 'true')

  try {
    mount('/')
    const nav = screen.getByRole('navigation')
    const badge = nav.querySelector<HTMLElement>('[data-slot="global-nav-badge"]')!

    expect(nav.getAttribute('data-collapsed')).toBe('true')
    expect(badge.tagName).toBe('SPAN')
    expect(badge.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Collapse sidebar' })).toBeNull()

    fireEvent.click(badge)
    fireEvent.keyDown(window, { key: '[' })
    expect($globalNavCollapsed.get()).toBe(false)
    expect(screen.queryByText('Sidebar expanded')).toBeNull()
  } finally {
    $widthClass.set('wide')
  }
})

it('follows the focused chat tile instead of the workspace page underneath it', () => {
  $layoutTree.set(
    split('row', [
      group(['workspace'], { id: 'workspace-group' }),
      group(['session-tile:chat-one'], { id: 'chat-group' })
    ])
  )
  noteActiveTreeGroup('workspace-group')
  mount('/capabilities?tab=skills')
  const settings = screen.getByRole('button', { name: 'Settings' })
  const chats = screen.getByRole('button', { name: 'Chats' })
  expect(settings.getAttribute('aria-current')).toBe('page')
  act(() => noteActiveTreeGroup('chat-group'))
  expect(chats.getAttribute('aria-current')).toBe('page')
  expect(settings.hasAttribute('aria-current')).toBe(false)
  act(() => noteActiveTreeGroup('workspace-group'))
  expect(settings.getAttribute('aria-current')).toBe('page')
  expect(chats.hasAttribute('aria-current')).toBe(false)
})

it('leaves an overlay for the chat from Chats while a chat tile has focus', () => {
  $selectedStoredSessionId.set('main-chat')
  $layoutTree.set(
    split('row', [
      group(['workspace'], { id: 'workspace-group' }),
      group(['session-tile:chat-one'], { id: 'chat-group' })
    ])
  )
  noteActiveTreeGroup('chat-group')
  const navigate = mount('/settings?tab=config:appearance')
  const chats = screen.getByRole('button', { name: 'Chats' })

  expect(screen.getByRole('button', { current: 'page' }).getAttribute('aria-label')).toBe('Settings')
  fireEvent.click(chats)
  // Back to the layout under Settings: the main chat's route, with the tile still beside it.
  expect(navigate).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ route: sessionRoute('main-chat') }))
})

describe('the open destination folds its own panel (Figma 1054:20985 / 1054:21668)', () => {
  afterEach(() => {
    act(() => setSidebarOpen(true))
    $widthClass.set('wide')
  })

  async function tooltipOf(button: HTMLElement) {
    fireEvent.pointerMove(button, { pointerType: 'mouse' })

    return (await screen.findByRole('tooltip')).textContent
  }

  it('hides and shows the chat sidebar from the open Chats button, which stays the open destination', async () => {
    $widthClass.set('wide')
    $globalNavCollapsed.set(true)
    const navigate = mount('/')
    const chats = screen.getByRole('button', { name: 'Chats' })

    expect(chats.getAttribute('aria-expanded')).toBe('true')
    expect(await tooltipOf(chats)).toContain(en.simplifiedAgents.hideChats)

    fireEvent.click(chats)
    expect($sidebarOpen.get()).toBe(false)
    expect(chats.getAttribute('aria-expanded')).toBe('false')
    expect(chats.getAttribute('aria-current')).toBe('page')
    expect(navigate).not.toHaveBeenCalled()

    fireEvent.click(chats)
    expect($sidebarOpen.get()).toBe(true)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('names the hidden sidebar "Show chats" in collapsed icon mode', async () => {
    $widthClass.set('wide')
    $globalNavCollapsed.set(true)
    act(() => setSidebarOpen(false))
    mount('/')

    expect(await tooltipOf(screen.getByRole('button', { name: 'Chats' }))).toContain(en.simplifiedAgents.showChats)
  })

  /** The rail with real routing: a pick lands on its route, as in the app. */
  function mountRouted(route = '/') {
    function Routed() {
      const go = useNavigate()

      return <SimplifiedGlobalNav onNavigate={item => item.route && go(item.route)} />
    }

    render(
      <MemoryRouter initialEntries={[route]}>
        <RootTooltipProvider>
          <Routed />
        </RootTooltipProvider>
      </MemoryRouter>
    )
  }

  it.each([
    en.simplifiedAgents.library,
    en.profiles.title,
    en.cron.title
  ])('keeps a hidden chat list hidden after a trip to %s and back', label => {
    $widthClass.set('wide')
    mountRouted('/')
    const chats = screen.getByRole('button', { name: 'Chats' })

    fireEvent.click(chats)
    expect($sidebarOpen.get()).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(screen.getByRole('button', { name: label }).getAttribute('aria-current')).toBe('page')
    fireEvent.click(chats)

    expect(chats.getAttribute('aria-current')).toBe('page')
    expect($sidebarOpen.get()).toBe(false)
    expect(chats.getAttribute('aria-expanded')).toBe('false')
  })

  it.each([
    ['hidden', false],
    ['shown', true]
  ])('returns from Settings to the chats with the list still %s', (_state, open) => {
    $widthClass.set('wide')
    act(() => setSidebarOpen(open))
    mountRouted('/settings?tab=config:appearance')
    const chats = screen.getByRole('button', { name: 'Chats' })

    fireEvent.click(chats)

    expect(chats.getAttribute('aria-current')).toBe('page')
    expect($sidebarOpen.get()).toBe(open)
    expect(chats.getAttribute('aria-expanded')).toBe(String(open))
  })

  it('keeps a shown chat list shown after a trip to Library and back', () => {
    $widthClass.set('wide')
    mountRouted('/')
    const chats = screen.getByRole('button', { name: 'Chats' })

    fireEvent.click(screen.getByRole('button', { name: en.simplifiedAgents.library }))
    fireEvent.click(chats)

    expect($sidebarOpen.get()).toBe(true)
    expect(chats.getAttribute('aria-expanded')).toBe('true')
  })

  it('leaves a folded sidebar alone when the pick has no panel', () => {
    $widthClass.set('wide')
    act(() => setSidebarOpen(false))
    const navigate = mount('/')

    fireEvent.click(screen.getByRole('button', { name: 'Library' }))
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route: '/artifacts' }))
    expect($sidebarOpen.get()).toBe(false)
  })

  it('re-picks non-chat destinations directly without a page panel (HADESK-265)', () => {
    $widthClass.set('wide')
    const navigate = mount('/artifacts', <PanelPage />)
    const library = screen.getByRole('button', { name: en.simplifiedAgents.library })

    expect(library.hasAttribute('aria-expanded')).toBe(false)
    fireEvent.click(library)
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route: '/artifacts' }))
  })
})

/** The pointer handlers live on the handle, but releases are observed on the window. */
function resizeHandle(): HTMLElement {
  return screen.getByRole('separator', { name: /sidebar/ })
}

function startDrag(clientX = 200) {
  const handle = resizeHandle()
  fireEvent.pointerDown(handle, { button: 0, clientX, pointerId: 1 })
  return handle
}

function moveTo(clientX: number, buttons = 1) {
  fireEvent.pointerMove(window, { buttons, clientX })
}

const failingRoutine = {
  deliver: 'local',
  enabled: true,
  failure_streak: 1,
  id: 'job-flights',
  last_error: 'RuntimeError: The request timed out. Retry later.',
  latest_execution: { id: 'e1', status: 'failed' },
  name: 'Flight price monitor',
  next_run_at: '2099-01-01T07:00:00Z',
  profile: 'ops',
  prompt: 'Brief me',
  schedule: { expr: '0 7 * * *', kind: 'cron' },
  state: 'scheduled'
} as CronJob

describe('the resize splitter and its one render tree (HADESK-326)', () => {
  it('keeps one row tree and one progress value at 80, 120, 160, 200, and 240px', () => {
    mount('/')
    const nav = screen.getByRole('navigation')
    const chats = screen.getByRole('button', { name: en.simplifiedAgents.chats })

    for (const width of [80, 120, 160, 200, 240]) {
      act(() => $globalNavDragWidth.set(width))
      expect(nav.style.width).toBe(`${width}px`)
      expect(nav.style.getPropertyValue('--nav-p')).not.toBe('')
      // The same button node survives every width: no collapsed/expanded swap at a threshold.
      expect(screen.getByRole('button', { name: en.simplifiedAgents.chats })).toBe(chats)
      expect(chats.classList.contains('portal-nav-row')).toBe(true)
      expect(chats.querySelector('.portal-nav-row-label')?.textContent).toBe(en.simplifiedAgents.chats)
      expect(screen.getByRole('navigation').querySelector('.portal-chrome-button')).toBeNull()
    }

    expect(Number(nav.style.getPropertyValue('--nav-p'))).toBe(1)
    expect(nav.getAttribute('data-expanded')).toBe('true')

    act(() => $globalNavDragWidth.set(120))
    expect(nav.hasAttribute('data-expanded')).toBe(false)
    expect(nav.getAttribute('data-collapsed')).toBe('false')
  })

  it('fades labels out earlier while collapsing than it fades them in while expanding', () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')

    startDrag(200)
    moveTo(160)
    const collapsing = Number(nav.style.getPropertyValue('--nav-label-opacity'))
    fireEvent.pointerUp(window)

    act(() => $globalNavCollapsed.set(true))
    startDrag(0)
    moveTo(80)
    const expanding = Number(nav.style.getPropertyValue('--nav-label-opacity'))
    fireEvent.pointerUp(window)

    expect(collapsing).toBeGreaterThan(0)
    expect(expanding).toBeGreaterThan(collapsing)
  })

  it('anchors the Routines alert dot to the icon box at every width', () => {
    $cronJobs.set([failingRoutine])
    mount('/')
    const icon = screen.getByRole('button', { name: en.cron.title }).querySelector('.portal-nav-row-icon') as HTMLElement
    const dot = icon.querySelector('[data-slot="rail-alert"]') as HTMLElement

    expect(dot).toBeTruthy()
    expect(screen.getByRole('button', { name: en.cron.title }).getAttribute('aria-description')).toContain('routine')

    act(() => $globalNavDragWidth.set(160))
    expect(icon.querySelector('[data-slot="rail-alert"]')).toBe(dot)
    act(() => $globalNavDragWidth.set(240))
    expect(icon.querySelector('[data-slot="rail-alert"]')).toBe(dot)
  })

  it('caps the expanded width at 360px and rubber-bands over-drag to at most 16px', () => {
    expect(GLOBAL_NAV_MAX_WIDTH).toBe(360)
    expect(globalNavRubberWidth(400)).toBeGreaterThan(360)
    expect(globalNavRubberWidth(400)).toBeLessThan(360 + 16)
    expect(globalNavRubberWidth(10_000)).toBeLessThanOrEqual(376)

    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    startDrag()
    moveTo(1200)
    const nav = screen.getByRole('navigation')
    const dragged = Number.parseFloat(nav.style.width)
    expect(dragged).toBeGreaterThan(360)
    expect(dragged).toBeLessThanOrEqual(376)
    fireEvent.pointerUp(window)
    expect(nav.style.width).toBe('360px')
  })

  it('applies the rubber band once: 400px paints 370px and an endless over-drag asymptotes at 376px', () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')

    startDrag(200)
    moveTo(400)
    expect(Number.parseFloat(nav.style.width)).toBe(370)
    expect($globalNavDragWidth.get()).toBeGreaterThan(360)
    expect($globalNavDragWidth.get()).toBeLessThan(376)
    // Release hands the already rubber-banded width to the snap: no second fold on the way out.
    fireEvent.pointerUp(window)
    expect(nav.style.width).toBe('360px')

    startDrag(200)
    moveTo(10_000)
    expect(Number.parseFloat(nav.style.width)).toBe(376)
    fireEvent.pointerUp(window)
  })

  it('opens the resize hint on hover and drops it the instant the pointer leaves the strip', async () => {
    mount('/')
    const handle = resizeHandle()

    fireEvent.pointerEnter(handle)
    expect((await screen.findByRole('tooltip')).textContent).toContain('Drag to resize · click to collapse')

    fireEvent.pointerLeave(handle)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  })

  it('does not latch the hint (or focus) to the handle when a drag ends and the pointer leaves', async () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const handle = resizeHandle()

    // The reported jank: press inside the hover-open delay so that open fires while the drag owns
    // the pointer, then release with the cursor off the strip.
    fireEvent.pointerDown(document.body) // pointer modality, as a real click reports
    fireEvent.pointerEnter(handle)
    fireEvent.pointerMove(handle, { pointerType: 'mouse', clientX: 200 })

    // A click can leave DOM focus on the tabbable separator; Radix opens a tip on ANY trigger
    // focus, so that focus must not survive the pointer leaving the drag region.
    act(() => handle.focus())
    fireEvent.pointerDown(handle, { button: 0, clientX: 200, pointerId: 1 })
    moveTo(140)

    // The delayed hover open resolves mid-drag and must stay unseen.
    await new Promise(resolve => setTimeout(resolve, 240))
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerUp(window)
    fireEvent.pointerLeave(handle)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    expect(document.activeElement).not.toBe(handle)

    // A stray move inside the strip must not resurrect it: only a fresh enter may.
    fireEvent.pointerMove(handle, { pointerType: 'mouse' })
    await new Promise(resolve => setTimeout(resolve, 260))
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerEnter(handle)
    expect(await screen.findByRole('tooltip')).toBeTruthy()
    fireEvent.pointerLeave(handle)
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
  })

  it('keeps the hint on keyboard focus, resizes from the keys, and dismisses it on Escape or blur', async () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')
    const handle = resizeHandle()

    fireEvent.keyDown(document, { key: 'Tab' })
    act(() => handle.focus())
    expect((await screen.findByRole('tooltip')).textContent).toContain('Drag to resize · click to collapse')

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(nav.style.width).toBe('208px')

    fireEvent.keyDown(handle, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

    // Dismissing the hint leaves the separator focused, so the keyboard contract still works.
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(nav.style.width).toBe('200px')

    act(() => handle.blur())
    expect(document.activeElement).not.toBe(handle)
  })

  it('never raises the resize hint while a drag is in progress', async () => {
    mount('/')
    startDrag()
    moveTo(180)
    expect(screen.getByRole('navigation').getAttribute('data-dragging')).toBe('true')

    fireEvent.pointerMove(resizeHandle(), { pointerType: 'mouse' })
    const { promise, resolve } = Promise.withResolvers<void>()
    setTimeout(resolve, 120)
    await promise
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerUp(window)
  })

  it('offers the Settings tooltip when compact collapses the rail', async () => {
    $widthClass.set('compact')
    mount('/')
    const settings = screen.getByRole('button', { name: en.commandCenter.settings })

    fireEvent.pointerMove(settings, { pointerType: 'mouse' })
    expect((await screen.findByRole('tooltip')).textContent).toContain(en.commandCenter.settings)

    act(() => $widthClass.set('wide'))
  })

  it.each([
    ['pointerup', () => fireEvent.pointerUp(window)],
    ['pointercancel', () => fireEvent.pointerCancel(window)],
    ['blur', () => fireEvent.blur(window)],
    ['lostpointercapture', () => fireEvent(resizeHandle(), new Event('lostpointercapture'))]
  ])('ends the drag on %s', (_label, release) => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    startDrag()
    moveTo(260)
    expect(screen.getByRole('navigation').getAttribute('data-dragging')).toBe('true')
    release()
    expect(screen.getByRole('navigation').hasAttribute('data-dragging')).toBe(false)
  })

  it('ends a drag when a pointermove arrives with no buttons held', () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    startDrag()
    moveTo(260)
    moveTo(280, 0)
    expect(screen.getByRole('navigation').hasAttribute('data-dragging')).toBe(false)
  })

  it('shows only "Release to collapse" below 160px, never a pixel counter', () => {
    mount('/')
    startDrag()
    moveTo(140)

    expect(screen.getAllByText('Release to collapse').length).toBeGreaterThan(0)
    expect(screen.queryByText('140px')).toBeNull()
    expect(
      screen.getByRole('navigation').querySelector('[data-slot="global-nav-drag-pill"]')?.textContent
    ).toBe('Release to collapse')
    expect(screen.getByRole('navigation').querySelector('[data-slot="global-nav-collapse-outline"]')).toBeTruthy()
  })

  it('runs the splitter from the keyboard and describes the width on focus and keypress', () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')
    const handle = resizeHandle()

    fireEvent.focus(handle)
    expect(handle.getAttribute('aria-valuetext')).toBe('Expanded, 200 pixels wide')
    expect(handle.getAttribute('aria-valuemin')).toBe('80')
    expect(handle.getAttribute('aria-valuemax')).toBe('360')
    expect(handle.getAttribute('aria-controls')).toBe(nav.id)
    expect(handle.getAttribute('aria-orientation')).toBe('vertical')

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(nav.style.width).toBe('208px')
    expect(handle.getAttribute('aria-valuetext')).toBe('Expanded, 208 pixels wide')

    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(nav.style.width).toBe('200px')

    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(nav.style.width).toBe('80px')
    expect(handle.getAttribute('aria-label')).toBe('Expand sidebar')
    expect(handle.getAttribute('aria-valuetext')).toBe('Collapsed')

    fireEvent.keyDown(handle, { name: 'Enter', key: 'Enter' })
    expect(nav.style.width).toBe('200px')

    fireEvent.keyDown(handle, { key: ' ' })
    expect(nav.style.width).toBe('80px')

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(nav.style.width).toBe('200px')
  })

  it('snaps instantly under reduced motion', () => {
    document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')
    const handle = startDrag()
    fireEvent.pointerUp(handle)
    expect(nav.style.width).toBe('80px')
    expect(nav.getAttribute('data-collapsed')).toBe('true')
    expect(screen.getByText('Sidebar collapsed')).toBeTruthy()
  })

  it('suppresses the collapsed tooltip as soon as the row stops being icon-only', async () => {
    $globalNavCollapsed.set(true)
    mount('/')
    const chats = screen.getByRole('button', { name: en.simplifiedAgents.chats })
    fireEvent.pointerMove(chats, { pointerType: 'mouse' })
    expect((await screen.findByRole('tooltip')).textContent).toBeTruthy()

    act(() => $globalNavDragWidth.set(120))
    fireEvent.pointerMove(screen.getByRole('button', { name: en.simplifiedAgents.chats }), { pointerType: 'mouse' })
    await new Promise(resolve => setTimeout(resolve, 120))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('clamps any persisted wider width to the 360px maximum', () => {
    setGlobalNavWidth(GLOBAL_NAV_MAX_WIDTH + 80)
    expect($globalNavWidth.get()).toBe(GLOBAL_NAV_MAX_WIDTH)
    expect(clampGlobalNavWidth(GLOBAL_NAV_MAX_WIDTH + 80)).toBe(GLOBAL_NAV_MAX_WIDTH)
  })

  it('tracks and clamps the drag pill Y along the rail without reading layout on pointermove', () => {
    window.document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')
    const handle = resizeHandle()
    const rectSpy = vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue({
      bottom: 640,
      height: 600,
      left: 0,
      right: 200,
      toJSON: () => ({}),
      top: 40,
      width: 200,
      x: 0,
      y: 40
    } as DOMRect)

    fireEvent.pointerDown(handle, { button: 0, clientX: 200, clientY: 160, pointerId: 1 })
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('120px')

    // Drag past collapse threshold at upper Y, then track vertically without changing X.
    fireEvent.pointerMove(window, { buttons: 1, clientX: 130, clientY: 180 })
    expect(nav.querySelector('[data-slot="global-nav-drag-pill"]')?.textContent).toBe('Release to collapse')
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('140px')

    fireEvent.pointerMove(window, { buttons: 1, clientX: 130, clientY: 420 })
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('380px')

    // Horizontal width change (re-rendering <nav style={...}>) must preserve the tracked Y.
    fireEvent.pointerMove(window, { buttons: 1, clientX: 110, clientY: 420 })
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('380px')

    // Clamp cleanly inside top and bottom rail edges.
    fireEvent.pointerMove(window, { buttons: 1, clientX: 110, clientY: -40 })
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('24px')

    fireEvent.pointerMove(window, { buttons: 1, clientX: 110, clientY: 900 })
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('576px')

    // Zero per-frame layout reads during pointermove.
    expect(rectSpy).toHaveBeenCalledTimes(1)

    fireEvent.pointerUp(window)
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('')
    rectSpy.mockRestore()
  })

  it('scales both the dragged width and the drag pill position at browser UI zoom', () => {
    window.document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    window.document.documentElement.style.setProperty('--browser-ui-scale', '1.25')
    try {
      mount('/')
      const nav = screen.getByRole('navigation')
      const handle = resizeHandle()
      const rectSpy = vi.spyOn(nav, 'getBoundingClientRect').mockReturnValue({
        bottom: 800,
        height: 750,
        left: 0,
        right: 250,
        toJSON: () => ({}),
        top: 50,
        width: 250,
        x: 0,
        y: 50
      } as DOMRect)

      // Rail height in local CSS px is 750 / 1.25 = 600; clientY 350 -> (350 - 50) / 1.25 = 240px.
      fireEvent.pointerDown(handle, { button: 0, clientX: 250, clientY: 350, pointerId: 1 })
      fireEvent.pointerMove(window, { buttons: 1, clientX: 140, clientY: 350 })
      expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('240px')

      expect(nav.style.width).toBe('112px') // 200 + (140 - 250) / 1.25

      // Bottom clamp is 600 - 24 = 576px in local CSS px.
      fireEvent.pointerMove(window, { buttons: 1, clientX: 140, clientY: 950 })
      expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('576px')

      fireEvent.pointerUp(window)
      rectSpy.mockRestore()
    } finally {
      window.document.documentElement.style.removeProperty('--browser-ui-scale')
    }
  })

  it('restores the original width on a cancelled drag', () => {
    mount('/')
    const nav = screen.getByRole('navigation')
    startDrag(200)
    moveTo(300)
    fireEvent.pointerCancel(window)
    expect(nav.style.width).toBe('200px')
    expect($globalNavCollapsed.get()).toBe(false)
  })

  it.each([
    ['pointercancel', () => fireEvent.pointerCancel(window)],
    ['blur', () => fireEvent.blur(window)],
    ['lostpointercapture', () => fireEvent(resizeHandle(), new Event('lostpointercapture'))],
    ['buttons === 0', () => fireEvent.pointerMove(window, { buttons: 0, clientX: 120, clientY: 220 })]
  ])('clears the tracked drag pill Y when the drag ends via %s', (_label, release) => {
    window.document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    mount('/')
    const nav = screen.getByRole('navigation')
    const handle = resizeHandle()
    fireEvent.pointerDown(handle, { button: 0, clientX: 200, clientY: 220, pointerId: 1 })
    fireEvent.pointerMove(window, { buttons: 1, clientX: 120, clientY: 220 })
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('220px')

    release()
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('')
  })

  it('does not publish a drag pill Y when expanding from collapsed', () => {
    window.document.documentElement.setAttribute('data-renderer-animations-paused', 'true')
    $globalNavCollapsed.set(true)
    mount('/')
    const nav = screen.getByRole('navigation')
    const handle = resizeHandle()
    fireEvent.pointerDown(handle, { button: 0, clientX: 80, clientY: 240, pointerId: 1 })
    fireEvent.pointerMove(window, { buttons: 1, clientX: 140, clientY: 320 })
    expect(nav.querySelector('[data-slot="global-nav-drag-pill"]')).toBeNull()
    expect(nav.style.getPropertyValue('--nav-drag-pill-y')).toBe('')
    fireEvent.pointerUp(window)
  })
})

describe('the rail signals a waiting update (HADESK-329)', () => {
  const updateRow = () => screen.getByRole('navigation').querySelector('[data-slot="global-nav-update"]')

  it('adds no update row while the install is current', () => {
    $updateStatus.set({ behind: 0, supported: true, updateAvailable: false })
    mount('/')

    expect(updateRow()).toBeNull()
  })

  it('shows "Update available" in the rail foot and opens the Updates window from it', () => {
    $updateStatus.set({ behind: 3, supported: true, targetSha: 'abc123' })
    mount('/')

    const foot = screen.getByRole('navigation').querySelector('.portal-rail-foot') as HTMLElement
    const row = within(foot).getByRole('button', { name: 'Update available' })
    expect(row.querySelector('[data-slot="rail-alert"]')).toBeTruthy()

    fireEvent.click(row)

    expect($updateOverlayOpen.get()).toBe(true)
    expect($updateOverlayTarget.get()).toBe('client')
  })

  it('names a staged update "Restart to update" and an install in progress by its stage', () => {
    $updateStatus.set({ behind: 1, prestageStatus: 'ready', supported: true })
    mount('/')
    expect(screen.getByRole('button', { name: en.updates.restartToUpdate })).toBeTruthy()

    act(() => $updateApply.set({ ...$updateApply.get(), applying: true, stage: 'fetch' }))
    expect(screen.getByRole('button', { name: en.updates.stages.fetch })).toBeTruthy()
    expect(updateRow()?.getAttribute('data-phase')).toBe('installing')
  })
})
