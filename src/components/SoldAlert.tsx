// A sale just landed: during business hours (Mon–Fri, 8am–6pm Pacific) every signed-in screen pops up the agency's
// "IRONWOOD SALES JACKPOT · NEW SALE!" marquee full screen (its bulbs chasing, a shine running over the sign), with who
// sold, the premium and what they wrote, gold coins and confetti raining, a loud air horn + cash register + fanfare, and a voice calling it out. Screens look for new
// sales every minute; AgencyZoom's new policies are read about every 5 minutes in business hours (sale_wins and the
// agencyzoom-sold-5min schedule, see its migration). Policies written together for one client (auto + home) show as one
// alert. Life sales are left to the life-sale celebration.
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import banner from '../assets/sale/banner.webp'
import geo from '../assets/sale/banner.json'

export interface SaleWin { id: number; producer: string; line: string | null; carrier: string | null; premium: number | null; client: string | null; recorded_at: string }
interface Sold { id: number; key: string; producer: string; lines: string[]; carriers: string[]; premium: number; n: number }

const SEEN = 'declara_sale_wins_seen_v1'
const POLL = 60_000
const SHOW = 15_000
const readSeen = () => { try { return localStorage.getItem(SEEN) } catch { return null } }
const writeSeen = (v: string) => { try { localStorage.setItem(SEEN, v) } catch { /* private window */ } }
const usd = (v: number) => '$' + Math.round(v).toLocaleString('en-US')

/** Mon–Fri, 8:00am–5:59pm in California */
export function businessHours(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(d)
  const wd = p.find((x) => x.type === 'weekday')?.value || '', h = Number(p.find((x) => x.type === 'hour')?.value)
  return !['Sat', 'Sun'].includes(wd) && h >= 8 && h < 18
}

/** one alert per producer + client (policies written together come in together) */
export function groupSales(rows: SaleWin[]): Sold[] {
  const out: Sold[] = []
  for (const r of rows) {
    const k = r.producer.trim().toLowerCase() + '|' + (r.client || '#' + r.id).trim().toLowerCase()
    let s = out.find((x) => x.key === k)
    if (!s) { s = { id: r.id, key: k, producer: r.producer.replace(/\s+/g, ' ').trim(), lines: [], carriers: [], premium: 0, n: 0 }; out.push(s) }
    const line = (r.line || 'Policy').trim()
    if (!s.lines.includes(line)) s.lines.push(line)
    if (r.carrier && !s.carriers.includes(r.carrier)) s.carriers.push(r.carrier)
    s.premium += Number(r.premium || 0); s.n++
  }
  return out
}

// ---------- sound: an air horn, a cash register and a fanfare, made in the browser and pushed through a limiter so
// it plays as loud as the speakers allow; then the voice "New sale! Way to go, <name>!" ----------
let ctx: AudioContext | null = null
function audio() {
  if (!ctx) { const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (A) ctx = new A() }
  return ctx
}
function unlockOnGesture() {
  const go = () => { const c = audio(); if (c && c.state === 'suspended') void c.resume() }
  window.addEventListener('pointerdown', go, { capture: true })
  window.addEventListener('keydown', go, { capture: true })
  return () => { window.removeEventListener('pointerdown', go, { capture: true }); window.removeEventListener('keydown', go, { capture: true }) }
}
function playSold(name: string) {
  const c = audio(); if (!c) return
  if (c.state === 'suspended') void c.resume()
  const t0 = c.currentTime + 0.05
  const lim = c.createDynamicsCompressor()
  lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1
  const out = c.createGain(); out.gain.value = 1.6; out.connect(lim); lim.connect(c.destination)
  const tone = (f: number, at: number, len: number, type: OscillatorType, vol: number) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t0 + at); g.gain.linearRampToValueAtTime(vol, t0 + at + 0.015); g.gain.setValueAtTime(vol, t0 + at + len * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t0 + at + len)
    o.connect(g); g.connect(out); o.start(t0 + at); o.stop(t0 + at + len + 0.05)
  }
  // air horn: three blasts of a thick, detuned sawtooth chord
  for (const [at, len] of [[0, 0.32], [0.42, 0.32], [0.84, 0.9]]) for (const f of [233, 236, 311, 466]) tone(f, at, len, 'sawtooth', 0.22)
  // cash register: ka-CHING
  tone(2093, 1.9, 0.08, 'square', 0.25)
  for (const f of [2637, 3136, 4186]) tone(f, 2.0, 0.9, 'triangle', 0.3)
  // fanfare: da-da-da-DAAA
  ;[[523.25, 2.7], [659.25, 2.84], [783.99, 2.98]].forEach(([f, at]) => tone(f, at, 0.14, 'square', 0.3))
  ;[1046.5, 783.99, 659.25, 523.25].forEach((f) => tone(f, 3.12, 1.4, 'sawtooth', 0.16))
  // then the voice, over the end of the fanfare
  window.setTimeout(() => {
    const s = window.speechSynthesis; if (!s) return
    s.cancel()
    const u = new SpeechSynthesisUtterance(`New sale! Way to go, ${name}!`)
    const v = s.getVoices().find((x) => /^en(-|_)US/i.test(x.lang)) || s.getVoices().find((x) => /^en/i.test(x.lang))
    if (v) u.voice = v
    u.lang = v?.lang || 'en-US'; u.rate = 1.02; u.pitch = 1.15; u.volume = 1
    s.speak(u)
  }, 3600)
}

export default function SoldAlert() {
  const [queue, setQueue] = useState<Sold[]>([])
  const since = useRef<string>(readSeen() || new Date(Date.now() - 2 * 3600_000).toISOString())

  const check = useCallback(async () => {
    if (!businessHours()) return
    const { data, error } = await supabase.rpc('sale_wins', { since: since.current })
    if (error || !Array.isArray(data) || !data.length) return
    const rows = data as SaleWin[]
    since.current = rows[rows.length - 1].recorded_at; writeSeen(since.current)
    setQueue((q) => [...q, ...groupSales(rows)])
  }, [])

  useEffect(() => {
    const off = unlockOnGesture()
    void check()
    const t = window.setInterval(() => void check(), POLL)
    const vis = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', vis)
    // to try it out: window.dispatchEvent(new CustomEvent('declara:sale-win', { detail: [saleWin, ...] }))
    const demo = (e: Event) => { const w = (e as CustomEvent<SaleWin[]>).detail; if (Array.isArray(w) && w.length) setQueue((q) => [...q, ...groupSales(w)]) }
    window.addEventListener('declara:sale-win', demo)
    return () => { off(); window.clearInterval(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('declara:sale-win', demo) }
  }, [check])

  const sale = queue[0]
  const next = useCallback(() => { try { window.speechSynthesis?.cancel() } catch { /* no voice */ } setQueue((q) => q.slice(1)) }, [])
  useEffect(() => {
    if (!sale) return
    playSold(sale.producer.split(' ')[0])
    const t = window.setTimeout(next, SHOW)
    return () => window.clearTimeout(t)
  }, [sale, next])

  return sale ? <SoldScreen key={sale.id + ':' + sale.key} sale={sale} onClose={next} more={queue.length - 1} /> : null
}

const COLORS = ['#ffd23f', '#ffb703', '#ff5fa2', '#ff8fc6', '#fff1b8', '#f7c948', '#ffffff']

function SoldScreen({ sale, onClose, more }: { sale: Sold; onClose: () => void; more: number }) {
  const [confetti] = useState(() => Array.from({ length: 140 }, (_, i) => ({
    left: (i * 37) % 100, delay: (i % 20) * 0.11 + (i > 70 ? 1.6 : 0), dur: 2.4 + ((i * 11) % 9) * 0.25, color: COLORS[(i * 3) % COLORS.length], rot: (i * 47) % 360, w: 7 + (i % 4) * 3, coin: i % 5 === 0,
  })))
  const what = sale.lines.join(' + ') + (sale.carriers.length ? ` · ${sale.carriers.join(', ')}` : '')
  const T = geo.text
  return (
    <div className="sa" role="alertdialog" aria-live="assertive" aria-label={`New sale by ${sale.producer}`} onClick={onClose}>
      <div className="sa-sky" aria-hidden="true">
        {confetti.map((c, i) => c.coin
          ? <i key={i} className="sa-coin" style={{ left: c.left + '%', animationDelay: c.delay + 's', animationDuration: c.dur + 's', fontSize: 18 + c.w * 1.4 }}>🪙</i>
          : <i key={i} className="sa-conf" style={{ left: c.left + '%', animationDelay: c.delay + 's', animationDuration: c.dur + 's', background: c.color, width: c.w, transform: `rotate(${c.rot}deg)` }} />)}
      </div>
      <div className="sa-card" onClick={(e) => e.stopPropagation()}>
        <div className="sa-banner">
          <div className="sa-pic" style={{ aspectRatio: `${geo.w} / ${geo.h}` }}>
            <img src={banner} alt="Ironwood Sales Jackpot: NEW SALE!" draggable={false} />
            <span className="sa-shine" aria-hidden="true" />
            <div className="sa-bulbs" aria-hidden="true">{geo.bulbs.map((b, i) => <i key={i} style={{ left: b.x + '%', top: b.y + '%', ['--i' as string]: i, ['--n' as string]: geo.bulbs.length }} />)}</div>
          </div>
          <div className="sa-text" style={{ left: T.l + '%', width: T.r - T.l + '%', top: T.t + '%', height: T.b - T.t + '%' }}>
            <p className="sa-name">Congratulations, {sale.producer}!</p>
            {sale.premium > 0 && <p className="sa-prem"><b>SALE AMOUNT:</b> {usd(sale.premium)}</p>}
            <p className="sa-what">{what}</p>
            <p className="sa-go">WAY TO GO!</p>
          </div>
        </div>
        <button type="button" className="sa-close" onClick={onClose}>{more > 0 ? `Next sale 🎉 (${more} more)` : 'Let’s go! 🎉'}</button>
      </div>
    </div>
  )
}
