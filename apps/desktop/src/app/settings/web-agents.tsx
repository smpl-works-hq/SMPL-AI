import { useStore } from '@nanostores/react'

import { setWebAgentEnabled, WEB_AGENTS, type WebAgent } from '@/store/web-agents'

import { SettingsContent, ToggleRow } from './primitives'
import { SettingsCard, SettingsOverview } from './settings-card'

function AgentToggle({ agent }: { agent: WebAgent }) {
  const enabled = useStore(agent.enabled)
  return (
    <ToggleRow
      checked={enabled}
      description={new URL(agent.url).hostname}
      label={agent.label}
      onChange={value => setWebAgentEnabled(agent, value)}
    />
  )
}

export function WebAgentsSettings() {
  return (
    <SettingsContent>
      <SettingsOverview>
        <SettingsCard>
          {WEB_AGENTS.map(agent => <AgentToggle agent={agent} key={agent.path} />)}
        </SettingsCard>
      </SettingsOverview>
    </SettingsContent>
  )
}
