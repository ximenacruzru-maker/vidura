// The Christmas theme's hand-painted art (moodboard 106, src/assets/christmas/MANIFEST.md): transparent 128px ornaments
// that stand in for the outline menu icons and the most visible emoji while the Christmas theme is on.
import book from '../assets/christmas/icon-book.webp'
import dollar from '../assets/christmas/icon-dollar.webp'
import executive from '../assets/christmas/icon-executive.webp'
import game from '../assets/christmas/icon-game.webp'
import pulse from '../assets/christmas/icon-pulse.webp'
import renew from '../assets/christmas/icon-renew.webp'
import reports from '../assets/christmas/icon-reports.webp'
import sales from '../assets/christmas/icon-sales.webp'
import service from '../assets/christmas/icon-service.webp'
import settings from '../assets/christmas/icon-settings.webp'
import signout from '../assets/christmas/icon-signout.webp'
import star from '../assets/christmas/icon-star.webp'
import tickets from '../assets/christmas/icon-tickets.webp'
import today from '../assets/christmas/icon-today.webp'
import training from '../assets/christmas/icon-training.webp'
import wheel from '../assets/christmas/icon-wheel.webp'
import snowman from '../assets/christmas/mascot-snowman.webp'

/** every ornament by its file name (icon-<name>.webp), plus the snowman */
export const XMAS_ART = { book, dollar, executive, game, pulse, renew, reports, sales, service, settings, signout, star, tickets, today, training, wheel, snowman }
export type XmasArt = keyof typeof XMAS_ART

/** The menu's outline icons (components/icons.tsx) → their ornament. The four without an ornament of their own borrow
 *  the nearest one: Team Space and Protégés the star, Checks & Cash the money bag, Licensing the scroll, the Sales
 *  Flowchart the compass. Small controls (search, chevron, refresh, lock, compare, chat, AI) keep their outline icon. */
export const ICON_ART: Partial<Record<string, XmasArt>> = {
  today: 'today', tickets: 'tickets', executive: 'executive', sales: 'sales', reports: 'reports', service: 'service', book: 'book',
  renew: 'renew', training: 'training', settings: 'settings', logout: 'signout', dollar: 'dollar', pulse: 'pulse', game: 'game',
  proteges: 'star', cash: 'dollar', licensing: 'reports', flow: 'wheel',
}

/** The most visible emoji → their ornament (quests, trophies, the wheel, the Resources and HR tiles). Emoji with no
 *  matching ornament stay emoji. */
export const EMOJI_ART: Record<string, XmasArt> = {
  '🎡': 'wheel', '🏆': 'sales', '⭐': 'star', '💥': 'sales', '👾': 'game', '📞': 'pulse', '💵': 'dollar', '💰': 'dollar', '🏦': 'executive', '📝': 'reports',
  '🔑': 'book', '📄': 'reports', '🏢': 'wheel', '🎯': 'star', '📚': 'training', '💬': 'tickets', '🖥️': 'settings',
  '🪪': 'reports', '🗂️': 'book', '⚖️': 'executive', '⏱️': 'pulse', '👥': 'star', '🧾': 'tickets',
  '🎄': 'star', '🎁': 'service', '⛄': 'snowman',
}
