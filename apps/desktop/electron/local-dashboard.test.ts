import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import test from 'node:test'

import { createLocalDashboardLauncher } from './local-dashboard.ts'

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
  const external = createLocalDashboardLauncher(async () => runtime(
    "require('node:net').createConnection(process.env.SMPL_DASHBOARD_PIPE).end('https://example.org/')"
  ), tmpdir())
  assert.equal(await failed(), null)
  assert.equal(await shell(), null)
  assert.equal(await external(), null)
})
