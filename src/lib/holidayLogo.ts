// The 2026 holiday logo (the gingerbread man, garland, Declara lettering, snowman and the team's named coffee cups) stands in for the usual logo in
// every theme through Dec 31, Pacific time. From Jan 1 the regular logos come back by themselves.
import banner from '../assets/christmas/holiday-logo.webp'
import { todayPacific } from './format'

export const HOLIDAY_LOGO_LAST_DAY = '2026-12-31'
/** the full banner, 840×360 */
export const HOLIDAY_LOGO = banner
export function holidayLogoOn(day = todayPacific()) { return day <= HOLIDAY_LOGO_LAST_DAY }
