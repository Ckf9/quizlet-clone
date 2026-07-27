import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import { useAudio } from '../../hooks/useAudio'
import { triggerVictoryConfetti } from '../../utils/confetti'
import Popover from '../shared/Popover'
import { useLongPress } from '../../hooks/useLongPress'

// ─── Constants ─────────────────────────────────────────────────────────────────
// Max pairs shown per round regardless of deck size (keeps grid manageable)
const MAX_PAIRS       = 6
const MIN_PAIRS       = 3   // minimum cards required to play

// How long the "wrong match" shake + red-tint lasts
const SHAKE_DURATION_MS = 700

// ─── Tile factory ──────────────────────────────────────────────────────────────
/**
 * Builds a flat, shuffled array of tile objects from sampled card pairs.
 * Each pair produces two tiles with the same pairId:
 *   - type 'term'  → shows the card's term
 *   - type 'def'   → shows the card's definition
 */
function buildTiles(cards, pairCount) {
  const sample = [...cards]
    .sort(() => Math.random() - 0.5)
    .slice(0, pairCount)

  const tiles = []
  sample.forEach(card => {
    tiles.push({ id: `t-${card.id}`, pairId: card.id, text: card.term,       type: 'term' })
    tiles.push({ id: `d-${card.id}`, pairId: card.id, text: card.definition, type: 'def'  })
  })

  // Fisher-Yates shuffle
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]]
  }
  return tiles
}

// ─── Time formatter ─────────────────────────────────────────────────────────────
function formatTime(ms) {
  if (ms === null || ms === undefined) return '—'
  const totalSec  = Math.floor(ms / 1000)
  const centis    = Math.floor((ms % 1000) / 10)
  const minutes   = Math.floor(totalSec / 60)
  const seconds   = totalSec % 60
  if (minutes > 0) {
    return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`
  }
  return `${seconds}.${String(centis).padStart(2, '0')}s`
}

// ─── Tile component ─────────────────────────────────────────────────────────────
/**
 * Individual tile — handles its own visual states:
 *   idle → selected → matched (fades out) | shaking (wrong)
 */
function MatchTile({ tile, isSelected, isMatched, isShaking, onClick }) {
  // Shake keyframes via framer-motion
  const shakeAnim = isShaking
    ? { x: [-10, 10, -8, 8, -5, 5, -2, 2, 0] }
    : { x: 0 }

  // Label the tile type subtly so users can distinguish terms vs definitions
  const typeLabel = tile.type === 'term' ? 'Term' : 'Def'

  // Popover Expansion State
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 })
  const buttonRef = useRef(null)

  const handleExpand = useCallback(() => {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setPopoverPos({ top: rect.bottom + 8, left: rect.left })
      setPopoverOpen(true)
    }
  }, [])

  const longPressHandlers = useLongPress(handleExpand, onClick, { shouldPreventDefault: true, delay: 400 })

  return (
    <motion.div
      // Layout animation: tiles smoothly rearrange if grid collapses (future)
      layout

      // Fade + scale out when matched
      animate={
        isMatched
          ? { opacity: 0, scale: 0.85 }
          : isShaking
          ? { ...shakeAnim, borderColor: 'rgba(239, 68, 68, 0.4)', backgroundColor: 'rgba(254, 242, 242, 1)' }
          : { opacity: 1, scale: 1, borderColor: isSelected ? 'rgba(99, 102, 241, 0.5)' : 'rgba(0, 0, 0, 0.1)', backgroundColor: isSelected ? 'rgba(245, 247, 255, 1)' : 'rgba(255, 255, 255, 1)' }
      }
      transition={
        isMatched
          ? { duration: 0.28, ease: 'easeOut' }
          : isShaking
          ? { x: { duration: 0.38, ease: 'easeInOut' }, duration: 0.2 }
          : { duration: 0.15 }
      }

      // Keep space in the grid even when invisible (prevents layout jump)
      style={{ pointerEvents: isMatched ? 'none' : 'auto', visibility: isMatched ? 'hidden' : 'visible' }}

      className="relative"
    >
      <button
        ref={buttonRef}
        {...longPressHandlers}
        onDoubleClick={(e) => {
          e.stopPropagation()
          handleExpand()
        }}
        disabled={isMatched || isShaking}
        className={[
          'w-full h-full min-h-[72px] sm:min-h-[80px] flex flex-col items-center justify-center',
          'rounded-xl border-2 px-3 py-3 text-sm font-medium text-center',
          'transition-shadow duration-150 select-none focus-visible:outline-none',
          'focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2',
          isSelected
            ? 'shadow-[0_0_0_3px_rgba(99,102,241,0.5)] border-indigo-500 bg-indigo-50 text-indigo-800 font-semibold'
            : isShaking
            ? 'border-red-500 bg-red-50 text-red-800 font-semibold'
            : 'border-gray-200 bg-white text-gray-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 shadow-sm',
          'disabled:cursor-not-allowed',
        ].join(' ')}
        aria-pressed={isSelected}
        aria-label={`${typeLabel}: ${tile.text}`}
      >
        {/* Type badge */}
        <span
          className={[
            'absolute top-1.5 right-2 text-[9px] font-bold uppercase tracking-widest',
            isSelected ? 'text-indigo-600' : 'text-gray-400',
          ].join(' ')}
        >
          {typeLabel}
        </span>

        {/* Tile text */}
        <span className="leading-snug line-clamp-3">
          {tile.text}
        </span>
      </button>

      <Popover 
        isOpen={popoverOpen} 
        onClose={() => setPopoverOpen(false)} 
        text={tile.text} 
        position={popoverPos} 
      />
    </motion.div>
  )
}

// ─── Main component ─────────────────────────────────────────────────────────────
export default function MatchGame() {
  const { deckId } = useParams()
  const {
    getDeckById,
    getActiveCardsByDeckId,
    getMatchHighScore,
    setMatchHighScore,
    markCardCorrect,
    markCardIncorrect,
  } = useApp()
  const { playSuccess, playError, playTick } = useAudio()

  const deck     = getDeckById(deckId)
  const allCards = getActiveCardsByDeckId(deckId)

  // Compute pair count for this deck
  const pairCount = Math.min(MAX_PAIRS, allCards.length)

  // ── Game state ──
  const [tiles,     setTiles]     = useState([])
  const [selected,  setSelected]  = useState(null)  // tile ID of first pick
  const [matched,   setMatched]   = useState(new Set())
  const [shaking,   setShaking]   = useState(new Set())

  // ── Timer state ──
  const [timeMs,    setTimeMs]    = useState(0)
  const [running,   setRunning]   = useState(false)
  const [finished,  setFinished]  = useState(false)
  const [finalTime, setFinalTime] = useState(null)

  const startTimeRef = useRef(null) // Date.now() when timer started
  const rafRef       = useRef(null) // requestAnimationFrame handle

  const highScore = getMatchHighScore(deckId)

  // ─── Timer via rAF (smoother than setInterval) ──────────────────────────────
  const tickTimer = useCallback(() => {
    if (startTimeRef.current === null) return
    setTimeMs(Date.now() - startTimeRef.current)
    rafRef.current = requestAnimationFrame(tickTimer)
  }, [])

  function startTimer() {
    if (running) return
    setRunning(true)
    startTimeRef.current = Date.now() - timeMs
    rafRef.current = requestAnimationFrame(tickTimer)
  }

  function stopTimer() {
    cancelAnimationFrame(rafRef.current)
    setRunning(false)
  }

  // Cleanup rAF on unmount
  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // ─── Game initialisation ────────────────────────────────────────────────────
  const initGame = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    const newTiles = buildTiles(allCards, pairCount)
    setTiles(newTiles)
    setSelected(null)
    setMatched(new Set())
    setShaking(new Set())
    setTimeMs(0)
    setRunning(false)
    setFinished(false)
    setFinalTime(null)
    startTimeRef.current = null
  }, [allCards, pairCount])

  useEffect(() => {
    if (allCards.length >= MIN_PAIRS) initGame()
  }, [allCards.length]) // eslint-disable-line

  // ─── Click handler ───────────────────────────────────────────────────────────
  const handleTileClick = useCallback((tile) => {
    if (finished) return
    if (matched.has(tile.id)) return
    if (shaking.has(tile.id)) return

    // Start timer on first interaction
    if (!running && startTimeRef.current === null) {
      startTimer()
    }

    // ── No tile selected yet ──
    if (selected === null) {
      setSelected(tile.id)
      playTick()
      return
    }

    // ── Tap same tile again → deselect ──
    if (selected === tile.id) {
      setSelected(null)
      return
    }

    // ── Second tile selected — evaluate pair ──
    const firstTile = tiles.find(t => t.id === selected)

    if (!firstTile) {
      // Shouldn't happen, but guard
      setSelected(tile.id)
      return
    }

    if (firstTile.pairId === tile.pairId) {
      // ✅ CORRECT MATCH ────────────────────────────────────────────────────────
      playSuccess()
      markCardCorrect(firstTile.pairId)

      const newMatched = new Set(matched)
      newMatched.add(firstTile.id)
      newMatched.add(tile.id)
      setMatched(newMatched)
      setSelected(null)

      // Check win condition
      if (newMatched.size === tiles.length) {
        stopTimer()
        const elapsed = Date.now() - startTimeRef.current
        setFinalTime(elapsed)
        setFinished(true)

        // High score: lower time is better
        if (highScore === null || elapsed < highScore) {
          setMatchHighScore(deckId, elapsed)
        }

        triggerVictoryConfetti()
      }
    } else {
      // ❌ WRONG MATCH ──────────────────────────────────────────────────────────
      playError()
      markCardIncorrect(firstTile.pairId)
      markCardIncorrect(tile.pairId)

      // Time penalty (+1.0s) added to timer calculation
      if (startTimeRef.current !== null) {
        startTimeRef.current -= 1000
      }

      const wrongPair = new Set([firstTile.id, tile.id])
      setShaking(wrongPair)
      setSelected(null)

      setTimeout(() => {
        setShaking(new Set())
      }, SHAKE_DURATION_MS)
    }
  }, [
    finished, matched, shaking, selected, tiles,
    running, highScore, deckId,
    playSuccess, playError, playTick,
    setMatchHighScore, markCardCorrect, markCardIncorrect,
  ]) // eslint-disable-line

  // ─── Guard: deck not found ──────────────────────────────────────────────────
  if (!deck) {
    return (
      <div className="text-center py-24 animate-fade-in">
        <p className="text-gray-400 text-sm">Deck not found.</p>
        <Link to="/" className="text-indigo-600 text-sm mt-3 inline-block hover:underline">← Home</Link>
      </div>
    )
  }

  // ─── Guard: not enough cards ────────────────────────────────────────────────
  if (allCards.length < MIN_PAIRS) {
    return (
      <div className="max-w-md mx-auto text-center py-24 animate-fade-in">
        <div className="text-4xl mb-3">⚡</div>
        <p className="text-gray-600 font-medium">
          Need at least {MIN_PAIRS} cards to play Match.
        </p>
        <p className="text-gray-400 text-sm mt-1">
          This deck has {allCards.length} card{allCards.length !== 1 ? 's' : ''}.
        </p>
        <Link
          to={`/deck/${deckId}`}
          className="text-indigo-600 text-sm mt-4 inline-block hover:underline"
        >
          ← Back to Deck
        </Link>
      </div>
    )
  }

  // ─── Victory screen ─────────────────────────────────────────────────────────
  if (finished && finalTime !== null) {
    const isNewRecord = highScore === null || finalTime <= highScore

    return (
      <div className="max-w-sm mx-auto text-center py-14 animate-slide-up">
        <div className="text-5xl mb-4">⚡</div>
        <h2 className="text-2xl font-bold text-gray-900">Deck Cleared!</h2>
        <p className="text-sm text-gray-500 mt-1">{deck.title}</p>

        {/* Time display */}
        <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-card p-6">
          <p className="text-xs text-gray-400 uppercase tracking-widest mb-1">Your Time</p>
          <div className="text-4xl font-black text-gray-900 tabular-nums tracking-tight">
            {formatTime(finalTime)}
          </div>

          {isNewRecord && (
            <div className="mt-2 flex items-center justify-center gap-1.5">
              <span className="text-sm text-amber-500 font-bold">🏆 New Record!</span>
            </div>
          )}

          {!isNewRecord && highScore !== null && (
            <div className="mt-2 text-xs text-gray-400">
              Best: {formatTime(highScore)}
              {finalTime > highScore && (
                <span className="text-gray-500 ml-1">
                  (+{formatTime(finalTime - highScore)})
                </span>
              )}
            </div>
          )}
        </div>

        {/* Pairs info */}
        <div className="mt-3 text-xs text-gray-500">
          {pairCount} pairs matched
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={initGame}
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

  // ─── Main game grid ──────────────────────────────────────────────────────────
  const matchedPairs = matched.size / 2
  const remainingPairs = pairCount - matchedPairs

  // Responsive grid columns based on pair count
  const gridClass =
    pairCount <= 3
      ? 'grid-cols-2 sm:grid-cols-3'
      : 'grid-cols-2 sm:grid-cols-4'

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">

      {/* ── Top bar ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        <Link
          to={`/deck/${deckId}`}
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-1"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M8 10L4 6l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          {deck.title}
        </Link>

        <div className="flex items-center gap-3">
          {/* High score badge */}
          {highScore !== null && (
            <span className="text-[11px] text-gray-400">
              Best: <span className="font-semibold text-amber-500">{formatTime(highScore)}</span>
            </span>
          )}

          {/* Live timer */}
          <div
            className={[
              'font-mono font-bold tabular-nums text-lg tracking-tight',
              running ? 'text-gray-900' : 'text-gray-400',
            ].join(' ')}
          >
            {formatTime(timeMs)}
          </div>
        </div>
      </div>

      {/* ── Instructions / Progress ────────────────────────── */}
      <div className="flex items-center justify-between mb-5">
        <p className="text-xs text-gray-500">
          {!running
            ? 'Click any tile to start the timer.'
            : `${remainingPairs} pair${remainingPairs !== 1 ? 's' : ''} remaining`}
        </p>
        <div className="flex items-center gap-1">
          {Array.from({ length: pairCount }).map((_, i) => (
            <div
              key={i}
              className={[
                'w-1.5 h-1.5 rounded-full transition-all duration-300',
                i < matchedPairs ? 'bg-emerald-400 scale-110' : 'bg-gray-200',
              ].join(' ')}
            />
          ))}
        </div>
      </div>

      {/* ── Tile grid ──────────────────────────────────────── */}
      <div className={`grid ${gridClass} gap-2.5 sm:gap-3`}>
        {tiles.map(tile => (
          <MatchTile
            key={tile.id}
            tile={tile}
            isSelected={selected === tile.id}
            isMatched={matched.has(tile.id)}
            isShaking={shaking.has(tile.id)}
            onClick={() => handleTileClick(tile)}
          />
        ))}
      </div>

      {/* ── Restart button ────────────────────────────────── */}
      <div className="mt-6 flex justify-center">
        <button
          onClick={initGame}
          className="text-[11px] text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-1"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M9 5a4 4 0 1 1-1.17-2.83" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
            <path d="M6.5 2.5l1 1.5H6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          New round
        </button>
      </div>

    </div>
  )
}
