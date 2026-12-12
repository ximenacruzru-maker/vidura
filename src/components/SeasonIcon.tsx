// An emoji that becomes a hand-painted ornament while the Christmas theme is on (Bonus Wheel, goals, Agency Resources,
// HR / Licensing, the focus board). Every other theme keeps the emoji exactly as before.
import type { ReactNode } from 'react'
import { useTheme } from '../lib/theme'
import { EMOJI_ART, XMAS_ART, type XmasArt } from '../lib/xmasArt'

export function SeasonIcon({ art, emoji, size = '1.25em', className }: { art: XmasArt; emoji: ReactNode; size?: string; className?: string }) {
  const theme = useTheme()
  if (theme !== 'christmas') return <>{emoji}</>
  return <img className={'xm-art' + (className ? ' ' + className : '')} src={XMAS_ART[art]} alt="" aria-hidden="true" style={{ width: size, height: size }} />
}

/** An emoji that turns into its ornament in the Christmas theme when lib/xmasArt.ts has one for it. */
export function SeasonEmoji({ e, size }: { e: string; size?: string }) {
  const art = EMOJI_ART[e]
  return art ? <SeasonIcon art={art} emoji={e} size={size} /> : <>{e}</>
}
