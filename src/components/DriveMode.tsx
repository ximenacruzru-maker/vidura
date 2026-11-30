// Agency Tycoon's drive mode: a top-down open-world city (the classic open-world crime game view) where you drive your
// ride — real car handling: throttle and braking, steering that depends on speed, grip and a handbrake drift, bumping off
// buildings — around palm-lined streets to your agency. Park at the front door and press E to walk inside: your crew is at
// their desks; walk up to someone and press E to send them on a mission or collect what they earned. Delivery jobs pay
// Agency Bucks: pick up a policy at the agency's green marker and drive it to the client's marker. Keyboard (arrows or
// WASD, Space for the handbrake, E to get out or go in, Esc to leave) and on-screen buttons on a phone.
import { useEffect, useRef, useState } from 'react'
import { MISSIONS, TECH_X, type Mission, type Running } from './TycoonMissions'

const BLOCK = 520, ROAD = 120, COLS = 5, ROWS = 4, WW = BLOCK * COLS + ROAD, WH = BLOCK * ROWS + ROAD
const AGENCY = { c: 2, r: 1 } // the agency's block
const CAR: Record<string, { color: string; dark: string; max: number; accel: number; len: number; wid: number }> = {
  sedan: { color: '#c9b48a', dark: '#8a7a58', max: 300, accel: 260, len: 46, wid: 22 },
  gwagon: { color: '#d11f26', dark: '#7a0f14', max: 360, accel: 330, len: 50, wid: 26 },
  porsche: { color: '#e01e5a', dark: '#8a0f36', max: 470, accel: 470, len: 46, wid: 22 },
  lambo: { color: '#ffcf1a', dark: '#b8920a', max: 540, accel: 560, len: 48, wid: 24 },
  jet: { color: '#f4f6fb', dark: '#9aa3b5', max: 320, accel: 240, len: 64, wid: 20 },
}
type Rect = { x: number; y: number; w: number; h: number; roof: string; kind: 'bldg' | 'park' | 'agency' | 'house' }
interface Crew { id: string; icon: string; name: string }

/** the city: a grid of blocks between the roads, each a building, a park, a client's house or your agency */
function city(): Rect[] {
  const out: Rect[] = [], roofs = ['#5a3a6e', '#3d4f8a', '#6e3a4a', '#3a6e5e', '#7a5a2e', '#4a4a5e', '#2e5a7a']
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = ROAD + c * BLOCK + 22, y = ROAD + r * BLOCK + 22, w = BLOCK - ROAD - 44, h = BLOCK - ROAD - 44
    if (c === AGENCY.c && r === AGENCY.r) { out.push({ x, y, w, h: h * 0.55, roof: '#1a1a24', kind: 'agency' }); continue }
    const n = (r * 7 + c * 3) % 9
    if (n === 4) { out.push({ x, y, w, h, roof: '#1f5a34', kind: 'park' }); continue }
    if (n === 1 || n === 6) { // two client houses
      out.push({ x: x + 10, y: y + 10, w: w / 2 - 30, h: h / 2 - 20, roof: '#a0522d', kind: 'house' }, { x: x + w / 2 + 20, y: y + h / 2 + 10, w: w / 2 - 30, h: h / 2 - 20, roof: '#8b3a3a', kind: 'house' }); continue
    }
    out.push({ x, y, w: w * 0.48, h: h * 0.48, roof: roofs[(n + c) % roofs.length], kind: 'bldg' }, { x: x + w * 0.52, y, w: w * 0.48, h: h * 0.48, roof: roofs[(n + r + 2) % roofs.length], kind: 'bldg' },
      { x, y: y + h * 0.52, w: w, h: h * 0.48, roof: roofs[(n + 4) % roofs.length], kind: 'bldg' })
  }
  return out
}
const BLOCKS = city()
const agencyB = BLOCKS.find((b) => b.kind === 'agency')!
const DOOR = { x: agencyB.x + agencyB.w / 2, y: agencyB.y + agencyB.h + 26 } // the front door, on the parking lot
const PICKUP = { x: agencyB.x + agencyB.w - 40, y: agencyB.y + agencyB.h + 90 }
const HOUSES = BLOCKS.filter((b) => b.kind === 'house')
const PALMS: { x: number; y: number }[] = []
for (let i = 0; i < 60; i++) { const r = i % ROWS, c = (i * 7) % COLS; PALMS.push({ x: ROAD + c * BLOCK + 12 + ((i * 53) % (BLOCK - ROAD - 24)), y: ROAD + r * BLOCK + (i % 2 ? 10 : BLOCK - ROAD - 10) }) }
const solid = BLOCKS.filter((b) => b.kind !== 'park')

/** the office inside: the room, the desks (one per person) and the door back out */
const ROOM = { w: 900, h: 560 }
const deskAt = (i: number) => ({ x: 150 + (i % 4) * 190, y: 150 + Math.floor(i / 4) * 170 })

export default function DriveMode({ ride, rideName, sign, name, crew, tech, decor, running, manager, dog, onStart, onCollect, onEarn, onClose }: {
  ride: string; rideName: string; sign: string; name: string; crew: Crew[]; tech: string; decor: { id: string; icon: string }[]; running: Record<string, Running>
  manager: boolean; dog: boolean; onStart: (who: string, m: Mission, pay: number, mins: number) => void; onCollect: (who: string) => void; onEarn: (n: number, why: string) => void; onClose: () => void
}) {
  const cv = useRef<HTMLCanvasElement>(null), mini = useRef<HTMLCanvasElement>(null)
  const keys = useRef<Record<string, boolean>>({})
  const st = useRef({ mode: 'drive' as 'drive' | 'inside', x: DOOR.x, y: DOOR.y + 150, a: -Math.PI / 2, vx: 0, vy: 0, px: ROOM.w / 2, py: ROOM.h - 70, job: null as null | { stage: 'pickup' | 'drop'; to: { x: number; y: number } }, skid: [] as { x: number; y: number; t: number }[] })
  const [hud, setHud] = useState({ mph: 0, prompt: '', mode: 'drive' as 'drive' | 'inside', job: '' })
  const [talk, setTalk] = useState<Crew | null>(null)
  const runRef = useRef(running); runRef.current = running
  const crewRef = useRef(crew); crewRef.current = crew
  const talkRef = useRef(talk); talkRef.current = talk
  const spec = CAR[ride] || CAR.sedan

  // E: get out and go in, talk to someone, or walk back out to the car
  const act = () => {
    const s = st.current
    if (talkRef.current) { setTalk(null); return }
    if (s.mode === 'drive') {
      if (Math.hypot(s.x - DOOR.x, s.y - DOOR.y) < 115 && Math.hypot(s.vx, s.vy) < 70) { s.mode = 'inside'; s.px = ROOM.w / 2; s.py = ROOM.h - 70; s.vx = s.vy = 0 }
    } else {
      if (s.py > ROOM.h - 70 && Math.abs(s.px - ROOM.w / 2) < 70) { s.mode = 'drive'; s.x = DOOR.x; s.y = DOOR.y + 60; s.a = Math.PI / 2; return }
      const i = crewRef.current.findIndex((_, k) => { const d = deskAt(k); return Math.hypot(s.px - (d.x + 50), s.py - (d.y + 60)) < 80 })
      if (i >= 0) setTalk(crewRef.current[i])
    }
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
      if (k === 'escape') { if (talkRef.current) setTalk(null); else onClose(); return }
      if (k === 'e' && !e.repeat) act()
      keys.current[k] = true
    }
    const up = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = false }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let raf = 0, last = performance.now(), hudT = 0
    const ctx = cv.current!.getContext('2d')!, mctx = mini.current!.getContext('2d')!
    const K = (...ks: string[]) => ks.some((k) => keys.current[k])
    const hit = (x: number, y: number, r: number) => x < r || y < r || x > WW - r || y > WH - r || solid.some((b) => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r)
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t
      const s = st.current, W = cv.current!.width, H = cv.current!.height
      let prompt = ''
      if (s.mode === 'drive') {
        // the car: throttle, brake and reverse, steering that grows with speed, grip (less with the handbrake), friction
        const fwdX = Math.cos(s.a), fwdY = Math.sin(s.a)
        let fwd = s.vx * fwdX + s.vy * fwdY
        const gas = K('arrowup', 'w'), brake = K('arrowdown', 's'), hb = K(' ')
        if (gas) fwd += spec.accel * dt
        if (brake) fwd -= (fwd > 0 ? spec.accel * 1.6 : spec.accel * 0.6) * dt
        if (!gas && !brake) fwd *= 1 - 1.2 * dt
        fwd = Math.max(-spec.max * 0.35, Math.min(spec.max, fwd))
        const steer = (K('arrowright', 'd') ? 1 : 0) - (K('arrowleft', 'a') ? 1 : 0)
        s.a += steer * 2.6 * dt * Math.max(-1, Math.min(1, fwd / 140))
        const grip = hb ? 1.4 : 7, side = { x: s.vx - fwd * fwdX, y: s.vy - fwd * fwdY }
        s.vx = Math.cos(s.a) * fwd + side.x * Math.max(0, 1 - grip * dt)
        s.vy = Math.sin(s.a) * fwd + side.y * Math.max(0, 1 - grip * dt)
        if (hb && Math.abs(fwd) > 120) s.skid.push({ x: s.x, y: s.y, t })
        const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt
        if (hit(nx, ny, spec.wid * 0.6)) { s.vx *= -0.35; s.vy *= -0.35 } else { s.x = nx; s.y = ny }
        s.skid = s.skid.filter((m) => t - m.t < 2500).slice(-200)
        // the door and the delivery job
        if (Math.hypot(s.x - DOOR.x, s.y - DOOR.y) < 115) prompt = Math.hypot(s.vx, s.vy) < 70 ? 'Press E to go inside your agency' : 'Slow down to park at the door'
        if (!s.job && Math.hypot(s.x - PICKUP.x, s.y - PICKUP.y) < 55) { const h = HOUSES[Math.floor(Math.random() * HOUSES.length)]; s.job = { stage: 'drop', to: { x: h.x + h.w / 2, y: h.y + h.h + 30 } } }
        if (s.job && Math.hypot(s.x - s.job.to.x, s.y - s.job.to.y) < 60) { s.job = null; onEarn(750, 'Delivered the policy. The client signs on the hood.') }
        drawCity(ctx, W, H, s, t)
      } else {
        // walking inside the agency
        const sp = 260 * dt
        const nx = s.px + ((K('arrowright', 'd') ? 1 : 0) - (K('arrowleft', 'a') ? 1 : 0)) * sp, ny = s.py + ((K('arrowdown', 's') ? 1 : 0) - (K('arrowup', 'w') ? 1 : 0)) * sp
        s.px = Math.max(40, Math.min(ROOM.w - 40, nx)); s.py = Math.max(60, Math.min(ROOM.h - 40, ny))
        if (s.py > ROOM.h - 70 && Math.abs(s.px - ROOM.w / 2) < 70) prompt = 'Press E to head back out to the car'
        const i = crewRef.current.findIndex((_, k) => { const d = deskAt(k); return Math.hypot(s.px - (d.x + 50), s.py - (d.y + 60)) < 80 })
        if (i >= 0) prompt = `Press E to talk to your ${crewRef.current[i].name}`
        drawInside(ctx, W, H, s, t)
      }
      drawMini(mctx, s)
      if (t - hudT > 120) { hudT = t; setHud({ mph: Math.round(Math.hypot(s.vx, s.vy) / 4.4), prompt, mode: s.mode, job: s.job ? 'Deliver the policy to the client (green marker)' : 'Delivery job: drive into the green marker at your agency' }) }
      raf = requestAnimationFrame(loop)
    }

    function drawCity(c: CanvasRenderingContext2D, W: number, H: number, s: typeof st.current, t: number) {
      const camX = Math.max(0, Math.min(WW - W, s.x - W / 2)), camY = Math.max(0, Math.min(WH - H, s.y - H / 2))
      c.save(); c.translate(-camX, -camY)
      c.fillStyle = '#2a2632'; c.fillRect(0, 0, WW, WH) // asphalt
      // lane markings
      c.fillStyle = '#ffd23f'
      for (let r = 0; r <= ROWS; r++) for (let x = 0; x < WW; x += 60) c.fillRect(x, r * BLOCK + ROAD / 2 - 2, 30, 4)
      for (let cc = 0; cc <= COLS; cc++) for (let y = 0; y < WH; y += 60) c.fillRect(cc * BLOCK + ROAD / 2 - 2, y, 4, 30)
      // sidewalks around each block
      for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) { c.fillStyle = '#9a96ad'; c.fillRect(ROAD + cc * BLOCK, ROAD + r * BLOCK, BLOCK - ROAD, BLOCK - ROAD); c.fillStyle = '#7d7a90'; c.fillRect(ROAD + cc * BLOCK + 14, ROAD + r * BLOCK + 14, BLOCK - ROAD - 28, BLOCK - ROAD - 28) }
      // skid marks
      c.fillStyle = 'rgba(10,10,10,.35)'; s.skid.forEach((m) => c.fillRect(m.x - 3, m.y - 3, 6, 6))
      // the parking lot at the agency
      const lot = { x: agencyB.x, y: agencyB.y + agencyB.h + 10, w: agencyB.w, h: BLOCK - ROAD - 44 - agencyB.h - 10 }
      c.fillStyle = '#34303e'; c.fillRect(lot.x, lot.y, lot.w, lot.h)
      c.strokeStyle = '#eee'; c.lineWidth = 2; for (let i = 1; i < 7; i++) { c.beginPath(); c.moveTo(lot.x + i * lot.w / 7, lot.y + lot.h - 70); c.lineTo(lot.x + i * lot.w / 7, lot.y + lot.h); c.stroke() }
      // buildings: shadow, roof, edge
      for (const b of BLOCKS) {
        if (b.kind === 'park') { c.fillStyle = b.roof; c.fillRect(b.x, b.y, b.w, b.h); c.fillStyle = '#2a7a46'; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(b.x + 30 + (i * 67) % (b.w - 40), b.y + 30 + (i * 41) % (b.h - 40), 18, 0, 6.3); c.fill() } continue }
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(b.x + 10, b.y + 12, b.w, b.h)
        c.fillStyle = b.roof; c.fillRect(b.x, b.y, b.w, b.h)
        c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 3; c.strokeRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4)
        if (b.kind === 'bldg') { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(b.x + b.w * 0.2, b.y + b.h * 0.2, b.w * 0.25, b.h * 0.2) }
        if (b.kind === 'agency') {
          c.save(); c.shadowColor = sign; c.shadowBlur = 18; c.fillStyle = sign; c.font = '900 26px Shrikhand, Georgia, serif'; c.textAlign = 'center'
          c.fillText((name || 'MY AGENCY').slice(0, 26), b.x + b.w / 2, b.y + b.h / 2 + 8); c.restore()
          c.fillStyle = '#ff3ea5'; c.fillRect(b.x, b.y + b.h - 6, b.w, 6) // the neon strip over the windows
        }
      }
      // palm trees
      for (const p of PALMS) { c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(p.x + 6, p.y + 8, 16, 0, 6.3); c.fill(); c.fillStyle = '#1e7a46'; for (let k = 0; k < 6; k++) { c.beginPath(); c.ellipse(p.x + Math.cos(k) * 9, p.y + Math.sin(k) * 9, 13, 5, k, 0, 6.3); c.fill() } c.fillStyle = '#5a3a1a'; c.beginPath(); c.arc(p.x, p.y, 4, 0, 6.3); c.fill() }
      // markers: the door (gold), the delivery pickup and drop (green)
      const pulse = 0.6 + 0.4 * Math.sin(t / 200)
      const ring = (x: number, y: number, col: string, label: string) => { c.save(); c.globalAlpha = pulse; c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 34, 0, 6.3); c.stroke(); c.globalAlpha = 0.25; c.fillStyle = col; c.fill(); c.restore(); c.fillStyle = '#fff'; c.font = '800 13px Inter, system-ui'; c.textAlign = 'center'; c.fillText(label, x, y - 44) }
      ring(DOOR.x, DOOR.y, '#ffd23f', 'ENTER')
      if (!s.job) ring(PICKUP.x, PICKUP.y, '#39ff88', 'DELIVERY JOB')
      else ring(s.job.to.x, s.job.to.y, '#39ff88', 'CLIENT')
      // the car
      drawCar(c, s.x, s.y, s.a, Math.hypot(s.vx, s.vy))
      c.restore()
      // sunset light over everything
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,80,140,.10)'); g.addColorStop(1, 'rgba(255,170,70,.08)'); c.fillStyle = g; c.fillRect(0, 0, W, H)
    }

    function drawCar(c: CanvasRenderingContext2D, x: number, y: number, a: number, v: number) {
      const L = spec.len, Wd = spec.wid
      c.save(); c.translate(x, y); c.rotate(a)
      c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(-L / 2 + 4, -Wd / 2 + 5, L, Wd)
      if (ride === 'jet') {
        c.fillStyle = spec.color; c.beginPath(); c.ellipse(0, 0, L / 2, Wd / 3, 0, 0, 6.3); c.fill()
        c.fillStyle = spec.dark; c.beginPath(); c.moveTo(-4, 0); c.lineTo(-12, -L * 0.55); c.lineTo(4, -L * 0.55); c.lineTo(10, 0); c.lineTo(4, L * 0.55); c.lineTo(-12, L * 0.55); c.closePath(); c.fill()
        c.fillStyle = '#5aa0ff'; c.fillRect(L / 2 - 14, -3, 8, 6)
      } else {
        const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2); g.addColorStop(0, spec.color); g.addColorStop(0.5, '#fff'); g.addColorStop(0.55, spec.color); g.addColorStop(1, spec.dark)
        c.fillStyle = g; c.beginPath(); c.roundRect(-L / 2, -Wd / 2, L, Wd, 7); c.fill()
        c.fillStyle = '#1a2440'; c.beginPath(); c.roundRect(L * 0.05, -Wd / 2 + 3, L * 0.22, Wd - 6, 3); c.fill() // windshield
        c.beginPath(); c.roundRect(-L * 0.38, -Wd / 2 + 4, L * 0.16, Wd - 8, 3); c.fill() // rear window
        c.fillStyle = '#fff6c8'; c.fillRect(L / 2 - 3, -Wd / 2 + 2, 3, 5); c.fillRect(L / 2 - 3, Wd / 2 - 7, 3, 5) // headlights
        c.fillStyle = '#ff2a2a'; c.fillRect(-L / 2, -Wd / 2 + 2, 3, 5); c.fillRect(-L / 2, Wd / 2 - 7, 3, 5) // tail lights
        if (v > 30) { c.save(); c.globalAlpha = 0.25; c.fillStyle = '#fff6c8'; c.beginPath(); c.moveTo(L / 2, -Wd / 2); c.lineTo(L / 2 + 90, -Wd); c.lineTo(L / 2 + 90, Wd); c.lineTo(L / 2, Wd / 2); c.fill(); c.restore() }
      }
      c.restore()
    }

    function drawInside(c: CanvasRenderingContext2D, W: number, H: number, s: typeof st.current, t: number) {
      const sc = Math.min(W / ROOM.w, H / ROOM.h), ox = (W - ROOM.w * sc) / 2, oy = (H - ROOM.h * sc) / 2
      c.fillStyle = '#120a1e'; c.fillRect(0, 0, W, H)
      c.save(); c.translate(ox, oy); c.scale(sc, sc)
      // floor, walls, windows, the door
      for (let x = 0; x < ROOM.w; x += 60) for (let y = 0; y < ROOM.h; y += 60) { c.fillStyle = (x + y) % 120 ? '#d9c9a8' : '#cdbb98'; c.fillRect(x, y, 60, 60) }
      c.fillStyle = '#2a1f3a'; c.fillRect(0, 0, ROOM.w, 40); c.fillRect(0, 0, 20, ROOM.h); c.fillRect(ROOM.w - 20, 0, 20, ROOM.h); c.fillRect(0, ROOM.h - 14, ROOM.w / 2 - 60, 14); c.fillRect(ROOM.w / 2 + 60, ROOM.h - 14, ROOM.w / 2 - 60, 14)
      for (let i = 0; i < 6; i++) { c.fillStyle = '#7ab8ff'; c.fillRect(70 + i * 140, 10, 90, 20) }
      c.save(); c.shadowColor = sign; c.shadowBlur = 14; c.fillStyle = sign; c.font = '900 22px Shrikhand, Georgia, serif'; c.textAlign = 'center'; c.fillText((name || 'My Agency').slice(0, 34), ROOM.w / 2, 80); c.restore()
      c.fillStyle = '#ffd23f'; c.globalAlpha = 0.5 + 0.3 * Math.sin(t / 250); c.fillRect(ROOM.w / 2 - 55, ROOM.h - 16, 110, 10); c.globalAlpha = 1
      // the desks, one per person, with the computer you bought
      const techIcon = { laptop: '💻', dual: '🖥️', battle: '🎛️', ai: '🤖' }[tech] || '💻'
      crewRef.current.forEach((p, i) => {
        const d = deskAt(i), r = runRef.current[p.id], done = r && Date.now() >= r.end
        c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(d.x + 6, d.y + 8, 110, 50)
        c.fillStyle = '#7a5230'; c.fillRect(d.x, d.y, 110, 50)
        c.font = '28px serif'; c.textAlign = 'center'
        if (p.id !== 'dog') c.fillText(techIcon, d.x + 55, d.y + 36)
        c.font = '38px serif'; c.fillText(p.icon, d.x + 55, d.y + 98)
        c.font = '800 13px Inter, system-ui'; c.fillStyle = done ? '#1f9e4f' : r ? '#2f5bff' : '#3a2a1a'
        c.fillText(done ? '💰 MISSION PASSED' : r ? '⏱ on a mission' : p.name, d.x + 55, d.y + 124)
      })
      if (!crewRef.current.length) { c.fillStyle = '#3a2a1a'; c.font = '800 18px Inter, system-ui'; c.textAlign = 'center'; c.fillText('It’s quiet in here. Hire your crew in the Staff tab.', ROOM.w / 2, ROOM.h / 2) }
      decor.forEach((x, i) => { c.font = '36px serif'; c.textAlign = 'center'; c.fillText(x.icon, 60 + i * 70 + (i > 2 ? ROOM.w - 400 : 0), ROOM.h - 40) })
      // you
      c.font = '40px serif'; c.textAlign = 'center'; c.fillText('😎', s.px, s.py + 14)
      c.restore()
    }

    function drawMini(c: CanvasRenderingContext2D, s: typeof st.current) {
      const S = 150 / WW; c.clearRect(0, 0, 150, 150 * WH / WW + 1)
      c.fillStyle = '#2a2632'; c.fillRect(0, 0, 150, WH * S)
      BLOCKS.forEach((b) => { c.fillStyle = b.kind === 'agency' ? '#ffd23f' : b.kind === 'park' ? '#1f5a34' : '#55506a'; c.fillRect(b.x * S, b.y * S, b.w * S, b.h * S) })
      if (s.job) { c.fillStyle = '#39ff88'; c.beginPath(); c.arc(s.job.to.x * S, s.job.to.y * S, 4, 0, 6.3); c.fill() }
      else { c.fillStyle = '#39ff88'; c.beginPath(); c.arc(PICKUP.x * S, PICKUP.y * S, 3, 0, 6.3); c.fill() }
      c.save(); c.translate(s.x * S, s.y * S); c.rotate(s.a); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(6, 0); c.lineTo(-4, -4); c.lineTo(-4, 4); c.fill(); c.restore()
    }

    const fit = () => { const el = cv.current!; el.width = el.clientWidth; el.height = el.clientHeight }
    fit(); window.addEventListener('resize', fit)
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // on-screen buttons hold a key down while pressed
  const hold = (k: string) => ({
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); keys.current[k] = true }, onPointerUp: () => { keys.current[k] = false },
    onPointerLeave: () => { keys.current[k] = false }, onPointerCancel: () => { keys.current[k] = false },
  })
  const mult = (TECH_X[tech] || 1) * (manager ? 1.2 : 1), speed = dog ? 0.75 : 1
  const r = talk ? running[talk.id] : undefined, done = !!r && Date.now() >= r.end
  return (
    <div className="dm" role="dialog" aria-label="Drive mode">
      <canvas ref={cv} className="dm-cv" />
      <div className="dm-top">
        <span className="dm-title">{hud.mode === 'drive' ? `🏎️ ${rideName}` : `🏢 Inside ${name || 'your agency'}`}</span>
        {hud.mode === 'drive' && <span className="dm-job">{hud.job}</span>}
        <button type="button" className="hgx-btn" onClick={onClose}>✕ Leave (Esc)</button>
      </div>
      <canvas ref={mini} className="dm-mini" width={150} height={Math.round(150 * WH / WW)} aria-hidden="true" />
      {hud.mode === 'drive' && <div className="dm-speed"><b>{hud.mph}</b><span>MPH</span></div>}
      {hud.prompt && <div className="dm-prompt">{hud.prompt}</div>}
      <p className="dm-help">{hud.mode === 'drive' ? 'Arrows / WASD to drive · Space handbrake · E to go inside at the gold marker' : 'Arrows / WASD to walk · E to talk to your crew · E at the door to go back out'}</p>
      <div className="dm-pad" aria-hidden="true">
        <div className="dm-arrows"><button type="button" {...hold('arrowup')}>▲</button><div><button type="button" {...hold('arrowleft')}>◀</button><button type="button" {...hold('arrowdown')}>▼</button><button type="button" {...hold('arrowright')}>▶</button></div></div>
        <div className="dm-acts"><button type="button" onClick={act}>E</button>{hud.mode === 'drive' && <button type="button" {...hold(' ')}>⤵</button>}</div>
      </div>
      {talk && (
        <div className="dm-talk" role="dialog" aria-label={`Talking to your ${talk.name}`}>
          <p className="dm-talk-h"><i>{talk.icon}</i><b>{talk.name}</b></p>
          {r ? (done
            ? <><p>“Boss, it’s done. Here’s the money.”</p><button type="button" className="hgx-btn go" onClick={() => { onCollect(talk.id); setTalk(null) }}>💰 Collect ${r.pay.toLocaleString('en-US')}</button></>
            : <p>“On it, boss. {Math.max(1, Math.ceil((r.end - Date.now()) / 60000))} min to go.”</p>)
            : <><p>“What do you need, boss?”</p>{MISSIONS.filter((m) => m.who.includes(talk.id)).map((m) => {
              const pay = Math.round(m.pay * mult), mins = Math.max(1, Math.round(m.mins * speed))
              return <button key={m.id} type="button" className="tym-opt" onClick={() => { onStart(talk.id, m, pay, mins); setTalk(null) }}><b>{m.name}</b><small>{mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins} min`} · ${pay.toLocaleString('en-US')}</small></button>
            })}</>}
          <button type="button" className="hgx-btn" onClick={() => setTalk(null)}>Done</button>
        </div>
      )}
    </div>
  )
}
