import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { RootTooltipProvider } from '@/components/ui/tooltip'
import { en } from '@/i18n/en'

import { SimplifiedGlobalNav } from './simplified-global-nav'

const mocks = vi.hoisted(() => ({ botMode: true, open: vi.fn() }))
vi.mock('./simplified-bot-chat-row', async original => ({
  ...(await original<typeof import('./simplified-bot-chat-row')>()),
  useBotModeLoaded: () => mocks.botMode
}))
vi.mock('@/plugins/hermes-bots/roster-actions', async original => ({
  ...(await original<typeof import('@/plugins/hermes-bots/roster-actions')>()),
  openRosterBot: mocks.open
}))
vi.mock('@/app/agent-settings/use-agent-roster', () => ({
  useAgentRoster: () => ({
    agents: [
      { id: 'local/a', profile: 'research', connectionId: 'local', gateway: 'Laptop', label: 'Research' },
      { id: 'lab/a', profile: 'research', targetProfile: 'analyst', connectionId: 'lab', gateway: 'Lab', label: 'Research' }
    ]
  })
}))

afterEach(() => {
  cleanup()
  mocks.botMode = true
  mocks.open.mockClear()
})

function mount(route = '/') {
  const split = vi.fn()
  const navigate = vi.fn()
  render(
    <MemoryRouter initialEntries={[route]}>
      <RootTooltipProvider><SimplifiedGlobalNav onNavigate={navigate} onNewSessionSplit={split} /></RootTooltipProvider>
    </MemoryRouter>
  )
  return { split, navigate }
}

function pickLab() {
  fireEvent.click(screen.getByRole('button', { name: en.simplifiedAgents.agents }))
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByRole('button', { name: 'Research · Laptop' })).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Research · Lab' }))
}

it('opens the selected agent conversation with tab intent and the correct machine', () => {
  const { split, navigate } = mount()
  pickLab()
  expect(mocks.open).toHaveBeenCalledWith(
    expect.objectContaining({ connectionId: 'lab', name: 'research', targetProfile: 'analyst' }),
    { intent: 'tab', label: 'Research' }
  )
  expect(split).not.toHaveBeenCalled()
  expect(navigate).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('stacks a profile chat as a new tab when Bot Mode is off', () => {
  mocks.botMode = false
  const { split, navigate } = mount('/profiles')
  pickLab()
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ id: 'chat' }))
  expect(split).toHaveBeenCalledWith('center', {
    profile: 'research', route: { connectionId: 'lab', profile: 'research', targetProfile: 'analyst' }
  })
  expect(mocks.open).not.toHaveBeenCalled()
})

it('opens the agent directory from the settings button', () => {
  const { navigate } = mount()
  fireEvent.click(screen.getByRole('button', { name: en.profiles.manageProfiles }))
  expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ route: '/profiles' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
