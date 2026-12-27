'use client'
import { useEffect, useRef, useState } from 'react'
import { trackEvent } from '@/lib/track'

/** The presenter at the top of a landing page. Starts silent with captions, and starts again from the top when the visitor asks for sound. */
export function LandingVideo({ slug }: { slug: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [sound, setSound] = useState(false)
  const [caption, setCaption] = useState('')

  useEffect(() => {
    // React does not write the muted attribute, and a browser refuses to autoplay without it.
    const video = ref.current
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    video.muted = true
    video.play().catch(() => {})
  }, [])

  useEffect(() => {
    // The browser draws captions too small to read at this size, so the words are read off the track and set under the picture.
    const track = ref.current?.textTracks[0]
    if (!track) return
    track.mode = 'hidden'
    const show = () => setCaption((track.activeCues?.[0] as VTTCue | undefined)?.text ?? '')
    track.addEventListener('cuechange', show)
    return () => track.removeEventListener('cuechange', show)
  }, [])

  function playWithSound() {
    const video = ref.current
    if (!video) return
    trackEvent('video_sound')
    video.muted = false
    video.currentTime = 0
    setSound(true)
    video.play().catch(() => {})
  }

  return (
    <div className="lp-video">
      <div className="lp-video-frame">
        <video ref={ref} src={`/presenter/${slug}.mp4`} poster={`/presenter/${slug}.jpg`} muted={!sound} controls={sound} playsInline preload="metadata" width={1280} height={720} aria-label="A short message from an AI version of Alex">
          <track kind="captions" src={`/presenter/${slug}.vtt`} srcLang="en" label="English" />
        </video>
        <span className="lp-video-tag">AI version of Alex</span>
        {!sound && (
          <button type="button" className="lp-video-play" onClick={playWithSound}>
            <span>Play with sound</span>
          </button>
        )}
      </div>
      <p className="lp-video-caption" aria-hidden="true">{caption}</p>
    </div>
  )
}
