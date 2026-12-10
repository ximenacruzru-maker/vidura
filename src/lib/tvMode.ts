// TV mode for a board (Team Space, the Daily Huddle Report): the menu and top bar hidden and the page full screen, for
// the big screen in the office. Esc, or leaving full screen, ends it. A board can start in TV mode from its link
// (Team Space: #/team?tv=1), so a smart TV's bookmark opens straight onto the board.
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

export function useTvMode(initial = false) {
  const [tv, setTv] = useState(initial)
  useEffect(() => {
    document.body.classList.toggle('tv', tv)
    if (tv && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {})
    if (!tv && document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    const off = () => { if (!document.fullscreenElement) setTv(false) }
    document.addEventListener('fullscreenchange', off)
    return () => { document.removeEventListener('fullscreenchange', off); document.body.classList.remove('tv') }
  }, [tv])
  return [tv, setTv] as const
}

/** In TV mode, size a board so all of it fits on the screen at once and fills it (a TV remote can't scroll): the board
 *  is zoomed (down when it's taller than the screen, up when there's room, so it reads from across the office) and
 *  widened or narrowed to match, so it fills the screen edge to edge. Runs again when the window changes size (a TV
 *  browser going full screen) and whenever `key` changes (the board's data refreshing). */
export function useFitToScreen(ref: RefObject<HTMLElement | null>, on: boolean, key: unknown) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const clear = () => { el.style.removeProperty('zoom'); el.style.removeProperty('width'); el.style.removeProperty('min-height') }
    if (!on) { clear(); return }
    let raf = 0
    const fit = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        clear()
        el.style.setProperty('min-height', '0px') // measure the board's own height, not the screen-high minimum
        const vw = document.documentElement.clientWidth, vh = window.innerHeight
        const set = (z: number) => { el.style.setProperty('zoom', String(z)); el.style.setProperty('width', `${vw / z}px`) }
        const height = () => el.getBoundingClientRect().height
        // the board reflows as its width changes, so settle in a few passes, then make sure it isn't taller than the screen
        let z = 1
        for (let i = 0; i < 6; i++) {
          const h = height(), next = Math.min(2, Math.max(0.4, z * (vh / h)))
          if (Math.abs(next - z) < 0.004) break
          z = next; set(z)
        }
        for (let i = 0; i < 8 && height() > vh + 1; i++) { z = Math.max(0.4, z * 0.97); set(z) }
        el.style.setProperty('min-height', `${vh / z}px`)
      })
    }
    fit()
    const late = window.setTimeout(fit, 1500) // after images and fonts settle
    window.addEventListener('resize', fit)
    return () => { cancelAnimationFrame(raf); window.clearTimeout(late); window.removeEventListener('resize', fit); clear() }
  }, [ref, on, key])
}
