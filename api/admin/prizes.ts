import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { database } from '../_lib/db.js'
import { requireAdmin } from '../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../_lib/http.js'
import { contestId } from '../_lib/participant.js'
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
  try {
    const db = await database()
    if (!await requireAdmin(db, req, res)) return
    const prizes = await db.collection('prizes').find({ contestId: contestId() }).sort({ prizeId: 1 }).project({ _id: 0 }).toArray()
    sendData(res, prizes.map((prize) => ({ ...prize, remaining: Math.max(0, prize.quantity - prize.allocated) })))
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Prize settings are unavailable') }
}
