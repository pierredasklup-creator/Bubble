/** Makes new secrets for the house. Run it on your own computer and keep the result somewhere safe: npm run keys */
import { createHash, randomBytes } from 'node:crypto'
import { Chain } from './chain.ts'
const make = () => randomBytes(32).toString('hex'), seed = make(), key = make()
console.log(`Vercel settings, all of them "sensitive":

HOUSE_SEED=${seed}
HOUSE_KEY=${key}
ADMIN_KEY=${make()}

Run this in the Supabase SQL editor at the same moment (it holds no secret):

update house.config set v = '${createHash('sha256').update(key).digest('hex')}' where k = 'key';

The house wallet that belongs to this HOUSE_SEED:

${new Chain('http://localhost', seed, null as any).vault.address}

HOUSE_SEED is the money. Losing it loses the house wallet, and whoever sees it can empty it.`)
