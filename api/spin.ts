import { randomInt, randomUUID } from 'node:crypto'
import { ObjectId } from 'mongodb'
import type { VercelRequest, VercelResponse } from './_lib/vercel.js'
import { MongoServerError, type ClientSession } from 'mongodb'
import { database, ensureIndexes } from './_lib/db.js'
import { checkRateLimit, methodNotAllowed, onlySameOrigin, rateLimitKey, secureHeaders, sendData, sendError } from './_lib/http.js'
import { contestId, participantIdFromRequest } from './_lib/participant.js'
import { eligiblePrizes, makeWinningCode, selectPrize } from './_lib/random.js'

type Contest = { _id: string; name: string; status: string; winningProbability: number; maxSpins?: number | null; startDate?: Date | null; endDate?: Date | null; closureReason?: string | null; reloadBudgetCap?: number }
type Prize = { _id?: unknown; contestId: string; prizeId: string; name: string; quantity: number; allocated: number; enabled: boolean; selectionWeight: number; value?: number; promotionalAuthorized?: boolean }
type SavedSpin = { _id?: ObjectId; contestId: string; participantId: string; outcome: 'win' | 'lose'; prizeId?: string; prizeName?: string; winningCode?: string; createdAt: Date }
type PublicResult = { outcome: 'win' | 'lose'; prizeId?: string; prizeName?: string; winningCode?: string; createdAt: Date }
class InventoryRace extends Error {}

function responseFor(spin: SavedSpin): PublicResult {
  return { outcome: spin.outcome, prizeId: spin.prizeId, prizeName: spin.prizeName, winningCode: spin.winningCode, createdAt: spin.createdAt }
}
async function runSpin(db: Awaited<ReturnType<typeof database>>, participantId: string, session: ClientSession): Promise<SavedSpin> {
  const contestKey = contestId()
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      let committed: SavedSpin | null = null
      await session.withTransaction(async () => {
        const spins = db.collection<SavedSpin>('spins')
        const existing = await spins.findOne({ contestId: contestKey, participantId }, { session })
        if (existing) { committed = existing; return }

        const contest = await db.collection<Contest>('contest_settings').findOne({ _id: contestKey }, { session })
        if (!contest) throw Object.assign(new Error('The contest has not been configured'), { code: 'NOT_CONFIGURED' })
        const now = new Date()
        if (contest.endDate && contest.endDate <= now) {
          throw Object.assign(new Error('The contest has ended'), { code: 'CLOSED', closureReason: 'deadline' })
        }
        if (contest.startDate && contest.startDate > now) throw Object.assign(new Error('The contest has not started yet'), { code: 'NOT_OPEN' })
        if (contest.status !== 'open') throw Object.assign(new Error(contest.status === 'paused' ? 'The contest is paused' : 'The contest is closed'), { code: 'CLOSED' })

        const allPrizes = await db.collection<Prize>('prizes').find({ contestId: contestKey }, { session }).toArray()
        const reloadBudgetCap = Math.min(618, contest.reloadBudgetCap ?? 618)
        const allocatedReloadValue = allPrizes.reduce((total, prize) => total + (prize.value ?? 0) * prize.allocated, 0)
        const withinBudget = (prize: { value?: number }) => !prize.value || allocatedReloadValue + prize.value <= reloadBudgetCap
        const available = eligiblePrizes(allPrizes).filter(withinBudget)
        if (!available.length) throw Object.assign(new Error('All Christmas prizes have been won'), { code: 'CLOSED', closureReason: 'prizes_exhausted' })
        const probability = Math.max(0, Math.min(1, contest.winningProbability))
        const didWin = randomInt(1_000_000) < Math.floor(probability * 1_000_000)
        const selected = didWin ? selectPrize(available) : null

        // The contest write serializes spins against manual close/pause/settings changes.
        // It also makes an optional maximum spin count atomic across concurrent participants.
        const counterUpdate = await db.collection<Contest>('contest_settings').updateOne(
          { _id: contestKey, status: 'open', ...(contest.maxSpins && contest.maxSpins > 0 ? { spinCount: { $lt: contest.maxSpins } } : {}) },
          { $inc: { spinCount: 1 }, $set: { updatedAt: now } }, { session },
        )
        if (counterUpdate.modifiedCount !== 1) throw Object.assign(new Error('The contest state or spin limit changed; please refresh'), { code: 'CLOSED', closureReason: contest.maxSpins ? 'max_spins' : undefined })

        if (selected) {
          const update = await db.collection<Prize>('prizes').updateOne(
            { contestId: contestKey, prizeId: selected.prizeId, enabled: true, ...(selected.prizeId === 'chatgpt-business' ? { promotionalAuthorized: true } : {}), $expr: { $lt: ['$allocated', '$quantity'] } },
            { $inc: { allocated: 1 }, $set: { updatedAt: now } }, { session },
          )
          if (update.modifiedCount !== 1) throw new InventoryRace('Inventory changed concurrently')
        }

        const saved: SavedSpin = { _id: new ObjectId(), contestId: contestKey, participantId, outcome: selected ? 'win' : 'lose', ...(selected ? { prizeId: selected.prizeId, prizeName: selected.name, winningCode: makeWinningCode() } : {}), createdAt: now }
        await spins.insertOne(saved, { session })
        if (selected) await db.collection('claims').insertOne({ claimId: randomUUID(), spinId: saved._id, contestId: contestKey, participantId, winningCode: saved.winningCode, prizeId: selected.prizeId, prizeName: selected.name, prizeValue: selected.value ?? 0, claimStatus: 'pending', deliveryStatus: 'pending', createdAt: now, updatedAt: now }, { session })

        const postInventory = await db.collection<Prize>('prizes').find({ contestId: contestKey }, { session }).toArray()
        const postReloadValue = postInventory.reduce((total, prize) => total + (prize.value ?? 0) * prize.allocated, 0)
        const remaining = eligiblePrizes(postInventory).some((prize) => !prize.value || postReloadValue + prize.value <= reloadBudgetCap)
        const spinsUsed = (contest as Contest & { spinCount?: number }).spinCount ?? 0
        if (!remaining) await db.collection<Contest>('contest_settings').updateOne({ _id: contestKey, status: 'open' }, { $set: { status: 'closed', closureReason: 'prizes_exhausted', updatedAt: now } }, { session })
        else if (contest.maxSpins && contest.maxSpins > 0 && spinsUsed + 1 >= contest.maxSpins) await db.collection<Contest>('contest_settings').updateOne({ _id: contestKey, status: 'open' }, { $set: { status: 'closed', closureReason: 'max_spins', updatedAt: now } }, { session })
        committed = saved
      }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' })
      if (committed) return committed
    } catch (error) {
      if (error instanceof InventoryRace || (error instanceof MongoServerError && error.code === 11000)) {
        const existing = await db.collection<SavedSpin>('spins').findOne({ contestId: contestKey, participantId })
        if (existing) return existing
        if (attempt < 4) continue
      }
      throw error
    }
  }
  throw new Error('Unable to safely allocate a prize; please retry')
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
  if (!onlySameOrigin(req, res)) return
  const participantId = participantIdFromRequest(req)
  if (!participantId) return sendError(res, 401, 'SESSION_REQUIRED', 'Refresh the page to start a participant session')
  try {
    const db = await database()
    await ensureIndexes(db)
    if (!await checkRateLimit(db, `spin:${participantId}`, 8, 60_000)) return sendError(res, 429, 'RATE_LIMITED', 'Please wait before trying again')
    if (!await checkRateLimit(db, `spin-ip:${rateLimitKey(req)}`, 120, 60_000)) return sendError(res, 429, 'RATE_LIMITED', 'Too many spin requests from this network')
    // Mongo transactions are required: deployment must use a replica set (Atlas does by default).
    const transaction = db.client.startSession()
    try {
      const spin = await runSpin(db, participantId, transaction)
      sendData(res, responseFor(spin))
    } finally { await transaction.endSession() }
  } catch (error) {
    const knownCode = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
    if (knownCode === 'CLOSED' && typeof error === 'object' && error && 'closureReason' in error) {
      const reason = String(error.closureReason)
      await database().then((db) => db.collection<{ _id: string; status: string; closureReason?: string; updatedAt?: Date }>('contest_settings').updateOne({ _id: contestId(), status: 'open' }, { $set: { status: 'closed', closureReason: reason, updatedAt: new Date() } })).catch(() => undefined)
    }
    if (knownCode === 'NOT_CONFIGURED') return sendError(res, 503, 'NOT_CONFIGURED', 'The contest is not ready yet')
    if (knownCode === 'NOT_OPEN') return sendError(res, 409, 'NOT_OPEN', 'The contest has not started yet')
    if (knownCode === 'CLOSED') return sendError(res, 409, 'CONTEST_CLOSED', error instanceof Error ? error.message : 'The contest is closed')
    sendError(res, 503, 'SPIN_UNAVAILABLE', 'Your spin could not be completed safely. Please try again')
  }
}
