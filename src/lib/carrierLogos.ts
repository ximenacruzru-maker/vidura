// Logos for the agency's carriers and wholesalers, kept with the app (Agency Passwords shows them on each login card).
// A login gets a logo when its name starts with one of these names (case, spaces and punctuation don't matter).
import access180 from '../assets/carriers/access180.webp'
import americanModern from '../assets/carriers/american-modern.webp'
import btis from '../assets/carriers/btis.webp'
import coterie from '../assets/carriers/coterie.webp'
import delos from '../assets/carriers/delos.webp'
import hiscox from '../assets/carriers/hiscox.webp'
import jcTaylor from '../assets/carriers/jc-taylor.webp'
import next from '../assets/carriers/next.webp'
import pie from '../assets/carriers/pie.webp'
import usg from '../assets/carriers/usg.webp'

const LOGOS: [string, string][] = [
  ['access180', access180], ['accessone80', access180], ['americanmodern', americanModern], ['btis', btis], ['coterie', coterie], ['delos', delos],
  ['hiscox', hiscox], ['jctaylor', jcTaylor], ['next', next], ['pieinsurance', pie], ['usg', usg], ['usginsurance', usg],
]
const tight = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** the logo for a login, by its name (null when there's none) */
export function carrierLogo(name: string): string | null {
  const n = tight(name)
  const hit = LOGOS.find(([k]) => n === k || (n.startsWith(k) && (k.length >= 5 || n.length <= k.length + 12)))
  return hit ? hit[1] : null
}
