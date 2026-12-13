/** SMPL keeps provider setup and privacy choices in Settings. No unsolicited offers. */
export const smplPolicy = {
  offerUsageSharing: false,
  promoteNous: false
}

export function isNousNotice(key?: string): boolean {
  return typeof key === 'string' && /^(?:credits|nous)(?:[.:_-]|$)/i.test(key)
}

export function isNousError(surface?: { provider?: string; code?: string } | null): boolean {
  const code = surface?.code
  return surface?.provider === 'nous' || code === 'usage_window' || code === 'free_plan_limit' ||
    Boolean(code?.startsWith('free_tier_'))
}

export function isNousBilling(block: { is_nous?: boolean; provider?: string }): boolean {
  return block.is_nous === true || block.provider === 'nous'
}
