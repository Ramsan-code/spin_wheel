import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { z } from 'zod'
import { database } from '../_lib/db.js'
import { adminLoginLimit, loginAdmin } from '../_lib/admin.js'
import { methodNotAllowed, onlySameOrigin, secureHeaders, sendData, sendError } from '../_lib/http.js'

const input = z.object({ username: z.string().trim().min(1).max(80), password: z.string().min(1).max(256) }).strict()
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
  if (!onlySameOrigin(req, res)) return
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return sendError(res, 400, 'INVALID_REQUEST', 'Enter a valid username and password')
  try {
    const db = await database()
    if (!await adminLoginLimit(db, req)) return sendError(res, 429, 'RATE_LIMITED', 'Too many sign-in attempts. Try again later')
    if (!await loginAdmin(db, parsed.data.username, parsed.data.password, res)) return sendError(res, 401, 'INVALID_CREDENTIALS', 'Username or password is incorrect')
    sendData(res, { authenticated: true })
  } catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Administrator sign-in is unavailable') }
}
