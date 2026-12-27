/** Runs the house as an ordinary program: node server/index.ts. For a host that is always on. */
import { createServer } from 'node:http'
import { House, settings } from './house.ts'
const house = new House(settings(process.env)), server = createServer(); house.attach(server)
server.listen(Number(process.env.PORT || 8787), () => console.log('the house is open'))
const stop = async () => { server.close(); await house.close(); process.exit(0) }
process.once('SIGTERM', stop); process.once('SIGINT', stop)
