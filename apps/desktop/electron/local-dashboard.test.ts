import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import test from 'node:test'

import type { Session, WebContents } from 'electron'

import { createLocalDashboardLauncher, loadDashboardGuest } from './local-dashboard.ts'

function runtime(script: string) {
  return {
    command: process.execPath,
    args: ['-e', script],
    env: { HERMES_DASHBOARD_SESSION_TOKEN: 'desktop-only', HERMES_WEB_DIST: 'desktop-ui' },
    bootstrap: false,
    shell: false
  }
}

test('launches only inside the app, coalesces clicks, and accepts fresh handoffs', async () => {
  let starts = 0
  const link = 'http://127.0.0.1:9123/webapp/launch#ticket=' + 'a'.repeat(43)
  const open = createLocalDashboardLauncher(async args => {
    assert.deepEqual(args, ['dashboard', '--host', '127.0.0.1', '--no-open'])
    starts++
    return runtime(`
      const env = process.env
      if (env.HERMES_DASHBOARD_SESSION_TOKEN || env.HERMES_WEB_DIST || !env.HERMES_HOME) process.exit(5)
      const pipe = require('node:net').createConnection(env.SMPL_DASHBOARD_PIPE)
      pipe.end('${link}')
    `)
  }, tmpdir())
  assert.deepEqual(await Promise.all([open(), open()]), [link, link])
  assert.equal(starts, 1)
  assert.equal(await open(), link)
  assert.equal(starts, 2)
})

test('rejects external destinations and failed launches without running a shell', async () => {
  const failed = createLocalDashboardLauncher(async () => runtime('process.exit(1)'), tmpdir())
  const shell = createLocalDashboardLauncher(async () => ({ ...runtime('process.exit(0)'), shell: true }), tmpdir())
  const external = createLocalDashboardLauncher(
    async () =>
      runtime("require('node:net').createConnection(process.env.SMPL_DASHBOARD_PIPE).end('https://example.org/')"),
    tmpdir()
  )
  assert.equal(await failed(), null)
  assert.equal(await shell(), null)
  assert.equal(await external(), null)
})

test('keeps the original dashboard inside the requesting window and sends the ticket only to its own guest', async () => {
  const owner = { isDestroyed: () => false } as WebContents
  const partition = {} as Session
  const link = 'http://127.0.0.1:9119/webapp/launch#ticket=' + 'd'.repeat(43)
  const loaded: string[] = []
  const listeners = new Map<string, (event: { preventDefault(): void }, url: string) => void>()
  let destroyed = false
  const guest = {
    hostWebContents: owner,
    isDestroyed: () => destroyed,
    getType: () => 'webview',
    getURL: () => 'about:blank',
    session: partition,
    on: (name: string, handler: never) => listeners.set(name, handler),
    loadURL: async (url: string) => loaded.push(url)
  } as unknown as WebContents
  const launch = async () => link
  const other = { isDestroyed: () => false } as WebContents
  assert.equal(await loadDashboardGuest(other, guest, partition, launch), false)
  assert.equal(await loadDashboardGuest(owner, guest, {} as Session, launch), false)
  assert.equal(await loadDashboardGuest(owner, guest, partition, async () => 'https://example.org/'), false)
  assert.equal(await loadDashboardGuest(owner, guest, partition, launch), true)
  assert.deepEqual(loaded, [link])
  for (const name of ['will-navigate', 'will-redirect']) {
    let blocked = 0
    const event = {
      preventDefault: () => {
        blocked++
      }
    }
    listeners.get(name)!(event, 'http://127.0.0.1:9119/skills?profile=default')
    assert.equal(blocked, 0)
    listeners.get(name)!(event, 'http://127.0.0.1:9119.example.org/')
    listeners.get(name)!(event, 'https://example.org/')
    assert.equal(blocked, 2)
  }
  assert.equal(
    await loadDashboardGuest(owner, guest, partition, async () => {
      destroyed = true
      return link
    }),
    false
  )
  assert.deepEqual(loaded, [link])
})
