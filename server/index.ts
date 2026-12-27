/** Runs the house as an ordinary program: node server/index.ts. For a host that is always on. */
import { createServer } from 'node:http'
import { desk } from './desk.ts'
import { House, settings } from './house.ts'
const env = settings(process.env), house = new House(env), server = createServer(), office = desk(env, process.env.ADMIN_KEY)
server.on('request', async (q, r) => {
  if (q.url !== '/api/desk') return; r.setHeader('content-type', 'application/json'); r.setHeader('cache-control', 'no-store'); let text = ''
  try { for await (const c of q) { text += c; if (text.length > 2000) break } const a = await office(q.method ?? '', String(q.headers.authorization ?? ''), text, q.socket.remoteAddress ?? ''); r.statusCode = a.status; r.end(JSON.stringify(a.body)); await a.after } catch { r.statusCode = 500; r.end('{}') }
})
house.attach(server)
server.listen(Number(process.env.PORT || 8787), () => console.log('the house is open'))
const stop = async () => { server.close(); await house.close(); process.exit(0) }
process.once('SIGTERM', stop); process.once('SIGINT', stop)
