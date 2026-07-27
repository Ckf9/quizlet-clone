import { useState, useEffect, useCallback, useRef } from 'react'
import PomodoroTimer from '../shared/PomodoroTimer'
import { useParams, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import FlashCard3D from '../Flashcard/FlashCard3D'
import ProgressBar from '../shared/ProgressBar'
import { useAudio } from '../../hooks/useAudio'
import { triggerVictoryConfetti, triggerBurstConfetti } from '../../utils/confetti'

// ─── Rating definitions ────────────────────────────────────────────────────────
// offset: cards injected ahead in session queue (null = dismissed / Easy)
// SM-2 algorithm parameters are applied inside AppContext.applyAnkiRating()
const RATINGS = [
  {
    key:     'again',
    label:   'Again',
    subtext: 'Back to start',
    offset:  3,
    dismiss: false,
    pill: {
      bg:     'bg-red-50',
      border: 'border-red-200',
      text:   'text-red-700 font-semibold',
      hover:  'hover:bg-red-100 hover:border-red-300',
      ring:   'focus-visible:ring-red-400/50',
    },
  },
  {
    key:     'hard',
    label:   'Hard',
    subtext: 'Short boost',
    offset: 35,
    dismiss: false,
    pill: {
      bg:     'bg-orange-50',
      border: 'border-orange-200',
      text:   'text-orange-700 font-semibold',
      hover:  'hover:bg-orange-100 hover:border-orange-300',
      ring:   'focus-visible:ring-orange-400/50',
    },
  },
  {
    key:     'good',
    label:   'Good',
    subtext: 'Normal step',
    offset: 25,
    dismiss: false,
    pill: {
      bg:     'bg-emerald-50',
      border: 'border-emerald-200',
      text:   'text-emerald-700 font-semibold',
      hover:  'hover:bg-emerald-100 hover:border-emerald-300',
      ring:   'focus-visible:ring-emerald-400/50',
    },
  },
  {
    key:     'easy',
    label:   'Easy',
    subtext: 'Mastered',
    offset:  null,
    dismiss: true,
    pill: {
      bg:     'bg-sky-50',
      border: 'border-sky-200',
      text:   'text-sky-700 font-semibold',
      hover:  'hover:bg-sky-100 hover:border-sky-300',
      ring:   'focus-visible:ring-sky-400/50',
    },
  },
]

// ─── Interval formatter ────────────────────────────────────────────────────────
// Converts a raw day-count from the SM-2 algorithm into a display string.
function formatDays(days) {
  if (!days || days <= 0) return '—'
  if (days === 1)         return '1d'
  if (days < 14)          return `${days}d`
  if (days < 60)          return `${Math.round(days / 7)}w`
  if (days < 365)         return `${Math.round(days / 30)}mo`
  return `${(days / 365).toFixed(1)}y`
}

// ─── Session position label ────────────────────────────────────────────────────
// Returns a human string like "in 2 cards" or "next".
function positionLabel(offset, remaining) {
  if (offset === null) return 'Done ✓'
  const effective = Math.min(offset, Math.max(0, remaining - 1))
  if (effective <= 0) return 'next'
  return `in ${effective} cards`
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function AnkiMode() {
  const { deckId } = useParams()
  const {
    getDeckById,
    getActiveCardsByDeckId,
    getAnkiDueCards,
    getAnkiCardData,
    applyAnkiRating,
    previewAnkiInterval,
    initAnkiSession,
    reinjectAnkiCard,
    dismissAnkiCard,
    getCurrentAnkiCardId,
    getAnkiSessionStats,
    ankiSessionQueue,   // observe queue length for reactivity
  } = useApp()
  const { playSuccess, playError, playFlip } = useAudio()

  const deck     = getDeckById(deckId)
  const allCards = getActiveCardsByDeckId(deckId ?? '')

  // ── Component state ────────────────────────────────────────────────────────
  const [phase,         setPhase]         = useState('loading')
  // 'loading' | 'studying' | 'empty' (no due cards) | 'complete'
  const [flipped,       setFlipped]       = useState(false)
  const [revealIndex,   setRevealIndex]   = useState(0)
  const [initialTotal,  setInitialTotal]  = useState(0)
  const [reviewedCount, setReviewedCount] = useState(0)
  const [easyCount,     setEasyCount]     = useState(0)
  const [justRated,     setJustRated]     = useState(false) // brief lock after rating

  // Track whether each card has been shown at least once in this session
  const seenRef = useRef(new Set())

  // ── Init session on mount ─────────────────────────────────────────────────
  useEffect(() => {
    const due = getAnkiDueCards(deckId)
    if (due.length === 0) {
      setPhase('empty')
      return
    }
    initAnkiSession(due.map(c => c.id))
    setInitialTotal(due.length)
    setReviewedCount(0)
    setEasyCount(0)
    setFlipped(false)
    setRevealIndex(0)
    seenRef.current.clear()
    setPhase('studying')
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Watch queue — transition to complete when it drains ───────────────────
  useEffect(() => {
    if (phase === 'studying' && ankiSessionQueue.length === 0) {
      setPhase('complete')
      if (reviewedCount >= initialTotal) {
        triggerVictoryConfetti()
      } else {
        triggerBurstConfetti()
      }
    }
  }, [ankiSessionQueue.length, phase, reviewedCount, initialTotal])

  // ── Derived values ────────────────────────────────────────────────────────
  const currentCardId  = getCurrentAnkiCardId()
  const currentCard    = allCards.find(c => c.id === currentCardId) ?? null
  const sessionStats   = getAnkiSessionStats()
  const remaining      = sessionStats.remaining

  // Is this the first time we're seeing this card this session?
  const isFirstSight = currentCardId && !seenRef.current.has(currentCardId)
  if (currentCardId) seenRef.current.add(currentCardId)

  // ── Flip handler ──────────────────────────────────────────────────────────
  const handleFlip = useCallback((forcedFlipState) => {
    if (!currentCard) return;
    
    if (!currentCard.parsedList || currentCard.parsedList.length === 0) {
      setFlipped(forcedFlipState !== undefined ? forcedFlipState : !flipped);
      playFlip();
      return;
    }

    if (!flipped && (forcedFlipState === true || forcedFlipState === undefined)) {
      setFlipped(true);
      setRevealIndex(1);
      playFlip();
    } else if (flipped) {
      if (revealIndex < currentCard.parsedList.length) {
        setRevealIndex(i => i + 1);
        playFlip();
      } else if (forcedFlipState === false || forcedFlipState === undefined) {
        setFlipped(false);
        setRevealIndex(0);
        playFlip();
      }
    }
  }, [currentCard, flipped, revealIndex, playFlip])

  const isFullyRevealed = !currentCard?.parsedList || revealIndex >= currentCard.parsedList.length;

  // ── Rating handler ────────────────────────────────────────────────────────
  const handleRating = useCallback((rating) => {
    if (!currentCardId || justRated) return
    setJustRated(true)

    // 1. Apply SM-2 algorithm to persistent card data
    applyAnkiRating(currentCardId, rating.key)

    // 2. Session queue manipulation
    if (rating.dismiss) {
      dismissAnkiCard()   // Easy: remove from session
      setEasyCount(c => c + 1)
      playSuccess()
    } else {
      reinjectAnkiCard(rating.offset)  // Again/Hard/Good: reinsert N slots ahead
      if (rating.key === 'again') {
        playError()
      } else {
        playFlip()
      }
    }

    setReviewedCount(c => c + 1)

    // Reset flip state for next card with a brief delay for UX smoothness
    setTimeout(() => {
      setFlipped(false)
      setRevealIndex(0)
      setJustRated(false)
    }, 160)
  }, [
    currentCardId, justRated,
    applyAnkiRating, dismissAnkiCard, reinjectAnkiCard,
    playSuccess, playError, playFlip,
  ])

  // ── Keyboard shortcut: 1–4 maps to Again/Hard/Good/Easy ──────────────────
  const handleKeyDown = useCallback((e) => {
    if (!currentCard || justRated) return
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
    
    if (e.code === 'Space') {
      e.preventDefault()
      handleFlip()
      return
    }

    if (!flipped || !isFullyRevealed) return

    const map = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }
    if (map[e.code] !== undefined) {
      e.preventDefault()
      handleRating(RATINGS[map[e.code]])
    }
  }, [flipped, currentCard, justRated, handleRating, handleFlip])

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // ── Restart session ───────────────────────────────────────────────────────
  function restartSession() {
    const due = getAnkiDueCards(deckId)
    if (due.length === 0) {
      setPhase('empty')
      return
    }
    initAnkiSession(due.map(c => c.id))
    setInitialTotal(due.length)
    setReviewedCount(0)
    setEasyCount(0)
    setFlipped(false)
    setRevealIndex(0)
    seenRef.current.clear()
    setPhase('studying')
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

  if (allCards.length === 0) {
    return (
      <div className="max-w-md mx-auto text-center py-24 animate-fade-in">
        <div className="text-4xl mb-3">🎯</div>
        <p className="text-zinc-400 font-medium">No cards in this deck.</p>
        <Link
          to={`/deck/${deckId}`}
          className="text-indigo-600 text-sm mt-4 inline-block hover:underline"
        >
          Back to Deck
        </Link>
      </div>
    )
  }

  // ─── No cards due today ────────────────────────────────────────────────────
  if (phase === 'empty') {
    const allCardData = allCards.map(c => ({
      card: c,
      data: getAnkiCardData(c.id),
    }))
    const sortedByDue = [...allCardData]
      .filter(cd => cd.data.dueDate)
      .sort((a, b) => new Date(a.data.dueDate) - new Date(b.data.dueDate))
    const nextDue = sortedByDue[0]

    return (
      <div className="max-w-md mx-auto text-center py-16 animate-slide-up">
        <div className="text-5xl mb-4">🎉</div>
        <h2 className="text-xl font-bold text-zinc-100">All caught up!</h2>
        <p className="text-zinc-500 text-sm mt-1 max-w-xs mx-auto">
          No cards are due for review right now.
        </p>

        {nextDue && (
          <div className="mt-5 bg-zinc-900 border-zinc-800 rounded-2xl border border-gray-100 shadow-card p-5 text-left">
            <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-2">Next due</p>
            <p className="text-sm font-semibold text-gray-800">{nextDue.card.term}</p>
            <p className="text-xs text-zinc-500 mt-0.5">
              Due {new Date(nextDue.data.dueDate).toLocaleDateString(undefined, {
                weekday: 'short', month: 'short', day: 'numeric',
              })}
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={() => {
              // Study ALL cards regardless of due date (override mode)
              initAnkiSession(allCards.map(c => c.id))
              setInitialTotal(allCards.length)
              setReviewedCount(0)
              setEasyCount(0)
              setFlipped(false)
              seenRef.current.clear()
              setPhase('studying')
            }}
            className="w-full border border-zinc-800 hover:bg-gray-50 text-gray-700 font-semibold py-2.5 rounded-xl text-sm transition-colors"
          >
            Study all {allCards.length} cards anyway
          </button>
          <Link
            to={`/deck/${deckId}`}
            className="w-full text-indigo-600 text-sm text-center hover:underline py-1"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  // ─── Session complete ──────────────────────────────────────────────────────
  if (phase === 'complete') {
    const totalReviewed  = reviewedCount
    const masteredToday  = easyCount
    const pct            = initialTotal > 0
      ? Math.round((masteredToday / initialTotal) * 100)
      : 0

    return (
      <div className="max-w-md mx-auto text-center py-12 animate-slide-up">
        <div className="text-5xl mb-4">
          {pct >= 80 ? '🏆' : pct >= 50 ? '💪' : '📚'}
        </div>
        <h2 className="text-2xl font-bold text-zinc-100">Session Complete</h2>
        <p className="text-sm text-zinc-500 mt-1">{deck.title}</p>

        {/* Stats */}
        <div className="mt-6 bg-zinc-900 border-zinc-800 rounded-2xl border border-gray-100 shadow-card p-5">
          <div className="grid grid-cols-3 divide-x divide-gray-100 text-center mb-4">
            <div>
              <div className="text-2xl font-bold text-zinc-100">{initialTotal}</div>
              <div className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">Due</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-sky-600">{masteredToday}</div>
              <div className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">Easy</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-indigo-600">{totalReviewed}</div>
              <div className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">Reviews</div>
            </div>
          </div>

          <ProgressBar value={masteredToday} max={Math.max(initialTotal, 1)} showLabel />

          <p className="text-[11px] text-zinc-500 mt-2.5">
            {masteredToday} card{masteredToday !== 1 ? 's' : ''} marked Easy — intervals
            extended by the SM-2 algorithm.
          </p>
        </div>

        {/* Next review preview */}
        <div className="mt-4 bg-indigo-50 rounded-2xl border border-indigo-100 p-4 text-left">
          <p className="text-[10px] font-bold text-indigo-700 uppercase tracking-wider mb-2">
            Upcoming reviews
          </p>
          <div className="space-y-1">
            {allCards
              .map(c => ({ card: c, data: getAnkiCardData(c.id) }))
              .filter(cd => cd.data.dueDate)
              .sort((a, b) => new Date(a.data.dueDate) - new Date(b.data.dueDate))
              .slice(0, 4)
              .map(cd => (
                <div key={cd.card.id} className="flex items-center justify-between text-xs">
                  <span className="text-gray-800 truncate mr-2">{cd.card.term}</span>
                  <span className="text-indigo-600 shrink-0 font-medium">
                    {formatDays(cd.data.interval)}
                  </span>
                </div>
              ))}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={restartSession}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors shadow-sm"
          >
            New Session
          </button>
          <Link
            to={`/deck/${deckId}`}
            className="w-full border border-zinc-800 hover:bg-gray-50 text-gray-700 font-semibold py-2.5 rounded-xl text-sm text-center transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  // ─── Loading state ────────────────────────────────────────────────────────
  if (phase === 'loading' || !currentCard) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-6 h-6 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    )
  }

  // ─── Main study UI ────────────────────────────────────────────────────────
  const cardAnkiData = getAnkiCardData(currentCardId)

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500 tabular-nums">
            {remaining} card{remaining !== 1 ? 's' : ''} remaining
          </span>
          {cardAnkiData.reviews > 0 && (
            <>
              <span className="text-gray-300">·</span>
              <span className="text-[11px] text-gray-400">
                {cardAnkiData.reviews} review{cardAnkiData.reviews !== 1 ? 's' : ''}
              </span>
            </>
          )}
        </div>

        {/* Due-today out of initial total */}
        <span className="text-xs text-zinc-500 tabular-nums">
          {Math.max(0, initialTotal - remaining + Math.min(reviewedCount, initialTotal))}
          {' '}/{' '}{initialTotal}
        </span>
      </div>

      {/* ── Progress bar ────────────────────────────────────────── */}
      <ProgressBar
        value={Math.max(0, initialTotal - remaining)}
        max={Math.max(initialTotal, 1)}
        className="mb-6"
      />

      {/* ── Flash card ──────────────────────────────────────────── */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={currentCardId}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >

      {/* Synthesis Challenge Overlay */}
      <AnimatePresence>
        {synthesisChallenge && !synthesisChallenge.loading && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/90 p-6 rounded-2xl"
          >
             <div className="text-center w-full">
                <h3 className="text-xl font-bold text-indigo-400 mb-4">Synthesis Challenge</h3>
                <p className="text-lg text-white mb-8">{synthesisChallenge.prompt}</p>
                <button
                  onClick={() => setSynthesisChallenge(null)}
                  className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition-colors"
                >
                  I thought about it (Continue)
                </button>
             </div>
          </motion.div>
        )}
      </AnimatePresence>

          <FlashCard3D
            card={currentCard}
            flipped={flipped}
            onFlip={handleFlip}
            revealIndex={revealIndex}
          />
        </motion.div>
      </AnimatePresence>

      {/* ── Card metadata chip ──────────────────────────────────── */}
      <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
        {cardAnkiData.interval > 1 && (
          <span className="text-[11px] text-indigo-600 font-medium bg-indigo-50 px-2 py-0.5 rounded-full">
            Current interval: {formatDays(cardAnkiData.interval)}
          </span>
        )}
        {isFirstSight && cardAnkiData.reviews === 0 && (
          <span className="text-[11px] text-amber-600 font-medium bg-amber-50 px-2 py-0.5 rounded-full">
            New card
          </span>
        )}
        {cardAnkiData.reviews > 0 && (
          <span className="text-[11px] text-zinc-500">
            EF: {cardAnkiData.easeFactor.toFixed(2)}
          </span>
        )}
      </div>

      {/* ── Rating buttons — only visible after flip and fully revealed ─────────────── */}
      <AnimatePresence>
        {flipped && isFullyRevealed && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="mt-7"
          >
            {/* ── Interval prediction row ─────────────────────── */}
            <div className="grid grid-cols-4 gap-2 mb-1.5 text-center">
              {RATINGS.map(r => {
                const days = previewAnkiInterval(currentCardId, r.key)
                const pos  = positionLabel(r.offset, remaining)
                return (
                  <div key={r.key} className="flex flex-col items-center gap-0.5">
                    <span className="text-[10px] font-bold text-zinc-500">
                      {r.dismiss ? formatDays(days) : formatDays(days)}
                    </span>
                    <span className="text-[9px] text-gray-400 leading-none">
                      {pos}
                    </span>
                  </div>
                )
              })}
            </div>

            {/* ── Rating buttons ───────────────────────────────── */}
            <div className="grid grid-cols-4 gap-2">
              {RATINGS.map((r, i) => (
                <button
                  key={r.key}
                  onClick={() => handleRating(r)}
                  disabled={justRated}
                  className={[
                    'flex flex-col items-center gap-0.5 py-3 px-1 rounded-xl border-2 transition-all duration-150',
                    'disabled:opacity-50 disabled:cursor-not-allowed',
                    'active:scale-95 focus-visible:outline-none focus-visible:ring-2',
                    r.pill.bg, r.pill.border, r.pill.text,
                    r.pill.hover, r.pill.ring,
                  ].join(' ')}
                  title={`${r.label} [${i + 1}]`}
                  aria-label={`${r.label}: ${positionLabel(r.offset, remaining)}`}
                >
                  <span className="text-sm font-bold leading-none">{r.label}</span>
                  <span className="text-[9px] opacity-70 leading-none mt-0.5">
                    [{i + 1}]
                  </span>
                </button>
              ))}
            </div>

            {/* ── Keyboard hint ────────────────────────────────── */}
            <p className="text-center text-[10px] text-gray-400 mt-3 tracking-wide">
              1 Again · 2 Hard · 3 Good · 4 Easy
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Reveal prompt (before flip) ─────────────────────────── */}
      <AnimatePresence>
        {(!flipped || (flipped && !isFullyRevealed)) && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="mt-6 text-center"
          >
            <p className="text-xs text-gray-400">
              Click the card or press{' '}
              <kbd className="px-1.5 py-0.5 bg-gray-100 rounded text-zinc-400 font-mono text-[10px]">
                Space
              </kbd>{' '}
              to reveal
            </p>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  )
}
