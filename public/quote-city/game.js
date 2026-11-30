/* QUOTE CITY: 408 — a fictional office-chaos arcade game set in San José.
 * Plain JavaScript + Canvas, no build step, no backend, no network. Open index.html to play.
 * Everything is fictional: no real carriers, prices, people, quotes or coverage.
 *
 * Scenes: title → storefront (exterior) ⇄ office (interior); storefront ⇄ city (drive / on foot).
 * Art loads from assets/ (exact file names below); anything missing is drawn with simple shapes,
 * and the "Load art" button can import the PNGs by exact file name.
 */
(() => {
  'use strict'

  // ───────────────────────── palette, art, tunable layout ─────────────────────────
  const C = { plum: '#31172C', plum2: '#4a2443', coral: '#FF7667', teal: '#47CAB7', cream: '#FFF0D7', gold: '#FFC857', ink: '#1c0c19', asphalt: '#2c2433', walk: '#6d5a72' }
  const ART = { agent: '01-agent-ximena.png', ext: '02-agency-exterior.png', int: '03-agency-interior.png', map: '04-quote-city-map.png', props: '05-client-props.png' }
  const img = {}, artState = {} // artState[k]: 'loading' | 'ok' | 'missing'

  /* Layout in fractions of each background (0–1). Tweak these to line markers up with the art:
   * press the backquote key (`) while playing to show walk areas and furniture footprints. */
  const CFG = {
    ext: {
      walk: { x0: 0.03, x1: 0.97, y0: 0.70, y1: 0.97 },    // sidewalk + asphalt (never the building)
      door: { x: 0.46, y: 0.60 },                           // the door in the art
      doorStand: { x: 0.46, y: 0.72 },                      // where you stand to go in
      car: { x: 0.80, y: 0.86 },                            // your hatchback in the lot
      pigeon: { x: 0.22, y: 0.79 }, slip: { x: 0.30, y: 0.88 },
      playerH: 0.26,
    },
    int: {
      walk: { x0: 0.05, x1: 0.95, y0: 0.56, y1: 0.98 },
      spots: {                                              // stand-here markers in front of each object
        intake: { x: 0.22, y: 0.70, label: 'Intake desk', icon: '🗂️' },
        quote: { x: 0.52, y: 0.68, label: 'Quote desk', icon: '🧮' },
        printer: { x: 0.84, y: 0.70, label: 'Printer', icon: '🖨️' },
        exit: { x: 0.50, y: 0.95, label: 'Exit', icon: '🚪' },
      },
      blocks: [                                             // furniture footprints (not walkable)
        { x: 0.10, y: 0.50, w: 0.24, h: 0.13 },
        { x: 0.40, y: 0.48, w: 0.24, h: 0.13 },
        { x: 0.76, y: 0.50, w: 0.16, h: 0.13 },
      ],
      printerArt: { x: 0.84, y: 0.56 },                     // where Boss Bird perches
      clientAt: { x: 0.18, y: 0.60 },
      playerH: 0.30,
    },
  }

  // the city (drive scene): a simplified grid matching the map — office north, taco truck west, car lot east
  const WORLD = { w: 1800, h: 1260 }
  const ROADS = [
    { x: 0, y: 175, w: 1800, h: 150 }, { x: 0, y: 555, w: 1800, h: 150 }, { x: 0, y: 935, w: 1800, h: 150 },
    { x: 225, y: 0, w: 150, h: 1260 }, { x: 825, y: 0, w: 150, h: 1260 }, { x: 1425, y: 0, w: 150, h: 1260 },
  ]
  const STOPS = {
    office: { x: 900, y: 250, label: 'Agency', icon: '🏢', walk: { x: 900, y: 150 } },
    taco: { x: 300, y: 630, label: 'Taco truck', icon: '🌮', walk: { x: 168, y: 630 } },
    lot: { x: 1500, y: 630, label: 'Car lot', icon: '🚗', walk: { x: 1640, y: 640 } },
  }
  const ENVELOPE = { x: 1180, y: 900 }

  // ───────────────────────── state (saved locally: progress and settings only) ─────────────────────────
  const SAVE_KEY = 'quotecity408_v1'
  const fresh = () => ({
    m: 0, step: 'm1_meet', trust: 50, awards: {}, mistakes: 0, clock: 0, countdown: null, expired: false,
    token: false, slip: false, envelope: false, done: false, started: false,
  })
  let S = fresh()
  let settings = { sound: false, relaxed: false }
  const store = {
    get: () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') } catch { return null } },
    set: () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ S, settings })) } catch { /* private mode */ } },
  }

  // runtime (not saved)
  let scene = 'title' // title | ext | int | city
  const P = { x: 0.5, y: 0.8, face: 1, moving: false, t: 0 } // room position (fractions)
  const W = { foot: false, px: 0, py: 0 }                     // on foot in the city
  const car = { x: STOPS.office.x, y: STOPS.office.y + 30, a: 0, v: 0 }
  let modalOpen = false, paused = false, debug = false, showMap = false
  let radioT = 8, toastT = 0, pigeonCoo = 0

  // ───────────────────────── DOM ─────────────────────────
  const $ = (id) => document.getElementById(id)
  const cv = $('game'), ctx = cv.getContext('2d'), mini = $('mini'), mctx = mini.getContext('2d')
  const modal = $('modal')

  // ───────────────────────── art loading (with honest status) ─────────────────────────
  function setArt(k, image) { img[k] = image; artState[k] = 'ok'; artStatus() }
  function loadArt(k) {
    artState[k] = 'loading'
    const i = new Image()
    i.onload = () => setArt(k, i)
    i.onerror = () => { if (artState[k] !== 'ok') artState[k] = 'missing'; artStatus() }
    i.src = 'assets/' + ART[k]
  }
  Object.keys(ART).forEach(loadArt)
  function artStatus() {
    const ok = Object.keys(ART).filter((k) => artState[k] === 'ok').length
    const pending = Object.keys(ART).some((k) => artState[k] === 'loading')
    const miss = Object.keys(ART).filter((k) => artState[k] === 'missing').map((k) => ART[k])
    $('artStatus').textContent = pending ? 'Checking art…' : ok === 5 ? '🎨 All 5 art files loaded.' : `🎨 Art: ${ok}/5 loaded${miss.length ? ` (drawn shapes for: ${miss.join(', ')})` : ''}.`
  }
  $('btnArt').onclick = () => $('artFile').click()
  $('artFile').onchange = (e) => {
    const files = [...(e.target.files || [])], names = Object.entries(ART)
    let loaded = 0, skipped = []
    files.forEach((f) => {
      const hit = names.find(([, n]) => n === f.name)
      if (!hit) { skipped.push(f.name); return }
      const i = new Image()
      i.onload = () => { setArt(hit[0], i); loaded++; toast(`Loaded ${f.name}${skipped.length ? ` · skipped (name didn’t match): ${skipped.join(', ')}` : ''}`) }
      i.onerror = () => toast(`Couldn’t read ${f.name}`)
      i.src = URL.createObjectURL(f)
    })
    if (skipped.length) toast(`Skipped (name didn’t match): ${skipped.join(', ')}`)
    e.target.value = ''
  }
  /** a quadrant of the 2×2 prop sheet: 0 hatchback, 1 printer, 2 clipboard, 3 pigeon */
  function prop(q) {
    const s = img.props; if (!s) return null
    const w = s.naturalWidth / 2, h = s.naturalHeight / 2
    return { im: s, sx: (q % 2) * w, sy: Math.floor(q / 2) * h, sw: w, sh: h }
  }
  function drawProp(q, cx, by, height, flip = false, rot = 0) {
    const p = prop(q); if (!p) return false
    const w = height * p.sw / p.sh
    ctx.save(); ctx.translate(cx, by); ctx.rotate(rot); if (flip) ctx.scale(-1, 1)
    ctx.drawImage(p.im, p.sx, p.sy, p.sw, p.sh, -w / 2, -height, w, height); ctx.restore()
    return true
  }

  // ───────────────────────── sound (muted by default; original synth blips) ─────────────────────────
  let ac = null
  function tone(f, d = 0.08, type = 'square', vol = 0.05, when = 0) {
    if (!settings.sound) return
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)()
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + when
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02)
    } catch { /* no audio */ }
  }
  const sfx = {
    talk: () => tone(520 + Math.random() * 120, 0.04, 'square', 0.025),
    good: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, 'triangle', 0.06, i * 0.09)),
    bad: () => { tone(220, 0.16, 'sawtooth', 0.05); tone(180, 0.2, 'sawtooth', 0.05, 0.12) },
    door: () => tone(330, 0.1, 'triangle', 0.05),
    coo: () => { tone(400, 0.09, 'sine', 0.06); tone(330, 0.12, 'sine', 0.06, 0.1) },
    print: () => [0, 1, 2, 3].forEach((i) => tone(160 + i * 10, 0.05, 'square', 0.03, i * 0.06)),
  }

  // ───────────────────────── input (keyboard, touch; cleared on every scene change) ─────────────────────────
  const keys = { up: false, down: false, left: false, right: false }
  const KEYMAP = { arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right' }
  const clearKeys = () => { for (const k in keys) keys[k] = false; document.querySelectorAll('#touch .on').forEach((b) => b.classList.remove('on')) }
  addEventListener('blur', clearKeys)
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase()
    if (modalOpen) { modalKeys(e, k); return }
    if (scene === 'title') return
    if (KEYMAP[k]) { keys[KEYMAP[k]] = true; e.preventDefault() }
    if (k === 'e' && !e.repeat) { e.preventDefault(); act() }
    if (k === 'm' && !e.repeat) openMap()
    if (k === 'escape') openPause()
    if (k === '`') debug = !debug
  })
  addEventListener('keyup', (e) => { const k = KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = false })
  function modalKeys(e, k) {
    const btns = [...modal.querySelectorAll('button:not(:disabled)')]
    if (k === 'arrowdown' || k === 'arrowright') { e.preventDefault(); const i = btns.indexOf(document.activeElement); (btns[(i + 1) % btns.length] || btns[0])?.focus() }
    if (k === 'arrowup' || k === 'arrowleft') { e.preventDefault(); const i = btns.indexOf(document.activeElement); (btns[(i - 1 + btns.length) % btns.length] || btns[0])?.focus() }
    if ((k === 'e' || k === ' ') && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); modal.querySelector('.next,.opt,button')?.click() }
    if (k === 'e' && document.activeElement?.tagName === 'BUTTON' && !e.repeat) { e.preventDefault(); document.activeElement.click() }
    if (k === 'escape' && modal.dataset.esc) { e.preventDefault(); closeModal() }
    if (k === 'm' && modal.dataset.kind === 'map') closeModal()
    if (modal.dataset.kind === 'jam' && ['1', '2', '3'].includes(k)) modal.querySelector(`[data-n="${k}"]`)?.click()
  }
  // touch: hold a D-pad button, tap the big action button
  const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window
  if (isTouch) document.body.classList.add('touch')
  document.querySelectorAll('#touch [data-k]').forEach((b) => {
    const k = b.dataset.k, on = (v) => (e) => { e.preventDefault(); keys[k] = v; b.classList.toggle('on', v) }
    b.addEventListener('pointerdown', on(true)); b.addEventListener('pointerup', on(false)); b.addEventListener('pointerleave', on(false)); b.addEventListener('pointercancel', on(false))
  })
  $('act').addEventListener('pointerdown', (e) => { e.preventDefault(); $('act').classList.add('on'); act() })
  $('act').addEventListener('pointerup', () => $('act').classList.remove('on'))
  $('btnPause').onclick = () => openPause()
  $('btnMap').onclick = () => openMap()
  $('btnSound').onclick = () => { settings.sound = !settings.sound; soundBtn(); store.set(); if (settings.sound) sfx.good() }
  const soundBtn = () => { $('btnSound').innerHTML = settings.sound ? '🔊 <span>Sound on</span>' : '🔇 <span>Sound off</span>'; $('optSound').checked = settings.sound }

  // ───────────────────────── modal: dialogue, choices, cards, pause, map, printer jam ─────────────────────────
  const WHO = { Xime: '💼', Valeria: '🔑', 'Don Memo': '🌮', 'Boss Bird': '🐦', Benny: '📱', Radio: '📻', Printer: '🖨️', '': '✨' }
  function openModal(html, opts = {}) {
    clearKeys(); modalOpen = true; $('prompt').classList.remove('on')
    modal.className = 'modal' + (opts.center ? ' center' : ''); modal.dataset.kind = opts.kind || ''; modal.dataset.esc = opts.esc ? '1' : ''
    modal.innerHTML = html; modal.hidden = false
    setTimeout(() => (modal.querySelector('[autofocus]') || modal.querySelector('button'))?.focus(), 30)
  }
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; modalOpen = false; clearKeys(); cv.focus?.() }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

  /** dialogue: a list of [who, text]; then() after the last line */
  function say(lines, then) {
    let i = 0
    const show = () => {
      const [who, text] = lines[i]; sfx.talk()
      openModal(`<div class="box" role="dialog" aria-label="${esc(who || 'Note')}"><p class="who"><i aria-hidden="true">${WHO[who] ?? '💬'}</i>${esc(who || '')}</p>
        <p class="line">${esc(text)}</p><div class="row"><button type="button" class="next" autofocus>${i < lines.length - 1 ? 'Next ▸' : 'OK ▸'}</button></div></div>`)
      modal.querySelector('.next').onclick = () => { i++; if (i < lines.length) show(); else { closeModal(); then && then() } }
    }
    show()
  }
  /** a three-way choice: opts [{label, ok, why}]; a miss explains, costs a little time and Trust, and lets you retry */
  function choose(who, prompt, options, onRight, missNote) {
    const order = [...options].sort(() => Math.random() - 0.5)
    openModal(`<div class="box" role="dialog" aria-label="Choose"><p class="who"><i aria-hidden="true">${WHO[who] ?? '💬'}</i>${esc(who)}</p>
      ${missNote ? `<p class="miss">✖ ${esc(missNote)}</p>` : ''}<p class="line">${esc(prompt)}</p>
      <div class="opts">${order.map((o, i) => `<button type="button" class="opt" data-i="${i}" ${missNote ? 'disabled' : ''}><b>${'ABC'[i]}</b><span>${esc(o.label)}</span></button>`).join('')}</div></div>`)
    const btns = [...modal.querySelectorAll('.opt')]
    if (missNote) setTimeout(() => { btns.forEach((b) => (b.disabled = false)); btns[0]?.focus() }, 1300) // a short rethink before the retry
    btns.forEach((b) => (b.onclick = () => {
      const o = order[+b.dataset.i]
      if (o.ok) { sfx.good(); closeModal(); onRight(o) }
      else { sfx.bad(); penalty(); choose(who, prompt, options, onRight, `${o.why} (−3 Trust, +15s on the clock. Try again.)`) }
    }))
  }
  function card(stamp, title, punch, deltas, next, btn = 'Next mission ▸') {
    sfx.good()
    openModal(`<div class="box card" role="dialog" aria-label="${esc(title)}"><span class="stamp">${esc(stamp)}</span><h2>${esc(title)}</h2>
      <p class="punch">${esc(punch)}</p>${deltas ? `<p class="ok">${esc(deltas)}</p>` : ''}<div class="row"><button type="button" class="next" autofocus>${esc(btn)}</button></div></div>`, { center: true })
    modal.querySelector('.next').onclick = () => { closeModal(); next && next() }
  }
  function openPause() {
    if (modalOpen || scene === 'title') return
    paused = true
    openModal(`<div class="box" role="dialog" aria-label="Paused"><h2>⏸ Paused</h2><p class="line">Timers are stopped. Benny says the printer is “basically fine.”</p>
      <div class="opts">
        <button type="button" class="opt" id="pResume" autofocus><b>▶</b><span>Resume</span></button>
        <button type="button" class="opt" id="pRelax"><b>🧘</b><span>Relaxed Mode: ${settings.relaxed ? 'ON (no countdown)' : 'OFF'}</span></button>
        <button type="button" class="opt" id="pSound"><b>${settings.sound ? '🔊' : '🔇'}</b><span>Sound: ${settings.sound ? 'on' : 'off'}</span></button>
        <button type="button" class="opt" id="pArt"><b>🎨</b><span>Load art (pick the PNG files)</span></button>
        <button type="button" class="opt" id="pRestart"><b>↺</b><span>Restart shift (from mission 1)</span></button>
        <button type="button" class="opt" id="pTitle"><b>⌂</b><span>Back to title</span></button>
      </div></div>`, { center: true, esc: true, kind: 'pause' })
    const done = () => { paused = false; closeModal() }
    $('pResume').onclick = done
    $('pRelax').onclick = () => { settings.relaxed = !settings.relaxed; store.set(); $('pRelax').querySelector('span').textContent = `Relaxed Mode: ${settings.relaxed ? 'ON (no countdown)' : 'OFF'}`; $('optRelaxed').checked = settings.relaxed; hud() }
    $('pSound').onclick = () => { settings.sound = !settings.sound; soundBtn(); store.set(); $('pSound').querySelector('span').textContent = `Sound: ${settings.sound ? 'on' : 'off'}` }
    $('pArt').onclick = () => $('artFile').click()
    $('pRestart').onclick = () => { paused = false; closeModal(); newShift() }
    $('pTitle').onclick = () => { paused = false; closeModal(); toTitle() }
    // the Esc key closes it too
    const obs = new MutationObserver(() => { if (modal.hidden) { paused = false; obs.disconnect() } }); obs.observe(modal, { attributes: true })
  }

  // ───────────────────────── trust, clock, awards (no duplicates) ─────────────────────────
  function award(key, n, why) { if (S.awards[key]) return 0; S.awards[key] = true; S.trust = Math.max(0, Math.min(100, S.trust + n)); hud(); store.set(); if (why) toast(`${n > 0 ? '+' : ''}${n} Trust · ${why}`); return n }
  function penalty() { S.mistakes++; S.trust = Math.max(0, S.trust - 3); S.clock += 15; if (S.countdown != null) S.countdown = Math.max(0, S.countdown - 10); hud(); store.set() }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  // ───────────────────────── objectives (one state machine; scenes can't skip steps) ─────────────────────────
  const OBJ = {
    m1_meet: ['Go inside and talk to Valeria at the intake desk.', 'int', 'intake'],
    m1_lot: ['Drive to the car lot (east 🚗). Park, get out, check the hatchback.', 'city', 'lot'],
    m1_match: ['Back to the office: match the vehicle token at the quote desk.', 'int', 'quote'],
    m1_hand: ['Hand Valeria her mock quote at the intake desk.', 'int', 'intake'],
    m2_call: ['The intake phone is ringing. Answer it.', 'int', 'intake'],
    m2_quote: ['Build Don Memo’s mock quote at the quote desk.', 'int', 'quote'],
    m2_print: ['Print the mock quote at the printer.', 'int', 'printer'],
    m2_deliver: ['Drive the quote to Don Memo’s taco truck (west 🌮).', 'city', 'taco'],
    m3_call: ['Valeria’s back at the intake desk. She sounds urgent.', 'int', 'intake'],
    m3_quote: ['Quote desk: get Valeria’s proof done the right way.', 'int', 'quote'],
    m3_print: ['Print the proof at the printer.', 'int', 'printer'],
    m3_slip: ['Boss Bird flew out front with the jam slip. Get it back (storefront).', 'ext', 'slip'],
    m3_unjam: ['Unjam the printer and print the proof.', 'int', 'printer'],
    m3_deliver: ['Deliver the proof to Valeria at the car lot (east 🚗).', 'city', 'lot'],
    done: ['Shift complete. Nice work, Cotizadora.', '', ''],
  }
  const target = () => OBJ[S.step] || OBJ.done

  function hud() {
    if (scene === 'title') return
    $('obj').textContent = target()[0]
    $('trust').textContent = `💛 Trust ${S.trust}`
    $('missions').textContent = `📋 Mission ${Math.min(3, S.m + 1)}/3`
    $('clock').textContent = `⏱ ${mmss(S.clock)}`
    const cd = S.countdown != null && !settings.relaxed && !S.expired
    $('countdown').hidden = !cd
    if (cd) $('countdown').textContent = `⏰ ${mmss(S.countdown)} to five`
    const inv = [S.token && S.step === 'm1_match' ? '🔖 Token QC-408-HATCH' : '', S.step === 'm2_deliver' ? '📄 Mock quote' : '', S.slip && S.step === 'm3_unjam' ? '🧾 Jam slip' : '', S.step === 'm3_deliver' ? '📄 Proof' : '', S.envelope ? '✉️ Envelope' : ''].filter(Boolean)
    $('inv').hidden = !inv.length; $('inv').textContent = inv.join(' · ')
    document.documentElement.style.setProperty('--objh', document.querySelector('.hud-obj').offsetHeight + 8 + 'px')
  }

  // ───────────────────────── the story: what E does at each place ─────────────────────────
  function interact(where) {
    const st = S.step
    // ── mission 1: The VIN That Wasn't
    if (where === 'intake' && st === 'm1_meet') {
      return say([
        ['Valeria', 'Hi! I’m picking up my first car today. I texted you a photo of the VIN… it’s a little blurry.'],
        ['Xime', 'A little? This photo was taken during an earthquake. On a skateboard.'],
      ], () => choose('Xime', 'One question to fix it. Which detail is missing?', [
        { label: 'The vehicle ID. I’ll read the ID token on the car myself.', ok: true },
        { label: 'Your zodiac sign.', why: 'Fun, but the blurry part is the vehicle ID, not the stars.' },
        { label: 'Can you squint at the photo and type it again?', why: 'Squinting is not a system. The car’s at the lot: go read it there.' },
      ], () => { award('m1_ask', 5, 'the exact missing detail'); S.step = 'm1_lot'; save(); say([['Xime', 'Car lot, east side. Nobody touch my desk. Especially you, Benny.']]) }))
    }
    if (where === 'lot' && st === 'm1_lot') {
      S.token = true; S.step = 'm1_match'; save()
      return say([
        ['', 'The hatchback has a clean fictional ID tag on the dash: QC-408-HATCH.'],
        ['Xime', 'Clear, legible, not blurry. Gracias, little car.'],
        ['Boss Bird', '(is sitting on the roof like he owns the lot. He does not.)'],
      ])
    }
    if (where === 'quote' && st === 'm1_match') {
      return choose('Xime', 'Match the token from the car to Valeria’s mock quote:', [
        { label: 'QC-408-HATCH', ok: true },
        { label: 'QC-4O8-HATCH', why: 'That middle character is a letter O wearing a zero costume.' },
        { label: 'QC-408-HTACH', why: 'Close, but the letters got shuffled. Benny-level close.' },
      ], () => { award('m1_quote', 10, 'token matched'); S.step = 'm1_hand'; save(); say([['Xime', 'Token from the car, token on the quote. Perfecto.']]) })
    }
    if (where === 'intake' && st === 'm1_hand') {
      return say([['Valeria', 'You found it from the actual car? I was about to send a second, blurrier photo.'], ['Xime', 'Please don’t.']],
        () => card('MISSION COMPLETE', 'The VIN That Wasn’t', 'Valeria’s first car has a mock quote. Her photo has been donated to the Museum of Blurry Things.', `Trust ${S.trust}`, () => { S.m = 1; S.step = 'm2_call'; save() }))
    }
    // ── mission 2: Full Coverage, Según Quién
    if (where === 'intake' && st === 'm2_call') {
      S.step = 'm2_quote'; save()
      return say([
        ['Don Memo', '📞 ¡Xime! I want full coverage. Full. Todo. Like the tortilla covers the taco.'],
        ['Xime', 'Beautiful metaphor. Let me build it at the quote desk.'],
        ['Benny', '📱 “did the printer work today?” (Across the room, the printer makes a sad noise.)'],
      ])
    }
    if (where === 'quote' && st === 'm2_quote') {
      return choose('Xime', 'Don Memo wants “full coverage.” What’s your move?', [
        { label: 'Ask what he wants protected, then compare a few fictional options and deductibles.', ok: true },
        { label: 'Tell him “full coverage” covers literally everything, forever.', why: 'No such thing. “Full coverage” means different things to different people: ask first.' },
        { label: 'Pick the cheapest option and label it “full.”', why: 'That’s a label, not a plan. Find out what he wants protected first.' },
      ], () => {
        award('m2_quote', 10, 'asked before assuming'); S.step = 'm2_print'; save()
        say([['Xime', 'Don Memo, what do you want protected? The truck, the trailer, the famous salsa?'], ['Don Memo', 'The truck. The salsa is protected by my abuela.'], ['Xime', 'Got it. Two fictional options, two deductibles, side by side.']])
      })
    }
    if (where === 'printer' && st === 'm2_print') {
      sfx.print(); S.step = 'm2_deliver'; save()
      return say([['Boss Bird', '(is standing on the printer. He looks at you like YOU are the visitor.)'], ['Printer', '*whirr* … it printed. On the first try. Suspicious.'], ['Xime', 'Boss Bird is taking credit. Fine. Taco truck, west side.']])
    }
    if (where === 'taco' && st === 'm2_deliver') {
      return say([['Don Memo', '¡Órale! Options side by side, like a combo plate. I pick… this one.'], ['Don Memo', 'Here. One taco for you, one for… is that pigeon following you?']],
        () => card('MISSION COMPLETE', 'Full Coverage, Según Quién', 'Don Memo picked his option and paid you in tacos. Boss Bird took half of one.', `Trust ${S.trust}`, () => { S.m = 2; S.step = 'm3_call'; save() }))
    }
    // ── mission 3: Proof Before Five
    if (where === 'intake' && st === 'm3_call') {
      S.step = 'm3_quote'; S.countdown = 180; save()
      return say([['Valeria', 'The dealer needs proof before five or I can’t drive my car home!'], ['Xime', 'Proof before five. Easy.'], ['Printer', '(heard her say “easy.”)']],
        () => toast(settings.relaxed ? '🧘 Relaxed Mode: no countdown.' : '⏰ Countdown started: 3:00 to five (it pauses during dialogue).'))
    }
    if (where === 'quote' && st === 'm3_quote') {
      return choose('Xime', 'Valeria needs proof. What’s the right order?', [
        { label: 'Confirm the mock policy first, then print the proof.', ok: true },
        { label: 'Just print it before confirmation.', why: 'Proof of a policy that isn’t confirmed is proof of nothing. Confirm first.' },
        { label: 'Screenshot the quote screen and send that.', why: 'A quote screenshot isn’t proof of anything. Confirm, then print.' },
      ], () => { award('m3_quote', 10, 'confirmed before printing'); S.step = 'm3_print'; save(); say([['Xime', 'Confirmed. Now, printer. Por favor. Just this once.']]) })
    }
    if (where === 'printer' && st === 'm3_print') {
      S.step = 'm3_slip'; save(); sfx.bad()
      return say([['Printer', 'JAM. 🟥 PAPER JAM IN TRAY 2.'], ['Boss Bird', '(yanks the jam-release slip out of the tray and flaps out the front door.)'], ['Xime', 'Are you KIDDING me. Benny isn’t even here!']])
    }
    if (where === 'slip' && st === 'm3_slip') {
      S.slip = true; S.step = 'm3_unjam'; save(); sfx.coo()
      return say([['Boss Bird', '(drops the slip, coos, and waddles off like nothing happened.)'], ['Xime', 'Thank you. I guess. Back to the printer.']])
    }
    if (where === 'printer' && st === 'm3_unjam') return jamGame()
    if (where === 'lot' && st === 'm3_deliver') {
      const beat = S.countdown != null && !S.expired && !settings.relaxed
      if (beat) award('m3_time', 5, 'beat five o’clock')
      return say([['Valeria', 'Proof! I can drive it home! Can I hug the printer?'], ['Xime', 'Absolutely not. It doesn’t deserve it.']],
        () => card('MISSION COMPLETE', 'Proof Before Five', beat ? 'Proof delivered with time to spare. The dealer applauded. Boss Bird applauded louder.' : settings.relaxed ? 'Proof delivered, relaxed and unbothered. Boss Bird approves of the pace.' : 'A little after five, but Valeria waited and the dealer held the car. Next time, faster pigeon-chasing.',
          `Trust ${S.trust}`, () => { S.m = 3; S.step = 'done'; S.done = true; S.countdown = null; save(); shiftScore() }, 'See your shift ▸'))
    }
    // ── side quest: Boss Bird’s envelope (once)
    if (where === 'envelope' && !S.envelope) {
      S.envelope = true; award('side_env', 10, 'envelope recovered (bonus)'); save(); sfx.coo()
      return say([['Boss Bird', '(is guarding an envelope like it’s a golden egg. You stare. He blinks first.)'], ['', 'Inside: a note from Benny. “printer is fine i think.”'], ['Xime', 'It is not fine, Benny.']])
    }
    // nothing for this place right now
    const nope = { intake: 'Nobody’s waiting at intake right now.', quote: 'Nothing to quote right now.', printer: S.m >= 1 ? 'The printer hums at you. Menacingly.' : 'The printer is “resting.”', lot: 'The hatchback gleams. Nothing to do here right now.', taco: 'Don Memo waves a spatula at you. ¡Provecho!', slip: '' }
    if (nope[where]) toast(nope[where])
  }

  function jamGame() {
    const names = [['⬆️', 'Lift tray'], ['🔄', 'Pull paper'], ['⬇️', 'Close door']]
    let seq = [0, 1, 2].sort(() => Math.random() - 0.5), at = 0, misses = 0
    const draw = (note) => {
      openModal(`<div class="box" role="dialog" aria-label="Unjam the printer"><h2>🖨️ Unjam the printer</h2>
        ${note ? `<p class="miss">${esc(note)}</p>` : ''}<p class="line">Press the three moves in this order (keys 1, 2, 3 or tap):</p>
        <p class="seq">${seq.map((s, i) => `<span class="${i < at ? 'done' : i === at ? 'now' : ''}">${names[s][0]} ${names[s][1]}</span>`).join(' → ')}</p>
        <div class="jam">${names.map((n, i) => `<button type="button" data-n="${i + 1}"><span>${n[0]}</span>${i + 1} · ${n[1]}</button>`).join('')}</div>
        <div class="row"><button type="button" class="next" id="jamLater">Not now</button></div></div>`, { kind: 'jam', esc: true })
      modal.querySelectorAll('.jam button').forEach((b) => (b.onclick = () => press(+b.dataset.n - 1)))
      $('jamLater').onclick = () => closeModal()
      modal.querySelector('.jam button')?.focus()
    }
    const press = (n) => {
      if (n === seq[at]) { sfx.talk(); at++; if (at < 3) return draw(); closeModal(); sfx.print(); S.step = 'm3_deliver'; save(); award('m3_jam', misses ? 0 : 5, misses ? '' : 'clean unjam')
        return say([['Printer', '*whirr-chunk* … PROOF PRINTED.'], ['Xime', 'Car lot, east side. Vámonos, the clock is judging me.']]) }
      sfx.bad(); misses++; seq = [0, 1, 2].sort(() => Math.random() - 0.5); at = 0
      draw('Benny-level move. The printer resets. Here’s a new pattern (no penalty, try again).')
    }
    draw()
  }

  function shiftScore() {
    const t = S.trust, rank = t >= 90 ? 'Quote City Legend' : t >= 75 ? 'Desk Hero' : t >= 60 ? 'Printer Survivor' : 'Rookie With Potential'
    const timer = settings.relaxed ? 'Relaxed Mode' : S.expired ? 'After five' : 'Beat five ✓'
    openModal(`<div class="box card" role="dialog" aria-label="Shift score"><span class="stamp">SHIFT COMPLETE</span><h2>${esc(rank)}</h2>
      <div class="stats"><div><b>${t}/100</b>💛 Trust</div><div><b>${mmss(S.clock)}</b>⏱ Shift time</div><div><b>${S.mistakes}</b>✖ Wrong answers</div>
      <div><b>${S.envelope ? 'Recovered ✓' : 'Not found'}</b>✉️ Pigeon envelope</div><div><b>${esc(timer)}</b>⏰ Proof deadline</div></div>
      <p class="punch">Three clients helped, one printer survived, and Boss Bird is already planning tomorrow.</p>
      <div class="row"><button type="button" class="next" id="again" autofocus>↺ Play again</button><button type="button" class="next" id="toT" style="background:var(--teal)">⌂ Title</button></div></div>`, { center: true })
    $('again').onclick = () => { closeModal(); newShift() }
    $('toT').onclick = () => { closeModal(); toTitle() }
  }

  // ───────────────────────── scene changes ─────────────────────────
  function go(to, at) {
    clearKeys(); scene = to; sfx.door()
    if (to === 'ext') { const c = at || CFG.ext.doorStand; P.x = c.x; P.y = c.y }
    if (to === 'int') { P.x = CFG.int.spots.exit.x; P.y = CFG.int.spots.exit.y - 0.04 }
    if (to === 'city') { W.foot = false; car.x = STOPS.office.x; car.y = STOPS.office.y + 30; car.a = 0; car.v = 0 }
    hud(); save()
  }
  function save() { hud(); store.set() }
  function newShift() {
    S = fresh(); S.started = true; showUI(); go('ext', CFG.ext.doorStand); P.y = 0.86; P.x = 0.6
    say([['Xime', 'I can work fast. The printer has chosen not to.'], ['Xime', 'Three clients, one printer, zero patience. Vámonos.']])
  }
  function toTitle() { scene = 'title'; $('hud').hidden = true; $('touch').hidden = true; $('title').hidden = false; $('btnCont').hidden = !(store.get()?.S?.started && !store.get()?.S?.done); $('prompt').classList.remove('on'); setTimeout(() => $('btnNew').focus(), 30) }
  function showUI() { $('title').hidden = true; $('hud').hidden = false; $('touch').hidden = !isTouch; hud() }

  $('btnNew').onclick = newShift
  $('btnCont').onclick = () => { const sv = store.get(); if (sv?.S) S = { ...fresh(), ...sv.S }; showUI(); go('ext', CFG.ext.doorStand); toast('Shift resumed. ' + target()[0]) }
  $('optRelaxed').onchange = (e) => { settings.relaxed = e.target.checked; store.set() }
  $('optSound').onchange = (e) => { settings.sound = e.target.checked; soundBtn(); store.set() }
  { const sv = store.get(); if (sv?.settings) settings = { ...settings, ...sv.settings }; $('optRelaxed').checked = settings.relaxed; soundBtn() }

  // ───────────────────────── what E does where you're standing ─────────────────────────
  let near = null // { label, run }
  function nearby() {
    const t = target()
    if (scene === 'ext') {
      const e = CFG.ext
      if (S.step === 'm3_slip' && dist2(P, e.slip, RW / RH) < 0.07) return { label: '🧾 Grab the jam slip', run: () => interact('slip') }
      if (dist2(P, e.doorStand, RW / RH) < 0.08) return { label: '🚪 Go inside', run: () => go('int') }
      if (dist2(P, { x: e.car.x, y: e.car.y }, RW / RH) < 0.1) return { label: '🚗 Get in and drive', run: () => go('city') }
      if (dist2(P, e.pigeon, RW / RH) < 0.07 && S.step !== 'm3_slip') return { label: '🐦 Bother Boss Bird', run: () => { sfx.coo(); toast('Boss Bird: “coo.” (He does not respect you yet.)') } }
      return null
    }
    if (scene === 'int') {
      for (const [k, s] of Object.entries(CFG.int.spots)) if (dist2(P, s, RW / RH) < (k === 'exit' ? 0.07 : 0.085)) {
        if (k === 'exit') return { label: '🚪 Exit to the storefront', run: () => go('ext', CFG.ext.doorStand) }
        return { label: `${s.icon} ${t[2] === k ? 'Use' : 'Check'} the ${s.label.toLowerCase()}`, run: () => interact(k) }
      }
      return null
    }
    if (scene === 'city') {
      if (!W.foot) {
        if (Math.abs(car.v) > 45) return null
        return { label: '🚶 Park and get out', run: () => { W.foot = true; W.px = car.x; W.py = car.y + 46; car.v = 0; clearKeys() } }
      }
      const me = { x: W.px, y: W.py }
      for (const [k, s] of Object.entries(STOPS)) if (dist(me, s.walk) < 75) {
        if (k === 'office') return { label: '🏢 Walk to the storefront', run: () => go('ext', { x: 0.62, y: 0.88 }) }
        return { label: k === 'taco' ? '🌮 Talk to Don Memo' : '🚗 Check the hatchback', run: () => interact(k) }
      }
      if (!S.envelope && S.m >= 1 && dist(me, ENVELOPE) < 70) return { label: '✉️ Pick up Boss Bird’s envelope', run: () => interact('envelope') }
      if (dist(me, car) < 70) return { label: '🚗 Get back in', run: () => { W.foot = false; clearKeys() } }
      return null
    }
    return null
  }
  function act() { if (modalOpen || paused) return; const n = nearby(); if (n) n.run(); else if (scene === 'city' && !W.foot && Math.abs(car.v) > 45) toast('Slow down to park first.') }
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  const dist2 = (a, b, asp) => Math.hypot((a.x - b.x) * asp, a.y - b.y)

  // ───────────────────────── update ─────────────────────────
  let RW = 960, RH = 540 // the room's logical size (follows the art's shape)
  function roomSize() { const bg = scene === 'ext' ? img.ext : scene === 'int' ? img.int : null; RH = 540; RW = bg ? Math.max(720, Math.min(1300, 540 * bg.naturalWidth / bg.naturalHeight)) : 960 }
  function walkRoom(dt, cfg) {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0)
    P.moving = !!(dx || dy); if (!P.moving) return
    const len = Math.hypot(dx, dy) || 1, sp = 0.36 * dt
    if (dx) P.face = dx > 0 ? 1 : -1
    const nx = P.x + (dx / len) * sp * (RH / RW) * 1.6, ny = P.y + (dy / len) * sp
    const ok = (x, y) => x >= cfg.walk.x0 && x <= cfg.walk.x1 && y >= cfg.walk.y0 && y <= cfg.walk.y1 && !(cfg.blocks || []).some((b) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)
    if (ok(nx, ny)) { P.x = nx; P.y = ny } else if (ok(nx, P.y)) P.x = nx; else if (ok(P.x, ny)) P.y = ny // slide along edges (forgiving)
  }
  const onRoad = (x, y, m = 18) => ROADS.some((r) => x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m)
  function drive(dt) {
    const up = keys.up, dn = keys.down, steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
    if (up) car.v += 420 * dt; else if (dn) car.v -= (car.v > 0 ? 620 : 260) * dt; else car.v *= 1 - 2.2 * dt
    car.v = Math.max(-140, Math.min(360, car.v)); if (Math.abs(car.v) < 4 && !up && !dn) car.v = 0
    car.a += steer * 2.7 * dt * Math.max(-1, Math.min(1, car.v / 120))
    const nx = car.x + Math.cos(car.a) * car.v * dt, ny = car.y + Math.sin(car.a) * car.v * dt
    if (onRoad(nx, ny)) { car.x = nx; car.y = ny } else if (onRoad(nx, car.y)) { car.x = nx; car.v *= 0.9 } else if (onRoad(car.x, ny)) { car.y = ny; car.v *= 0.9 } else car.v *= -0.25 // soft bump
  }
  function walkCity(dt) {
    const dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0)
    W.moving = !!(dx || dy); if (!W.moving) return
    const len = Math.hypot(dx, dy) || 1; if (dx) P.face = dx > 0 ? 1 : -1
    W.px = Math.max(20, Math.min(WORLD.w - 20, W.px + (dx / len) * 190 * dt)); W.py = Math.max(20, Math.min(WORLD.h - 20, W.py + (dy / len) * 190 * dt))
  }
  const RADIO = [
    'KQC 40.8: Traffic on the eastside: one pigeon, extremely confident.',
    'KQC 40.8: Today’s forecast: 100% chance the printer jams at 4:55.',
    'KQC 40.8: Caller says his cousin can jam printers remotely. We believe him.',
    'KQC 40.8: Taco truck spotted on the west side. Salsa level: dangerous.',
    'KQC 40.8: Reminder, folks: blurry photos are not a personality.',
    'KQC 40.8: Up next, 45 minutes of uninterrupted dusk.',
  ]
  function update(dt) {
    P.t += dt
    if (scene === 'title' || modalOpen || paused) return
    S.clock += dt
    if (S.countdown != null && !settings.relaxed && !S.expired) {
      S.countdown -= dt
      if (S.countdown <= 0) {
        S.countdown = 0; S.expired = true; award('m3_late', -5, 'missed five o’clock'); save()
        say([['Valeria', 'It’s five… but the dealer says they’ll hold the car for you. No pasa nada!'], ['Xime', 'Bless that dealer. Still going.']])
      }
    }
    roomSize()
    if (scene === 'ext') walkRoom(dt, CFG.ext)
    if (scene === 'int') walkRoom(dt, CFG.int)
    if (scene === 'city') {
      if (W.foot) walkCity(dt); else drive(dt)
      if (!W.foot && Math.abs(car.v) > 60) { radioT -= dt; if (radioT <= 0) { radioT = 13 + Math.random() * 6; toast('📻 ' + RADIO[Math.floor(Math.random() * RADIO.length)]) } }
    }
    pigeonCoo -= dt
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on') }
    near = nearby()
    $('prompt').textContent = near ? `${near.label} · E` : ''
    $('prompt').classList.toggle('on', !!near)
    if (Math.floor(S.clock) !== Math.floor(S.clock - dt)) { hud(); if (Math.floor(S.clock) % 5 === 0) store.set() }
  }
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); toastT = 4.5 }

  // ───────────────────────── drawing ─────────────────────────
  let VW = 0, VH = 0
  function fit() { const d = Math.min(2, devicePixelRatio || 1); VW = innerWidth; VH = innerHeight; cv.width = VW * d; cv.height = VH * d; ctx.setTransform(d, 0, 0, d, 0, 0) }
  addEventListener('resize', fit); fit()

  function roomView() { const s = Math.min(VW / RW, VH / RH), ox = (VW - RW * s) / 2, oy = (VH - RH * s) / 2; return { s, ox, oy } }
  function bgRoom(im, fallback) {
    const v = roomView()
    ctx.fillStyle = C.plum; ctx.fillRect(0, 0, VW, VH)
    ctx.save(); ctx.translate(v.ox, v.oy); ctx.scale(v.s, v.s)
    if (im) ctx.drawImage(im, 0, 0, RW, RH); else fallback()
    return v
  }
  /** Xime: the sprite, flipped by facing, with a bob, a squash and a lean when she walks (or a drawn stand-in) */
  function drawXime(x, by, h, face, moving, t) {
    const bob = moving ? Math.abs(Math.sin(t * 11)) * h * 0.03 : Math.sin(t * 2) * h * 0.004
    const sq = moving ? 1 - Math.abs(Math.sin(t * 11)) * 0.035 : 1, lean = moving ? 0.05 * face : 0
    ctx.save(); ctx.translate(x, by)
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 0, h * 0.17, h * 0.035, 0, 0, 7); ctx.fill()
    ctx.translate(0, -bob); ctx.rotate(lean); ctx.scale(face, sq)
    const a = img.agent
    if (a) { const w = h * a.naturalWidth / a.naturalHeight; ctx.drawImage(a, -w / 2, -h, w, h) }
    else {
      ctx.fillStyle = '#2a1a1a'; ctx.fillRect(-h * 0.07, -h * 0.38, h * 0.05, h * 0.38); ctx.fillRect(h * 0.02, -h * 0.38, h * 0.05, h * 0.38)
      ctx.fillStyle = '#6b2b5e'; ctx.beginPath(); ctx.roundRect(-h * 0.13, -h * 0.74, h * 0.26, h * 0.4, h * 0.06); ctx.fill() // plum blazer
      ctx.fillStyle = '#c98b62'; ctx.beginPath(); ctx.arc(0, -h * 0.84, h * 0.1, 0, 7); ctx.fill()
      ctx.fillStyle = '#2a1414'; ctx.beginPath(); ctx.arc(0, -h * 0.88, h * 0.11, Math.PI, 0); ctx.fill()
      ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(-h * 0.1, -h * 0.82, h * 0.025, 0, 7); ctx.arc(h * 0.1, -h * 0.82, h * 0.025, 0, 7); ctx.fill() // gold hoops
      ctx.fillStyle = C.coral; ctx.fillRect(h * 0.06, -h * 0.6, h * 0.12, h * 0.16) // coral clipboard
    }
    ctx.restore()
  }
  function drawPigeon(x, by, h, flip, t) {
    const hop = Math.abs(Math.sin(t * 3)) * h * 0.06
    if (drawProp(3, x, by - hop, h, flip)) return
    ctx.save(); ctx.translate(x, by - hop); if (flip) ctx.scale(-1, 1)
    ctx.fillStyle = '#8a8fa3'; ctx.beginPath(); ctx.ellipse(0, -h * 0.35, h * 0.32, h * 0.25, 0, 0, 7); ctx.fill()
    ctx.fillStyle = '#5d6275'; ctx.beginPath(); ctx.arc(h * 0.25, -h * 0.62, h * 0.15, 0, 7); ctx.fill()
    ctx.fillStyle = C.coral; ctx.beginPath(); ctx.moveTo(h * 0.38, -h * 0.62); ctx.lineTo(h * 0.5, -h * 0.58); ctx.lineTo(h * 0.38, -h * 0.55); ctx.fill()
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(h * 0.28, -h * 0.66, h * 0.03, 0, 7); ctx.fill()
    ctx.restore()
  }
  function drawCarSprite(x, by, w, flip, tilt) {
    const p = prop(0)
    if (p) return drawProp(0, x, by, w * p.sh / p.sw, flip, tilt)
    ctx.save(); ctx.translate(x, by); ctx.rotate(tilt); if (flip) ctx.scale(-1, 1)
    ctx.fillStyle = C.teal; ctx.beginPath(); ctx.roundRect(-w / 2, -w * 0.32, w, w * 0.22, w * 0.06); ctx.fill()
    ctx.beginPath(); ctx.roundRect(-w * 0.3, -w * 0.48, w * 0.5, w * 0.2, w * 0.06); ctx.fill()
    ctx.fillStyle = '#bfe9ff'; ctx.fillRect(-w * 0.24, -w * 0.45, w * 0.18, w * 0.13); ctx.fillRect(-w * 0.02, -w * 0.45, w * 0.18, w * 0.13)
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-w * 0.28, -w * 0.1, w * 0.1, 0, 7); ctx.arc(w * 0.3, -w * 0.1, w * 0.1, 0, 7); ctx.fill()
    ctx.restore(); return true
  }
  /** a marker: a pulsing ring with an icon and a label (text + icon, never color alone) */
  function marker(x, y, r, icon, label, hot, t) {
    const p = 0.75 + 0.25 * Math.sin(t * 5)
    ctx.save(); ctx.globalAlpha = hot ? p : 0.7
    ctx.strokeStyle = hot ? C.teal : C.cream; ctx.lineWidth = hot ? 4 : 2.5; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.38, 0, 0, 7); ctx.stroke()
    ctx.globalAlpha = 1; ctx.font = `800 ${Math.round(r * 0.42)}px system-ui`; ctx.textAlign = 'center'
    const txt = `${icon} ${label}${hot ? ' ◀' : ''}`, tw = ctx.measureText(txt).width + 16
    ctx.fillStyle = hot ? C.teal : 'rgba(49,23,44,.9)'; ctx.beginPath(); ctx.roundRect(x - tw / 2, y - r * 1.5, tw, r * 0.62, 8); ctx.fill()
    ctx.fillStyle = hot ? C.plum : C.cream; ctx.fillText(txt, x, y - r * 1.05)
    ctx.restore()
  }
  function drawDebug(cfg) {
    ctx.save(); ctx.strokeStyle = '#0f0'; ctx.lineWidth = 2; const w = cfg.walk
    ctx.strokeRect(w.x0 * RW, w.y0 * RH, (w.x1 - w.x0) * RW, (w.y1 - w.y0) * RH)
    ctx.strokeStyle = '#f00'; (cfg.blocks || []).forEach((b) => ctx.strokeRect(b.x * RW, b.y * RH, b.w * RW, b.h * RH))
    ctx.fillStyle = '#ff0'; ctx.font = '700 14px system-ui'; ctx.fillText(`player ${P.x.toFixed(2)}, ${P.y.toFixed(2)}`, 12, RH - 12); ctx.restore()
  }

  function drawExt(t) {
    const e = CFG.ext
    bgRoom(img.ext, () => {
      const g = ctx.createLinearGradient(0, 0, 0, RH); g.addColorStop(0, '#3b1a4f'); g.addColorStop(0.45, '#c2486b'); g.addColorStop(0.62, '#ffb070'); g.addColorStop(0.62, C.walk); g.addColorStop(1, C.asphalt)
      ctx.fillStyle = g; ctx.fillRect(0, 0, RW, RH)
      ctx.fillStyle = C.plum2; ctx.fillRect(RW * 0.2, RH * 0.2, RW * 0.55, RH * 0.48) // storefront
      ctx.fillStyle = '#ffe2a8'; ctx.fillRect(RW * 0.24, RH * 0.4, RW * 0.16, RH * 0.18); ctx.fillRect(RW * 0.52, RH * 0.4, RW * 0.19, RH * 0.18)
      ctx.fillStyle = '#1c0c19'; ctx.fillRect(RW * 0.42, RH * 0.42, RW * 0.08, RH * 0.26) // door
      ctx.fillStyle = C.coral; ctx.fillRect(RW * 0.2, RH * 0.24, RW * 0.55, RH * 0.1)
      ctx.fillStyle = C.cream; ctx.font = `900 ${RH * 0.06}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('QUOTE SHOP 408', RW * 0.475, RH * 0.31)
      ctx.strokeStyle = 'rgba(255,240,215,.5)'; ctx.setLineDash([24, 18]); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, RH * 0.93); ctx.lineTo(RW, RH * 0.93); ctx.stroke(); ctx.setLineDash([])
      for (const px of [0.08, 0.92]) { ctx.fillStyle = '#4a2a1a'; ctx.fillRect(RW * px - 5, RH * 0.2, 10, RH * 0.5); ctx.fillStyle = '#1f6b4f'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.ellipse(RW * px + Math.cos(k) * 30, RH * 0.2 + Math.sin(k) * 10, 34, 9, k, 0, 7); ctx.fill() } }
    })
    const hot = target()
    marker(e.doorStand.x * RW, e.doorStand.y * RH, 46, '🚪', 'Door', hot[1] === 'int', t)
    drawCarSprite(e.car.x * RW, e.car.y * RH + 20, RW * 0.17, true, 0)
    marker(e.car.x * RW, e.car.y * RH + 26, 60, '🚗', 'Your car', hot[1] === 'city', t)
    if (S.step === 'm3_slip') {
      ctx.save(); ctx.translate(e.slip.x * RW, e.slip.y * RH); ctx.rotate(-0.2); ctx.fillStyle = C.cream; ctx.fillRect(-16, -10, 32, 20); ctx.fillStyle = C.coral; ctx.fillRect(-12, -5, 24, 3); ctx.restore()
      marker(e.slip.x * RW, e.slip.y * RH + 8, 38, '🧾', 'Jam slip', true, t)
      drawPigeon(e.slip.x * RW - 50, e.slip.y * RH, RH * 0.09, false, t)
    } else drawPigeon(e.pigeon.x * RW, e.pigeon.y * RH, RH * 0.08, Math.sin(t * 0.3) > 0, t)
    drawXime(P.x * RW, P.y * RH, RH * e.playerH, P.face, P.moving, P.t)
    if (debug) drawDebug(e)
    ctx.restore()
  }

  function drawInt(t) {
    const c = CFG.int
    bgRoom(img.int, () => {
      ctx.fillStyle = '#5a2d52'; ctx.fillRect(0, 0, RW, RH * 0.55); ctx.fillStyle = '#d9b48a'; ctx.fillRect(0, RH * 0.55, RW, RH * 0.45)
      for (let x = 0; x < RW; x += 60) { ctx.fillStyle = 'rgba(0,0,0,.05)'; ctx.fillRect(x, RH * 0.55, 30, RH * 0.45) }
      ctx.fillStyle = '#ffcf8a'; ctx.fillRect(RW * 0.36, RH * 0.1, RW * 0.28, RH * 0.22) // window
      ctx.fillStyle = C.coral; ctx.font = `900 ${RH * 0.05}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('QUOTE SHOP 408', RW * 0.5, RH * 0.42)
      c.blocks.forEach((b, i) => { ctx.fillStyle = i === 2 ? '#d7d3cf' : '#7a4a2a'; ctx.fillRect(b.x * RW, b.y * RH, b.w * RW, b.h * RH); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(b.x * RW, (b.y + b.h) * RH, b.w * RW, 8) })
      if (!drawProp(1, c.printerArt.x * RW, (c.blocks[2].y + 0.02) * RH, RH * 0.14)) { ctx.fillStyle = '#eee'; ctx.fillRect(c.printerArt.x * RW - 40, c.blocks[2].y * RH - 50, 80, 50) }
      ctx.fillStyle = C.teal; ctx.fillRect(RW * 0.48, RH * 0.44, RW * 0.06, RH * 0.05) // quote desk monitor
    })
    const hot = target()
    // a client waits at intake when a step there is up
    if (hot[2] === 'intake') {
      const who = S.step === 'm2_call' ? '📞' : '🔑'
      ctx.save(); ctx.font = `${RH * 0.07}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(who, c.clientAt.x * RW, c.clientAt.y * RH - Math.abs(Math.sin(t * 4)) * 6); ctx.restore()
    }
    for (const [k, s] of Object.entries(c.spots)) marker(s.x * RW, s.y * RH, 40, s.icon, s.label, hot[1] === 'int' && hot[2] === k, t)
    if (S.step !== 'm3_slip') drawPigeon(c.printerArt.x * RW + 34, c.printerArt.y * RH - 22, RH * 0.07, true, t) // Boss Bird on the printer
    drawXime(P.x * RW, P.y * RH, RH * c.playerH, P.face, P.moving, P.t)
    if (debug) drawDebug(c)
    ctx.restore()
  }

  // the city: drawn in code (the illustrated map is shown in the map view and as the art reference)
  const PALMS = []; for (let i = 0; i < 90; i++) { const r = ROADS[i % ROADS.length]; const horiz = r.w > r.h; const p = horiz ? { x: (i * 137) % WORLD.w, y: r.y + (i % 2 ? -26 : r.h + 26) } : { x: r.x + (i % 2 ? -26 : r.w + 26), y: (i * 151) % WORLD.h }; if (!ROADS.some((q) => p.x > q.x - 30 && p.x < q.x + q.w + 30 && p.y > q.y - 30 && p.y < q.y + q.h + 30 && q !== r) && !ROADS.some((q) => p.x > q.x && p.x < q.x + q.w && p.y > q.y && p.y < q.y + q.h)) PALMS.push(p) }
  const BUILD = []; for (let gx = 0; gx < 4; gx++) for (let gy = 0; gy < 4; gy++) {
    const xs = [0, 375, 975, 1575], ws = [225, 450, 450, 225], ys = [0, 325, 705, 1085], hs = [175, 230, 230, 175]
    BUILD.push({ x: xs[gx] + 20, y: ys[gy] + 20, w: ws[gx] - 40, h: hs[gy] - 40, c: ['#4a2443', '#3a2a5a', '#5a2a3a', '#2a4a4a'][(gx + gy) % 4] })
  }
  function drawCity(t) {
    const z = Math.max(0.55, Math.min(1.25, Math.min(VW, VH) / 720))
    const fx = W.foot ? W.px : car.x, fy = W.foot ? W.py : car.y
    const cx = Math.max(VW / 2 / z, Math.min(WORLD.w - VW / 2 / z, fx)), cy = Math.max(VH / 2 / z, Math.min(WORLD.h - VH / 2 / z, fy))
    ctx.fillStyle = '#24132a'; ctx.fillRect(0, 0, VW, VH)
    ctx.save(); ctx.translate(VW / 2, VH / 2); ctx.scale(z, z); ctx.translate(-cx, -cy)
    ctx.fillStyle = '#3d2a3f'; ctx.fillRect(0, 0, WORLD.w, WORLD.h) // lots
    BUILD.forEach((b) => { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(b.x + 10, b.y + 12, b.w, b.h); ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.fillStyle = 'rgba(255,200,120,.18)'; for (let i = 0; i < 6; i++) ctx.fillRect(b.x + 14 + (i % 3) * (b.w / 3), b.y + 14 + Math.floor(i / 3) * (b.h / 2.2), b.w / 5, b.h / 6) })
    ROADS.forEach((r) => { ctx.fillStyle = C.walk; ctx.fillRect(r.x - 12, r.y - 12, r.w + 24, r.h + 24) })
    ROADS.forEach((r) => { ctx.fillStyle = C.asphalt; ctx.fillRect(r.x, r.y, r.w, r.h) })
    ctx.fillStyle = C.gold; ROADS.forEach((r) => { if (r.w > r.h) for (let x = 0; x < r.w; x += 70) ctx.fillRect(r.x + x, r.y + r.h / 2 - 2, 36, 4); else for (let y = 0; y < r.h; y += 70) ctx.fillRect(r.x + r.w / 2 - 2, r.y + y, 4, 36) })
    // landmarks: the agency (north), the taco truck (west), the car lot (east)
    ctx.fillStyle = C.plum2; ctx.fillRect(760, 30, 280, 120); ctx.fillStyle = C.coral; ctx.fillRect(760, 30, 280, 30)
    ctx.fillStyle = C.cream; ctx.font = '900 22px system-ui'; ctx.textAlign = 'center'; ctx.fillText('QUOTE SHOP 408', 900, 54)
    ctx.fillStyle = C.teal; ctx.fillRect(120, 590, 90, 80); ctx.fillStyle = C.cream; ctx.fillRect(130, 600, 40, 24); ctx.font = '800 16px system-ui'; ctx.fillText('TACOS', 165, 660)
    ctx.fillStyle = '#2a1a2e'; ctx.fillRect(1595, 540, 190, 190); ctx.fillStyle = C.cream; ctx.font = '900 18px system-ui'; ctx.fillText('SUNSET AUTO CORRAL', 1690, 560)
    drawCarSprite(1660, 690, 110, true, 0); drawCarSprite(1720, 610, 80, false, 0)
    PALMS.forEach((p) => { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(p.x + 6, p.y + 8, 15, 0, 7); ctx.fill(); ctx.fillStyle = '#1f6b4f'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.ellipse(p.x + Math.cos(k) * 9, p.y + Math.sin(k) * 9, 13, 5, k, 0, 7); ctx.fill() } })
    // Don Memo and his truck; Boss Bird on the envelope
    ctx.font = '34px system-ui'; ctx.fillText('👨🏽‍🍳', STOPS.taco.walk.x - 30, STOPS.taco.walk.y - 30)
    if (!S.envelope && S.m >= 1) { ctx.fillStyle = C.cream; ctx.fillRect(ENVELOPE.x - 14, ENVELOPE.y - 8, 28, 18); drawPigeon(ENVELOPE.x + 26, ENVELOPE.y + 8, 34, true, t); marker(ENVELOPE.x, ENVELOPE.y + 16, 34, '✉️', 'Envelope (bonus)', false, t) }
    // pins
    const hot = target()
    for (const [k, s] of Object.entries(STOPS)) {
      const isHot = (hot[1] === 'city' && hot[2] === k) || (hot[1] !== 'city' && hot[1] && k === 'office')
      marker(s.x, s.y, 54, s.icon, s.label, isHot, t)
      if (W.foot || isHot) marker(s.walk.x, s.walk.y + 20, 30, '👣', 'Walk here', isHot && W.foot, t)
    }
    // the car (2.5D: a side-view sprite that flips and tilts as it turns) and Xime on foot
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(car.x, car.y + 8, 52, 14, 0, 0, 7); ctx.fill()
    if (!W.foot && Math.abs(car.v) > 30) { ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#fff3c0'; ctx.beginPath(); ctx.moveTo(car.x, car.y); ctx.arc(car.x, car.y, 150, car.a - 0.3, car.a + 0.3); ctx.fill(); ctx.restore() }
    drawCarSprite(car.x, car.y + 12, 110, Math.cos(car.a) < 0, Math.sin(car.a) * 0.18 * (Math.cos(car.a) < 0 ? -1 : 1))
    if (W.foot) drawXime(W.px, W.py, 80, P.face, !!W.moving, P.t)
    ctx.restore()
    // dusk wash
    const g = ctx.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, 'rgba(255,118,103,.10)'); g.addColorStop(1, 'rgba(71,202,183,.06)'); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH)
  }

  function drawTitle(t) {
    roomSize()
    const v = bgRoom(img.ext, () => { const g = ctx.createLinearGradient(0, 0, 0, RH); g.addColorStop(0, '#2b123d'); g.addColorStop(0.6, '#d0506e'); g.addColorStop(1, '#ffb070'); ctx.fillStyle = g; ctx.fillRect(0, 0, RW, RH); ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(RW * 0.7, RH * 0.62, RH * 0.2, 0, 7); ctx.fill() })
    ctx.restore()
    // Xime's full figure for the intro (big, left)
    const h = Math.min(VH * 0.82, VW * 0.9)
    const a = img.agent
    ctx.save(); ctx.globalAlpha = 0.96
    if (a) { const w = h * a.naturalWidth / a.naturalHeight; ctx.drawImage(a, Math.max(10, VW * 0.08), VH - h - VH * 0.04 + Math.sin(t * 1.6) * 4, w, h) }
    else drawXime(VW * 0.22, VH * 0.96, h, 1, false, t)
    ctx.restore(); void v
  }

  function drawMini() {
    const w = mini.width, h = mini.height, k = Math.min(w / WORLD.w, h / WORLD.h)
    mctx.fillStyle = C.plum; mctx.fillRect(0, 0, w, h)
    mctx.fillStyle = '#7d6a82'; ROADS.forEach((r) => mctx.fillRect(r.x * k, r.y * k, r.w * k, r.h * k))
    const hot = target()
    const pin = (x, y, icon, isHot) => { mctx.fillStyle = isHot ? C.teal : C.cream; mctx.beginPath(); mctx.arc(x * k, y * k, isHot ? 7 : 5, 0, 7); mctx.fill(); mctx.font = '10px system-ui'; mctx.textAlign = 'center'; mctx.fillText(icon, x * k, y * k - 9) }
    for (const [key, s] of Object.entries(STOPS)) pin(s.x, s.y, s.icon, (hot[1] === 'city' && hot[2] === key) || ((hot[1] === 'int' || hot[1] === 'ext') && key === 'office'))
    if (!S.envelope && S.m >= 1) pin(ENVELOPE.x, ENVELOPE.y, '✉️', false)
    const me = scene === 'city' ? (W.foot ? { x: W.px, y: W.py, a: -Math.PI / 2 } : car) : { x: STOPS.office.x, y: STOPS.office.y - 60, a: -Math.PI / 2 }
    mctx.save(); mctx.translate(me.x * k, me.y * k); mctx.rotate(me.a || 0); mctx.fillStyle = C.coral; mctx.beginPath(); mctx.moveTo(8, 0); mctx.lineTo(-6, -6); mctx.lineTo(-6, 6); mctx.fill(); mctx.restore()
  }

  function openMap() {
    if (modalOpen || scene === 'title') return
    openModal(`<div class="box" role="dialog" aria-label="Map"><h2>🗺️ Quote City</h2><canvas id="mapCanvas" width="900" height="630"></canvas>
      <p class="legend"><span>🏢 Agency (north)</span><span>🌮 Taco truck (west)</span><span>🚗 Car lot (east)</span><span>✉️ Bonus envelope</span><span>▶ You</span><span>◀ Next stop: ${esc(target()[0])}</span></p>
      <div class="row"><button type="button" class="next" autofocus>Close (M)</button></div></div>`, { center: true, esc: true, kind: 'map' })
    modal.querySelector('.next').onclick = closeModal
    const m = $('mapCanvas').getContext('2d'), k = 900 / WORLD.w
    if (img.map) { m.drawImage(img.map, 0, 0, 900, 630); m.fillStyle = 'rgba(49,23,44,.35)'; m.fillRect(0, 0, 900, 630) }
    else { m.fillStyle = '#3d2a3f'; m.fillRect(0, 0, 900, 630); m.fillStyle = '#7d6a82'; ROADS.forEach((r) => m.fillRect(r.x * k, r.y * k, r.w * k, r.h * k)) }
    const hot = target()
    const pin = (x, y, icon, label, isHot) => { m.fillStyle = isHot ? C.teal : C.cream; m.beginPath(); m.arc(x * k, y * k, 14, 0, 7); m.fill(); m.font = '20px system-ui'; m.textAlign = 'center'; m.fillText(icon, x * k, y * k + 7); m.font = '800 15px system-ui'; m.fillStyle = C.cream; m.strokeStyle = C.plum; m.lineWidth = 4; m.strokeText(label + (isHot ? ' ◀' : ''), x * k, y * k - 22); m.fillText(label + (isHot ? ' ◀' : ''), x * k, y * k - 22) }
    for (const [key, s] of Object.entries(STOPS)) pin(s.x, s.y, s.icon, s.label, (hot[1] === 'city' && hot[2] === key) || ((hot[1] === 'int' || hot[1] === 'ext') && key === 'office'))
    if (!S.envelope && S.m >= 1) pin(ENVELOPE.x, ENVELOPE.y, '✉️', 'Envelope', false)
  }

  // ───────────────────────── main loop ─────────────────────────
  let last = performance.now()
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now
    try {
      update(dt)
      if (scene === 'title') drawTitle(now / 1000)
      else if (scene === 'ext') drawExt(now / 1000)
      else if (scene === 'int') drawInt(now / 1000)
      else drawCity(now / 1000)
      if (scene !== 'title') drawMini()
    } catch (err) { console.error(err) }
    requestAnimationFrame(frame)
  }
  toTitle(); artStatus(); requestAnimationFrame(frame)

  // a small hook for automated play-tests (reads state, moves the player); not used by the game itself
  window.QC_TEST = {
    state: () => ({ scene, step: S.step, m: S.m, trust: S.trust, mistakes: S.mistakes, envelope: S.envelope, countdown: S.countdown, expired: S.expired, foot: W.foot, car: { ...car }, P: { ...P }, modal: modalOpen, near: near?.label || null, art: { ...artState } }),
    place: (x, y) => { if (scene === 'city') { if (W.foot) { W.px = x; W.py = y } else { car.x = x; car.y = y; car.v = 0 } } else { P.x = x; P.y = y } },
  }
})()
