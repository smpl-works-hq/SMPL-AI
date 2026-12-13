import { useStore } from '@nanostores/react'
import { Button } from '@/components/ui/button'
import { $updateChecking, $updateStatus, checkUpdates, startActiveUpdate } from '@/store/updates'
import { SettingsContent } from './primitives'
import release from '../../../../../smpl/version.json'

const messages = {
  current: 'SMPL AI is up to date.',
  ready: 'An update is available.',
  preparing: 'A new Hermes release is being prepared for SMPL AI.',
  blocked: 'The new engine needs compatibility fixes. Your installed version is unchanged.'
}

export function SmplUpdates() {
  const update = useStore($updateStatus)
  const checking = useStore($updateChecking)
  const state = update?.smplState
  const ready = state === 'ready' && !update?.error
  const status = checking ? 'Checking for updates…'
    : update?.error ? 'Unable to check for updates. Check your connection and try again.'
    : state ? messages[state] : 'Check for a newer version of SMPL AI.'
  const link = ready && /^v\d+\.\d+\.\d+$/.test(update?.latestTag || '')
    ? 'https://github.com/smpl-works-hq/SMPL-AI/releases/tag/' + update?.latestTag
    : 'https://github.com/smpl-works-hq/SMPL-AI/releases'

  return (
    <SettingsContent>
      <section className="space-y-5 py-5">
        <h2 className="text-xl font-semibold">Software Updates</h2>
        <dl className="grid grid-cols-[1fr_auto] gap-3 text-sm">
          <dt>SMPL AI</dt><dd>v{release.version}</dd>
          <dt>Hermes engine</dt><dd>{release.upstream}</dd>
          <dt>Channel</dt><dd>Stable</dd>
        </dl>
        <div className="space-y-3 rounded-xl border p-4 text-sm">
          <p role="status" className="font-medium">{status}</p>
          {ready && <p>SMPL AI {update?.latestTag}</p>}
          {update?.smplLatestEngine && update.smplLatestEngine !== release.upstream &&
            <p>Latest upstream release · {update.smplLatestEngine}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={checking} variant="outline" onClick={() => void checkUpdates({ force: true })}>Check for updates</Button>
            {ready && <Button disabled={checking} onClick={() => startActiveUpdate('client')}>Download &amp; Install</Button>}
            <a className="underline underline-offset-4" href={link} target="_blank" rel="noreferrer">View changelog</a>
          </div>
        </div>
        <p className="text-sm opacity-75">SMPL AI checks on launch and every six hours. Installing an update backs up agent data and restarts the app.</p>
        <p className="text-xs opacity-70">SMPL Works · Based on Hermes Agent by Nous Research · MIT</p>
      </section>
    </SettingsContent>
  )
}
