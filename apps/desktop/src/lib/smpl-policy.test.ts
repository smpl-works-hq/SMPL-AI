import { expect, it } from 'vitest'

import { isNousBilling, isNousError, isNousNotice, smplPolicy } from './smpl-policy'

it('suppresses account offers and credit notifications without hiding unrelated notices', () => {
  expect(smplPolicy.offerUsageSharing).toBe(false)
  expect(smplPolicy.promoteNous).toBe(false)
  for (const key of ['credits.usage', 'credits.depleted', 'credits.restored', 'nous.trial']) {
    expect(isNousNotice(key)).toBe(true)
  }
  expect(isNousNotice('routine-result')).toBe(false)
  expect(isNousNotice('app-update')).toBe(false)
  expect(isNousNotice(undefined)).toBe(false)
  expect(isNousBilling({ provider: 'openai', is_nous: false })).toBe(false)
  expect(isNousBilling({ provider: 'nous' })).toBe(true)
  expect(isNousBilling({ is_nous: true })).toBe(true)
  expect(isNousError({ code: 'free_tier_rate_limited' })).toBe(true)
  expect(isNousError({ provider: 'nous', code: 'auth' })).toBe(true)
  expect(isNousError({ provider: 'llamacpp', code: 'auth' })).toBe(false)
})
