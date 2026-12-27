import { me } from './store'
let ax: AudioContext | null = null, out: GainNode, wet: GainNode
export function wake() {
  if (ax) { if (ax.state === 'suspended') void ax.resume(); return }
  try {
    ax = new AudioContext({ latencyHint: 'interactive' }); out = ax.createGain(); out.gain.value = me.muted ? 0 : .5
    const c = ax.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; out.connect(c).connect(ax.destination)
    const n = Math.floor(ax.sampleRate * 1.6), b = ax.createBuffer(2, n, ax.sampleRate)
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * .35; d[i] = l * (1 - i / n) ** 3 } }
    const v = ax.createConvolver(); v.buffer = b; wet = ax.createGain(); wet.gain.value = .35; wet.connect(v).connect(out)
  } catch { ax = null }
}
export const mute = (m: boolean) => { me.muted = m; if (ax) out.gain.setTargetAtTime(m ? 0 : .5, ax.currentTime, .02) }
const buzz = (n: number | number[]) => { if (!me.muted && !me.calm && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(n) }
function tone(f: number, at: number, len: number, vol: number, to = f, type: OscillatorType = 'sine', bend = len) {
  if (!ax || ax.state !== 'running') return; const t = ax.currentTime + at, o = ax.createOscillator(), g = ax.createGain()
  o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + bend)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + len); o.connect(g); g.connect(out); g.connect(wet); o.start(t); o.stop(t + len + .02)
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28], note = (i: number, b = 392) => b * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, i))] / 12)
/** a bubble is a sine that shoots up */
export const blub = (size = .5, vol = .22, at = 0) => { const f = 620 - size * 330; tone(f, at, .11, vol, f * 2.3, 'sine', .07) }
export const pick = (i: number) => { tone(note(i + 2), 0, .22, .16, note(i + 2) * 1.02, 'triangle'); blub(.2, .16); buzz(8) }
export const place = () => { blub(.8, .3); blub(.35, .22, .07); buzz(12) }
export const step = (i: number) => { tone(note(i + 4, 523), 0, .5, .2); tone(note(i + 4, 523) * 2.76, 0, .15, .06); blub(.3, .25); buzz(18) }
export const win = (x: number, combo: number) => {
  const n = x < 3 ? 3 : x < 15 ? 5 : x < 80 ? 8 : 12, b = 392 * 2 ** (Math.min(6, combo - 1) / 12); blub(.9, .4); tone(1800, 0, .03, .12, 5200, 'square')
  for (let i = 0; i < n; i++) { tone(note(i + 2, b), .05 + i * .062, .5, .17); tone(note(i + 2, b) * 2, .05 + i * .062, .2, .05, undefined, 'triangle') }
  if (x >= 15) for (const k of [0, 2, 4]) tone(note(k + 5, b), .1 + n * .062, 1.4, .1)
  buzz(x < 15 ? [20, 30, 30] : [30, 40, 30, 40, 80])
}
export const cash = () => { [3, 5, 7].forEach((k, i) => tone(note(k, 523), i * .05, .3, .16)); buzz(20) }
export const miss = () => { tone(240, 0, .22, .1, 130) }
export const nope = () => { tone(180, 0, .1, .16, 140, 'triangle') }
export const click = () => tone(1100, 0, .035, .05, 1500, 'triangle')
export const unlock = () => { [0, 4, 7, 9].forEach((k, i) => tone(note(k, 659), i * .09, .7, .13, undefined, 'triangle')) }
