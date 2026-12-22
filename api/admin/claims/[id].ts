import type { VercelRequest, VercelResponse } from '../../_lib/vercel.js'
import { z } from 'zod'
import { database } from '../../_lib/db.js'
import { audit, protectMutation, requireAdmin } from '../../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../../_lib/http.js'
import { contestId } from '../../_lib/participant.js'
const input = z.object({ claimStatus: z.enum(['pending', 'claimed']).optional(), deliveryStatus: z.enum(['pending', 'delivered']).optional(), administratorNotes: z.string().trim().max(500).optional() }).strict().refine((value) => Object.keys(value).length > 0)
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'PATCH') return methodNotAllowed(res, 'PATCH')
  if (!protectMutation(req, res)) return
  const claimId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id
  const parsed = input.safeParse(req.body)
  if (!claimId || !parsed.success) return sendError(res, 400, 'INVALID_REQUEST', 'Claim update is invalid')
  try {
    const db = await database(), admin = await requireAdmin(db, req, res)
    if (!admin) return
    const claim = await db.collection('claims').findOne({ contestId: contestId(), claimId })
    if (!claim) return sendError(res, 404, 'CLAIM_NOT_FOUND', 'Prize claim was not found')
    if ((parsed.data.claimStatus === 'claimed' || parsed.data.deliveryStatus === 'delivered') && !claim.verifiedAt) return sendError(res, 409, 'VERIFICATION_REQUIRED', 'Verify the winning code before confirming or delivering the prize')
    if (claim.deliveryStatus === 'delivered' && (parsed.data.claimStatus !== undefined || parsed.data.deliveryStatus !== undefined)) return sendError(res, 409, 'ALREADY_DELIVERED', 'This prize has already been marked delivered')
    if (parsed.data.deliveryStatus === 'delivered' && parsed.data.claimStatus !== 'claimed' && claim.claimStatus !== 'claimed') return sendError(res, 409, 'CLAIM_REQUIRED', 'Verify and mark the prize claimed before delivery')
    const now = new Date(), update: Record<string, unknown> = { updatedAt: now }
    if (parsed.data.claimStatus) { update.claimStatus = parsed.data.claimStatus; if (parsed.data.claimStatus === 'claimed') update.claimedAt = claim.claimedAt ?? now }
    if (parsed.data.deliveryStatus) { update.deliveryStatus = parsed.data.deliveryStatus; if (parsed.data.deliveryStatus === 'delivered') { update.claimStatus = 'claimed'; update.claimedAt = claim.claimedAt ?? now; update.deliveredAt = now } }
    if (parsed.data.administratorNotes !== undefined) update.administratorNotes = parsed.data.administratorNotes
    const saved = await db.collection('claims').findOneAndUpdate({ contestId: contestId(), claimId, deliveryStatus: { $ne: 'delivered' } }, { $set: update }, { returnDocument: 'after' })
    if (!saved) return sendError(res, 409, 'ALREADY_DELIVERED', 'This prize has already been marked delivered')
    await audit(db, admin, 'claim.updated', claimId, { claimStatus: saved.claimStatus, deliveryStatus: saved.deliveryStatus })
    sendData(res, { id: claimId, claimStatus: saved.claimStatus, deliveryStatus: saved.deliveryStatus, claimedAt: saved.claimedAt, deliveredAt: saved.deliveredAt, notes: saved.administratorNotes })
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Claim could not be updated') }
}
