import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { database } from '../_lib/db.js'
import { checkRateLimit, methodNotAllowed, onlySameOrigin, rateLimitKey, secureHeaders, sendData, sendError } from '../_lib/http.js'
import { createParticipantId, participantIdFromRequest, registerParticipant, setParticipantCookie } from '../_lib/participant.js'

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
  if (!onlySameOrigin(req, res)) return
  try {
    const db = await database()
    if (!await checkRateLimit(db, `participant-session:${rateLimitKey(req)}`, 250, 60_000)) return sendError(res, 429, 'RATE_LIMITED', 'Please wait a moment before trying again')
    const cookieId = participantIdFromRequest(req)
    const body = req.body as { participantId?: unknown } | undefined
    const requestedId = typeof body?.participantId === 'string' && /^[0-9a-f-]{36}$/i.test(body.participantId) ? body.participantId : null
    const savedId = requestedId && await db.collection('participants').findOne({ contestId: process.env.CONTEST_ID || 'christmas-2026', participantId: requestedId }) ? requestedId : null
    const participantId = cookieId ?? savedId ?? createParticipantId()
    await registerParticipant(db, participantId)
    setParticipantCookie(res, participantId)
    sendData(res, { participantReady: true, participantId })
  } catch {
    sendError(res, 503, 'SERVICE_UNAVAILABLE', 'A participant session could not be started')
  }
}
