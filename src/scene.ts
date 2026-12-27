import { Sea, type Orb } from './gl'
import { PPS, type Bubble } from './field'
import { Game, now, bus, type Ticket } from './game'
import { me, sol } from './store'
import { skin, trail, type Skin } from './looks'
import { drawPin, pinPic } from './pin'
import { showX, MAX_X, MIN_X } from './odds'
import * as sfx from './sound'

interface Bit { x: number; y: number; vx: number; vy: number; born: number; life: number; size: number; color: string; kind: string; spin: number }
interface Ring { x: number; y: number; r: number; born: number; color: string }
interface Word { text: string; sub?: string; x: number; y: number; born: number; size: number; color: string }
export const FONT = '"Hanken Grotesk Variable", system-ui, sans-serif'
/** cold to hot: the higher the multiplier, the warmer the bubble */
export const tier = (x: number) => x < 3 ? 0 : x < 10 ? 1 : x < 40 ? 2 : x < 150 ? 3 : 4
export const HUE = [.70, .56, .43, .90, .125], INK = ['#cfc3f2', '#a9dcff', '#7dffc4', '#ff9ccb', '#ffdf6b']
const still = matchMedia('(prefers-reduced-motion: reduce)')

export class Scene {
  sea: Sea | null = null; c: CanvasRenderingContext2D; w = 0; h = 0; z = 1; dpr = 1; head = 0; inset = { l: 0, r: 0, t: 0, b: 0 }
  camP = 0; camU = 0; private bits: Bit[] = []; private rings: Ring[] = []; private words: Word[] = []; private shake = 0; private heat = 0; private joy = 0; private fear = 0; private tilt = 0; private base = 0; private look: [number, number] = [1, 0]; private frame = 0; private slow = 0; private lastDraw = 0
  picked: Bubble[] = []; ptr: [number, number] | null = null; hover: Bubble | null = null
  g: Game; top: HTMLCanvasElement
  constructor(g: Game, back: HTMLCanvasElement, top: HTMLCanvasElement) {
    this.g = g; this.top = top
    try { this.sea = new Sea(back) } catch { this.sea = null; back.style.display = 'none' }
    this.c = top.getContext('2d')!; this.size(); addEventListener('resize', () => this.size())
    bus.on('pop', (b, mine, crowd) => this.onPop(b, mine, crowd)); bus.on('won', (k, pay) => this.onWon(k, pay)); bus.on('lost', k => { if (!k.who.bot) { sfx.miss(); this.fear = 0 } })
    bus.on('cashed', (k, n) => { sfx.cash(); this.words.push({ text: `+${sol(n)} SOL`, sub: 'taken', x: this.w / 2, y: this.h * .4, born: now(), size: 54, color: '#7dffc4' }) })
    bus.on('state', () => { this.picked = []; this.camU = 0; this.hover = null })
  }
  size() { const r = this.top.getBoundingClientRect(); this.w = r.width; this.h = r.height; this.z = Math.min(1.08, Math.max(.7, Math.min(this.w / 1150, this.h / 640))); this.dpr = Math.min(2, devicePixelRatio || 1); this.top.width = Math.round(this.w * this.dpr); this.top.height = Math.round(this.h * this.dpr) }
  X = (t: number, n: number) => this.head + (t - n) * PPS * this.z
  Y = (p: number) => this.mid - (p - this.camP) / this.camU * this.z
  get mid() { return this.inset.t + (this.h - this.inset.t - this.inset.b) / 2 }
  at(x: number, y: number, slack = 6): Bubble | null {
    const n = now(); let best: Bubble | null = null, d = 1e9
    for (const b of this.g.field.all()) { if (b.gone || b.asleep) continue; const e = Math.hypot((x - this.X(b.t, n)) / (b.r * this.z + slack), (y - this.Y(b.p)) / (b.rp / this.camU * this.z + slack)); if (e < 1 && e < d) { d = e; best = b } }
    return best
  }
  private joyful = () => me.calm || still.matches
  private burst(x: number, y: number, n: number, colors: string[], kind: string, force: number) {
    if (this.joyful()) n = Math.ceil(n / 3); const t = now()
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = force * (.3 + Math.random()); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - force * .25, born: t, life: .5 + Math.random() * .8, size: 2 + Math.random() * 5, color: colors[i % colors.length], kind, spin: Math.random() * 6 }) }
    if (this.bits.length > 700) this.bits.splice(0, this.bits.length - 700)
  }
  private onPop(b: Bubble, mine: Ticket | null, crowd: boolean) {
    const n = now(), x = this.X(b.t, n), y = this.Y(b.p), r = b.r * this.z, i = tier(b.x)
    this.rings.push({ x, y, r, born: n, color: mine ? '#7dffc4' : INK[i] })
    this.burst(x, y, mine ? 34 : crowd ? 14 : 9, mine ? ['#3dffa5', '#b58cff', '#ffffff', '#7a2bff'] : [INK[i], '#ffffff'], mine ? me.pop : 'drops', mine ? 260 : 130)
    if (mine) { this.joy = 1; if (mine.hit < mine.legs.length) { sfx.step(mine.hit); this.words.push({ text: `${mine.hit} of ${mine.legs.length}`, x, y: y - r - 14, born: n, size: 24, color: '#7dffc4' }) } }
    else sfx.blub(b.r / 60, .05)
  }
  private onWon(k: Ticket, pay: number) {
    const n = now(), b = k.legs.at(-1)!, x = this.X(b.t, n), y = this.Y(b.p)
    if (k.who.bot) { this.words.push({ text: showX(k.x), x, y: y - 40, born: n, size: 18, color: '#cfc3f2' }); return }
    sfx.win(k.x, this.g.combo); const big = k.x >= 15 || k.legs.length > 2
    if (!this.joyful()) this.shake = Math.min(16, 3 + Math.log2(k.x) * 2.4); this.heat = Math.min(1, .45 + k.x / 60)
    this.words.push({ text: showX(k.x), sub: k.mode === 'dive' ? `+${showX(k.x).slice(0, -1)} points` : `+${sol(pay)} SOL`, x: this.w / 2, y: this.h * .38, born: n, size: Math.min(this.w * .3, 76 + Math.min(80, k.x)), color: big ? '#ffdf6b' : '#7dffc4' })
    if (big) for (let i = 0; i < 5; i++) setTimeout(() => this.burst(this.w * (.2 + Math.random() * .6), this.h * (.2 + Math.random() * .4), 34, ['#3dffa5', '#b58cff', '#ffdf6b', '#ff9ccb', '#fff'], me.pop, 340), i * 130)
  }

  draw() {
    const n = now(), g = this.g, c = this.c, dt = Math.min(.05, n - (this.lastDraw || n)); this.lastDraw = n; this.frame++
    this.head = this.inset.l + (this.w - this.inset.l) * (this.w < 720 ? .25 : .27)
    if (g.price && g.u) {
      if (!this.camU) { this.camU = g.u; this.camP = g.price }
      this.camU *= Math.exp(Math.log(g.u / this.camU) * (1 - Math.exp(-dt * .7)))
      const off = (g.price - this.camP) / this.camU * this.z, slack = this.h * .06, pull = Math.abs(off) > slack ? (Math.abs(off) - slack) * Math.sign(off) : 0
      const move = pull * (1 - Math.exp(-dt * 1.6)); this.camP += move / this.z * this.camU; this.base += move / this.h
      const half = (this.h / 2 + 60) / this.z * this.camU; g.view = { lo: this.camP - half * 1.1, hi: this.camP + half * 1.1, until: n + (this.w - this.head) / PPS / this.z + 2 }
    }
    const y0 = g.price && this.camU ? this.Y(g.price) : this.mid
    const ease = (v: number, k: number) => v * Math.exp(-dt * k); this.shake = ease(this.shake, 7); this.heat = ease(this.heat, .8); this.joy = ease(this.joy, 1.1)
    const sx = this.shake * Math.sin(n * 71), sy = this.shake * Math.cos(n * 83)
    const orbs: Orb[] = [], labels: [Bubble, number, number, number][] = []; let danger = 0, near: Bubble | null = null, nearD = 1e9
    if (this.camU && g.price) for (const b of g.field.all()) {
      const x = this.X(b.t, n), rx = b.r * this.z, ry = b.rp / this.camU * this.z; let y = this.Y(b.p)
      if (x < -80 || x > this.w + 90 || y < -90 || y > this.h + 90 || b.gone === 1) continue
      let alpha = 1, sc = 1; const t0 = b.t - b.rt - n
      if (b.gone === 2) { const a = n - b.at; alpha = Math.max(0, .42 - a * .16); y -= a * a * 5 }
      else if (!g.open(b, n) && !b.mine) alpha = b.x && b.x < MIN_X ? .3 : .55
      const edge = Math.min(1, Math.max(0, (this.w + 30 - x) / 120)); alpha *= edge; const up = b.asleep ? 0 : 1; b.show = b.show < 0 && b.x ? up : b.show + (up - b.show) * Math.min(1, dt * 4); alpha *= Math.max(0, b.show); if (alpha <= .01) continue
      const sel = this.picked.includes(b), hv = this.hover === b && !b.gone && g.open(b, n); b.hot += (((sel ? 1 : hv ? .55 : 0)) - b.hot) * Math.min(1, dt * 14); sc += b.hot * .07
      if (b.mine && !b.gone) { const d = Math.abs(y - y0) / 80; if (t0 < 2.2) { danger = Math.max(danger, 1 - Math.min(1, d * .6)); sc += Math.sin(n * 14) * .02 } }
      if (b.mine && !b.gone && b.t < nearD) { nearD = b.t; near = b }
      if (!b.mine && b.x >= MAX_X) alpha *= .42 // out of reach for now
      const i = tier(b.x || 2); orbs.push({ x: x + sx, y: y + sy, rx: rx * sc, ry: ry * sc, hue: HUE[i], alpha: alpha * (b.mine || sel || b.hot > .1 ? 1 : [.72, .84, .95, 1, 1][i]), fill: b.gone ? 0 : b.mine ? .60 : sel ? .60 * b.hot : 0, seed: b.seed, glow: (b.mine && !b.gone ? .8 : 0) + b.hot * .7 + (i >= 3 && !b.gone ? .22 : 0) })
      if (!b.gone) labels.push([b, x + sx, y + sy, alpha])
    }
    // a slow machine gets fewer pixels, never fewer bubbles
    this.slow = this.slow * .97 + dt * .03; const q = this.slow > .03 ? Math.max(.75, this.dpr * .5) : Math.min(this.dpr, 1.5)
    this.sea?.draw(this.w, this.h, this.frame < 40 ? Math.min(this.dpr, 1.5) : q, n, this.base, this.heat, this.head / this.w, orbs)
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h)
    if (!this.sea) { c.fillStyle = '#0d0720'; c.fillRect(0, 0, this.w, this.h); for (const o of orbs) flat(c, o) }
    if (!g.price || !this.camU) return
    c.translate(sx, sy); this.axis(n)
    // everybody's strings, then the numbers
    for (const k of g.tickets) if (k.state === 'open' && k.legs.length > 1) this.rope(k.legs, n, '#7dffc4', false)
    if (this.picked.length) this.rope(this.picked, n, '#ffffff', true)
    c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const [b, x, y, a] of labels) {
      const can = g.open(b, n), k = b.mine ? g.tickets.find(k => k.state === 'open' && !k.who.bot && k.legs.includes(b)) : null
      const text = b.mine && k ? (k.legs.length > 1 ? (k.legs.at(-1) === b ? showX(k.x) : `${k.legs.indexOf(b) + 1}`) : showX(k.x)) : b.x >= MIN_X ? showX(b.x) : ''; if (!text) continue
      const i = tier(b.x), f = Math.max(11, Math.min(b.r * this.z * (text.length > 5 ? .46 : text.length > 4 ? .54 : .62), 24)); c.globalAlpha = Math.min(1, a) * (can || b.mine ? 1 : .6)
      c.font = `${i > 2 || b.mine ? 800 : 720} ${f}px ${FONT}`; c.fillStyle = b.mine || this.picked.includes(b) ? '#ffffff' : INK[i]; c.shadowColor = '#0a0420'; c.shadowBlur = 7; c.fillText(text, x, y + 1)
    }
    c.shadowBlur = 0; c.globalAlpha = 1
    // the crowd sits on the bubbles it bet on
    const seats = new Map<Bubble, number>()
    for (const k of g.tickets) if (k.who.bot) { const b = k.legs[0]; if (k.state !== 'open' || b.gone) continue; const s = seats.get(b) ?? 0; seats.set(b, s + 1); const x = this.X(b.t, n) + b.r * this.z * .85 + s * 10, y = this.Y(b.p) + b.r * this.z * .85; if (x > this.w + 20) continue; const p = pinPic(skin(k.who.skin), 34), e = Math.min(1, (n - k.at) * 4), z = 24 * (e < 1 ? 1.4 * e - .4 * e * e : 1); c.drawImage(p, x - z / 2, y - z / 2 + Math.sin(n * 3 + k.id) * 1.5, z, z) }
    this.trail(n, y0)
    if (near) { const x = this.X(near.t, n) - this.head, y = this.Y(near.p) - y0, l = Math.hypot(x, y) || 1; this.look[0] += (x / l - this.look[0]) * dt * 6; this.look[1] += (y / l - this.look[1]) * dt * 6 } else { this.look[0] += (.8 - this.look[0]) * dt * 3; this.look[1] *= 1 - dt * 3 }
    this.fear += (danger - this.fear) * Math.min(1, dt * 6); const L = g.line, back = L[Math.max(0, L.length - 14)]; const slope = back ? (this.Y(g.price) - this.Y(back[1])) / 60 : 0; this.tilt += (Math.max(-.5, Math.min(.5, slope)) - this.tilt) * Math.min(1, dt * 8)
    const R = Math.max(17, 21 * this.z); const glow = c.createRadialGradient(this.head, y0, 0, this.head, y0, R * 4); glow.addColorStop(0, trail(me.trail).stops.at(-1)! + '66'); glow.addColorStop(1, trail(me.trail).stops.at(-1)! + '00'); c.fillStyle = glow; c.fillRect(this.head - R * 4, y0 - R * 4, R * 8, R * 8)
    drawPin(c, this.head, y0, R * (1 + this.joy * .18), skin(me.skin), { t: n, look: this.look, joy: this.joy, fear: this.fear, tilt: this.tilt, squash: this.joy * Math.sin(n * 22) * .5 })
    this.fx(n, dt)
  }
  private axis(n: number) {
    const c = this.c, g = this.g, px = this.z / this.camU, raw = 90 / px, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(k => k * p10).find(k => k >= raw)!, d = Math.max(0, Math.min(5, -Math.floor(Math.log10(step) + 1e-9)))
    c.font = `600 12px ${FONT}`; c.textBaseline = 'middle'; c.textAlign = 'left'
    const x0 = this.inset.l + 14; for (let p = Math.floor((this.camP - this.h / 2 / px) / step) * step; p < this.camP + this.h / 2 / px + step; p += step) { const y = this.Y(p); if (y < this.inset.t + 4 || y > this.h - this.inset.b) continue; c.fillStyle = '#ffffff0b'; c.fillRect(x0 + 62, y, this.head - x0 - 62, 1); c.fillStyle = '#a69bc299'; c.fillText(price(p, d), x0, y) }
    // the closing line: past it, bubbles can't be tapped any more
    const lx = this.head + 1.2 * PPS * this.z, gr = c.createLinearGradient(this.head - 70, 0, lx + 40, 0); gr.addColorStop(0, '#7a2bff00'); gr.addColorStop(.5, '#7a2bff2b'); gr.addColorStop(1, '#7a2bff00'); c.fillStyle = gr; c.fillRect(this.head - 70, 0, lx + 110 - this.head, this.h)
    if (g.mode === 'dive') { const x = this.X(g.dive.ends, n); if (x < this.w) { c.strokeStyle = '#ffdf6b'; c.setLineDash([4, 8]); c.lineWidth = 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, this.h); c.stroke(); c.setLineDash([]) } }
  }
  private rope(legs: Bubble[], n: number, color: string, live: boolean) {
    const c = this.c, pts = legs.filter(b => b.gone !== 1).map(b => [this.X(b.t, n), this.Y(b.p), b.r * this.z] as const); if (live && this.ptr) pts.push([this.ptr[0], this.ptr[1], 0]); if (pts.length < 2) return
    c.lineCap = 'round'; for (const [w, col] of [[9, color + '30'], [3, color]] as const) { c.strokeStyle = col; c.lineWidth = w; c.setLineDash(w === 3 ? [1, 9] : []); c.lineDashOffset = -n * 26; c.beginPath(); for (let i = 1; i < pts.length; i++) { const [ax, ay, ar] = pts[i - 1], [bx, by, br] = pts[i], l = Math.hypot(bx - ax, by - ay) || 1; if (l < ar + br) continue; c.moveTo(ax + (bx - ax) / l * ar, ay + (by - ay) / l * ar); c.lineTo(bx - (bx - ax) / l * br, by - (by - ay) / l * br) } c.stroke() } c.setLineDash([])
  }
  private trail(n: number, y0: number) { drawTrail(this.c, this.g.line, n, this.X, this.Y, this.head, y0, trail(me.trail).stops, 5.5 * Math.max(.85, this.z), this.inset.l) }
  private fx(n: number, dt: number) {
    const c = this.c
    this.rings = this.rings.filter(r => n - r.born < .5); for (const r of this.rings) { const a = (n - r.born) / .5, e = 1 - (1 - a) ** 3; c.globalAlpha = 1 - a; c.strokeStyle = r.color; c.lineWidth = 5 * (1 - a) + .5; c.beginPath(); c.arc(r.x, r.y, r.r * (1 + e * .9), 0, 7); c.stroke() }
    this.bits = this.bits.filter(b => n - b.born < b.life); for (const b of this.bits) { b.vy += 260 * dt; b.vx *= 1 - dt * 1.6; b.x += b.vx * dt; b.y += b.vy * dt; const a = 1 - (n - b.born) / b.life; c.globalAlpha = Math.min(1, a * 1.6); bit(c, b, a) }
    this.words = this.words.filter(w => n - w.born < 1.9); c.textAlign = 'center'; c.textBaseline = 'middle'
    for (const w of this.words) { const t = n - w.born, inn = Math.min(1, t / .22), pop = 1 + 2.7 * (inn - 1) ** 3 + 1.7 * (inn - 1) ** 2, out = Math.max(0, (t - 1.3) / .6), big = w.size > 50; c.save(); c.globalAlpha = 1 - out; c.translate(w.x, w.y - (big ? out * 30 : t * 26)); c.scale(pop, pop); if (big) c.rotate(-.05 * (1 - inn) - .03)
      c.font = `850 ${w.size}px ${FONT}`; c.lineJoin = 'round'; c.lineWidth = w.size * .16; c.strokeStyle = '#0d0720d0'; c.strokeText(w.text, 0, 0); if (big) { const gr = c.createLinearGradient(0, -w.size / 2, 0, w.size / 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.55, w.color); gr.addColorStop(1, w.color === '#ffdf6b' ? '#ff8a3c' : '#8a5bff'); c.fillStyle = gr } else c.fillStyle = w.color; c.fillText(w.text, 0, 0)
      if (w.sub) { c.font = `750 ${Math.max(17, w.size * .22)}px ${FONT}`; c.lineWidth = 6; c.strokeText(w.sub, 0, w.size * .68); c.fillStyle = '#fff'; c.fillText(w.sub, 0, w.size * .68) } c.restore() }
    c.globalAlpha = 1
  }
}
export const price = (p: number, d: number) => '$' + p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
export function drawTrail(c: CanvasRenderingContext2D, line: [number, number][], n: number, X: (t: number, n: number) => number, Y: (p: number) => number, head: number, y0: number, stops: string[], w: number, left: number) {
  const pts: [number, number][] = []; for (let i = line.length - 1; i >= 0; i--) { const x = X(line[i][0], n); if (x > head + 1) continue; if (!pts.length || pts.at(-1)![0] - x > 1.5) pts.push([x, Y(line[i][1])]); if (x < left - 20) break }
  if (pts.length < 2) return; const g = c.createLinearGradient(left, 0, head, 0); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), i ? s : s + '55'))
  const path = () => { c.beginPath(); c.moveTo(head, y0); for (let i = 0; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2) }
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = g
  for (const [k, a] of [[5, .10], [2.6, .22], [1, 1]] as const) { c.globalAlpha = a; c.lineWidth = w * k; path(); c.stroke() }
  c.globalAlpha = .55; c.strokeStyle = '#ffffff'; c.lineWidth = w * .24; c.save(); c.translate(0, -w * .2); path(); c.stroke(); c.restore(); c.globalAlpha = 1
}
export function bit(c: CanvasRenderingContext2D, b: { x: number; y: number; size: number; color: string; kind: string; spin: number }, a: number) {
  c.fillStyle = b.color; const s = b.size * (.5 + a * .5)
  if (b.kind === 'drops') { c.beginPath(); c.arc(b.x, b.y, s * .75, 0, 7); c.fill(); return }
  c.save(); c.translate(b.x, b.y); c.rotate(b.spin + a * 4); c.beginPath()
  if (b.kind === 'stars') for (let i = 0; i < 10; i++) { const r = i % 2 ? s * .6 : s * 1.5, k = i * .628; c.lineTo(Math.cos(k) * r, Math.sin(k) * r) }
  else if (b.kind === 'hearts') { c.moveTo(0, s); c.bezierCurveTo(-s * 2, -s * .4, -s * .8, -s * 1.6, 0, -s * .5); c.bezierCurveTo(s * .8, -s * 1.6, s * 2, -s * .4, 0, s) }
  else c.rect(-s, -s * .45, s * 2, s * .9)
  c.fill(); c.restore()
}
/** plain bubbles, for browsers without a graphics card and for replays */
export function flat(c: CanvasRenderingContext2D, o: Orb) {
  const h = `hsl(${o.hue * 360} 90% `; c.save(); c.globalAlpha = Math.max(0, o.alpha); c.translate(o.x, o.y); c.scale(1, o.ry / o.rx); const r = o.rx
  if (o.glow > .05) { const g = c.createRadialGradient(0, 0, r * .9, 0, 0, r * 1.5); g.addColorStop(0, h + `70% / ${.5 * Math.min(1, o.glow)})`); g.addColorStop(1, h + '70% / 0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 1.5, 0, 7); c.fill() }
  const g = c.createRadialGradient(0, 0, r * .2, 0, 0, r); g.addColorStop(0, h + '70% / .08)'); g.addColorStop(.75, h + '72% / .2)'); g.addColorStop(1, h + '80% / .75)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill()
  if (o.fill > .01) { c.save(); c.clip(); const l = c.createLinearGradient(0, -r * .3, 0, r); l.addColorStop(0, '#2ff0a0'); l.addColorStop(1, '#5a2bff'); c.fillStyle = l; c.fillRect(-r, r - 2 * r * o.fill, 2 * r, 2 * r); c.restore() }
  c.strokeStyle = h + '86% / .9)'; c.lineWidth = Math.max(1, r * .05); c.beginPath(); c.arc(0, 0, r * .97, 0, 7); c.stroke()
  c.fillStyle = '#ffffffd8'; c.beginPath(); c.ellipse(-r * .38, -r * .48, r * .24, r * .11, -.65, 0, 7); c.fill(); c.restore()
}
