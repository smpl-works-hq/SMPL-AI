import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { PluginSettingsEntry } from '@/contrib/settings-pages'
import type { HermesConnection } from '@/global'
import { I18nProvider } from '@/i18n'
import { DOTS, MUSE_AI } from '@/store/web-agents'
import { $routeTiles, openRouteTile } from '@/store/route-tiles'
import { en } from '@/i18n/en'
import { DOCS_URL } from '@/lib/docs'
import type * as ExternalLinkModule from '@/lib/external-link'
import { openExternalLink } from '@/lib/external-link'
import { $commandPaletteOpen, $commandPalettePage, $commandPaletteSeed } from '@/store/command-palette'
import { previewInterfaceMode } from '@/store/interface-mode'
import { $activeGatewayProfile } from '@/store/profile'
import { $connection } from '@/store/session'
import { $shellChoice } from '@/store/shell-variant'

import type * as PluginSettingsModule from './plugin-settings'
import { redesignSettingsLabels } from './redesign-navigation'
import { redesignNavigationCopy } from './redesign-navigation-copy'
import { $settingsHomeBannerDismissed, SettingsHome } from './settings-home'
import { settingsHomeCopy } from './settings-home-copy'

import { SettingsView } from './index'

const pluginEntries = vi.hoisted(() => ({ current: [] as PluginSettingsEntry[] }))
const servedByCloud = vi.hoisted(() => vi.fn(() => false))

vi.mock('@/lib/hermes-cloud-host', () => ({ servedByHermesCloud: servedByCloud }))

vi.mock('./plugin-settings', async importOriginal => ({
  ...(await importOriginal<typeof PluginSettingsModule>()),
  usePluginSettingsEntries: () => pluginEntries.current
}))

vi.mock('@/lib/external-link', async importOriginal => ({
  ...(await importOriginal<typeof ExternalLinkModule>()),
  openExternalLink: vi.fn()
}))

const copy = settingsHomeCopy('en')
const labels = redesignSettingsLabels(en, redesignNavigationCopy('en'))

function LocationProbe() {
  const { hash, pathname, search } = useLocation()

  return <output data-testid="location">{`${pathname}${search}${hash}`}</output>
}

function renderSettings(initialEntry: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SettingsView onClose={vi.fn()} />
        <LocationProbe />
      </QueryClientProvider>
    </MemoryRouter>
  )
}

function location() {
  const raw = screen.getByTestId('location').textContent ?? ''
  const [pathAndQuery, hash = ''] = raw.split('#')
  const [pathname, query = ''] = pathAndQuery.split('?')

  return { hash, pathname, params: new URLSearchParams(query) }
}

function home() {
  return screen.getByTestId('settings-home')
}

const originalDesktop = window.hermesDesktop

beforeEach(() => {
  $shellChoice.set(true)
  previewInterfaceMode(null)
  $activeGatewayProfile.set('default')
  $connection.set(null)
  $settingsHomeBannerDismissed.set(false)
  $commandPaletteOpen.set(false)
  $commandPalettePage.set(null)
  $commandPaletteSeed.set(null)
  pluginEntries.current = []
  servedByCloud.mockClear()
  servedByCloud.mockReturnValue(false)
  vi.mocked(openExternalLink).mockClear()
  window.hermesDesktop = {
    ...originalDesktop,
    api: vi.fn(async () => ({ ok: false, status: 503, error: 'offline' }))
  } as typeof window.hermesDesktop
})

afterEach(() => {
  cleanup()
  window.hermesDesktop = originalDesktop
  $shellChoice.set(null)
  previewInterfaceMode(null)
  $activeGatewayProfile.set('default')
  $connection.set(null)
  $settingsHomeBannerDismissed.set(false)
  $commandPaletteOpen.set(false)
  $commandPalettePage.set(null)
  $commandPaletteSeed.set(null)
  pluginEntries.current = []
  servedByCloud.mockReset()
})

describe('the full-page Settings home (HADESK-440)', () => {
  it('renders at /settings with no tab and lists every destination the popover held, in order', () => {
    renderSettings('/settings')

    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    expect(home()).toBeTruthy()

    const rows = [...home().querySelectorAll('.global-settings-link-row')].map(row => row.textContent)
    expect(rows).toEqual([
      `${labels.billing}${copy.rows.billing}`,
      `${labels.usage}${copy.rows.usage}`,
      `${labels.sessions}${copy.rows.sessions}`,
      `${en.settings.nav.backup}${copy.rows.backup}`,
      `${copy.modelsRowLabel}${copy.rows.models}`,
      `Providers & Keys${copy.rows.providers}`,
      en.simplifiedAgents.agents + copy.rows.agents,
      'Connections' + copy.rows['app-connections'],
      'SMPL AI Market' + copy.rows.market,
      `${labels['config:appearance']}${copy.rows.appearance}`,
      `${labels.notifications}${copy.rows.notifications}`,
      `${labels.keybinds}${copy.rows.keybinds}`,
      copy.dashboardLabel + copy.rows.dashboard,
      `${labels.gateway}${copy.rows.gateway}`,
      `${labels.system}${copy.rows.system}`,
      `${labels.about}${copy.rows.about}`,
      `${en.catalog.documentation}${copy.rows.documentation}`,
      `${labels['config:advanced']}${copy.rows.advanced}`
    ])
  })

  it('keeps the same inventory across Simple and Advanced modes and an offline host', () => {
    const collect = () => [...home().querySelectorAll('.global-settings-link-row')].map(row => row.textContent)
    const { unmount } = renderSettings('/settings')
    const advanced = collect()
    unmount()

    previewInterfaceMode('simple')
    const simple = renderSettings('/settings')
    expect(collect()).toEqual(advanced)
    simple.unmount()

    previewInterfaceMode(null)
    window.hermesDesktop = {
      ...originalDesktop,
      api: vi.fn(async () => ({ ok: false, status: 503, error: 'offline' }))
    } as typeof window.hermesDesktop
    renderSettings('/settings')
    expect(collect()).toEqual(advanced)
  })

  it('toggles Muse AI and Dots independently from Models and closes only the disabled tab', () => {
    renderSettings('/settings')
    const destination = within(home()).getByText(copy.rows.agents)
    fireEvent.click(destination)
    expect(location().params.get('tab')).toBe('agents')
    const toggle = screen.getByRole('switch', { name: 'Muse AI' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    const dots = screen.getByRole('switch', { name: 'Dots' })
    expect(dots.getAttribute('aria-checked')).toBe('true')
    openRouteTile(MUSE_AI.path, 'center')
    openRouteTile(DOTS.path, 'center')
    fireEvent.click(dots)
    expect(DOTS.enabled.get()).toBe(false)
    expect($routeTiles.get().some(tile => tile.path === DOTS.path)).toBe(false)
    expect($routeTiles.get().some(tile => tile.path === MUSE_AI.path)).toBe(true)
    fireEvent.click(dots)
    expect(DOTS.enabled.get()).toBe(true)
    fireEvent.click(toggle)
    expect(MUSE_AI.enabled.get()).toBe(false)
    expect(DOTS.enabled.get()).toBe(true)
    expect($routeTiles.get().some(tile => tile.path === MUSE_AI.path)).toBe(false)
    fireEvent.click(toggle)
    expect(MUSE_AI.enabled.get()).toBe(true)
  })

  it('opens the full dashboard in an isolated workspace with no external browser or launch URL in the DOM', async () => {
    const openLocalDashboard = vi.fn(async (_guestId: number) => true)
    const openExternal = vi.fn()
    window.hermesDesktop = { ...window.hermesDesktop, openLocalDashboard, openExternal } as typeof window.hermesDesktop
    renderSettings('/settings')
    fireEvent.click(within(home()).getByText(copy.dashboardLabel))
    await waitFor(() => expect(location().params.get('tab')).toBe('dashboard'))
    const panel = screen.getByRole('region', { name: copy.dashboardLabel })
    const view = panel.querySelector('webview')!
    expect(view.getAttribute('src')).toBe('about:blank')
    expect(view.getAttribute('partition')).toBe('persist:smpl-dashboard')
    expect(view.getAttribute('webpreferences')).toContain('sandbox=yes')
    Object.assign(view, { getWebContentsId: () => 37, canGoBack: () => false, canGoForward: () => false })
    fireEvent(view, new Event('dom-ready'))
    fireEvent(view, new Event('dom-ready'))
    expect(openLocalDashboard).toHaveBeenCalledExactlyOnceWith(37)
    fireEvent(view, Object.assign(new Event('did-navigate'), { url: 'http://127.0.0.1:9119/skills?profile=default' }))
    expect(within(panel).queryByRole('status')).toBeNull()
    expect(view.getAttribute('src')).toBe('about:blank')
    expect(openExternalLink).not.toHaveBeenCalled()
    const suggest = (url: string) =>
      fireEvent(
        view,
        Object.assign(new Event('ipc-message'), {
          channel: 'smpl-dashboard-popup',
          args: [url]
        })
      )
    suggest('file:///not-allowed')
    expect(within(panel).queryByText(/Open in browser/)).toBeNull()
    suggest('https://example.org/signin?private=1')
    expect(openExternal).not.toHaveBeenCalled()
    expect(panel.textContent).not.toContain('private=1')
    fireEvent.click(within(panel).getByText(/Open in browser.*example.org/))
    expect(openExternal).toHaveBeenCalledWith('https://example.org/signin?private=1')
    fireEvent.click(within(panel).getByRole('button', { name: 'Settings' }))
    expect(home()).toBeTruthy()
    expect(view.isConnected).toBe(false)
  })

  it('offers a fresh dashboard guest after a failed handoff', async () => {
    const openLocalDashboard = vi.fn(async (_guestId: number) => false)
    window.hermesDesktop = { ...window.hermesDesktop, openLocalDashboard } as typeof window.hermesDesktop
    renderSettings('/settings?tab=dashboard')
    const panel = screen.getByRole('region', { name: copy.dashboardLabel })
    const view = panel.querySelector('webview')!
    Object.assign(view, { getWebContentsId: () => 45 })
    fireEvent(view, new Event('dom-ready'))
    expect(await within(panel).findByText(copy.dashboardError)).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: en.common.retry }))
    expect(view.isConnected).toBe(false)
    expect(panel.querySelector('webview')).toBeTruthy()
  })

  it('groups rows under the contextual, non-navigable headings', () => {
    renderSettings('/settings')

    for (const section of Object.values(copy.sections)) {
      const heading = screen.getByRole('heading', { name: section.title })
      expect(heading.tagName).toBe('H3')
      expect(screen.getByText(section.description)).toBeTruthy()
    }
  })

  it.each([
    ['Connections', 'app-connections'],
    ['SMPL AI Market', 'market']
  ])('opens %s at its Settings tab and returns via the breadcrumb', async (label, tab) => {
    renderSettings('/settings')
    fireEvent.click(within(home()).getByRole('button', { name: new RegExp(`^${label}`) }))
    await waitFor(() => expect(location().params.get('tab')).toBe(tab))
    expect(location().pathname).toBe('/settings')
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
    expect(home()).toBeTruthy()
  })

  it.each([
    ['Account & Plan', 'billing'],
    ['Usage', 'usage'],
    ['Chats & History', 'sessions'],
    ['Backup & Transfer', 'backup'],
    ['Models & fallbacks', 'config:model'],
    ['Appearance', 'config:appearance'],
    ['Notifications', 'notifications'],
    ['Keyboard Shortcuts', 'keybinds'],
    ['Machines', 'gateway'],
    ['System', 'system'],
    ['About & Updates', 'about'],
    ['Advanced', 'config:advanced']
  ])('opens %s at its existing settings tab', (label, tab) => {
    renderSettings('/settings')
    fireEvent.click(within(home()).getByRole('button', { name: new RegExp(`^${label}`) }))

    const { pathname, params } = location()
    expect(pathname).toBe('/settings')
    expect(params.get('tab')).toBe(tab)
  })

  it('opens Providers & Keys on the active agent page, preserving the active agent and connection', () => {
    $activeGatewayProfile.set('research')
    $connection.set({ connectionId: 'studio-mac' } as HermesConnection)
    renderSettings('/settings')
    fireEvent.click(within(home()).getByRole('button', { name: /^Providers & Keys/ }))

    const { pathname, params } = location()
    expect(pathname).toBe('/settings')
    expect(params.get('tab')).toBe('agent:providers')
    expect(params.get('agentProfile')).toBe('research')
    expect(params.get('connection')).toBe('studio-mac')
    expect(params.get('panel')).toBe('settings')
  })

  it('names Backup & Transfer as Backup on a Hermes Cloud-served Webapp, and opens its tab', () => {
    servedByCloud.mockReturnValue(true)
    renderSettings('/settings')

    expect(within(home()).queryByRole('button', { name: /^Backup & Transfer/ })).toBeNull()
    fireEvent.click(within(home()).getByRole('button', { name: /^Backup/ }))

    const { pathname, params } = location()
    expect(pathname).toBe('/settings')
    expect(params.get('tab')).toBe('backup')
  })

  it('shows Plugin settings only when plugin settings pages exist, and opens the Plugins tab', () => {
    const firstRender = renderSettings('/settings')
    expect(within(home()).queryByRole('button', { name: /^Plugins/ })).toBeNull()
    firstRender.unmount()

    pluginEntries.current = [
      {
        children: [],
        id: 'weather',
        key: 'weather',
        kind: 'desktop',
        order: 0,
        pluginId: 'weather',
        render: () => null,
        title: 'Weather',
        uid: 'desktop:weather'
      }
    ]
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <I18nProvider configClient={null} initialLocale="en">
          <SettingsHome />
          <LocationProbe />
        </I18nProvider>
      </MemoryRouter>
    )
    fireEvent.click(within(home()).getByRole('button', { name: /^Plugins/ }))

    const { pathname, params } = location()
    expect(pathname).toBe('/settings')
    expect(params.get('tab')).toBe('plugins')
  })

  it('opens Documentation externally', () => {
    renderSettings('/settings')
    fireEvent.click(within(home()).getByRole('button', { name: /^Documentation/ }))

    expect(openExternalLink).toHaveBeenCalledWith(DOCS_URL)
  })

  it('opens the settings palette from the header search', () => {
    renderSettings('/settings')
    fireEvent.click(screen.getByRole('button', { name: 'Search settings' }))

    expect($commandPaletteOpen.get()).toBe(true)
    expect($commandPalettePage.get()).toBe('settings')
  })

  it('shows the first-visit banner, then swaps to the dismissed description and agent link', () => {
    renderSettings('/settings')

    expect(screen.getByText(copy.description.firstVisit)).toBeTruthy()
    expect(screen.getByText(copy.banner.title)).toBeTruthy()
    expect(screen.getByTestId('settings-home-banner')).toBeTruthy()
    expect(screen.queryByTestId('settings-home-agent-settings-link')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: copy.banner.dismiss }))

    expect(screen.queryByText(copy.banner.title)).toBeNull()
    expect(screen.getByText(copy.description.dismissed)).toBeTruthy()
    expect(screen.getByTestId('settings-home-agent-settings-link')).toBeTruthy()
    expect(screen.getByRole('button', { name: copy.agentSettingsLink })).toBeTruthy()
    expect(screen.queryByTestId('settings-home-banner')).toBeNull()
    expect($settingsHomeBannerDismissed.get()).toBe(true)
  })

  it('opens the Agents page from the first-visit banner', () => {
    $activeGatewayProfile.set('research')
    renderSettings('/settings')
    fireEvent.click(screen.getByRole('button', { name: copy.banner.agentSettings }))

    const { pathname, params } = location()
    expect(pathname).toBe('/profiles')
    expect(params.toString()).toBe('')
  })

  it('opens the Agents page from the dismissed header link', () => {
    $activeGatewayProfile.set('research')
    renderSettings('/settings')
    fireEvent.click(screen.getByRole('button', { name: copy.banner.dismiss }))
    fireEvent.click(screen.getByRole('button', { name: copy.agentSettingsLink }))

    const { pathname, params } = location()
    expect(pathname).toBe('/profiles')
    expect(params.toString()).toBe('')
  })

  it('accepts an explicit home state', () => {
    renderSettings('/settings?tab=home')

    expect(home()).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
  })
})

describe('Settings detail pages after the home lands', () => {
  it('keeps /settings?tab=appearance on its detail page, with a Settings breadcrumb back home', () => {
    renderSettings('/settings?tab=config:appearance')

    expect(screen.queryByTestId('settings-home')).toBeNull()
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: labels['config:appearance']
      })
    ).toBeTruthy()

    const breadcrumb = screen.getByRole('navigation', { name: 'Settings' })
    expect(within(breadcrumb).getByText(labels['config:appearance'])).toBeTruthy()
    fireEvent.click(within(breadcrumb).getByRole('button', { name: 'Settings' }))

    expect(location().pathname).toBe('/settings')
    expect(location().params.toString()).toBe('')
    expect(home()).toBeTruthy()
  })

  it('keeps the System hash deep link working and adds the same breadcrumb', () => {
    renderSettings('/settings?tab=system#logs')

    expect(screen.queryByTestId('settings-home')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: labels.system })).toBeTruthy()
    expect(location().hash).toBe('logs')

    const breadcrumb = screen.getByRole('navigation', { name: 'Settings' })
    fireEvent.click(within(breadcrumb).getByRole('button', { name: 'Settings' }))
    expect(location().pathname).toBe('/settings')
  })

  it('keeps the Advanced sub-page deep link working', () => {
    renderSettings('/settings?tab=config:advanced&page=runtime')

    expect(screen.queryByTestId('settings-home')).toBeNull()
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: labels['config:advanced']
      })
    ).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Settings' })).toBeTruthy()
  })
})
