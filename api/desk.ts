/** The owner's desk on Vercel. */
import { waitUntil } from '@vercel/functions'
import { desk } from '../server/desk.ts'
import { settings } from '../server/house.ts'
const office = desk(settings(process.env), process.env.ADMIN_KEY)
export async function POST(q: Request) {
  const text = await q.text(), a = text.length > 2000 ? { status: 413, body: {} } : await office('POST', q.headers.get('authorization') ?? '', text, q.headers.get('x-real-ip') ?? '')
  if ('after' in a && a.after) waitUntil(a.after)
  return new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
