import type { VercelRequest, VercelResponse } from '../../_lib/vercel.js'
import { database } from '../../_lib/db.js'
import { requireAdmin } from '../../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../../_lib/http.js'
import { contestId } from '../../_lib/participant.js'
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
  try {
    const db = await database()
    const admin = await requireAdmin(db, req, res)
    if (!admin) return
    const id = contestId()
    const [contest, spins, winners, prizes, recent, pending, delivered] = await Promise.all([
      db.collection<{ _id: string; name?: string; status?: string; closureReason?: string; startDate?: Date; endDate?: Date }>('contest_settings').findOne({ _id: id }),
      db.collection('spins').countDocuments({ contestId: id }),
      db.collection('spins').countDocuments({ contestId: id, outcome: 'win' }),
      db.collection<{ value?: number; allocated: number; enabled: boolean }>('prizes').find({ contestId: id }).toArray(),
      db.collection('audit_logs').find({}).sort({ createdAt: -1 }).limit(8).project({ _id: 0, username: 1, action: 1, target: 1, createdAt: 1 }).toArray(),
      db.collection('claims').countDocuments({ contestId: id, deliveryStatus: 'pending' }),
      db.collection('claims').countDocuments({ contestId: id, deliveryStatus: 'delivered' }),
    ])
    const reloadPrizes = prizes.filter((prize) => typeof prize.value === 'number')
    sendData(res, { contest: contest ? { name: contest.name, status: contest.status, closureReason: contest.closureReason, startDate: contest.startDate, endDate: contest.endDate } : null, stats: { totalSpins: spins, winners, unsuccessful: Math.max(0, spins - winners), remainingPrizes: prizes.filter((prize) => prize.enabled).reduce((sum, prize) => sum + Math.max(0, Number((prize as { quantity?: number }).quantity ?? 0) - prize.allocated), 0), reloadBudget: reloadPrizes.reduce((sum, prize) => sum + (prize.value ?? 0) * Number((prize as { quantity?: number }).quantity ?? 0), 0), allocatedReloadValue: reloadPrizes.reduce((sum, prize) => sum + (prize.value ?? 0) * prize.allocated, 0), deliveredReloadValue: await db.collection('claims').aggregate([{ $match: { contestId: id, deliveryStatus: 'delivered' } }, { $group: { _id: null, total: { $sum: '$prizeValue' } } }]).next().then((row) => row?.total ?? 0), pendingClaims: pending, delivered }, recent })
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Dashboard data is temporarily unavailable') }
}
