import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $apiRequestScope } from '@/api/client'
import { ComposerStatusStack } from '@/app/chat/composer/status-stack'
import { CreateAccountCard } from '@/app/chat/sidebar/portal/create-account-card'
import { UsageStatsCard } from '@/app/chat/sidebar/portal/usage-stats-card'
import { SharedMetricsConsentDialog } from '@/components/shared-metrics/consent-dialog'
import { en } from '@/i18n/en'
import { bindDesktopMetrics, resetDesktopMetricsForTests } from '@/store/desktop-metrics'
import { immediateMetricsLocks } from '@/store/desktop-metrics-test-locks'
import { $firstTimeSplash } from '@/store/first-time-splash'
import type * as GatewayStore from '@/store/gateway'
import { $guidanceLedger } from '@/store/guidance-ledger'
import { $traySeen } from '@/store/notification-tray'
import { $desktopOnboarding } from '@/store/onboarding'
import { markOnboardingDecided } from '@/store/onboarding-presence'
import { $activeGatewayProfile } from '@/store/profile'
import { $renameSplash } from '@/store/rename-splash'
import { $sharedMetricsConsent, $sharedMetricsDetailsOpen, type SharedMetricsConsent } from '@/store/shared-metrics'
import { $shellChoice } from '@/store/shell-variant'
import { $usageStatsOfferPlace } from '@/store/usage-stats-offer'
import { $visitorAccess } from '@/store/visitor-access'

import { discoveryCopy } from './discovery-copy'
import { NotificationBell } from './notification-tray'
import { usageStatsCopy } from './usage-stats-copy'

const requestGateway = vi.fn()

vi.mock('@/app/gateway/hooks/use-gateway-request', () => ({
  useGatewayRequest: () => ({ requestGateway })
}))

// The consent host and the sidebar card dial the focused (connection, profile) directly.
vi.mock('@/store/gateway', async importOriginal => ({
  ...(await importOriginal<typeof GatewayStore>()),
  requestGatewayForAgent: (_connection: unknown, _profile: unknown, method: string, params?: Record<string, unknown>) =>
    requestGateway(method, params)
}))

// Onboarding's due check answered "not due": the consent host may read the answer.
markOnboardingDecided()

const copy = usageStatsCopy('en')
const tray = discoveryCopy('en').tray
const initialOnboarding = $desktopOnboarding.get()
const initialProfile = $activeGatewayProfile.get()
const initialScope = $apiRequestScope.get()
const UNDECIDED: SharedMetricsConsent = { enabled: false, send: false, decided: false }

/** The backend: `shared_metrics.status` reads the stored answer, `shared_metrics.set` writes it. */
function installBackend(initial: SharedMetricsConsent = UNDECIDED) {
  let stored = initial

  requestGateway.mockImplementation(async (method: string, params?: Record<string, unknown>) => {
    if (method === 'shared_metrics.set') {
      const enabled = params?.enabled === true
      stored = { enabled, send: enabled && params?.send === true, decided: true }
    }

    return stored
  })
}

const writes = () => requestGateway.mock.calls.filter(([method]) => method === 'shared_metrics.set')

/** The redesign's pieces the offer moves between: the rail's bell, the chat sidebar's foot, the
 *  composer's status stack, and the app-level consent host that paints the dialog. */
function renderApp() {
  return render(
    <MemoryRouter>
      <nav>
        <NotificationBell />
      </nav>
      <div className="portal-sidebar" data-slot="sidebar">
        <div data-slot="new-session-split">
          <button type="button">New chat</button>
        </div>
        <CreateAccountCard />
        <UsageStatsCard />
      </div>
      <ComposerStatusStack queue={null} sessionId="chat" />
      <SharedMetricsConsentDialog enabled profile="havoc" />
    </MemoryRouter>
  )
}

const card = () => screen.queryByRole('region', { name: copy.card.title })
const strip = () => screen.queryByText(en.sharedMetrics.stripBody)

async function openTray() {
  fireEvent.click(screen.getByRole('button', { name: tray.title }))

  return within(await screen.findByRole('dialog', { name: tray.title }))
}

beforeEach(() => {
  window.localStorage.clear()
  // The metrics hook binds the focused owner; a first-run answer applies its gate to that owner.
  immediateMetricsLocks()
  $apiRequestScope.set({ connectionId: null, profile: 'havoc' })
  resetDesktopMetricsForTests()
  bindDesktopMetrics(null, '|havoc')
  $shellChoice.set(true)
  $guidanceLedger.set({})
  $traySeen.set([])
  $activeGatewayProfile.set('havoc')
  $desktopOnboarding.set({ ...initialOnboarding, configured: true })
  installBackend()
})

afterEach(() => {
  cleanup()
  resetDesktopMetricsForTests()
  $apiRequestScope.set(initialScope)
  requestGateway.mockReset()
  $shellChoice.set(null)
  $guidanceLedger.set({})
  $activeGatewayProfile.set(initialProfile)
  $desktopOnboarding.set(initialOnboarding)
  $sharedMetricsConsent.set(null)
  $sharedMetricsDetailsOpen.set(false)
  $firstTimeSplash.set(null)
  $renameSplash.set(null)
  $visitorAccess.set({ kind: 'open' })
  vi.unstubAllGlobals()
})

describe('SMPL usage privacy', () => {
  it.each([true, false])('does not request usage data in either layout (redesigned %s)', async redesigned => {
    $shellChoice.set(redesigned)
    renderApp()
    await waitFor(() => expect($sharedMetricsConsent.get()?.decided).toBe(false))
    expect(card()).toBeNull()
    expect(strip()).toBeNull()
    expect($usageStatsOfferPlace.get()).toBeNull()
    expect(writes()).toHaveLength(0)
  })

  it('does not revive an offer dismissed by a previous version in the tray', async () => {
    $guidanceLedger.set({ usageStatsOffer: 'deferred' })
    renderApp()
    await waitFor(() => expect($sharedMetricsConsent.get()?.decided).toBe(false))
    const panel = await openTray()
    expect(panel.queryByText(copy.tray.title)).toBeNull()
    expect($usageStatsOfferPlace.get()).toBeNull()
    expect(writes()).toHaveLength(0)
  })

  it('keeps explicit choices intact', async () => {
    installBackend({ enabled: true, send: true, decided: true })
    renderApp()
    await waitFor(() => expect($sharedMetricsConsent.get()?.send).toBe(true))
    expect(card()).toBeNull()
    expect(strip()).toBeNull()
    expect(writes()).toHaveLength(0)
  })
})
