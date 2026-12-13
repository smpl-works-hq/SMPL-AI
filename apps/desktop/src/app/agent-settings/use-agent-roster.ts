import { useStore } from '@nanostores/react'
import { useQuery } from '@tanstack/react-query'
import { $connectionsRegistry } from '@/store/connection-registry-state'
import { $defaultProfileRoute } from '@/store/default-profile'
import { refreshFleetRoster } from '@/store/fleet-roster'
import { $profiles, refreshProfiles } from '@/store/profile'

import { useFleetRoster } from '../chat/sidebar/use-fleet-roster'
import { type SimplifiedAgent, useSimplifiedAgents } from '../chat/sidebar/use-simplified-agents'

import { isDefaultAgent } from './default-agent'
import { agentMachine } from './landing'

/** Every gateway lists at least its default agent, so an empty roster is loading until this window's
 *  agent list and the roster have both been read again; still empty after that, the reads failed. */
function useEmptyRosterLoad(empty: boolean) {
  const load = useQuery({
    queryKey: ['agent-roster', 'empty-load'],
    queryFn: async () => {
      await Promise.all([refreshProfiles(), refreshFleetRoster({ force: true })])

      return true
    },
    enabled: empty,
    retry: false,
    staleTime: 0
  })

  return {
    failed: empty && !load.isFetching && (load.isError || load.isSuccess) ? { error: load.error } : null,
    retry: () => void load.refetch()
  }
}

/** The roster every Agents surface lists, with which row is the default agent. */
export function useAgentRoster() {
  const profiles = useStore($profiles)
  const defaultRoute = useStore($defaultProfileRoute)
  const registry = useStore($connectionsRegistry)
  useFleetRoster(true)
  const { agents, owner } = useSimplifiedAgents([])
  const fallbackMachine = registry?.primary ?? owner

  const fallbackProfile =
    agentMachine(fallbackMachine) === agentMachine(owner) ? profiles.find(item => item.is_default)?.name : 'default'

  const load = useEmptyRosterLoad(agents.length === 0)

  const isDefault = (agent: SimplifiedAgent) =>
    isDefaultAgent(agent, defaultRoute, { connectionId: fallbackMachine, profile: fallbackProfile })

  return { agents, isDefault, ...load }
}
