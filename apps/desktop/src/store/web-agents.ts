import { Codecs, persistentAtom } from '@/lib/persisted'

import { closeRouteTile } from './route-tiles'

export const MUSE_AI = {
  label: 'Muse AI',
  path: '/muse-ai',
  url: 'https://muse.ai/',
  partition: 'persist:smpl-muse-ai',
  enabled: persistentAtom('smpl.desktop.agents.muse.enabled.v1', true, Codecs.bool)
} as const

export const DOTS = {
  label: 'Dots',
  path: '/dots',
  // ChatGPT resolves the signed-in account's own Dot. Never store a user's private conversation URL.
  url: 'https://chatgpt.com/dots',
  partition: 'persist:smpl-dots',
  enabled: persistentAtom('smpl.desktop.agents.dots.enabled.v1', true, Codecs.bool)
} as const

export const WEB_AGENTS = [MUSE_AI, DOTS] as const
export type WebAgent = (typeof WEB_AGENTS)[number]

export function setWebAgentEnabled(agent: WebAgent, enabled: boolean) {
  agent.enabled.set(enabled)
  if (!enabled) closeRouteTile(agent.path)
}
