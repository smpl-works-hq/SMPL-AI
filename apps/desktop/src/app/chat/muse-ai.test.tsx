import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, expect, it } from 'vitest'

import { MUSE_AI_PATH, setMuseAiEnabled } from '@/store/muse-ai'
import { $routeTiles, closeRouteTile } from '@/store/route-tiles'

import { MuseAiPage } from './muse-ai'
import { MuseAiAgent, useMuseAiVisible } from './sidebar/muse-ai-agent'

afterEach(() => {
  cleanup()
  closeRouteTile(MUSE_AI_PATH)
  setMuseAiEnabled(true)
})

function Entry() {
  return useMuseAiVisible() ? <MuseAiAgent /> : null
}

it('opens one Muse AI workspace tab and removes the entry when disabled', () => {
  render(<MemoryRouter><Entry /></MemoryRouter>)
  const entry = screen.getByRole('button', { name: 'Muse AI' })
  fireEvent.click(entry)
  fireEvent.click(entry)
  expect($routeTiles.get().filter(tile => tile.path === MUSE_AI_PATH)).toEqual([{ path: MUSE_AI_PATH, dir: 'center' }])
  cleanup()
  setMuseAiEnabled(false)
  render(<MemoryRouter><Entry /></MemoryRouter>)
  expect(screen.queryByRole('button', { name: 'Muse AI' })).toBeNull()
  expect($routeTiles.get().some(tile => tile.path === MUSE_AI_PATH)).toBe(false)
})

it('reuses an isolated persistent Muse browser profile with no address or search UI', () => {
  const page = render(<MuseAiPage />)
  const guest = page.container.querySelector('webview')!
  expect(guest.getAttribute('src')).toBe('https://muse.ai/')
  expect(guest.getAttribute('partition')).toBe('persist:smpl-muse-ai')
  expect(guest.getAttribute('webpreferences')).toContain('sandbox=yes')
  expect(guest.hasAttribute('allowpopups')).toBe(false)
  expect(page.container.querySelector('input, button, iframe')).toBeNull()
  page.unmount()
  expect(guest.isConnected).toBe(false)
  const reopened = render(<MuseAiPage />).container.querySelector('webview')!
  expect(reopened.getAttribute('partition')).toBe(guest.getAttribute('partition'))
})
