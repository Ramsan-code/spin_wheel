import { describe, expect, it } from 'vitest'
import { eligiblePrizes, makeWinningCode, selectPrize, type WeightedPrize } from '../api/_lib/random.js'

const defaults: WeightedPrize[] = [
  { prizeId: 'chatgpt-business', name: 'ChatGPT Business Access', quantity: 1, allocated: 0, selectionWeight: 1, enabled: false, promotionalAuthorized: false },
  { prizeId: 'reload-100', name: 'LKR 100 Normal Reload', quantity: 3, allocated: 0, selectionWeight: 1, enabled: true, value: 100 },
  { prizeId: 'reload-159', name: 'LKR 159 Data Reload', quantity: 2, allocated: 0, selectionWeight: 1, enabled: true, value: 159 },
]

describe('server prize selection', () => {
  it('keeps the business-access prize ineligible without explicit approval', () => {
    expect(eligiblePrizes(defaults).map((prize) => prize.prizeId)).toEqual(['reload-100', 'reload-159'])
    expect(selectPrize(defaults, 0)?.prizeId).toBe('reload-100')
  })

  it('selects by configured weight and skips exhausted inventory', () => {
    const prizes = [{ ...defaults[1], selectionWeight: 3 }, { ...defaults[2], selectionWeight: 2 }]
    expect(selectPrize(prizes, 0)?.prizeId).toBe('reload-100')
    expect(selectPrize(prizes, 2)?.prizeId).toBe('reload-100')
    expect(selectPrize(prizes, 3)?.prizeId).toBe('reload-159')
    expect(selectPrize([{ ...prizes[0], allocated: 3 }, prizes[1]], 0)?.prizeId).toBe('reload-159')
  })

  it('enforces quantities and the configured LKR 618 reload budget over 100 simulated draws', () => {
    const stock = defaults.map((prize) => ({ ...prize }))
    for (let attempt = 0; attempt < 100; attempt++) {
      const winner = selectPrize(stock, 0)
      if (!winner) break
      winner.allocated += 1
    }
    expect(stock.find((prize) => prize.prizeId === 'reload-100')?.allocated).toBe(3)
    expect(stock.find((prize) => prize.prizeId === 'reload-159')?.allocated).toBe(2)
    expect(stock.filter((prize) => prize.value).reduce((sum, prize) => sum + prize.value! * prize.allocated, 0)).toBeLessThanOrEqual(618)
    expect(stock.find((prize) => prize.prizeId === 'chatgpt-business')?.allocated).toBe(0)
  })

  it('permits exactly one business-access prize only after approval', () => {
    const enabled = defaults.map((prize) => ({ ...prize }))
    enabled[0].enabled = true
    enabled[0].promotionalAuthorized = true
    enabled[1].enabled = false
    enabled[2].enabled = false
    const allocated = selectPrize(enabled, 0)
    expect(allocated?.prizeId).toBe('chatgpt-business')
    allocated!.allocated += 1
    expect(selectPrize(enabled, 0)).toBeNull()
  })

  it('creates unique-format cryptographically randomized claim codes', () => {
    const codes = new Set(Array.from({ length: 1000 }, makeWinningCode))
    expect(codes.size).toBeGreaterThan(990)
    for (const value of codes) expect(value).toMatch(/^XMAS-[A-HJ-NP-Z2-9]{6}$/)
  })

  it('rejects invalid selection tickets instead of selecting outside the inventory', () => {
    expect(() => selectPrize(defaults, 100)).toThrow(RangeError)
    expect(() => selectPrize(defaults, -1)).toThrow(RangeError)
  })
})
