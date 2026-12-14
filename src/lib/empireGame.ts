// Luxury Empire: Entrepreneur Life — the city game, built from the Godot greybox the agency handed over
// (LuxuryEmpire/world.gd) and drawn with three.js so it runs in the browser. A pink city of nine buildings on a road grid;
// walk or drive, step inside a building and buy it (the airport flies you between Rose City and Paris instead), and
// every business you own pays $150 every 10 seconds. It's a game: the cash is pretend, and nothing changes in Declara.
// What you own is saved to your login (the declara_empire_v1 item, synced like the other declara_ items).
import * as THREE from 'three'

export const SAVE_KEY = 'declara_empire_v1'
export type Key = 'w' | 's' | 'a' | 'd'
export type Action = 'e' | 'f' | 'b' | 'x' | 't' | 'r'
export interface Hud { destination: string; cash: number; businesses: number; notice: string; inside: string | null; driving: boolean; near: string | null; canDrive: boolean }
interface Loc { name: string; cost: number; pos: THREE.Vector3 }
interface Save { cash: number; businesses: Record<string, number>; destination: string }

const NAMES = ['Starter Home', 'Rose Cafe', 'Insurance Agency', 'Corporate HQ', 'Designer Boutique', 'Car Dealership', 'International Airport', 'Digital Studio', 'Luxury Mansion']
const COSTS = [0, 4000, 5000, 9000, 2000, 8000, 650, 1500, 120000]
const COLORS = ['#FF69B4', '#DC143C', '#9370DB'] // hot pink, crimson, medium purple
const HELP = 'WASD move | E interact | F drive | T theme | R work | X exit interior'

function load(): Save {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null')
    if (d && typeof d === 'object') return { cash: Math.trunc(Number(d.cash ?? 10000)) || 0, businesses: d.businesses && typeof d.businesses === 'object' ? d.businesses : {}, destination: String(d.destination || 'Rose City') }
  } catch { /* first visit, or storage blocked */ }
  return { cash: 10000, businesses: {}, destination: 'Rose City' }
}

function block(parent: THREE.Object3D, pos: [number, number, number], size: [number, number, number], color: string) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshLambertMaterial({ color }))
  m.position.set(...pos); m.castShadow = true; m.receiveShadow = true
  parent.add(m)
  return m
}

/** a sign that always faces the camera, like Godot's billboard Label3D (white text, dark outline) */
function sign(parent: THREE.Object3D, pos: THREE.Vector3, words: string) {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, font = '600 64px system-ui, sans-serif'
  x.font = font
  const w = Math.ceil(x.measureText(words).width) + 40, h = 100
  c.width = w; c.height = h
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'
  x.lineWidth = 12; x.strokeStyle = '#000'; x.strokeText(words, w / 2, h / 2)
  x.fillStyle = '#fff'; x.fillText(words, w / 2, h / 2)
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }))
  s.scale.set(w * 0.018, h * 0.018, 1); s.position.copy(pos)
  parent.add(s)
  return s
}

/** free a group's meshes, materials and sign textures */
function dispose(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const mat = m.material as (THREE.Material & { map?: THREE.Texture | null }) | undefined
    if (mat) { mat.map?.dispose(); mat.dispose() }
  })
}

export function startEmpire(host: HTMLElement, onHud: (h: Hud) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.shadowMap.enabled = true
  host.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#eac9dc')
  scene.add(new THREE.AmbientLight('#ffffff', 0.8 * Math.PI * 0.55))
  const sun = new THREE.DirectionalLight('#ffffff', Math.PI * 0.75)
  sun.position.set(-30, 60, 30); sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 200 })
  sun.shadow.mapSize.set(2048, 2048)
  scene.add(sun)
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 400)

  // the city: grass, a 3×3 road grid and nine buildings with windows, a door and a sign
  block(scene, [0, -0.25, 0], [120, 0.5, 120], '#b4bba7')
  for (const x of [-24, 0, 24]) block(scene, [x, 0.01, 0], [7, 0.04, 110], '#45434d')
  for (const z of [-24, 0, 24]) block(scene, [0, 0.03, z], [110, 0.04, 7], '#45434d')
  const locations: Loc[] = NAMES.map((name, i) => {
    const p = new THREE.Vector3(-36 + (i % 3) * 24, 0, -36 + Math.floor(i / 3) * 24), h = 5 + (i % 3) * 2
    block(scene, [p.x, h / 2, p.z], [12, h, 12], i % 2 === 0 ? '#f2dce4' : '#d9c6e9')
    for (let j = 0; j < 3; j++) block(scene, [p.x - 4 + j * 4, h - 1, p.z + 6.03], [2.6, 1.3, 0.1], '#586b85')
    block(scene, [p.x, 1.5, p.z + 6.08], [2.5, 3, 0.15], '#6c405d')
    sign(scene, new THREE.Vector3(p.x, h + 1, p.z + 6), name)
    return { name, cost: COSTS[i], pos: p.clone().add(new THREE.Vector3(0, 0, 8)) }
  })

  // you, and your car
  const player = new THREE.Group(); scene.add(player); player.position.set(0, 0, 8)
  const outfit = block(player, [0, 1, 0], [0.65, 0.95, 0.4], COLORS[0]).material as THREE.MeshLambertMaterial
  block(player, [0, 1.72, 0], [0.45, 0.48, 0.42], '#c99472')
  block(player, [0, 1.55, 0.23], [0.52, 0.8, 0.2], '#432b29')
  for (const x of [-0.18, 0.18]) block(player, [x, 0.32, 0], [0.22, 0.65, 0.25], '#6e4657')
  const car = new THREE.Group(); scene.add(car); car.position.set(3, 0, 8)
  const paint = block(car, [0, 0.55, 0], [1.9, 0.65, 3.8], COLORS[0]).material as THREE.MeshLambertMaterial
  block(car, [0, 1.05, 0.2], [1.5, 0.55, 1.7], '#41465c')
  for (const x of [-0.95, 0.95]) for (const z of [-1.2, 1.2]) block(car, [x, 0.35, z], [0.35, 0.65, 0.7], '#24212a')

  const save = load()
  let { cash, destination } = save
  const businesses = save.businesses
  let driving = false, theme = 0, inside: Loc | null = null, room: THREE.Group | null = null, notice = HELP, elapsed = 0
  const returnPos = new THREE.Vector3()
  const held = new Set<Key>()
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ cash, businesses, destination })) } catch { /* storage blocked */ } }

  const nearLoc = () => (inside || driving ? null : locations.find((l) => player.position.distanceTo(l.pos) < 4) || null)
  let last = ''
  const hud = () => {
    const near = nearLoc(), h: Hud = { destination, cash, businesses: Object.keys(businesses).length, notice, inside: inside?.name || null, driving, near: near?.name || null, canDrive: driving || (!inside && player.position.distanceTo(car.position) < 4) }
    const k = JSON.stringify(h)
    if (k !== last) { last = k; onHud(h) }
  }

  function enterRoom(loc: Loc) {
    inside = loc; returnPos.copy(player.position)
    room = new THREE.Group(); room.position.set(80, 0, 0); scene.add(room)
    block(room, [0, -0.1, 0], [10, 0.2, 10], '#f5e6df')
    block(room, [0, 2, -5], [10, 4, 0.3], '#d7b4cf')
    block(room, [-5, 2, 0], [0.3, 4, 10], '#e4cbdc')
    block(room, [0, 0.6, -2], [4, 1.2, 1.2], '#e8b6c9')
    sign(room, new THREE.Vector3(0, 3, -3), loc.name)
    player.position.set(80, 0, 3)
    notice = `${loc.name} | B purchase / travel ($${loc.cost}) | X exit`
  }

  function act(a: Action) {
    if (a === 't') { theme = (theme + 1) % 3; outfit.color.set(COLORS[theme]); paint.color.set(COLORS[theme]) }
    else if (a === 'f') {
      if (inside) return
      if (driving) { player.position.copy(car.position).add(new THREE.Vector3(2, 0, 0)); player.visible = true; driving = false }
      else if (player.position.distanceTo(car.position) < 4) { player.visible = false; driving = true }
    } else if (a === 'e') {
      if (inside) return
      const loc = nearLoc()
      if (loc) enterRoom(loc)
    } else if (a === 'r') { cash += 250 + Object.keys(businesses).length * 100; notice = 'Completed a virtual client project. Income received.' }
    else if (a === 'x') {
      if (inside && room) { inside = null; player.position.copy(returnPos); scene.remove(room); dispose(room); room = null; notice = 'Returned to city.' }
    } else if (a === 'b') {
      if (inside) {
        const loc = inside
        if (cash >= loc.cost && !(loc.name in businesses)) {
          cash -= loc.cost
          if (loc.name === 'International Airport') destination = destination === 'Rose City' ? 'Paris' : 'Rose City'
          else businesses[loc.name] = loc.cost
          notice = 'Transaction completed.'
        } else notice = 'Already owned or insufficient funds.'
      }
    }
    persist(); hud()
  }

  const fwd = new THREE.Vector3(), back = new THREE.Vector3(), clock = new THREE.Clock()
  let raf = 0
  const frame = () => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, clock.getDelta()), actor = driving ? car : player
    const turn = (held.has('a') ? 1 : 0) - (held.has('d') ? 1 : 0), go = (held.has('w') ? 1 : 0) - (held.has('s') ? 1 : 0)
    actor.rotation.y += turn * 2.2 * dt
    back.set(Math.sin(actor.rotation.y), 0, Math.cos(actor.rotation.y)); fwd.copy(back).negate()
    actor.position.addScaledVector(fwd, go * dt * (driving ? 14 : 5))
    actor.position.x = inside ? THREE.MathUtils.clamp(actor.position.x, 76, 84) : THREE.MathUtils.clamp(actor.position.x, -55, 55)
    actor.position.z = inside ? THREE.MathUtils.clamp(actor.position.z, -4, 4) : THREE.MathUtils.clamp(actor.position.z, -55, 55)
    camera.position.copy(actor.position).addScaledVector(back, 7).add(new THREE.Vector3(0, 4, 0))
    camera.lookAt(actor.position.x, actor.position.y + 1, actor.position.z)
    elapsed += dt
    if (elapsed >= 10) { elapsed = 0; cash += Object.keys(businesses).length * 150; persist() }
    hud()
    renderer.render(scene, camera)
  }

  const size = () => { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix() }
  const ro = new ResizeObserver(size); ro.observe(host); size()
  frame(); hud()

  return {
    press(k: Key, down: boolean) { if (down) held.add(k); else held.delete(k) },
    act,
    stop() {
      cancelAnimationFrame(raf); ro.disconnect(); persist()
      dispose(scene)
      renderer.dispose(); renderer.domElement.remove()
    },
  }
}
