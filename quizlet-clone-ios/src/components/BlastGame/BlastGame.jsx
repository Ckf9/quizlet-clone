import { useState, useRef, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion, useAnimation } from 'framer-motion'
import confetti from 'canvas-confetti'
import { useApp } from '../../context/AppContext'
import { useAudio } from '../../hooks/useAudio'
import Popover from '../shared/Popover'
import { useLongPress } from '../../hooks/useLongPress'

// ─── Game constants ────────────────────────────────────────────────────────────
const GAME_DURATION_MS  = 240_000   // four minute rounds
const MAX_ASTEROIDS     = 6        // simultaneous asteroids on screen
const MIN_CARDS         = 4        // deck requirement
const BASE_SPEED        = 1.35     // base px/frame
const SPEED_VARIANCE    = 0.75     // random speed variance
const ASTEROID_RADIUS   = 52       // logical pixels
const DEATH_MS          = 420      // correct-hit fade-out duration
const WRONG_FLASH_MS    = 380      // wrong-hit red flash duration
const WRONG_PENALTY_MS  = 3_000   // time penalty for wrong click
const UI_THROTTLE_MS    = 80       // React setState is throttled to this rate
const STAR_COUNT        = 90       // background star particles

// ─── Colour palettes for asteroids ────────────────────────────────────────────
const PALETTES = [
  { fill: '#4338CA', light: '#818CF8', glow: '#6366F1' },
  { fill: '#6D28D9', light: '#A78BFA', glow: '#8B5CF6' },
  { fill: '#BE185D', light: '#F472B6', glow: '#EC4899' },
  { fill: '#047857', light: '#34D399', glow: '#10B981' },
  { fill: '#B45309', light: '#FCD34D', glow: '#F59E0B' },
  { fill: '#B91C1C', light: '#FCA5A5', glow: '#EF4444' },
  { fill: '#0369A1', light: '#38BDF8', glow: '#06B6D4' },
]

// ─── Asteroid factory ──────────────────────────────────────────────────────────
function spawnAsteroid(card, W, H, paletteIdx, isTarget) {
  // Pick a random edge and spawn the asteroid just inside it, pointing inward
  const R     = ASTEROID_RADIUS
  const speed = BASE_SPEED + Math.random() * SPEED_VARIANCE
  const angle = Math.random() * Math.PI * 2
  const side  = Math.floor(Math.random() * 4)
  let x, y

  switch (side) {
    case 0:  x = R + Math.random() * (W - R * 2); y = R + 8;          break // top
    case 1:  x = W - R - 8; y = R + Math.random() * (H - R * 2);      break // right
    case 2:  x = R + Math.random() * (W - R * 2); y = H - R - 8;      break // bottom
    default: x = R + 8;     y = R + Math.random() * (H - R * 2);      break // left
  }

  return {
    id:         card.id,
    term:       card.term,
    isTarget,
    x, y,
    vx:         Math.cos(angle) * speed,
    vy:         Math.sin(angle) * speed,
    r:          R,
    palette:    PALETTES[paletteIdx % PALETTES.length],
    // Visual state flags
    dying:      false,
    dyingStart: 0,
    wrongFlash: 0,   // timestamp when wrong-flash started, 0 = not flashing
  }
}

// ─── Canvas text helper ────────────────────────────────────────────────────────
// Renders term text inside the asteroid circle, auto-truncating to fit.
function renderAsteroidLabel(ctx, text, cx, cy, r) {
  const maxW   = r * 1.52
  let   size   = 13

  ctx.font     = `600 ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
  let w        = ctx.measureText(text).width

  while (w > maxW && size > 6) {
    size -= 1
    ctx.font = `600 ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`
    w = ctx.measureText(text).width
  }

  ctx.fillStyle     = 'rgba(255,255,255,0.96)'
  ctx.textAlign     = 'center'
  ctx.textBaseline  = 'middle'
  ctx.fillText(text, cx, cy)
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function BlastGame() {
  const { deckId }  = useParams()
  const {
    getDeckById,
    getActiveCardsByDeckId,
    getBlastHighScore,
    recordBlastScore,
    markCardCorrect,
    markCardIncorrect,
  } = useApp()
  const { playSuccess, playError } = useAudio()
  const shakeControls = useAnimation()

  const deck     = getDeckById(deckId)
  const allCards = getActiveCardsByDeckId(deckId ?? '')
  const highScore = getBlastHighScore(deckId)

  // ── Mutable game state in refs — never trigger React re-renders ─────────────
  const canvasRef       = useRef(null)
  const containerRef    = useRef(null)
  const asteroidsRef    = useRef([])
  const cardPoolRef     = useRef([])      // shuffled cards not yet on screen
  const phaseRef        = useRef('idle')  // 'idle' | 'playing' | 'ended'
  const startTimeRef    = useRef(0)
  const penaltyMsRef    = useRef(0)       // accumulated wrong-click time deductions
  const scoreRef        = useRef(0)
  const rafRef          = useRef(null)
  const starsRef        = useRef([])
  const lastUITickRef   = useRef(0)

  // ── React state drives only the UI overlay (score/timer/def text) ───────────
  const [phase,      setPhase]      = useState('idle')
  const [score,      setScore]      = useState(0)
  const [timeLeft,   setTimeLeft]   = useState(240)
  const [definition, setDefinition] = useState('')
  const [finalScore, setFinalScore] = useState(0)
  const [newRecord,  setNewRecord]  = useState(false)
  
  // ── Popover State ──
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 })
  const definitionRef = useRef(null)

  const handleExpand = useCallback(() => {
    if (definitionRef.current) {
      const rect = definitionRef.current.getBoundingClientRect()
      setPopoverPos({ top: rect.bottom + 8, left: rect.left })
      setPopoverOpen(true)
    }
  }, [])

  const longPressHandlers = useLongPress(handleExpand, null, { shouldPreventDefault: true, delay: 400 })

  // ── Size the canvas to its container on mount and window resize ─────────────
  const syncCanvasSize = useCallback(() => {
    const canvas    = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    canvas.width  = container.clientWidth
    canvas.height = container.clientHeight

    // Regenerate stars to fill new dimensions
    starsRef.current = Array.from({ length: STAR_COUNT }, () => ({
      x:       Math.random() * canvas.width,
      y:       Math.random() * canvas.height,
      r:       Math.random() * 1.1 + 0.3,
      opacity: Math.random() * 0.5 + 0.08,
    }))
  }, [])

  useEffect(() => {
    syncCanvasSize()
    const ro = new ResizeObserver(syncCanvasSize)
    if (containerRef.current) ro.observe(containerRef.current)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(rafRef.current)
    }
  }, [syncCanvasSize])

  // ── Draw a single asteroid onto the canvas context ─────────────────────────
  function drawAsteroid(ctx, a, rafTimestamp, nowMs) {
    const { x, y, r, term, isTarget, palette, dying, dyingStart, wrongFlash } = a

    // Compute overall alpha (dying = fade out)
    let alpha = 1
    if (dying) {
      const t = nowMs - dyingStart
      alpha   = Math.max(0, 1 - t / DEATH_MS)
      if (alpha <= 0) return
    }

    const isFlashingWrong = wrongFlash > 0 && nowMs < wrongFlash + WRONG_FLASH_MS

    ctx.save()
    ctx.globalAlpha = alpha

    // ── Drop-shadow / glow ───────────────────────────────────────────────
    ctx.shadowBlur  = 8
    ctx.shadowColor = isFlashingWrong ? '#EF4444' : dying ? '#10B981' : palette.glow

    // ── Radial gradient body ─────────────────────────────────────────────
    const grad = ctx.createRadialGradient(
      x - r * 0.3, y - r * 0.3, 0,
      x,           y,           r,
    )
    if (isFlashingWrong) {
      // Red flash for wrong click
      const wp = Math.max(0, 1 - (nowMs - wrongFlash) / WRONG_FLASH_MS)
      grad.addColorStop(0, `rgba(252,165,165,${alpha})`)
      grad.addColorStop(1, `rgba(185,28,28,${alpha})`)
    } else if (dying) {
      // Green flash for correct
      grad.addColorStop(0, `rgba(110,231,183,${alpha})`)
      grad.addColorStop(1, `rgba(5,150,105,${alpha})`)
    } else {
      grad.addColorStop(0, palette.light)
      grad.addColorStop(1, palette.fill)
    }
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()

    // ── Rim stroke ───────────────────────────────────────────────────────
    ctx.shadowBlur  = 0
    ctx.strokeStyle = 'rgba(0,0,0,0.1)'
    ctx.lineWidth   = 1.2
    ctx.stroke()

    // ── Label text (skip during dying fade) ──────────────────────────────
    if (!dying) {
      renderAsteroidLabel(ctx, term, x, y, r)
    }

    ctx.restore()
  }

  // ── Render a complete frame ────────────────────────────────────────────────
  function renderFrame(rafTimestamp, nowMs) {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const W   = canvas.width
    const H   = canvas.height

    // ── Background ───────────────────────────────────────────────────────
    ctx.clearRect(0, 0, W, H)
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, '#F9FAFB')
    bg.addColorStop(1, '#E5E7EB')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // ── Stars ────────────────────────────────────────────────────────────
    ctx.fillStyle = '#9CA3AF'
    starsRef.current.forEach(s => {
      ctx.globalAlpha = s.opacity
      ctx.beginPath()
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.globalAlpha = 1

    // ── Asteroids ────────────────────────────────────────────────────────
    asteroidsRef.current.forEach(a => drawAsteroid(ctx, a, rafTimestamp, nowMs))
  }

  // ── Promote a random living asteroid to become the new target ─────────────
  function promoteNewTarget() {
    const living = asteroidsRef.current.filter(a => !a.dying && !a.isTarget)
    if (living.length === 0) return null

    const next = living[Math.floor(Math.random() * living.length)]
    asteroidsRef.current.forEach(a => { a.isTarget = (a.id === next.id) })

    const card = allCards.find(c => c.id === next.id)
    if (card) setDefinition(card.definition)
    return next
  }

  // ── Add a card from the pool as a new asteroid ────────────────────────────
  function spawnFromPool(W, H) {
    if (cardPoolRef.current.length === 0) {
      // Refill from cards not currently on screen
      const onScreen = new Set(asteroidsRef.current.map(a => a.id))
      cardPoolRef.current = allCards
        .filter(c => !onScreen.has(c.id))
        .sort(() => Math.random() - 0.5)
      if (cardPoolRef.current.length === 0) return
    }

    const card   = cardPoolRef.current.shift()
    const pIdx   = asteroidsRef.current.length % PALETTES.length
    const meteor = spawnAsteroid(card, W, H, pIdx, false)
    asteroidsRef.current.push(meteor)
  }

  // ── Correct-hit handler ────────────────────────────────────────────────────
  function handleCorrectHit(asteroid, clientX, clientY) {
    // 1. Cursor-exact confetti burst
    confetti({
      particleCount:  58,
      spread:         68,
      startVelocity: 30,
      origin: {
        x: clientX / window.innerWidth,
        y: clientY / window.innerHeight,
      },
      colors:  ['#4F46E5', '#10B981', '#F59E0B', '#EC4899', '#06B6D4'],
      scalar:  0.85,
      gravity: 1.1,
    })

    // 2. Screen shake via Framer Motion
    shakeControls.start({
      x:          [0, -7, 9, -6, 5, -3, 2, 0],
      y:          [0,  3, -4, 3, -2,  1, 0, 0],
      transition: { duration: 0.38, ease: 'easeInOut' },
    })

    // 3. Audio & Mastery
    playSuccess()
    markCardCorrect(asteroid.id)

    // 4. Mark asteroid dying, deactivate as target
    asteroid.dying     = true
    asteroid.dyingStart = Date.now()
    asteroid.isTarget  = false

    // 5. Score
    scoreRef.current++
    setScore(scoreRef.current)

    // 6. Immediately pick a new target from the surviving asteroids
    promoteNewTarget()

    // 7. After fade-out, remove and spawn a fresh one
    const canvas = canvasRef.current
    setTimeout(() => {
      asteroidsRef.current = asteroidsRef.current.filter(a => a.id !== asteroid.id)
      if (phaseRef.current === 'playing' && canvas) {
        spawnFromPool(canvas.width, canvas.height)
        // Safety: ensure there's always a target
        const hasTarget = asteroidsRef.current.some(a => a.isTarget && !a.dying)
        if (!hasTarget) promoteNewTarget()
      }
    }, DEATH_MS + 60)
  }

  // ── Wrong-hit handler ──────────────────────────────────────────────────────
  function handleWrongHit(asteroid) {
    playError()
    markCardIncorrect(asteroid.id)
    asteroid.wrongFlash = Date.now()
    penaltyMsRef.current += WRONG_PENALTY_MS
  }

  // ── Canvas click → collision detection ────────────────────────────────────
  function handleCanvasClick(e) {
    if (phaseRef.current !== 'playing') return

    const canvas = canvasRef.current
    if (!canvas) return

    const rect   = canvas.getBoundingClientRect()
    const scaleX = canvas.width  / rect.width
    const scaleY = canvas.height / rect.height
    const cx     = (e.clientX - rect.left) * scaleX
    const cy     = (e.clientY - rect.top)  * scaleY

    // Test in reverse render order (top-most visually = last in array)
    for (let i = asteroidsRef.current.length - 1; i >= 0; i--) {
      const a  = asteroidsRef.current[i]
      if (a.dying) continue

      const dx = a.x - cx
      const dy = a.y - cy
      if (dx * dx + dy * dy <= a.r * a.r) {
        a.isTarget
          ? handleCorrectHit(a, e.clientX, e.clientY)
          : handleWrongHit(a)
        return
      }
    }
  }

  // ── End game ───────────────────────────────────────────────────────────────
  function endGame() {
    phaseRef.current = 'ended'
    cancelAnimationFrame(rafRef.current)

    const final = scoreRef.current
    setFinalScore(final)
    setPhase('ended')
    setTimeLeft(0)

    const isNew = recordBlastScore(deckId, final)
    setNewRecord(isNew)
  }

  // ── Start / restart game ───────────────────────────────────────────────────
  function startGame() {
    const canvas = canvasRef.current
    if (!canvas) return
    const W = canvas.width
    const H = canvas.height

    // ── Reset all refs ───────────────────────────────────────────────────
    cancelAnimationFrame(rafRef.current)
    scoreRef.current      = 0
    penaltyMsRef.current  = 0
    asteroidsRef.current  = []
    lastUITickRef.current = 0

    // ── Build card pool ──────────────────────────────────────────────────
    const shuffled = [...allCards].sort(() => Math.random() - 0.5)
    cardPoolRef.current = [...shuffled]

    // ── Spawn initial asteroids ──────────────────────────────────────────
    const initialCount = Math.min(MAX_ASTEROIDS, allCards.length)
    for (let i = 0; i < initialCount; i++) {
      const card = cardPoolRef.current.shift()
      if (!card) break
      asteroidsRef.current.push(spawnAsteroid(card, W, H, i, false))
    }

    // ── Pick a random one as the first target ────────────────────────────
    if (asteroidsRef.current.length > 0) {
      const ti = Math.floor(Math.random() * asteroidsRef.current.length)
      asteroidsRef.current[ti].isTarget = true
      const tc = allCards.find(c => c.id === asteroidsRef.current[ti].id)
      setDefinition(tc?.definition ?? '')
    }

    // ── Reset UI state ───────────────────────────────────────────────────
    setScore(0)
    setTimeLeft(240)
    setFinalScore(0)
    setNewRecord(false)

    phaseRef.current  = 'playing'
    setPhase('playing')
    startTimeRef.current = Date.now()

    // ── RAF loop (closure reads only from refs — never stale) ────────────
    function loop(rafTimestamp) {
      if (phaseRef.current !== 'playing') return

      const nowMs   = Date.now()
      const elapsed = nowMs - startTimeRef.current + penaltyMsRef.current
      const remMs   = Math.max(0, GAME_DURATION_MS - elapsed)

      // ── Physics update ─────────────────────────────────────────────
      const cv = canvasRef.current
      if (cv) {
        const W2 = cv.width
        const H2 = cv.height
        asteroidsRef.current.forEach(a => {
          if (a.dying) return
          a.x += a.vx
          a.y += a.vy
          // Elastic bounce off all four walls
          if (a.x - a.r <= 0)   { a.vx =  Math.abs(a.vx); a.x = a.r }
          if (a.x + a.r >= W2)  { a.vx = -Math.abs(a.vx); a.x = W2 - a.r }
          if (a.y - a.r <= 0)   { a.vy =  Math.abs(a.vy); a.y = a.r }
          if (a.y + a.r >= H2)  { a.vy = -Math.abs(a.vy); a.y = H2 - a.r }
        })
      }

      // ── Render ────────────────────────────────────────────────────
      renderFrame(rafTimestamp, nowMs)

      // ── Throttled React state update ───────────────────────────────
      if (rafTimestamp - lastUITickRef.current > UI_THROTTLE_MS) {
        setTimeLeft(Math.ceil(remMs / 1000))
        lastUITickRef.current = rafTimestamp
      }

      // ── Check timer ────────────────────────────────────────────────
      if (remMs <= 0) {
        endGame()
        return
      }

      rafRef.current = requestAnimationFrame(loop)
    }

    rafRef.current = requestAnimationFrame(loop)
  }

  // ─── Guards ───────────────────────────────────────────────────────────────
  if (!deck) {
    return (
      <div className="text-center py-24 animate-fade-in">
        <p className="text-gray-400 text-sm">Deck not found.</p>
        <Link to="/" className="text-indigo-600 text-sm mt-3 inline-block hover:underline">
          Back Home
        </Link>
      </div>
    )
  }

  if (allCards.length < MIN_CARDS) {
    return (
      <div className="max-w-md mx-auto text-center py-24 animate-fade-in">
        <div className="text-4xl mb-3">💥</div>
        <p className="text-gray-600 font-medium">
          Need at least {MIN_CARDS} cards to play Blast.
        </p>
        <p className="text-gray-400 text-sm mt-1">
          This deck has {allCards.length} card{allCards.length !== 1 ? 's' : ''}.
        </p>
        <Link
          to={`/deck/${deckId}`}
          className="text-indigo-600 text-sm mt-4 inline-block hover:underline"
        >
          Back to Deck
        </Link>
      </div>
    )
  }

  // ─── Game-over screen ─────────────────────────────────────────────────────
  if (phase === 'ended') {
    return (
      <div className="max-w-sm mx-auto text-center py-14 animate-slide-up">
        <div className="text-5xl mb-4">💥</div>
        <h2 className="text-2xl font-bold text-gray-900">Time's Up!</h2>
        <p className="text-sm text-gray-500 mt-1">{deck.title}</p>

        <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-card p-7">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-1">Score</p>
          <div className="text-6xl font-black text-gray-900 tabular-nums leading-none">
            {finalScore}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {finalScore === 1 ? '1 correct hit' : `${finalScore} correct hits`}
          </p>

          {newRecord && (
            <div className="mt-3 flex items-center justify-center gap-1.5">
              <span className="text-sm font-bold text-amber-500">
                🏆 New personal record!
              </span>
            </div>
          )}
          {!newRecord && highScore !== null && highScore > 0 && (
            <p className="text-[11px] text-gray-400 mt-2">
              Best: <span className="font-semibold text-gray-600">{highScore} pts</span>
            </p>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={startGame}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors shadow-sm"
          >
            Play Again
          </button>
          <Link
            to={`/deck/${deckId}`}
            className="w-full border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold py-2.5 rounded-xl text-sm text-center transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  // ─── Main game view ───────────────────────────────────────────────────────
  const isPlaying   = phase === 'playing'
  const urgentTimer = isPlaying && timeLeft <= 10

  return (
    <div className="animate-fade-in">

      {/* ── Stats strip above arena ────────────────────────────── */}
      <div className="flex items-center justify-between mb-3 px-1">
        <div>
          {isPlaying ? (
            <p className="text-xs text-gray-500 font-medium">
              Click the asteroid that matches the definition below
            </p>
          ) : (
            <p className="text-xs text-gray-500">
              {deck.title} · {allCards.length} cards
            </p>
          )}
        </div>
        {highScore !== null && (
          <p className="text-[11px] text-gray-400">
            Best:{' '}
            <span className="font-bold text-amber-500">{highScore} pts</span>
          </p>
        )}
      </div>

      {/* ── Canvas arena ────────────────────────────────────────── */}
      <motion.div
        animate={shakeControls}
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl select-none border border-gray-200"
        style={{ height: '460px' }}
      >
        {/* The canvas — game renders here */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full"
          onClick={handleCanvasClick}
          style={{ cursor: isPlaying ? 'crosshair' : 'default' }}
        />

        {/* ── Definition overlay (during play) ────────────────── */}
        {isPlaying && (
          <div className="absolute inset-x-0 top-0 p-3.5 flex items-start justify-between gap-3 pointer-events-none">
            {/* Definition card */}
            <div className="flex-1 min-w-0 bg-white/90 backdrop-blur-md rounded-xl px-4 py-2.5 border border-gray-200 shadow-sm pointer-events-auto">
              <p className="text-[9px] font-bold text-gray-500 uppercase tracking-widest mb-1">
                Find the term for:
              </p>
              <p 
                ref={definitionRef}
                {...longPressHandlers}
                onDoubleClick={handleExpand}
                className="text-gray-900 text-xs sm:text-sm md:text-base font-bold leading-snug line-clamp-3 select-none cursor-pointer"
              >
                {definition}
              </p>
            </div>

            {/* Score + Timer */}
            <div className="shrink-0 flex flex-col items-end gap-0 bg-white/90 backdrop-blur-md rounded-xl px-3.5 py-2 border border-gray-200 shadow-sm">
              <span
                className={[
                  'text-3xl font-black tabular-nums leading-none transition-colors',
                  urgentTimer ? 'text-red-500' : 'text-gray-900',
                ].join(' ')}
              >
                {timeLeft}s
              </span>
              <span className="text-xs text-gray-500 font-bold mt-0.5">
                {score} pts
              </span>
            </div>
          </div>
        )}

        {/* ── Idle overlay (pre-game) ──────────────────────────── */}
        {phase === 'idle' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5">
            {/* Background is already the canvas (dark space) */}
            <div className="text-center">
              <div className="text-5xl mb-3 select-none">💥</div>
              <h2 className="text-2xl font-bold text-gray-900 tracking-tight">Blast</h2>
              <p className="text-gray-600 text-sm mt-1.5 max-w-xs mx-auto leading-relaxed">
                240 seconds. Asteroids carry terms. A definition appears at the top.
                Destroy the right one.
              </p>
              {highScore !== null && (
                <p className="text-amber-400 text-xs font-bold mt-2">
                  🏆 Your best: {highScore} pts
                </p>
              )}
            </div>

            <button
              onClick={startGame}
              className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold text-base px-9 py-3 rounded-2xl transition-all duration-150 shadow-[0_4px_28px_rgba(79,70,229,0.55)]"
            >
              START
            </button>

            <p className="text-gray-400 text-[11px] tracking-wide">
              Wrong clicks cost 3 seconds
            </p>
          </div>
        )}
      </motion.div>

      {/* ── Instructions strip below arena ─────────────────────── */}
      {isPlaying && (
        <div className="mt-2.5 flex items-center justify-center gap-4 text-[10px] text-gray-500">
          <span>Wrong click = −3 seconds</span>
        </div>
      )}

      {/* ── Popover ──────────────────────────────────────────────────────────── */}
      <Popover 
        isOpen={popoverOpen} 
        onClose={() => setPopoverOpen(false)} 
        text={definition} 
        position={popoverPos} 
      />

    </div>
  )
}
