// The 2026 holiday logo (the garland, the Declara lettering and the team's coffee cups) stands in for the usual logo in
// every theme through Dec 31, Pacific time. From Jan 1 the regular logos come back by themselves.
import square from '../assets/christmas/holiday-logo.webp'
import wordmark from '../assets/christmas/holiday-wordmark.webp'
import { todayPacific } from './format'

export const HOLIDAY_LOGO_LAST_DAY = '2026-12-31'
export const HOLIDAY_LOGO = square
/** the Declara lettering alone, for the phone's top bar where the full logo would be too small to read */
export const HOLIDAY_WORDMARK = wordmark
export function holidayLogoOn(day = todayPacific()) { return day <= HOLIDAY_LOGO_LAST_DAY }
