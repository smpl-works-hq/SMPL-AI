import { useStore } from '@nanostores/react'

import { $museAiEnabled, MUSE_AI_LABEL, setMuseAiEnabled } from '@/store/muse-ai'

import { SettingsContent, ToggleRow } from './primitives'
import { SettingsCard, SettingsOverview } from './settings-card'
import { useSettingsHomeCopy } from './settings-home-copy'

export function WebAgentsSettings() {
  const copy = useSettingsHomeCopy()
  const enabled = useStore($museAiEnabled)

  return (
    <SettingsContent>
      <SettingsOverview>
        <SettingsCard>
          <ToggleRow checked={enabled} description={copy.rows.agents} label={MUSE_AI_LABEL} onChange={setMuseAiEnabled} />
        </SettingsCard>
      </SettingsOverview>
    </SettingsContent>
  )
}
