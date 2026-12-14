import { Codecs, persistentAtom } from '@/lib/persisted'

import { closeRouteTile } from './route-tiles'

export const MUSE_AI_PATH = '/muse-ai'
export const MUSE_AI_LABEL = 'Muse AI'
export const $museAiEnabled = persistentAtom('smpl.desktop.agents.muse.enabled.v1', true, Codecs.bool)

export function setMuseAiEnabled(enabled: boolean) {
  $museAiEnabled.set(enabled)
  if (!enabled) closeRouteTile(MUSE_AI_PATH)
}
