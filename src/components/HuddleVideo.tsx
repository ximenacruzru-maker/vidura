// The Daily Huddle Report's one-day video (settings in src/lib/huddleVideo.ts): for the configured person only, when they
// open the page on the configured day inside the time window (checked as the page opens, so it never pops up over a
// page that was already open), once that day. It tries to play with sound; if the browser blocks that it plays muted with a
// "Tap for sound" button. Closing it (×, Esc or the backdrop) remembers the day in localStorage.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../auth'
import { HUDDLE_VIDEO, huddleVideoKey, huddleVideoToday, huddleVideoWindow } from '../lib/huddleVideo'
import clip from '../assets/huddle/shannon-huddle-2026-12-07.mp4'

const seen = (day: string) => { try { return localStorage.getItem(huddleVideoKey(day)) === '1' } catch { return false } }

export default function HuddleVideo() {
  // the person really signed in (not someone an owner is viewing as)
  const { realMe } = useAuth()
  const [day] = useState(huddleVideoToday)
  // decided once, as the page opens
  const [open, setOpen] = useState(() => !!realMe && realMe.user_id === HUDDLE_VIDEO.userId && huddleVideoWindow() && !seen(day))
  if (!open) return null
  return <VideoModal onClose={() => { try { localStorage.setItem(huddleVideoKey(day), '1') } catch { /* private mode */ } setOpen(false) }} />
}

function VideoModal({ onClose }: { onClose: () => void }) {
  const v = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(false)
  useEffect(() => {
    const el = v.current
    if (!el) return
    // with sound first; browsers that block that get muted autoplay plus the "Tap for sound" button
    el.muted = false
    el.play().catch(() => { el.muted = true; setMuted(true); el.play().catch(() => { /* the controls are there to start it */ }) })
  }, [])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k)
  }, [onClose])
  const sound = () => { const el = v.current; if (!el) return; el.muted = false; setMuted(false); el.play().catch(() => {}) }
  return createPortal(
    <div className="hv-bg" onClick={onClose}>
      <div className="hv" role="dialog" aria-modal="true" aria-label="Huddle video" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="hv-x" onClick={onClose} aria-label="Close video">×</button>
        <video ref={v} src={clip} autoPlay playsInline controls preload="auto" onVolumeChange={(e) => setMuted(e.currentTarget.muted)} />
        {muted && <button type="button" className="hv-sound" onClick={sound}>🔊 Tap for sound</button>}
      </div>
    </div>,
    document.body,
  )
}
