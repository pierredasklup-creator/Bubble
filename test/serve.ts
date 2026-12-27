/** The whole house on this machine, for trying things out: PG=postgres://… node --experimental-strip-types test/serve.ts [seconds a connection lasts] [port] */
import { createServer } from 'node:http'
import { fakedb } from './fakedb.ts'
import { House, settings } from '../server/house.ts'
const port = Number(process.argv[3] || 8787); fakedb(process.env.PG!, port + 100)
const house = new House({ ...settings({ HOUSE_SEED: '7'.repeat(64), HOUSE_KEY: 'testkey', SUPABASE_KEY: 'x', SUPABASE_URL: `http://127.0.0.1:${port + 100}`, ...process.env }, Number(process.argv[2] || 0)) }), server = createServer()
house.attach(server); server.listen(port, () => console.log('open'))
