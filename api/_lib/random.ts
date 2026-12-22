import { randomInt } from 'node:crypto'

export type WeightedPrize = { prizeId: string; name: string; quantity: number; allocated: number; enabled: boolean; selectionWeight: number; value?: number; promotionalAuthorized?: boolean }

export function eligiblePrizes(prizes: WeightedPrize[]): WeightedPrize[] {
  return prizes.filter((prize) => prize.enabled && prize.allocated < prize.quantity && prize.selectionWeight > 0 && (prize.prizeId !== 'chatgpt-business' || prize.promotionalAuthorized === true))
}

export function selectPrize(prizes: WeightedPrize[], ticket?: number): WeightedPrize | null {
  const eligible = eligiblePrizes(prizes)
  const total = eligible.reduce((sum, prize) => sum + prize.selectionWeight, 0)
  if (!total) return null
  let remaining = ticket ?? randomInt(total)
  if (!Number.isInteger(remaining) || remaining < 0 || remaining >= total) throw new RangeError('Selection ticket is outside the configured weight range')
  for (const prize of eligible) { remaining -= prize.selectionWeight; if (remaining < 0) return prize }
  return eligible.at(-1) ?? null
}

export function makeWinningCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return `XMAS-${Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('')}`
}
