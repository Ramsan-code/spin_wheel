import { secureHeaders, sendError } from '../_lib/http.js'
import type { VercelRequest, VercelResponse } from '../_lib/vercel.js'
import dashboard from './_reports/dashboard.js'
import exportCsv from './_reports/export.js'
import winners from './_reports/winners.js'

// Keep the three read-only report URLs in one Vercel function.
export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  switch (req.query.report) {
    case 'dashboard': return dashboard(req, res)
    case 'export': return exportCsv(req, res)
    case 'winners': return winners(req, res)
    default:
      secureHeaders(res)
      sendError(res, 404, 'NOT_FOUND', 'Report not found')
  }
}
