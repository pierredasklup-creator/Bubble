// Plays the real site in a browser. usage: node test/play.cjs http://localhost:5199/ (dev server, needs playwright)
const { chromium } = require('playwright'), assert = require('node:assert/strict')
const url = process.argv[2], shots = process.argv[3]
;(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const open = async (w, h, init, arg, offline) => { const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, acceptDownloads: true }), g = await c.newPage(); g.errs = []; g.on('pageerror', e => g.errs.push(e.message)); if (offline) await g.routeWebSocket(/^wss:/, w => w.close()); if (init) await g.addInitScript(init, arg); await g.goto(url); await g.waitForFunction(() => window.G?.price && [...G.field.all()].some(b => b.x), null, { timeout: 20000 }); await g.waitForTimeout(1200); return g }
  const spot = (g, skip = []) => g.evaluate(skip => { const n = performance.now() / 1000; const c = [...G.field.all()].filter(b => G.open(b, n + 1.5) && !b.mine && !skip.includes(b.col) && b.x < 60 && S.Y(b.p) > 110 && S.Y(b.p) < innerHeight - 200 && S.X(b.t, n) < innerWidth - 40).sort((a, b) => a.t - b.t)[0]; return c && { id: c.id, col: c.col, x: S.X(c.t, n + .03), y: S.Y(c.p) } }, skip)
  const T = {
    async 'you start with 500 play dollars, and can reset'() {
      const g = await open(1280, 800); assert.equal(await g.locator('.purse b').textContent(), '$500'); if (shots) await g.screenshot({ path: shots + 'start.png' }); await g.evaluate(() => { me.coins = 12.34; show('me') }); await g.getByRole('button', { name: 'reset balance' }).click(); await g.waitForTimeout(1500); assert.equal(await g.evaluate(() => me.coins), 500); assert.equal(await g.locator('.purse b').textContent(), '$500'); await g.close()
    },
    async 'tap places one bet'() {
      const g = await open(1280, 800), p = await spot(g); await g.mouse.click(p.x, p.y); const r = await g.evaluate(() => ({ n: G.tickets.filter(k => !k.who.bot).length, coins: me.coins, stake: me.stake })); assert.equal(r.n, 1); assert.equal(r.coins, 500 - r.stake); assert.deepEqual(g.errs, []); await g.close()
    },
    async 'dragging makes a string that pays more, on a phone too'() {
      const g = await open(390, 844), a = await spot(g); await g.mouse.move(a.x, a.y); await g.mouse.down()
      const c = await g.evaluate(col => { const n = performance.now() / 1000, b = [...G.field.all()].filter(b => b.col > col && b.col < col + 3 && G.open(b, n + 1) && b.x < 200 && S.Y(b.p) > 110 && S.Y(b.p) < innerHeight - 200).sort((a, b) => a.x - b.x)[0]; return { x: S.X(b.t, n + .06), y: S.Y(b.p) } }, a.col)
      await g.mouse.move(c.x, c.y, { steps: 3 }); await g.waitForTimeout(150); if (shots) await g.screenshot({ path: shots + 'string.png' }); await g.mouse.up()
      const r = await g.evaluate(() => { const k = G.tickets.find(k => !k.who.bot); return k && { legs: k.legs.length, x: k.x, max: Math.max(...k.legs.map(l => l.x)) } }); assert.ok(r, 'no string placed: ' + await g.locator('.toasts').textContent() + ' ' + JSON.stringify({ a, c })); assert.ok(r.legs >= 2); assert.ok(r.x >= r.max * .9, JSON.stringify(r)); assert.deepEqual(g.errs, []); await g.close()
    },
    async 'wins pay exactly what they said, losses pay nothing'() {
      const g = await open(1280, 800); await g.evaluate(() => { window.bets = []; me.coins = 1e6; window.t = setInterval(() => { const c = [...G.field.all()].filter(b => G.open(b) && !b.mine && b.x < 4).sort((a, b) => a.t - b.t)[0]; if (c) { const k = G.place([c], [1, 5, 10, 25, 100][bets.length % 5]); if (k) bets.push(k) } }, 700) })
      await g.waitForTimeout(24000); const r = await g.evaluate(async () => { clearInterval(t); for (let i = 0; i < 200 && bets.some(k => k.state === 'open'); i++) await new Promise(r => setTimeout(r, 100)); const k = bets; return { coins: me.coins, n: k.length, won: k.filter(k => k.state === 'won').length, want: Math.round((1e6 - k.filter(k => k.state !== 'void').reduce((a, k) => a + k.stake, 0) + k.filter(k => k.state === 'won').reduce((a, k) => a + Math.floor(k.stake * k.x * 100 + 1e-6) / 100, 0)) * 100) / 100, clips: clips.length } })
      console.log('   ', JSON.stringify(r)); assert.ok(r.n > 5 && r.won > 0); assert.equal(r.coins, r.want); if (shots) await g.screenshot({ path: shots + 'after.png' })
      assert.deepEqual(g.errs, []); await g.close()
    },
    async 'without exchanges it says so, and a string can be taken early'() {
      const g = await open(1280, 800, null, null, true); assert.equal(await g.locator('.src').textContent(), 'practice, made up')
      const r = await g.evaluate(async () => { me.coins = 1e5; const wait = ms => new Promise(r => setTimeout(r, ms)), out = []; const go = async () => { for (let n = 0; n < 12 && !out.length; n++) { const l = []; for (const b of [...G.field.all()].filter(b => G.open(b) && !b.mine).sort((a, b) => a.t - b.t)) if ((!l.length && b.x < 2.5) || (l.length && b.col > l[0].col + 1 && b.x < 12)) { l.push(b); if (l.length === 2) break } const k = l.length === 2 && G.place(l, 100); if (!k) { await wait(400); continue } while (k.state === 'open' && !(k.hit && k.cash)) await wait(40); if (k.state !== 'open' || out.length) continue; const was = me.coins, c = k.cash; G.cashOut(k); G.cashOut(k); out.push({ c, got: me.coins - was, state: k.state, max: k.stake * k.x }) } }; await Promise.all([go(), wait(1500).then(go), wait(3000).then(go)]); return out[0] })
      console.log('   ', JSON.stringify(r)); assert.ok(r); assert.ok(Math.abs(r.c - r.got) < .001); assert.equal(r.state, 'cashed'); assert.ok(r.c > 0 && r.c <= r.max); await g.close()
    },
    async 'goes live by itself once the exchanges can be reached'() {
      const c = await b.newContext({ viewport: { width: 1000, height: 700 } }), g = await c.newPage(); let shut = true; await g.routeWebSocket(/^wss:/, w => { if (shut) w.close(); else w.connectToServer() }); await g.goto(url)
      await g.waitForFunction(() => window.G?.price && !G.feed.live, null, { timeout: 15000 }); shut = false; await g.waitForFunction(() => G.price && G.feed.live, null, { timeout: 35000 }); await g.waitForTimeout(500); assert.equal(await g.locator('.src').textContent(), 'solana live'); await c.close()
    },
    async 'stays live with any single exchange'() {
      for (const only of ['coinbase', 'kraken']) { const c = await b.newContext({ viewport: { width: 1000, height: 700 } }), g = await c.newPage(); await g.routeWebSocket(/^wss:/, w => { if (w.url().includes(only)) w.connectToServer(); else w.close() }); await g.goto(url); await g.waitForFunction(() => window.G?.price && G.feed.live, null, { timeout: 30000 }); const bad = await g.evaluate(async () => { let n = 0; for (let i = 0; i < 100; i++) { await new Promise(r => setTimeout(r, 100)); if (!G.ok) n++ } return n }); console.log('    ' + only + ': stopped for ' + bad / 10 + 's of 10s'); assert.equal(bad, 0); await c.close() }
    },
    async 'a pop becomes a video'() {
      const g = await open(1280, 800, null, null, true); await g.evaluate(async () => { me.coins = 1e5; while (!clips.length) { const b = [...G.field.all()].filter(b => G.open(b) && !b.mine && b.x < 4).sort((a, b) => a.t - b.t)[0]; if (b) G.place([b], 100); await new Promise(r => setTimeout(r, 400)) } }); if (shots) await g.screenshot({ path: shots + 'after.png' })
      await g.evaluate(() => watch(clips[0])); await g.waitForTimeout(3900); if (shots) await g.screenshot({ path: shots + 'replay.png' }); const d = g.waitForEvent('download', { timeout: 30000 }); await g.getByRole('button', { name: 'save or share' }).click(); const f = await d; if (shots) await f.saveAs(shots + f.suggestedFilename()); const size = require('fs').statSync(await f.path()).size; console.log('   ', f.suggestedFilename(), size); assert.ok(size > 20000); assert.deepEqual(g.errs, []); await g.close()
    },
    async 'a stopped price gives stakes back'() {
      const g = await open(1280, 800); const r = await g.evaluate(async () => { const b = [...G.field.all()].filter(b => G.open(b)).sort((a, b) => b.t - a.t)[0]; const k = G.place([b], 100), mid = me.coins; G.feed.ok = () => false; await new Promise(r => setTimeout(r, 300)); return { mid, end: me.coins, state: k.state, can: [...G.field.all()].some(b => G.open(b)) } }); assert.deepEqual(r, { mid: 400, end: 500, state: 'void', can: false })
    },
    async 'the daily limit and an empty purse stop bets'() {
      const g = await open(1280, 800); const r = await g.evaluate(() => { const b = [...G.field.all()].filter(b => G.open(b)); me.limit = 250; me.day.net = -200; const a = G.place([b[0]], 100); me.limit = 0; me.coins = 20; const c = G.place([b[1]], 100); return [a, c, me.coins] }); assert.deepEqual(r, [null, null, 20])
    },
    async 'wallet: a real signature signs in, a forged one does not'() {
      for (const forge of [false, true]) {
        const g = await open(1280, 800, forge => { const w = { name: 'Testwallet', chains: ['solana:mainnet'], accounts: [], features: { 'standard:connect': { connect: async () => { window.kp = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']); const k = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)); return { accounts: [{ address: 'TestAddr1111111111111111111111111111111wxyz', publicKey: k }] } } }, 'solana:signMessage': { signMessage: async ({ message }) => { window.said = new TextDecoder().decode(message); const s = new Uint8Array(await crypto.subtle.sign('Ed25519', kp.privateKey, message)); if (forge) s[3] ^= 1; return [{ signature: s }] } } } }; const reg = a => a.register(w); addEventListener('wallet-standard:app-ready', e => reg(e.detail)) }, forge)
        await g.getByRole('button', { name: 'connect wallet' }).click(); await g.getByRole('button', { name: 'Testwallet' }).click(); await g.waitForTimeout(900); const r = await g.evaluate(() => [me.wallet, said.includes('moves no money'), me.owned.includes('ice')]); assert.deepEqual(r, forge ? ['', true, false] : ['TestAddr1111111111111111111111111111111wxyz', true, true]); if (shots) await g.screenshot({ path: shots + (forge ? 'forged' : 'me') + '.png' })
      }
    },
    async 'the daily dive is the same for everybody'() {
      const see = async (w, h) => { const g = await open(w, h); return g.evaluate(async () => { G.startDive(); const t0 = G.field.t0; for (let i = 0; i < 80; i++) await new Promise(r => setTimeout(r, 50)); const s = G.feed; return JSON.stringify([...G.field.all()].filter(b => b.col < 4 && Math.abs(b.row) < 3).sort((a, b) => a.id < b.id ? -1 : 1).map(b => [b.id, +(b.t - t0).toFixed(3), +b.p.toFixed(5)])) }) }
      const [a, b2] = await Promise.all([see(1280, 800), see(390, 844)]); assert.ok(a.length > 200); assert.equal(a, b2)
    },
  }
  const only = process.argv[4]; let bad = 0
  const todo = Object.entries(T).filter(([n]) => !only || n.includes(only)), work = async () => { for (let t; (t = todo.shift());) try { await t[1](); console.log('ok   ' + t[0]) } catch (e) { bad++; console.log('FAIL ' + t[0] + '\n     ' + String(e.message).slice(0, 500)) } }
  await Promise.all([work(), work(), work()])
  await b.close(); process.exit(bad ? 1 : 0)
})()
