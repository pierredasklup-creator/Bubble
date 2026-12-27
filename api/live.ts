/** The house on Vercel. Connections there can last five minutes, so players are moved to a fresh one a little before. */
import { createServer } from 'node:http'
import { waitUntil } from '@vercel/functions'
import { House, settings } from '../server/house.ts'
const house = new House(settings(process.env, 270)), server = createServer()
house.onSession = done => waitUntil(done)
house.attach(server)
export default server
