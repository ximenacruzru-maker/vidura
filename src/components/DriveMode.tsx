// Agency Tycoon's drive mode: a top-down open-world city (the painted city map, in the classic open-world crime game
// view) where you drive your ride — real car handling: throttle and braking, steering that depends on speed, grip and a handbrake drift, bumping off
// buildings — around palm-lined streets to your agency. Park at the front door and press E to walk inside: your crew is at
// their desks; walk up to someone and press E to send them on a mission or collect what they earned. Delivery jobs pay
// Agency Bucks: pick up a policy at the agency's green marker and drive it to the client's marker. Keyboard (arrows or
// WASD, Space for the handbrake, E to get out or go in, Esc to leave) and on-screen buttons on a phone.
import { useEffect, useRef, useState } from 'react'
import { MISSIONS, TECH_X, type Mission, type Running } from './TycoonMissions'

import cityMap from '../assets/arcade/city-map.webp'
import lobby from '../assets/arcade/lobby.webp'

// the world: the painted city (city-map.webp, 1629×683), shown 1.6× — its buildings, the agency's lot and the parked cars
// are solid (rectangles in the painting's pixels), the streets and the lot are where you drive
const S = 1.6, MAP_W = 1629, MAP_H = 683, WW = MAP_W * S, WH = MAP_H * S
const CAR: Record<string, { color: string; dark: string; max: number; accel: number; len: number; wid: number }> = {
  sedan: { color: '#c9b48a', dark: '#8a7a58', max: 330, accel: 280, len: 118, wid: 56 },
  gwagon: { color: '#d11f26', dark: '#7a0f14', max: 400, accel: 360, len: 126, wid: 64 },
  porsche: { color: '#e01e5a', dark: '#8a0f36', max: 520, accel: 520, len: 118, wid: 56 },
  lambo: { color: '#ffcf1a', dark: '#b8920a', max: 600, accel: 620, len: 122, wid: 60 },
  jet: { color: '#f4f6fb', dark: '#9aa3b5', max: 360, accel: 260, len: 150, wid: 50 },
}
type Box = { x: number; y: number; w: number; h: number }
interface Crew { id: string; icon: string; name: string }
const box = (x1: number, y1: number, x2: number, y2: number): Box => ({ x: x1 * S, y: y1 * S, w: (x2 - x1) * S, h: (y2 - y1) * S })
const solid: Box[] = [
  box(0, 75, 330, 615), box(1122, 72, 1629, 625), // the blocks either side
  box(470, 72, 1005, 350), box(470, 350, 505, 565), box(960, 350, 1005, 565), // the agency building and the lot's planters
  box(405, 330, 447, 418), box(778, 14, 862, 60), box(1388, 20, 1476, 64), box(196, 654, 286, 683), box(1320, 664, 1407, 683), // parked cars
]
const pt = (x: number, y: number) => ({ x: x * S, y: y * S })
const DOOR = pt(727, 385), PICKUP = pt(900, 470), SPAWN = pt(727, 525)
const CLIENTS = [pt(395, 220), pt(60, 38), pt(1300, 40), pt(1560, 650), pt(140, 650), pt(1065, 500)]

export default function DriveMode({ ride, rideName, sign, name, crew, tech, decor, running, manager, dog, onStart, onCollect, onEarn, onClose }: {
  ride: string; rideName: string; sign: string; name: string; crew: Crew[]; tech: string; decor: { id: string; icon: string }[]; running: Record<string, Running>
  manager: boolean; dog: boolean; onStart: (who: string, m: Mission, pay: number, mins: number) => void; onCollect: (who: string) => void; onEarn: (n: number, why: string) => void; onClose: () => void
}) {
  const cv = useRef<HTMLCanvasElement>(null), mini = useRef<HTMLCanvasElement>(null)
  const keys = useRef<Record<string, boolean>>({})
  const st = useRef({ mode: 'drive' as 'drive' | 'inside', x: SPAWN.x, y: SPAWN.y, a: -Math.PI / 2, vx: 0, vy: 0, job: null as null | { stage: 'pickup' | 'drop'; to: { x: number; y: number } }, skid: [] as { x: number; y: number; t: number }[] })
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
      if (Math.hypot(s.x - DOOR.x, s.y - DOOR.y) < 115 && Math.hypot(s.vx, s.vy) < 70) { s.mode = 'inside'; s.vx = s.vy = 0 }
    } else { s.mode = 'drive'; s.x = SPAWN.x; s.y = SPAWN.y; s.vx = s.vy = 0; s.a = -Math.PI / 2 }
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
    const map = new Image(); map.src = cityMap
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
        if (!s.job && Math.hypot(s.x - PICKUP.x, s.y - PICKUP.y) < 70) s.job = { stage: 'drop', to: CLIENTS[Math.floor(Math.random() * CLIENTS.length)] }
        if (s.job && Math.hypot(s.x - s.job.to.x, s.y - s.job.to.y) < 80) { s.job = null; onEarn(750, 'Delivered the policy. The client signs on the hood.') }
        drawCity(ctx, W, H, s, t)
      } else {
        // inside the agency: the lobby picture and the crew's mission board (DOM), nothing on the canvas
        ctx.fillStyle = '#0a0612'; ctx.fillRect(0, 0, W, H)
        prompt = 'Press E to head back out to the car'
      }
      drawMini(mctx, s)
      if (t - hudT > 120) { hudT = t; setHud({ mph: Math.round(Math.hypot(s.vx, s.vy) / 4.4), prompt, mode: s.mode, job: s.job ? 'Deliver the policy to the client (green marker)' : 'Delivery job: drive into the green marker at your agency' }) }
      raf = requestAnimationFrame(loop)
    }

    function drawCity(c: CanvasRenderingContext2D, W: number, H: number, s: typeof st.current, t: number) {
      const camX = Math.max(0, Math.min(WW - W, s.x - W / 2)), camY = Math.max(0, Math.min(WH - H, s.y - H / 2))
      c.fillStyle = '#1a1420'; c.fillRect(0, 0, W, H)
      c.save(); c.translate(-Math.max(0, camX) + (W > WW ? (W - WW) / 2 : 0), -Math.max(0, camY) + (H > WH ? (H - WH) / 2 : 0))
      if (map.complete) c.drawImage(map, 0, 0, WW, WH)
      // skid marks
      c.fillStyle = 'rgba(10,10,10,.45)'; s.skid.forEach((m) => c.fillRect(m.x - 4, m.y - 4, 8, 8))
      // markers: the door (gold), the delivery pickup and the client (green)
      const pulse = 0.6 + 0.4 * Math.sin(t / 200)
      const ring = (x: number, y: number, col: string, label: string) => { c.save(); c.globalAlpha = pulse; c.strokeStyle = col; c.lineWidth = 6; c.shadowColor = col; c.shadowBlur = 16; c.beginPath(); c.arc(x, y, 50, 0, 6.3); c.stroke(); c.globalAlpha = 0.22; c.fillStyle = col; c.fill(); c.restore(); if (label) { c.fillStyle = '#fff'; c.font = '900 18px Inter, system-ui'; c.textAlign = 'center'; c.shadowColor = '#000'; c.shadowBlur = 6; c.fillText(label, x, y - 62); c.shadowBlur = 0 } }
      ring(DOOR.x, DOOR.y, '#ffd23f', '') // the painting has its own ENTER sign
      if (!s.job) ring(PICKUP.x, PICKUP.y, '#39ff88', 'DELIVERY JOB')
      else ring(s.job.to.x, s.job.to.y, '#39ff88', 'CLIENT')
      drawCar(c, s.x, s.y, s.a, Math.hypot(s.vx, s.vy))
      c.restore()
    }

    function drawCar(c: CanvasRenderingContext2D, x: number, y: number, a: number, v: number) {
      const L = spec.len, Wd = spec.wid
      c.save(); c.translate(x, y); c.rotate(a)
      c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(-L / 2 + 8, -Wd / 2 + 10, L, Wd, 16); c.fill()
      if (ride === 'jet') {
        c.fillStyle = spec.color; c.beginPath(); c.ellipse(0, 0, L / 2, Wd / 3, 0, 0, 6.3); c.fill()
        c.fillStyle = spec.dark; c.beginPath(); c.moveTo(-4, 0); c.lineTo(-12, -L * 0.55); c.lineTo(4, -L * 0.55); c.lineTo(10, 0); c.lineTo(4, L * 0.55); c.lineTo(-12, L * 0.55); c.closePath(); c.fill()
        c.fillStyle = '#5aa0ff'; c.fillRect(L / 2 - 14, -3, 8, 6)
      } else {
        const g = c.createLinearGradient(0, -Wd / 2, 0, Wd / 2); g.addColorStop(0, spec.color); g.addColorStop(0.5, '#fff'); g.addColorStop(0.55, spec.color); g.addColorStop(1, spec.dark)
        c.fillStyle = g; c.beginPath(); c.roundRect(-L / 2, -Wd / 2, L, Wd, 16); c.fill()
        c.fillStyle = '#1a2440'; c.beginPath(); c.roundRect(L * 0.05, -Wd / 2 + 6, L * 0.22, Wd - 12, 6); c.fill() // windshield
        c.beginPath(); c.roundRect(-L * 0.38, -Wd / 2 + 8, L * 0.16, Wd - 16, 6); c.fill() // rear window
        c.fillStyle = '#fff6c8'; c.fillRect(L / 2 - 6, -Wd / 2 + 5, 6, 10); c.fillRect(L / 2 - 6, Wd / 2 - 15, 6, 10) // headlights
        c.fillStyle = '#ff2a2a'; c.fillRect(-L / 2, -Wd / 2 + 5, 6, 10); c.fillRect(-L / 2, Wd / 2 - 15, 6, 10) // tail lights
        if (v > 30) { c.save(); c.globalAlpha = 0.22; c.fillStyle = '#fff6c8'; c.beginPath(); c.moveTo(L / 2, -Wd / 2); c.lineTo(L / 2 + 160, -Wd); c.lineTo(L / 2 + 160, Wd); c.lineTo(L / 2, Wd / 2); c.fill(); c.restore() }
      }
      c.restore()
    }

    function drawMini(c: CanvasRenderingContext2D, s: typeof st.current) {
      const k = 150 / WW, h = WH * k
      c.clearRect(0, 0, 150, h + 1)
      if (map.complete) c.drawImage(map, 0, 0, 150, h)
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 0, 150, h)
      const dot = (x: number, y: number, col: string, r: number) => { c.fillStyle = col; c.beginPath(); c.arc(x * k, y * k, r, 0, 6.3); c.fill() }
      dot(DOOR.x, DOOR.y, '#ffd23f', 4)
      if (s.job) dot(s.job.to.x, s.job.to.y, '#39ff88', 5); else dot(PICKUP.x, PICKUP.y, '#39ff88', 3)
      c.save(); c.translate(s.x * k, s.y * k); c.rotate(s.a); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(7, 0); c.lineTo(-5, -5); c.lineTo(-5, 5); c.fill(); c.restore()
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
      <canvas ref={mini} className={'dm-mini' + (hud.mode === 'inside' ? ' off' : '')} width={150} height={Math.round(150 * WH / WW)} aria-hidden="true" />
      {hud.mode === 'drive' && <div className="dm-speed"><b>{hud.mph}</b><span>MPH</span></div>}
      {hud.prompt && <div className="dm-prompt">{hud.prompt}</div>}
      <p className="dm-help">{hud.mode === 'drive' ? 'Arrows / WASD to drive · Space handbrake · E to go inside at the gold marker' : 'Give your crew missions on the board · E to head back out'}</p>
      <div className={'dm-pad' + (hud.mode === 'inside' ? ' inside' : '')} aria-hidden="true">
        <div className="dm-arrows"><button type="button" {...hold('arrowup')}>▲</button><div><button type="button" {...hold('arrowleft')}>◀</button><button type="button" {...hold('arrowdown')}>▼</button><button type="button" {...hold('arrowright')}>▶</button></div></div>
        <div className="dm-acts"><button type="button" onClick={act}>E</button>{hud.mode === 'drive' && <button type="button" {...hold(' ')}>⤵</button>}</div>
      </div>
      {hud.mode === 'inside' && (
        <div className="dm-in">
          <div className="dm-lobby">
            <img src={lobby} alt={`Inside ${name || 'your agency'}`} />
            <div className="dm-board" role="region" aria-label="Your crew’s missions" style={{ boxShadow: `0 0 0 3px ${sign}, 0 20px 50px rgba(0,0,0,.6)` }}>
              <p className="dm-board-h"><b>🎯 THE CREW</b><span>Send them out. Collect the money.</span></p>
              {!crew.length ? <p className="dm-board-none">It’s quiet in here. Hire your crew in the Staff tab, then come back.</p> : crew.map((p) => {
                const rr = running[p.id], dn = !!rr && Date.now() >= rr.end
                return (
                  <div key={p.id} className={'dm-row' + (dn ? ' done' : rr ? ' busy' : '')}>
                    <i>{p.icon}</i><b>{p.name}</b>
                    {rr ? (dn ? <button type="button" className="hgx-btn go" onClick={() => onCollect(p.id)}>💰 Collect ${rr.pay.toLocaleString('en-US')}</button>
                      : <span className="dm-row-t">⏱ {Math.max(1, Math.ceil((rr.end - Date.now()) / 60000))} min</span>)
                      : <button type="button" className="hgx-btn" onClick={() => setTalk(p)}>Give a mission</button>}
                  </div>
                )
              })}
              {decor.length > 0 && <p className="dm-decor" title="Your decor">{decor.map((x) => <span key={x.id}>{x.icon}</span>)}</p>}
              <button type="button" className="hgx-btn dm-out" onClick={act}>🚪 Back to the car (E)</button>
            </div>
          </div>
        </div>
      )}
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
