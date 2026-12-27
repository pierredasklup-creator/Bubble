import { Game, PREVIEW, bus, now, DIVE_SECS, DIVE_TAPS, type Ticket } from './game'
import { Scene, tier, INK, price } from './scene'
import { me, save, fmt, sol, dollars, pays, SOL, START, points, today, weekEnds } from './store'
import { SKINS, TRAILS, POPS, skin, earned, type Goal } from './looks'
import { pinCopy } from './pin'
import { showX, EDGE_ONE, EDGE_STRING, MAX_X, MIN_X } from './odds'
import { LOGO, ICON } from './logo'
import { clips, keep, frame, record, poster, LONG, type Clip } from './replay'
import { add as addSol, takeOut, parse, short } from './account'
import { HOUSE, cleanCode, niceCode } from './net'
import * as sfx from './sound'
import type { Bubble } from './field'

type Kid = Node | string | null | undefined | false
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (v === false || v == null) continue; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : String(v))
  for (const k of kids) if (k) e.append(k); return e
}
const P: Record<string, string> = {
  play: '<circle cx="9" cy="14" r="6"/><circle cx="18" cy="6.500" r="3"/><path d="M6.200 12.500a3 3 0 0 1 2-2"/>', dive: '<path d="M12 3v13m0 0-5-5m5 5 5-5M4 20.500c2.700 0 2.700-1.500 5.300-1.500s2.700 1.500 5.400 1.500 2.700-1.500 5.300-1.500"/>', cup: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.500A3.500 3.500 0 0 0 7.500 11M17 6h3v1.500a3.500 3.500 0 0 1-3.500 3.500M12 14v3m-4 3h8"/>', look: '<path d="M12 3.500l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>', how: '<circle cx="12" cy="12" r="8.500"/><path d="M9.700 9.500a2.400 2.400 0 1 1 3.500 2.200c-.8.400-1.200.9-1.200 1.800M12 16.500v.1"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', on: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>', off: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5m0-5-5 5"/>', film: '<rect x="3.500" y="5" width="17" height="14" rx="3.500"/><path d="M10.200 9.200v5.600l4.800-2.800z"/>', lock: '<rect x="5.500" y="10.500" width="13" height="9" rx="2.500"/><path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', bolt: '<path d="M4 8.500A2.500 2.500 0 0 1 6.500 6H18v3m-14-.5V17a2.500 2.500 0 0 0 2.500 2.500H20V9H6.500A2.500 2.500 0 0 1 4 8.500zM16 14.200v.1"/>',
}
const icon = (n: string) => h('span', { class: 'icon', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>` })
const btn = (cls: string, on: () => void, ...kids: Kid[]) => h('button', { type: 'button', class: cls, onclick: () => { sfx.wake(); on() } }, ...kids)
/** what the money is called: test SOL until the house runs on the real network */
let COIN = 'test SOL'
const STAKES = [1, 2, 5].map(n => n * SOL / 1000)

export function start(app: HTMLElement) {
  const back = h('canvas', { class: 'back', 'aria-hidden': 'true' }), top = h('canvas', { class: 'top', role: 'img', 'aria-label': 'the live price moving through a sea of bubbles' }); app.append(back, top)
  const g = new Game(), s = new Scene(g, back, top); let panel = '', opener: HTMLElement | null = null, taken = 0

  /* ---------- the frame around the sea ---------- */
  const rail = h('nav', { class: 'rail', 'aria-label': 'main' }), logo = h('a', { class: 'logo', href: '#', 'aria-label': 'blubb', html: LOGO, onclick: (e: Event) => { e.preventDefault(); show('') } })
  const NAV: [string, string, string][] = [['', 'play', 'play'], ['dive', 'dive', 'daily dive'], ['season', 'cup', 'season'], ['looks', 'look', 'looks'], ['how', 'how', 'how it works']]
  const mark = h('span', { class: 'mark', html: ICON, 'aria-hidden': 'true' }), navs = NAV.map(([id, i, name]) => { const b = btn('nav', () => { sfx.click(); show(panel === id ? '' : id) }, icon(i), h('span', {}, name)); b.dataset.id = id; return b })
  const soundB = btn('nav sound', () => { sfx.mute(!me.muted); save(); drawSound() }, icon('on'), h('span', {}, 'sound')); rail.append(mark, ...navs, soundB)
  const drawSound = () => { soundB.replaceChildren(icon(me.muted ? 'off' : 'on'), h('span', {}, me.muted ? 'sound off' : 'sound on')) }; drawSound()

  const coinB = (['sol', 'btc'] as const).map(c => btn('coin', () => { if (g.mode === 'dive' || (me.coin === c && g.feed.live)) return; sfx.click(); g.live(c); paint() }, c.toUpperCase())), px = h('b', { class: 'px' }, '…'), src = h('small', { class: 'src' })
  const priceBox = h('div', { class: 'plate price' }, h('div', { class: 'coins' }, ...coinB), h('div', { class: 'pxs' }, src, px))
  const testing = h('small', {}, 'test money'), purse = h('b'), purseBox = h('button', { type: 'button', class: 'plate purse', 'aria-label': 'your account', onclick: () => show(panel === 'account' ? '' : 'account') }, h('span', { class: 'fizz', 'aria-hidden': 'true' }), h('span', { class: 'amt' }, purse, testing)), wal = btn('btn juice wal', () => { tab = 'in'; show('account') }, icon('bolt'), 'add SOL'), face = btn('plate face', () => show('me'))
  const bar = h('header', { class: 'bar' }, logo, priceBox, h('div', { class: 'right' }, wal, purseBox, face))
  const feedBox = h('ol', { class: 'crowd', 'aria-label': 'what others are popping' }), hint = h('div', { class: 'hint', role: 'status' }), tray = h('div', { class: 'tray' }), deck = h('div', { class: 'deck' }), pill = h('div', { class: 'pill', hidden: true }), toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }), side = h('div', { class: 'side' })
  app.append(bar, rail, feedBox, hint, h('footer', {}, tray, deck), pill, side, toasts)

  const toast = (text: string, o: { pic?: Node; act?: [string, () => void]; ms?: number; hot?: boolean } = {}) => {
    const t = h('div', { class: 'toast' + (o.hot ? ' hot' : '') }, o.pic, h('span', {}, text)); if (o.act) t.append(btn('btn small', () => { t.remove(); o.act![1]() }, o.act[0]))
    toasts.append(t); while (toasts.children.length > 3) toasts.firstChild!.remove(); setTimeout(() => { t.classList.add('bye'); setTimeout(() => t.remove(), 260) }, o.ms ?? 3000)
  }

  /* ---------- deck ---------- */
  let shown = me.coins, first = true
  const refillable = () => !(HOUSE && !g.link?.me) && g.mode === 'live' && me.coins < STAKES[0] && !g.tickets.some(k => k.state === 'open' && !k.who.bot)
  let deckKey = ''
  const paint = () => {
    const dive = g.mode === 'dive', key = [g.mode, me.stake, g.dive.left, refillable(), STAKES.map(x => x <= me.coins)].join()
    coinB.forEach((b, i) => { b.setAttribute('aria-pressed', String(!dive && me.coin === ['sol', 'btc'][i])); b.disabled = dive })
    navs.forEach(b => b.setAttribute('aria-current', String(b.dataset.id === panel))); face.replaceChildren(pinCopy(skin(me.skin), 42)); face.setAttribute('aria-label', `you, ${me.name}`)
    app.classList.toggle('diving', dive)
    if (key === deckKey) return; deckKey = key
    if (dive) deck.replaceChildren(h('div', { class: 'plate dash' }, h('div', { class: 'stat' }, h('small', {}, 'score'), h('b', { class: 'score' }, '0')), h('div', { class: 'dots', role: 'img', 'aria-label': `${g.dive.left} taps left` }, ...Array.from({ length: DIVE_TAPS }, (_, i) => h('i', { class: i < g.dive.left ? 'on' : '' }))), h('div', { class: 'stat' }, h('small', {}, 'left'), h('b', { class: 'clock' }, ''))))
    else if (refillable()) deck.replaceChildren(HOUSE ? h('div', { class: 'plate refill' }, h('span', {}, 'all out.'), btn('btn juice', () => { tab = 'in'; show('account') }, 'add SOL')) : h('div', { class: 'plate refill' }, h('span', {}, 'all out. it’s test money, so have some more.'), btn('btn juice', () => { me.stats.refills++; addSol(START); sfx.cash(); paint(); if (panel === 'account') render() }, `add ${sol(START)} test SOL`)))
    else deck.replaceChildren(h('div', { class: 'plate stakes', role: 'radiogroup', 'aria-label': 'SOL per tap' }, h('span', { class: 'per' }, 'SOL per tap'), ...STAKES.map(x => { const b = btn('stake', () => { me.stake = x; save(); sfx.click(); paint() }, sol(x)); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(me.stake === x)); if (x > me.coins) b.classList.add('poor'); return b })))
  }

  /* ---------- tapping and stringing ---------- */
  const say = (t: string) => { hint.textContent = t; hint.classList.toggle('on', !!t) }
  let warned = 0; const nope = (t: string) => { sfx.nope(); if (now() - warned > 1.2) { warned = now(); toast(t) } }
  const add = (b: Bubble) => { if (!s.picked.includes(b)) { s.picked.push(b); sfx.pick(s.picked.length) } }
  const spot = (e: PointerEvent): [number, number] => { const r = top.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  top.addEventListener('pointerdown', e => {
    if (e.button) return; sfx.wake(); const [x, y] = spot(e), b = s.at(x, y, e.pointerType === 'touch' ? 9 : 4); if (!b) return
    if (panel && innerWidth < 900) { show(''); return }
    if (b.mine) return; if (!g.open(b)) { nope(b.x && b.x < MIN_X ? 'too easy, that one is off the table' : b.x >= MAX_X ? 'too far away for now' : b.t > g.dive.ends && g.mode === 'dive' ? 'that one is after the finish' : g.ok ? 'too late for that one' : 'waiting for the price'); return }
    const why = g.why(g.mode === 'dive' ? 0 : me.stake); if (why) { nope(why); return }
    try { top.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } s.picked = []; s.ptr = [x, y]; app.classList.add('picking'); add(b)
  })
  top.addEventListener('pointermove', e => {
    const [x, y] = spot(e); if (!s.picked.length) { s.hover = e.pointerType === 'mouse' ? s.at(x, y, 4) : null; top.style.cursor = s.hover && g.open(s.hover) ? 'pointer' : 'default'; return }
    s.ptr = [x, y]; const b = s.at(x, y, 2), last = s.picked.at(-1)!; if (!b || b === last) return
    if (b === s.picked.at(-2)) { s.picked.pop(); sfx.click(); return } // go back to undo
    if (b.col > last.col && s.picked.length < 5 && !b.mine && g.open(b)) add(b)
  })
  const drop = () => { s.picked = []; s.ptr = null; pill.hidden = true; app.classList.remove('picking') }
  top.addEventListener('pointerup', () => {
    if (!s.picked.length) return; const legs = s.picked.slice(); drop()
    if (legs.some(b => !g.open(b))) { nope('too late for that one'); return }
    const why = g.why(g.mode === 'dive' ? 0 : me.stake); if (why) { nope(why); return }
    if (!g.place(legs, me.stake)) nope('that one just closed')
  })
  top.addEventListener('pointercancel', drop); addEventListener('keydown', e => { if (e.key === 'Escape') s.picked.length ? drop() : show('') ; const n = +e.key; if (n >= 1 && n <= STAKES.length && !(e.target instanceof HTMLInputElement) && g.mode === 'live') { me.stake = STAKES[n - 1]; save(); paint() } })

  /* ---------- things that happen ---------- */
  const news = (k: Ticket) => { const li = h('li', {}, pinCopy(skin(k.who.skin), 30), h('span', {}, k.who.name), k.who.bot && h('i', { class: 'bot' }, 'bot'), h('b', { style: `color:${INK[tier(k.x)]}` }, showX(k.x))); feedBox.prepend(li); while (feedBox.children.length > 5) feedBox.lastChild!.remove() }
  const check = () => { for (const l of earned(me)) { me.owned.push(l.id); save(); sfx.unlock(); const sk = SKINS.find(x => x.id === l.id); toast(`new ${sk ? 'friend' : TRAILS.some(t => t.id === l.id) ? 'trail' : 'pop'}: ${l.name}`, { pic: sk && pinCopy(sk, 40, 1), hot: true, ms: 6000, act: ['wear it', () => { wear(l.id) }] }) } }
  const wear = (id: string) => { if (SKINS.some(x => x.id === id)) me.skin = id; else if (TRAILS.some(x => x.id === id)) me.trail = id; else me.pop = id; save(); paint(); if (panel === 'looks') render() }
  let place0 = 99
  bus.on('placed', k => { sfx.place(); if (!me.met) { me.met = true; save(); say('that’s yours. now see if it gets popped.'); setTimeout(() => coach(), 6500) } if (k.legs.length > 1 && !me.strung) { me.strung = true; save(); say('') } paint() })
  bus.on('won', k => {
    news(k); if (k.who.bot) { place0 = g.table().findIndex(r => !r.who.bot); return }
    keep(k, g.field.all(), g.mode === 'dive' ? 'daily dive' : g.feed.live ? `${me.coin.toUpperCase()} live` : 'practice'); check(); const rows = g.table(), at = rows.findIndex(r => !r.who.bot)
    if (g.mode === 'live' && at < place0 && place0 < 99 && rows[at + 1]) toast(`you passed ${rows[at + 1].who.name}. you’re ${nth(at + 1)}`, { pic: pinCopy(skin(rows[at + 1].who.skin), 36), ms: 4200 }); place0 = at
    if (k.x >= 6) { const q = clips[0]; setTimeout(() => toast(`${showX(k.x)}! keep that one`, { act: ['watch replay', () => watch(q)], ms: 7000, hot: true }), 1500) } paint()
  })
  bus.on('lost', () => { check(); paint() }); bus.on('cashed', () => { check(); paint() })
  bus.on('voided', n => toast(`the price stopped, so your ${sol(n)} SOL came back`, { ms: 5000 })); bus.on('refused', why => { nope(why); paint() }); bus.on('cut', () => toast('the connection dropped. your open bets went on without you, your balance will show how they ended', { ms: 7000 })); bus.on('money', () => { if (first && g.link?.me) { shown = me.coins; first = false } paint() }); bus.on('live', () => toast('connected. this is the live price now', { hot: true, ms: 4000 })); bus.on('state', () => { deckKey = ''; paint() })
  bus.on('dive', n => { check(); diveDone(n) })
  const coach = () => { if (!me.strung && g.mode === 'live') { say('now try a string: drag from one bubble to the next. pop them all for a much bigger multiplier.'); setTimeout(() => { if (hint.textContent?.startsWith('now try')) say('') }, 12000) } else say('') }
  const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

  /* ---------- panels ---------- */
  const show = (id: string) => { if (id === 'account' && HOUSE) { codeOpen = false; g.link!.send({ look: 1 }) } if (id && !panel) opener = document.activeElement as HTMLElement; panel = id; document.body.classList.toggle('open', !!id); render(); paint(); layout(); if (id) side.querySelector<HTMLElement>('.sheet')?.focus({ preventScroll: true }); else opener?.focus?.({ preventScroll: true }) }
  const sheet = (title: string, ...kids: Kid[]) => side.replaceChildren(h('section', { class: 'sheet', role: 'dialog', 'aria-label': title, tabindex: '-1' }, h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'round', 'aria-label': 'close', onclick: () => show('') }, icon('x'))), ...kids))
  const goalBar = (l: { goal: Goal }) => { const v = Math.min(l.goal.need, l.goal.have(me)); return h('div', { class: 'goal' }, h('small', {}, l.goal.text), h('div', { class: 'meter' }, h('i', { style: `width:${l.goal.need ? v / l.goal.need * 100 : 100}%` }))) }
  const render = () => {
    if (!panel) { side.replaceChildren(); return }
    if (panel === 'dive') {
      const done = me.daily.day === today()
      sheet('daily dive', h('div', { class: 'hero dive' }, h('b', {}, done ? showX(me.daily.score).slice(0, -1) : `${DIVE_TAPS}`), h('span', {}, done ? 'points today' : `taps, ${DIVE_SECS} seconds`), pinCopy(skin(me.skin), 120, 1)),
        h('p', {}, 'one made-up current a day, and the same waves and bubbles for everybody. every pop adds its multiplier to your score. it costs nothing.'), btn('btn juice wide', () => { show(''); say(''); sfx.place(); g.startDive() }, done ? 'dive again, just for fun' : 'dive in'), h('p', { class: 'quiet' }, done ? 'your first dive of the day is the one that counts. new waves at 00:00 UTC.' : 'your first dive of the day is the one that counts.'))
    } else if (panel === 'season') {
      const rows = g.table(), at = rows.findIndex(r => !r.who.bot), left = Math.max(0, weekEnds() - Date.now()) / 36e5, up = rows[at - 1]
      sheet('season', h('div', { class: 'hero cup' }, h('b', {}, nth(at + 1)), h('span', {}, up ? `${fmt(up.pts - rows[at].pts + 1)} points to pass ${up.who.name}` : 'nobody above you'), pinCopy(skin(me.skin), 120, at < 3 ? 1 : 0)),
        h('ol', { class: 'table' }, ...rows.map((r, i) => h('li', { class: r.who.bot ? '' : 'me' }, h('em', {}, String(i + 1)), pinCopy(skin(r.who.skin), 38), h('span', {}, r.who.name), r.who.bot && h('i', { class: 'bot' }, 'bot'), h('b', {}, fmt(r.pts))))),
        h('p', { class: 'quiet' }, `your 10 highest pops of the week, added up. only the height counts, never the amount, so the smallest tap can win. starts over in ${left > 48 ? `${Math.floor(left / 24)} days` : `${Math.ceil(left)} hours`}.`), h('p', { class: 'quiet' }, 'everybody marked “bot” is a computer player.'))
    } else if (panel === 'looks') {
      const item = (l: { id: string; name: string; goal: Goal }, pic: Node, on: boolean) => { const own = me.owned.includes(l.id); const b = btn('look' + (own ? '' : ' shut'), () => { if (own) { sfx.click(); wear(l.id) } else nope(l.goal.text) }, pic, h('b', {}, l.name), own ? null : goalBar(l)); b.setAttribute('aria-pressed', String(on)); return b }
      sheet('looks', h('p', {}, 'earned by playing, never bought, and they never change the odds.'), h('h3', {}, 'friends'), h('div', { class: 'looks' }, ...SKINS.map(l => item(l, pinCopy(l, 84, me.skin === l.id ? 1 : 0), me.skin === l.id))),
        h('h3', {}, 'trails'), h('div', { class: 'looks' }, ...TRAILS.map(l => item(l, h('i', { class: 'swatch', style: `background:linear-gradient(90deg,${l.stops.join(',')})` }), me.trail === l.id))), h('h3', {}, 'pops'), h('div', { class: 'looks' }, ...POPS.map(l => item(l, h('i', { class: `burst ${l.id}` }, { drops: '●', stars: '★', hearts: '♥', confetti: '▰' }[l.id]!), me.pop === l.id))))
    } else if (panel === 'how') {
      sheet('how it works', h('ol', { class: 'steps' }, h('li', {}, h('b', {}, 'tap a bubble'), h('span', {}, 'the line is the price. if it touches your bubble, it pops and you win what it says.')), h('li', {}, h('b', {}, 'or string a few'), h('span', {}, 'drag from bubble to bubble, up to five. all of them have to pop, and the multiplier gets much bigger.')), h('li', {}, h('b', {}, 'take it early'), h('span', {}, 'once the first one on a string has popped, you can take a part of the win and leave.'))),
        h('h3', {}, 'the odds'), h('p', {}, `we work out the chance that the price touches a bubble from how fast it has been moving. multipliers are set on the careful side, and the house takes at least ${Math.round(EDGE_ONE * 100)}% off every win, ${Math.round(EDGE_STRING * 100)}% on a string. played against recorded prices, taps got back roughly 35 to 95% of what was staked, so over time the house wins. taking a string early costs another ${EDGE_STRING * 100}%.`), h('p', {}, `it’s a model, and markets can surprise it. your multiplier is fixed the moment you let go. the most anything pays is ${MAX_X}x.`),
        h('h3', {}, 'the price'), h('p', {}, g.feed.live ? `coinbase, binance and kraken, blended into one line. ${g.feed.sources(now())} of 3 connected right now.` : PREVIEW ? 'this closed preview can’t reach the exchanges, so it runs on a made-up practice current. the real site blends coinbase, binance and kraken.' : 'no exchange can be reached from here, so this is a made-up practice current.'), h('p', {}, 'if the price stops for five seconds, or this page falls asleep, open bubbles are cancelled and you get your stake back.'),
        h('h3', {}, 'the money'), h('p', {}, HOUSE ? `you play from the balance in your account, so every bet counts right away. bets, prices and wins are all decided on our server, never on your device. ${COIN === 'SOL' ? '' : `it’s all test money for now: everybody starts with ${sol(START)} test SOL, and it’s worth nothing.`}` : `you play from the balance in your account, so every bet counts right away. for now it’s all test money: everybody starts with ${sol(START)} test SOL, and it’s worth nothing outside blubb.`), g.link?.hello?.licence ? h('p', { class: 'quiet' }, `licence: ${g.link.hello.licence}`) : null)
    } else if (panel === 'account') (HOUSE ? houseSheet : accountSheet)()
    else if (panel === 'me') {
      const inp = h('input', { value: me.name, maxlength: '18', 'aria-label': 'your name', spellcheck: 'false', autocomplete: 'off' }); inp.addEventListener('change', () => { const v = inp.value.trim().replace(/\s+/g, ' '); if (v) { me.name = v; save(); paint(); g.link?.send({ set: { name: v } }) } inp.value = me.name }); const st = (a: string, b: string) => h('div', {}, h('b', {}, b), h('small', {}, a))
      const acc = g.link?.me, cap = acc ? acc.limit : me.limit, lim = (n: number) => { const b = btn('', () => { if (g.link) { g.link.send({ set: { limit: n } }); return } me.limit = n; save(); render() }, n ? sol(n) : 'none'); b.setAttribute('aria-pressed', String(cap === n)); return b }
      const rest = (hours: number, text: string) => { let sure = false; const b = btn('', () => { if (!sure) { sure = true; b.textContent = 'sure?'; return } g.link!.send({ set: { break_hours: hours } }) }, text); return b }, off = acc?.break_until && acc.break_until * 1000 > Date.now() ? new Date(acc.break_until * 1000).toLocaleString() : ''
      const snd = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(!me.muted), onclick: () => { sfx.wake(); sfx.mute(!me.muted); save(); drawSound(); render() } }, h('span', {}, 'sound'), h('i'))
      const calm = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(me.calm), onclick: () => { me.calm = !me.calm; save(); render() } }, h('span', {}, 'calm mode, less shaking and sparks'), h('i'))
      sheet('you', h('div', { class: 'card' }, pinCopy(skin(me.skin), 96, 1), h('label', {}, inp, h('small', {}, `${sol(me.coins)} ${COIN}`)), btn('btn juice small', () => show('account'), 'account')),
        h('div', { class: 'stats' }, st('popped', fmt(me.stats.pops)), st('highest', me.stats.best ? showX(me.stats.best) : '–'), st('best run', String(me.stats.bestStreak)), st('season', fmt(points(me.season.hits)))), clips.length ? h('h3', {}, 'last pops') : null, clips.length ? h('div', { class: 'clips' }, ...clips.map(q => { const v = poster(q); v.className = 'thumb'; return btn('clip', () => watch(q), v, h('b', {}, showX(q.k.x))) })) : null,
        h('h3', {}, 'stop me for today when I’m down (SOL)'), h('div', { class: 'tabs' }, ...[0, 50, 100, 250].map(n => lim(n * SOL / 1000))), acc && acc.next_limit !== null ? h('p', { class: 'quiet' }, `a looser limit (${acc.next_limit ? sol(acc.next_limit) : 'none'}) starts 24 hours after you asked for it.`) : null,
        acc ? h('h3', {}, 'take a break') : null, acc ? off ? h('p', {}, `you’re on a break until ${off}. taking out SOL still works.`) : h('div', { class: 'tabs' }, rest(24, '1 day'), rest(168, '1 week'), rest(720, '1 month')) : null, snd, calm, h('p', { class: 'quiet' }, HOUSE ? 'looks and records are saved in this browser, your balance is kept by blubb.' : 'test money. saved in this browser only.'))
    }
  }
  let tab: 'in' | 'out' = 'in'
  const ago = (t: number) => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago` }
  const accountSheet = () => {
    const tabs = h('div', { class: 'tabs' }, ...([['in', 'add SOL'], ['out', 'take out']] as const).map(([id, text]) => { const b = btn('', () => { tab = id; sfx.click(); render() }, text); b.setAttribute('aria-pressed', String(tab === id)); return b }))
    const bad = h('p', { class: 'quiet bad', role: 'alert' }), done = (text: string) => { sfx.cash(); paint(); render(); toast(text, { hot: true }) }
    const how = h('input', { inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'how much SOL', autocomplete: 'off' }), to = h('input', { placeholder: 'solana address', 'aria-label': 'solana address', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })
    const body: Kid[] = tab === 'in' ? [
      h('div', { class: 'three' }, ...[1, 5, 10].map(n => btn('btn', () => { const why = addSol(n * SOL); if (why) bad.textContent = why; else done(`${n} test SOL added`) }, `+${n}`))),
      h('div', { class: 'soon' }, icon('lock'), h('p', {}, h('b', {}, 'your own deposit address'), 'shows up here when blubb opens for real SOL. until then, don’t send anything.')),
    ] : [
      h('label', { class: 'field' }, h('span', {}, 'how much'), h('div', {}, how, btn('btn small', () => { how.value = String(me.coins / SOL) }, 'all'))),
      h('label', { class: 'field' }, h('span', {}, 'to'), h('div', {}, to)),
      btn('btn juice wide', () => { const n = parse(how.value), why = takeOut(n, to.value); if (why) { bad.textContent = why; sfx.nope() } else done(`${sol(n)} test SOL taken out`) }, 'take out'),
      h('p', { class: 'quiet' }, 'a rehearsal with test SOL: your balance goes down, and nothing is sent to that address.'),
    ]
    sheet('account', h('div', { class: 'hero wal2 bal' }, h('b', {}, sol(me.coins)), h('span', {}, 'test SOL'), pinCopy(skin(me.skin), 104, 1)), tabs, ...body, bad,
      me.moves.length ? h('h3', {}, 'in and out') : null, me.moves.length ? h('ol', { class: 'moves' }, ...me.moves.map(m => h('li', {}, h('span', {}, m.kind === 'in' ? 'added' : `to ${short(m.to)}`), h('small', {}, ago(m.at)), h('b', { class: m.kind }, `${m.kind === 'in' ? '+' : '−'}${sol(m.n)}`)))) : null,
      btn('btn wide', () => { me.coins = START; me.day.net = 0; me.moves = []; save(); done(`back to ${sol(START)} test SOL`) }, `start over with ${sol(START)}`), h('p', { class: 'quiet' }, 'you play from this balance, so a bet never waits for a transaction. it’s kept in this browser only.'))
  }

  /* ---------- the account, when the house keeps the money ---------- */
  let codeOpen = false, polling = 0
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast(`${what} copied`) } catch { toast('copying is blocked here, select it by hand') } }
  const houseSheet = () => {
    const l = g.link!, m = l.me, net = l.hello?.net, real = net === 'mainnet'; if (!m || !l.hello) { sheet('account', h('p', {}, 'connecting…')); return }
    const tabs = h('div', { class: 'tabs' }, ...([['in', 'add SOL'], ['out', 'take out']] as const).map(([id, text]) => { const b = btn('', () => { tab = id; sfx.click(); render() }, text); b.setAttribute('aria-pressed', String(tab === id)); return b })), bad = h('p', { class: 'quiet bad', role: 'alert' })
    const how = h('input', { inputmode: 'decimal', placeholder: '0.00', 'aria-label': 'how much SOL', autocomplete: 'off' }), to = h('input', { placeholder: 'solana address', 'aria-label': 'solana address', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), old = h('input', { placeholder: 'your login code', 'aria-label': 'login code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' })
    const body: Kid[] = l.hello.shut && tab === 'in' ? [h('p', {}, 'blubb isn’t open for real SOL where you are. you can still take out what you have.')]
      : tab === 'in' ? real && !m.adult ? [h('p', {}, 'this is gambling with real SOL. over time the house wins, so only play with what you can lose.'), btn('btn juice wide', () => l.send({ set: { adult: true } }), 'i’m 18 or older, and it’s legal where i live')]
      : [h('div', { class: 'addr' }, h('small', {}, `your own deposit address${real ? '' : ', on solana’s test network'}`), h('code', {}, m.address ?? 'making it…'), m.address ? btn('btn wide', () => copy(m.address!, 'address'), 'copy address') : null),
        h('p', { class: 'quiet' }, real ? 'send SOL only, no other coins. it’s in your balance about 15 seconds after it lands. any amount works.' : 'this is the test network (devnet), so never send real SOL here: it would be lost. free test SOL comes from faucet.solana.com.')]
      : [h('label', { class: 'field' }, h('span', {}, 'how much'), h('div', {}, how, btn('btn small', () => { how.value = String(m.free / SOL) }, 'all'))), h('label', { class: 'field' }, h('span', {}, 'to'), h('div', {}, to)),
        btn('btn juice wide', () => { const n = parse(how.value); if (!(n > 0)) { bad.textContent = 'type how much you want to take out'; sfx.nope(); return } bad.textContent = ''; l.send({ take: { id: crypto.randomUUID(), amount: n, to: to.value.trim() } }) }, 'take out'),
        h('p', { class: 'quiet' }, `${sol(m.free)} ${COIN} can leave${m.gift ? `, the ${sol(m.gift)} you started with is only for playing` : ''}. at least 0.01, at most ${sol(l.hello.dayMax)} a day.`)]
    const word: Record<string, string> = { review: 'being checked', queued: 'on its way', sending: 'on its way', refused: 'came back' }
    sheet('account', h('div', { class: 'hero wal2 bal' }, h('b', {}, sol(me.coins)), h('span', {}, COIN), pinCopy(skin(me.skin), 104, 1)), tabs, ...body, bad,
      m.moves.length ? h('h3', {}, 'in and out') : null, m.moves.length ? h('ol', { class: 'moves' }, ...m.moves.map(q => h('li', {}, h('span', {}, q.kind === 'in' ? 'added' : `to ${short(q.to)}`), h('small', {}, word[q.state] ?? ago(q.at * 1000)), h('b', { class: q.kind }, `${q.kind === 'in' ? '+' : '−'}${sol(q.n)}`)))) : null,
      h('h3', {}, 'your login code'), h('div', { class: 'addr' }, h('small', {}, 'the only way back to this balance from another device. whoever has it can take your SOL, so keep it secret.'), h('code', { class: codeOpen ? '' : 'veiled' }, codeOpen ? niceCode(l.code) : '••••• ••••• ••••• ••••• ••••• •'), h('div', { class: 'two' }, btn('btn', () => { codeOpen = !codeOpen; render() }, codeOpen ? 'hide' : 'show'), btn('btn', () => copy(l.code, 'login code'), 'copy'))),
      h('label', { class: 'field' }, h('span', {}, 'have a code from another device?'), h('div', {}, old, btn('btn small', () => { const c = cleanCode(old.value); if (c.length !== 26) { bad.textContent = 'a login code has 26 letters and numbers'; sfx.nope(); return } if (c !== l.code) l.login(c) }, 'log in'))), h('p', { class: 'quiet' }, 'logging in with another code leaves this account behind. save its code first.'))
  }
  if (g.link) {
    const l = g.link, fresh = () => { if ((panel === 'account' || panel === 'me') && !(side.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement && document.activeElement.value)) render() }
    l.when('hello', d => { COIN = d.net === 'mainnet' ? 'SOL' : 'test SOL'; paint() }); l.when('me', fresh); l.when('no', why => { const p = side.querySelector('.bad'); if (panel === 'account' && p) { p.textContent = why; sfx.nope() } else nope(why) })
    l.when('came', n => { sfx.cash(); toast(`${sol(n)} ${COIN} added`, { hot: true, ms: 6000 }) }); l.when('took', d => { sfx.cash(); (document.activeElement as HTMLElement)?.blur?.(); render(); toast(d.wait ? `${sol(d.n)} ${COIN} is being checked first, that can take a while` : `${sol(d.n)} ${COIN} is on its way`, { hot: true, ms: 6000 }) })
    l.when('badcode', () => toast('that code doesn’t belong to any account', { ms: 5000 }))
    polling = window.setInterval(() => { if (panel === 'account' && l.up && !document.hidden) l.send({ look: 1 }) }, 5000); void polling
  }

  /* ---------- big windows ---------- */
  const veil = (cls: string, ...kids: Kid[]) => { const was = document.activeElement as HTMLElement, v = h('div', { class: 'veil ' + cls }); const close = () => { v.remove(); removeEventListener('keydown', key, true); was?.focus?.() }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }; v.append(h('div', { class: 'box', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }, h('button', { type: 'button', class: 'round close', 'aria-label': 'close', onclick: close }, icon('x')), ...kids)); v.addEventListener('pointerdown', e => { if (e.target === v) close() }); addEventListener('keydown', key, true); app.append(v); v.querySelector<HTMLElement>('.box')!.focus(); return { v, close } }
  const watch = (q: Clip) => {
    const cv = h('canvas', { width: '720', height: '900', class: 'film' }), c = cv.getContext('2d')!, t0 = performance.now(), save1 = btn('btn juice wide', async () => {
      save1.disabled = true; try { const blob = await record(q, p => { save1.textContent = `making the video… ${Math.round(p * 100)}%` }), ext = blob.type.includes('mp4') ? 'mp4' : 'webm', file = new File([blob], `blubb-${showX(q.k.x)}.${ext}`, { type: blob.type }); await give(file) } catch { poster(q).toBlob(b => { if (b) void give(new File([b], `blubb-${showX(q.k.x)}.png`, { type: 'image/png' })) }) } save1.disabled = false; save1.replaceChildren(icon('film'), 'save or share')
    }, icon('film'), 'save or share')
    const w = veil('watch', cv, PREVIEW ? h('p', { class: 'quiet' }, 'saving the video works on the real site, not in this preview.') : save1); const go = () => { if (!w.v.isConnected) return; frame(c, q, ((performance.now() - t0) / 1000) % (LONG + .4)); requestAnimationFrame(go) }; go()
  }
  const give = async (f: File) => { let shared = false; if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f], title: 'blubb' }); shared = true } catch (e: any) { if (e?.name === 'AbortError') return } if (!shared) { const u = URL.createObjectURL(f); h('a', { href: u, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('saved to your downloads') } me.stats.replays++; save(); check() }
  const diveDone = (n: number) => { const w = veil('done', pinCopy(skin(me.skin), 150, 1), h('small', {}, g.dive.ranked ? 'today’s dive' : 'practice dive'), h('b', { class: 'huge' }, showX(n).slice(0, -1)), h('p', {}, n > 60 ? 'what a dive.' : n > 15 ? 'nicely popped.' : n > 0 ? 'a calm one.' : 'not a single pop. it happens.'), btn('btn juice wide', () => w.close(), 'back to the live price')) }

  /* ---------- the loop ---------- */
  const layout = () => { const wide = innerWidth >= 900, l = wide ? (panel ? 86 + 392 : 86) : 0; s.inset = { l, r: 0, t: wide ? 90 : 74, b: wide ? 96 : 138 }; app.style.setProperty('--l', l + 'px') }; layout(); addEventListener('resize', layout)
  let tickAt = 0, quote = 0, picks = 0, slowAt = 0, trayKey = ''
  const tick = () => {
    g.step(); s.draw(); const n = now()
    shown += (me.coins - shown) * (1 - Math.exp(-Math.min(1, n - tickAt) * 10)); tickAt = n; if (Math.abs(me.coins - shown) < SOL / 1e5) shown = me.coins; const t = sol(shown); if (purse.textContent !== t) purse.textContent = t; if (panel === 'account') { const b = side.querySelector('.bal b'); if (b && b.textContent !== t) b.textContent = t }
    if (s.picked.length) { if (s.picked.some(b => !g.open(b, n))) { const left = s.picked.filter(b => g.open(b, n)); s.picked = left; if (!left.length) drop() } if (s.picked.length && (n - quote > .35 || picks !== s.picked.length)) { quote = n; picks = s.picked.length; const x = g.price4(s.picked); pill.hidden = false; pill.replaceChildren(h('b', {}, showX(x)), h('span', {}, g.mode === 'dive' ? 'points' : `wins ${sol(pays(me.stake, x))} SOL`), s.picked.length === 1 ? h('small', {}, 'let go to bet, or drag on') : h('small', {}, x >= MAX_X ? 'that’s the most it can pay' : `string of ${s.picked.length}`)) } if (s.ptr && innerWidth >= 900) { const w = pill.offsetWidth; pill.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, s.ptr[0] - w / 2))}px,${Math.max(84, s.ptr[1] - 108)}px)` } }
    if (n - slowAt > .15) {
      slowAt = n; if (g.price && g.mode === 'live' && g.feed.live && me.coin === 'sol') me.solPx = g.price; const worth = dollars(me.coins), tm = HOUSE && !g.link?.me ? 'connecting' : `${COIN}${worth && ` · ${worth}`}`; if (testing.textContent !== tm) testing.textContent = tm
      if (g.price) px.textContent = price(g.price, me.coin === 'btc' && g.mode === 'live' ? 0 : g.mode === 'dive' ? 2 : g.price < 1000 ? 3 : 0)
      const st = g.mode === 'dive' ? ['made', 'daily current'] : !g.price ? ['wait', 'connecting'] : !g.ok ? ['wait', 'waiting for price'] : g.feed.live ? ['live', `${me.coin === 'sol' ? 'solana' : 'bitcoin'} live`] : ['made', 'practice, made up']; if (src.dataset.k !== st.join()) { src.dataset.k = st.join(); src.className = 'src ' + st[0]; src.textContent = st[1] }
      if (g.mode === 'dive') { const c = deck.querySelector('.clock'), v = deck.querySelector('.score'); if (c) c.textContent = `${Math.max(0, Math.ceil(g.dive.ends - n))}s`; if (v) v.textContent = showX(g.dive.score || 0).slice(0, -1).replace(/^0\.0?$/, '0') }
      const open = g.tickets.filter(k => k.state === 'open' && !k.who.bot && k.legs.length > 1), key = open.map(k => `${k.id}:${k.hit}`).join(); if (key !== trayKey) { trayKey = key; tray.replaceChildren(...open.slice(-3).map(k => h('div', { class: 'plate string', 'data-id': k.id }, h('div', { class: 'beads' }, ...k.legs.map((_, i) => h('i', { class: i < k.hit ? 'on' : '' }))), h('b', {}, showX(k.x)), k.mode === 'live' && k.hit ? btn('btn juice take', () => g.cashOut(k), 'take') : null))) }
      for (const k of open) { const b = tray.querySelector(`[data-id="${k.id}"] .take`); if (b) b.textContent = `take ${sol(k.cash)}` }
      if (n - taken > 45 * 60) { taken = n; toast('45 minutes went by. good moment to stretch.', { ms: 9000 }) } if (deckKey && refillable() !== deckKey.includes('true,false,false,false')) paint()
    }
  }
  taken = now(); let raf = 0; const loop = () => { tick(); raf = requestAnimationFrame(loop) }; raf = requestAnimationFrame(loop)
  setInterval(() => { if (document.hidden) g.step() }, 500)
  if (!me.met) say('the line is the price. tap a bubble. if the line touches it, it pops and you win.')
  paint(); void raf; if (import.meta.env.DEV) Object.assign(window, { bus, G: g, S: s, me, show, watch, clips })
}
