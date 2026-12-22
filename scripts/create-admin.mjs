import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { MongoClient } from 'mongodb'
import { randomUUID } from 'node:crypto'

if (process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production') {
  console.error('Refusing to initialize an administrator directly against production. Use a reviewed one-time operations procedure.')
  process.exit(1)
}
const uri = process.env.MONGODB_URI, dbName = process.env.MONGODB_DB_NAME
const username = process.env.ADMIN_USERNAME, passwordHash = process.env.ADMIN_PASSWORD_HASH
if (!uri || !dbName || !username || !passwordHash) throw new Error('Set MONGODB_URI, MONGODB_DB_NAME, ADMIN_USERNAME, and ADMIN_PASSWORD_HASH')
if (!/(test|local|dev)/i.test(dbName)) throw new Error('This bootstrap script only accepts a test/local/dev database; provision production administrator credentials through a reviewed one-time operations process')
if (!/^\$2[aby]\$\d{2}\$/.test(passwordHash)) throw new Error('ADMIN_PASSWORD_HASH must be a bcrypt hash (cost 12 or higher recommended)')
const client = new MongoClient(uri, { maxPoolSize: 1 })
try {
  await client.connect()
  const users = client.db(dbName).collection('admin_users')
  await users.updateOne({ username }, { $setOnInsert: { _id: randomUUID(), username, passwordHash, role: 'owner', active: true, createdAt: new Date() } }, { upsert: true })
  console.log(`Administrator ${username} is ready. Existing account credentials were not overwritten.`)
} finally { await client.close() }
