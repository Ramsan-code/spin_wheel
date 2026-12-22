import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { database } from '../_lib/db.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../_lib/http.js'
import { contestId, participantIdFromRequest } from '../_lib/participant.js'

type Spin = { outcome: 'win' | 'lose'; prizeId?: string; prizeName?: string; winningCode?: string; createdAt: Date }

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'GET') return methodNotAllowed(res, 'GET')
  const participantId = participantIdFromRequest(req)
  if (!participantId) return sendData(res, null)
  try {
    const db = await database()
    const spin = await db.collection<Spin>('spins').findOne({ contestId: contestId(), participantId }, { projection: { _id: 0, outcome: 1, prizeId: 1, prizeName: 1, winningCode: 1, createdAt: 1 } })
    if (!spin) return sendData(res, null)
    if (spin.outcome === 'lose') return sendData(res, { outcome: spin.outcome, createdAt: spin.createdAt })
    // Avoid returning private codes from this recovery endpoint without an established cookie.
    sendData(res, { outcome: spin.outcome, prizeId: spin.prizeId, prizeName: spin.prizeName, winningCode: spin.winningCode, createdAt: spin.createdAt })
  } catch {
    sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Your saved result is temporarily unavailable')
  }
}
