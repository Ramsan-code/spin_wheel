import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import { database } from '../_lib/db.js'
import { logoutAdmin, protectMutation } from '../_lib/admin.js'
import { methodNotAllowed, secureHeaders, sendData, sendError } from '../_lib/http.js'
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  secureHeaders(res)
  if (req.method !== 'POST') return methodNotAllowed(res, 'POST')
  if (!protectMutation(req, res)) return
  try { await logoutAdmin(await database(), req, res); sendData(res, { loggedOut: true }) }
  catch { sendError(res, 503, 'SERVICE_UNAVAILABLE', 'Sign-out is unavailable') }
}
