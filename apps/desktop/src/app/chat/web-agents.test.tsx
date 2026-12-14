import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'

import { $routeTiles, closeRouteTile } from '@/store/route-tiles'
import { DOTS, MUSE_AI, setWebAgentEnabled, WEB_AGENTS } from '@/store/web-agents'

import { useWebAgents, WebAgentRow } from './sidebar/web-agent-row'
import { WebAgentPage } from './web-agent-page'

afterEach(() => {
  cleanup()
  for (const agent of WEB_AGENTS) {
    closeRouteTile(agent.path)
    setWebAgentEnabled(agent, true)
  }
})

function Entries() {
  return useWebAgents().map(agent => <WebAgentRow agent={agent} key={agent.path} />)
}

it.each(WEB_AGENTS)('opens one $label workspace tab and removes only its entry when disabled', agent => {
  render(<MemoryRouter><Entries /></MemoryRouter>)
  const entry = screen.getByRole('button', { name: agent.label })
  fireEvent.click(entry)
  fireEvent.click(entry)
  expect($routeTiles.get().filter(tile => tile.path === agent.path)).toEqual([{ path: agent.path, dir: 'center' }])
  cleanup()
  setWebAgentEnabled(agent, false)
  render(<MemoryRouter><Entries /></MemoryRouter>)
  expect(screen.queryByRole('button', { name: agent.label })).toBeNull()
  expect(screen.getAllByRole('button')).toHaveLength(1)
  expect($routeTiles.get().some(tile => tile.path === agent.path)).toBe(false)
})

it.each([
  { agent: MUSE_AI, url: 'https://muse.ai/', partition: 'persist:smpl-muse-ai' },
  { agent: DOTS, url: 'https://chatgpt.com/dots', partition: 'persist:smpl-dots' }
])('reuses an isolated $partition profile with no address or search UI', ({ agent, url, partition }) => {
  const page = render(<WebAgentPage agent={agent} />)
  const guest = page.container.querySelector('webview')!
  expect(guest.getAttribute('src')).toBe(url)
  expect(guest.getAttribute('partition')).toBe(partition)
  expect(guest.getAttribute('webpreferences')).toContain('sandbox=yes')
  expect(guest.hasAttribute('allowpopups')).toBe(false)
  expect(page.container.querySelector('input, button, iframe')).toBeNull()
  page.unmount()
  expect(guest.isConnected).toBe(false)
  const reopened = render(<WebAgentPage agent={agent} />).container.querySelector('webview')!
  expect(reopened.getAttribute('partition')).toBe(partition)
})

function dotsPage() {
  const page = render(<WebAgentPage agent={DOTS} />)
  const guest = Object.assign(page.container.querySelector<HTMLElement>('webview')!, {
    getURL: vi.fn(() => DOTS.url as string),
    loadURL: vi.fn().mockResolvedValue(undefined),
    insertCSS: vi.fn().mockResolvedValue('style')
  })
  function navigate(url: string, sameDocument = false, httpResponseCode = 200) {
    guest.getURL.mockReturnValue(url)
    if (!sameDocument) {
      fireEvent(guest, Object.assign(new Event('did-frame-navigate'), { isMainFrame: true, httpResponseCode }))
    }
    fireEvent(guest, Object.assign(new Event(sameDocument ? 'did-navigate-in-page' : 'dom-ready'), { isMainFrame: true }))
  }
  return { guest, navigate }
}

it('shows Dots after sign-in, hides ChatGPT navigation and returns from unrelated chats', async () => {
  const { guest, navigate } = dotsPage()
  navigate('https://chatgpt.com/')
  expect(guest.loadURL).toHaveBeenCalledWith('https://chatgpt.com/auth/login_with?callback_path=%2Fdots%2F')
  navigate('https://auth.openai.com/log-in')
  expect(guest.style.visibility).toBe('visible')
  expect(guest.insertCSS).not.toHaveBeenCalled()
  navigate('https://chatgpt.com/')
  expect(guest.style.visibility).toBe('hidden')
  expect(guest.loadURL).toHaveBeenLastCalledWith(DOTS.url)
  navigate(DOTS.url + '/example')
  await waitFor(() => expect(guest.style.visibility).toBe('visible'))
  expect(guest.insertCSS).toHaveBeenCalledWith(expect.stringContaining('Chat history'))
  navigate(DOTS.url + '/example#activity', true)
  expect(guest.insertCSS).toHaveBeenCalledTimes(1)
  navigate('https://chatgpt.com/c/other', true)
  expect(guest.style.visibility).toBe('hidden')
  expect(guest.loadURL).toHaveBeenCalledTimes(3)
  expect(guest.loadURL).toHaveBeenLastCalledWith(DOTS.url)
})

it.each([200, 500])('offers sign-in once for the signed-out Dots response %i', status => {
  const { guest, navigate } = dotsPage()
  navigate(DOTS.url + '/', false, status)
  expect(guest.loadURL).toHaveBeenCalledWith('https://chatgpt.com/auth/login_with?callback_path=%2Fdots%2F')
  expect(guest.insertCSS).not.toHaveBeenCalled()
  navigate('https://auth.openai.com/log-in')
  expect(guest.style.visibility).toBe('visible')
  navigate(DOTS.url + '/', false, 500)
  expect(screen.getByRole('alert').textContent).toContain('Dots')
  expect(guest.loadURL).toHaveBeenCalledTimes(1)
})

it('never styles lookalike origins or loops if Dots is unavailable', () => {
  const { guest, navigate } = dotsPage()
  navigate('https://chatgpt.com.example/dots')
  navigate('https://chatgpt.com/dots-other')
  expect(guest.insertCSS).not.toHaveBeenCalled()
  expect(guest.loadURL).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('alert').textContent).toContain('Dots')
})
