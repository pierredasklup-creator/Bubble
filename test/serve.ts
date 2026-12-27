/** The whole house on this machine, for trying things out: PG=postgres://… node --experimental-strip-types test/serve.ts [seconds a connection lasts] [port] */
import { createServer } from 'node:http'
import { fakedb } from './fakedb.ts'
import { desk } from '../server/desk.ts'
import { House, settings } from '../server/house.ts'
const port = Number(process.argv[3] || 8787); fakedb(process.env.PG!, port + 100)
const env = settings({ HOUSE_SEED: '7'.repeat(64), HOUSE_KEY: 'testkey', SUPABASE_KEY: 'x', SUPABASE_URL: `http://127.0.0.1:${port + 100}`, ...process.env }, Number(process.argv[2] || 0)), house = new House(env), server = createServer(), office = desk(env, 'test-desk-key-test-desk-key-test-desk')
server.on('request', async (q, r) => { if (q.url !== '/api/desk') return; let t = ''; for await (const c of q) t += c; const a = await office(q.method!, String(q.headers.authorization), t, ''); r.statusCode = a.status; r.end(JSON.stringify(a.body)) })
house.attach(server); server.listen(port, () => console.log('open'))
