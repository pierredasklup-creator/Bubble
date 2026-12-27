/** Stands in for Supabase's REST door in tests: passes calls to a local Postgres as the role "anon", exactly like the real one. */
import { createServer } from 'node:http'
import pg from 'pg'
const BIG = 20; pg.types.setTypeParser(BIG, Number)
export function fakedb(url: string, port: number) {
  const pool = new pg.Pool({ connectionString: url, options: '-c role=anon' })
  const s = createServer(async (q, r) => {
    let t = ''; for await (const c of q) t += c
    const fn = /^\/rest\/v1\/rpc\/(\w+)$/.exec(q.url ?? '')?.[1]; if (!fn) { r.statusCode = 404; r.end(); return }
    const a = JSON.parse(t), k = Object.keys(a)
    try { const x = await pool.query(`select public.${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as v`, k.map(n => a[n] !== null && typeof a[n] === 'object' ? JSON.stringify(a[n]) : a[n])); r.end(JSON.stringify(x.rows[0].v)) } catch (e) { r.statusCode = 400; r.end(JSON.stringify({ message: String(e) })) }
  }).listen(port)
  return { pool, stop: async () => { s.close(); s.closeAllConnections(); await pool.end() } }
}
