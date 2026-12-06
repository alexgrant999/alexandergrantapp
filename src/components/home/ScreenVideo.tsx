'use client'
import { useEffect, useRef, useState } from 'react'

type ScreenVideoProps = {
  slug: string
  label: string
}

// A product screen recording that plays while it is on screen, never under reduced motion, with a worded Play and Pause control.
export function ScreenVideo({ slug, label }: ScreenVideoProps) {
  const ref = useRef<HTMLVideoElement>(null)
  const [poster, setPoster] = useState<string>()
  const [failed, setFailed] = useState(false)
  const [inView, setInView] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const video = ref.current
    if (!video) return

    // Fetch the poster one screen ahead, so it costs nothing until the reader is close.
    const nearby = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      nearby.disconnect()
      const src = `/videos/${slug}.jpg`
      const img = new Image()
      img.onload = () => setPoster(src)
      img.onerror = () => setFailed(true)
      img.src = src
    }, { rootMargin: '100% 0px' })

    const visible = new IntersectionObserver(([entry]) => {
      setInView(entry.intersectionRatio >= 0.4)
    }, { threshold: [0, 0.4] })

    nearby.observe(video)
    visible.observe(video)
    return () => {
      nearby.disconnect()
      visible.disconnect()
    }
  }, [slug])

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const stopIfReduced = () => {
      if (reducedMotion.matches) setStopped(true)
    }
    stopIfReduced()
    reducedMotion.addEventListener('change', stopIfReduced)
    return () => reducedMotion.removeEventListener('change', stopIfReduced)
  }, [])

  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (inView && !stopped) video.play().catch(() => {})
    else video.pause()
  }, [inView, stopped])

  function toggle() {
    if (playing) {
      setStopped(true)
      return
    }
    setStopped(false)
    ref.current?.play().catch(() => {})
  }

  if (failed) return null

  return (
    <div className="screen">
      <video
        ref={ref}
        src={`/videos/${slug}.mp4`}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        width={1280}
        height={800}
        aria-label={`${label}, product video`}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      <button type="button" className="screen-toggle" onClick={toggle}>
        {playing ? 'Pause' : 'Play'}<span className="sr-only"> the {label} video</span>
      </button>
    </div>
  )
}
