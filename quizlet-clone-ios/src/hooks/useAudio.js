import { useCallback, useRef } from 'react'

/**
 * Custom React hook for synthesizing audio sound triggers via Web Audio API.
 * Returns sound trigger functions: playCorrect, playWrong, playFlip, playClick, playVictory,
 * plus aliases: playSuccess, playError, playTick.
 */
export function useAudio() {
  const audioCtxRef = useRef(null)

  const getAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (AudioCtx) {
        audioCtxRef.current = new AudioCtx()
      }
    }
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {})
    }
    return audioCtxRef.current
  }, [])

  const playTone = useCallback((freq, duration, type = 'sine', gainVal = 0.15) => {
    try {
      const ctx = getAudioContext()
      if (!ctx) return

      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = type
      osc.frequency.setValueAtTime(freq, ctx.currentTime)

      gain.gain.setValueAtTime(gainVal, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + duration)
    } catch {
      // Ignore audio context autoplay policy restrictions
    }
  }, [getAudioContext])

  const playCorrect = useCallback(() => {
    try {
      playTone(523.25, 0.12, 'sine', 0.2) // C5
      setTimeout(() => playTone(659.25, 0.18, 'sine', 0.2), 80) // E5
    } catch {}
  }, [playTone])

  const playWrong = useCallback(() => {
    try {
      playTone(220, 0.15, 'sawtooth', 0.15) // A3
      setTimeout(() => playTone(174.61, 0.2, 'sawtooth', 0.15), 100) // F3
    } catch {}
  }, [playTone])

  const playFlip = useCallback(() => {
    try {
      playTone(400, 0.05, 'triangle', 0.1)
    } catch {}
  }, [playTone])

  const playClick = useCallback(() => {
    try {
      playTone(800, 0.03, 'sine', 0.08)
    } catch {}
  }, [playTone])

  const playVictory = useCallback(() => {
    try {
      playTone(523.25, 0.12, 'sine', 0.2) // C5
      setTimeout(() => playTone(659.25, 0.12, 'sine', 0.2), 100) // E5
      setTimeout(() => playTone(783.99, 0.12, 'sine', 0.2), 200) // G5
      setTimeout(() => playTone(1046.50, 0.3, 'sine', 0.25), 300) // C6
    } catch {}
  }, [playTone])

  return {
    playCorrect,
    playWrong,
    playFlip,
    playClick,
    playVictory,
    playSuccess: playCorrect,
    playError: playWrong,
    playTick: playClick,
  }
}
