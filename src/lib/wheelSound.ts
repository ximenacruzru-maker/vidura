// The bonus wheel's (and the bonus slot machine's) sound, drawn with Web Audio (no sound files), loud enough for the office TV: a whoosh as it
// launches, a hard click each time a slice passes the pin, a drumroll as it slows, then an air horn, a fanfare and a
// cheering crowd when it lands. Called from the Spin button's click, so the browser allows it.

let ctx: AudioContext | null = null
let out: AudioNode | null = null
let noiseBuf: AudioBuffer | null = null
function audio() {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    if (!ctx) {
      ctx = new AC()
      // everything goes through a compressor and a boost, so it's loud without crackling
      const comp = ctx.createDynamicsCompressor(), boost = ctx.createGain(), limit = ctx.createDynamicsCompressor()
      comp.threshold.value = -18; comp.ratio.value = 6; boost.gain.value = 1.3
      limit.threshold.value = -3; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1
      comp.connect(boost).connect(limit).connect(ctx.destination)
      out = comp
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

/** two seconds of white noise, for the whoosh, the drum and the crowd */
function noise(a: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

/** a burst of filtered noise: `shape` is the gain over time as [seconds from `at`, level] points */
function hiss(a: AudioContext, at: number, shape: [number, number][], filter: BiquadFilterType, freq: number, q = 1, sweepTo?: number) {
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain()
  src.buffer = noise(a); src.loop = true
  f.type = filter; f.frequency.setValueAtTime(freq, at); f.Q.value = q
  if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, at + shape[shape.length - 1][0])
  g.gain.setValueAtTime(0.0001, at)
  for (const [t, v] of shape) g.gain.linearRampToValueAtTime(v, at + t)
  src.connect(f).connect(g).connect(out!)
  const len = shape[shape.length - 1][0]
  src.start(at, Math.random()); src.stop(at + len + 0.05)
}

/** the wheel's easing, cubic-bezier(.12,.75,.12,1): how far round it is (0–1) a share of the way through the spin */
function eased(t: number) {
  const x1 = 0.12, y1 = 0.75, x2 = 0.12, y2 = 1
  const bx = (s: number) => 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3
  const by = (s: number) => 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3
  let lo = 0, hi = 1
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bx(m) < t) lo = m; else hi = m }
  return by((lo + hi) / 2)
}

function blip(a: AudioContext, at: number, freq: number, len: number, gain: number, type: OscillatorType = 'square') {
  const o = a.createOscillator(), g = a.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(out!)
  o.start(at); o.stop(at + len + 0.02)
}

/** a slide from one pitch to another (the air horn) */
function horn(a: AudioContext, at: number, len: number, gain: number) {
  ;[233, 235.5, 466].forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter()
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.92, at); o.frequency.linearRampToValueAtTime(f, at + 0.08)
    lp.type = 'lowpass'; lp.frequency.value = 2400
    g.gain.setValueAtTime(0.0001, at)
    g.gain.linearRampToValueAtTime(gain * (i === 2 ? 0.4 : 1), at + 0.04)
    g.gain.setValueAtTime(gain * (i === 2 ? 0.4 : 1), at + len - 0.08)
    g.gain.linearRampToValueAtTime(0.0001, at + len)
    o.connect(lp).connect(g).connect(out!)
    o.start(at); o.stop(at + len + 0.02)
  })
}

/** the whole spin of `degrees` over `seconds` with `slices` on the wheel, then the win as it lands */
export function spinSound(degrees: number, seconds: number, slices: number) {
  const a = audio()
  if (!a) return
  const t0 = a.currentTime + 0.05, seg = 360 / slices
  // the launch: a big rising whoosh
  hiss(a, t0, [[0.05, 0.9], [0.5, 0.5], [1.2, 0]], 'bandpass', 400, 0.8, 3200)
  // a hard click (a tick and a knock) each time a slice passes the pin
  let last = 0
  for (let ms = 0; ms <= seconds * 1000; ms += 8) {
    const passed = Math.floor((eased(ms / (seconds * 1000)) * degrees) / seg)
    if (passed > last) {
      last = passed
      const at = t0 + ms / 1000
      blip(a, at, 1500, 0.035, 0.5)
      blip(a, at, 180, 0.05, 0.45, 'triangle')
    }
  }
  // a drumroll that builds over the last stretch, as it slows down
  const rollFrom = seconds * 0.45
  for (let t = rollFrom; t < seconds; t += 0.045) {
    const k = (t - rollFrom) / (seconds - rollFrom)
    hiss(a, t0 + t, [[0.004, 0.15 + 0.55 * k], [0.04, 0]], 'bandpass', 1800, 0.7)
  }
  winSound(a, t0 + seconds + 0.05)
}

/** the win: an air horn, the fanfare and a cheering crowd, starting at `end` */
function winSound(a: AudioContext, end: number) {
  horn(a, end, 0.35, 0.35)
  horn(a, end + 0.45, 0.7, 0.35)
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(a, end + 0.15 + i * 0.11, f, 0.3, 0.5, 'triangle'))
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f) => blip(a, end + 0.65, f, 1.4, 0.3, 'triangle'))
  hiss(a, end + 0.1, [[0.3, 0.7], [1.6, 0.6], [3.2, 0]], 'bandpass', 1100, 0.5)
  hiss(a, end + 0.1, [[0.4, 0.4], [1.8, 0.35], [3.2, 0]], 'highpass', 3000, 0.7)
  // claps on top of the crowd
  for (let i = 0; i < 26; i++) hiss(a, end + 0.2 + Math.random() * 2.6, [[0.003, 0.5 + Math.random() * 0.3], [0.06, 0]], 'bandpass', 1400 + Math.random() * 900, 1.2)
}


/** the bonus slot machine: a lever clunk, the reels whirring, a thunk as each reel stops at `stops` seconds (a drumroll
 *  before the last one), then the win with a shower of coins */
export function slotSound(stops: number[]) {
  const a = audio()
  if (!a) return
  const t0 = a.currentTime + 0.05, last = stops[stops.length - 1]
  // the lever: a ratchet and a heavy clunk
  for (let i = 0; i < 6; i++) blip(a, t0 + i * 0.035, 900 - i * 80, 0.02, 0.35)
  blip(a, t0 + 0.24, 90, 0.18, 0.7, 'triangle'); hiss(a, t0 + 0.24, [[0.01, 0.6], [0.12, 0]], 'lowpass', 600)
  // the reels whirring: a fast clatter that thins out as reels stop
  for (let t = 0.3; t < last; t += 0.055) {
    const running = stops.filter((s) => s > t).length
    if (!running) break
    blip(a, t0 + t, 1300 + Math.random() * 300, 0.025, 0.12 + 0.1 * running)
    blip(a, t0 + t, 220, 0.03, 0.08 * running, 'triangle')
  }
  // each reel slams to a stop with a thunk and a bell
  stops.forEach((s, i) => { blip(a, t0 + s, 110, 0.16, 0.8, 'triangle'); blip(a, t0 + s + 0.01, 1568 + i * 262, 0.35, 0.45, 'sine') })
  // a drumroll before the last reel
  const rollFrom = stops[stops.length - 2] ?? last - 1
  for (let t = rollFrom + 0.1; t < last; t += 0.04) {
    const k = (t - rollFrom) / (last - rollFrom)
    hiss(a, t0 + t, [[0.004, 0.2 + 0.6 * k], [0.035, 0]], 'bandpass', 1800, 0.7)
  }
  const end = t0 + last + 0.1
  winSound(a, end)
  // coins pouring out of the tray
  for (let i = 0; i < 34; i++) { const at = end + 0.3 + i * 0.075 + Math.random() * 0.04; blip(a, at, 2600 + Math.random() * 1600, 0.12, 0.28, 'sine'); blip(a, at + 0.02, 4200 + Math.random() * 900, 0.08, 0.16, 'sine') }
}

/** wake the sound up inside the Spin click itself (the prize comes back from the server a moment later) */
export function primeWheelSound() { audio() }
