import type { VercelRequest, VercelResponse } from '../../_lib/vercel.js'
import { database } from '../../_lib/db.js'
import { requireAdmin } from '../../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../../_lib/http.js'
import { contestId } from '../../_lib/participant.js'
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
  const page = Math.max(1, Math.min(10000, Number(req.query.page) || 1)), limit = Math.max(1, Math.min(100, Number(req.query.limit) || 25))
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : ''
  try {
    const db = await database()
    if (!await requireAdmin(db, req, res)) return
    const query: Record<string, unknown> = { contestId: contestId() }
    if (search) query.$or = [{ winningCode: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }, { prizeName: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }]
    const [items, total] = await Promise.all([
      db.collection('claims').find(query, { projection: { _id: 1, claimId: 1, winningCode: 1, prizeId: 1, prizeName: 1, participantId: 1, createdAt: 1, claimStatus: 1, deliveryStatus: 1, claimedAt: 1, deliveredAt: 1, verifiedAt: 1, administratorNotes: 1 } }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
      db.collection('claims').countDocuments(query),
    ])
    sendData(res, { items: items.map((item) => ({ id: item.claimId, code: item.winningCode, prizeId: item.prizeId, prizeName: item.prizeName, participantRef: String(item.participantId).slice(0, 8), spunAt: item.createdAt, claimStatus: item.claimStatus, deliveryStatus: item.deliveryStatus, claimedAt: item.claimedAt, deliveredAt: item.deliveredAt, verifiedAt: item.verifiedAt, notes: item.administratorNotes })), page, limit, total })
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Winner records are temporarily unavailable') }
}
