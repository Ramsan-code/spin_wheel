import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ParsedUrlQuery } from 'node:querystring'

/** Structural subset of Vercel's Node request interface used by these functions. */
export interface VercelRequest extends IncomingMessage {
  method?: string
  query: ParsedUrlQuery
  body: unknown
}

/** Structural subset of Vercel's Node response interface used by these functions. */
export interface VercelResponse extends ServerResponse {
  status(code: number): this
  json(body: unknown): this
  send(body: string | Buffer): this
}
