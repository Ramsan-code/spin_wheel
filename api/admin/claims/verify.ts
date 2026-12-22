import type { VercelRequest, VercelResponse } from '../../_lib/vercel.js'
import { z } from 'zod'
import { database } from '../../_lib/db.js'
import { audit, protectMutation, requireAdmin } from '../../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../../_lib/http.js'
import { contestId } from '../../_lib/participant.js'
const input = z.object({ code: z.string().trim().regex(/^XMAS-[A-HJ-NP-Z2-9]{6}$/i) }).strict()
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
  if (!protectMutation(req, res)) return
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return sendError(res, 400, 'INVALID_CODE', 'Enter a valid winning code')
  try {
    const db = await database(), admin = await requireAdmin(db, req, res)
    if (!admin) return
    const claim = await db.collection('claims').findOneAndUpdate({ contestId: contestId(), winningCode: parsed.data.code.toUpperCase() }, { $set: { verifiedAt: new Date(), verifiedBy: admin.adminId, updatedAt: new Date() } }, { returnDocument: 'after', projection: { _id: 0, claimId: 1, prizeName: 1, participantId: 1, claimStatus: 1, deliveryStatus: 1, createdAt: 1, verifiedAt: 1 } })
    if (!claim) return sendError(res, 404, 'CODE_NOT_FOUND', 'No winning prize matches this code')
    await audit(db, admin, 'claim.verified', String(claim.claimId))
    sendData(res, { valid: true, claimId: claim.claimId, prizeName: claim.prizeName, participantRef: String(claim.participantId).slice(0, 8), claimStatus: claim.claimStatus, deliveryStatus: claim.deliveryStatus, wonAt: claim.createdAt })
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Code verification is temporarily unavailable') }
}
