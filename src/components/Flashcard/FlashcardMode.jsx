import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import FlashCard3D from './FlashCard3D'
import ProgressBar from '../shared/ProgressBar'
import { useAudio } from '../../hooks/useAudio'
import { triggerBurstConfetti, triggerVictoryConfetti } from '../../utils/confetti'
import {
  getMasteryBg,
  getMasteryLabel,
  getDueCards,
  computeDeckStats,
} from '../../utils/leitner'
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts'

// ─── Pure utilities ────────────────────────────────────────────────────────────
function fisherYates(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const CARD_MODE = { ALL: 'all', DUE: 'due' }

// ─── Component ────────────────────────────────────────────────────────────────
export default function FlashcardMode() {
  const { deckId } = useParams()
  const {
    getDeckById,
    getActiveCardsByDeckId,
    markCardCorrect,
    markCardIncorrect,
  } = useApp()
  const { playFlip, playSuccess, playError } = useAudio()

  const deck     = getDeckById(deckId)
  const allCards = getActiveCardsByDeckId(deckId)

  // ── Config state (user-togglable) ──
  const [cardMode, setCardMode] = useState(CARD_MODE.ALL)
  const [isShuffled, setIsShuffled] = useState(true)

  // ── Session state ──
  const [queue,      setQueue]      = useState([])   // ordered card array for this session
  const [index,      setIndex]      = useState(0)    // cursor into queue
  const [sessionLog, setSessionLog] = useState([])   // [{ cardId, wasCorrect }]
  const [done,       setDone]       = useState(false)
  const [revealed,   setRevealed]   = useState(false) // whether current card back is showing
  const [revealIndex, setRevealIndex] = useState(0)

  // ── Keyboard hint auto-hide ──
  const [showHints, setShowHints]   = useState(true)
  const hintTimer                   = useRef(null)

  // ─── Queue construction ────────────────────────────────────────────────────
  const buildQueue = useCallback(
    (overrideCards = null) => {
      let source = overrideCards
        ?? (cardMode === CARD_MODE.DUE ? getDueCards(allCards) : allCards)
      if (isShuffled) source = fisherYates(source)
      setQueue(source)
      setIndex(0)
      setSessionLog([])
      setDone(false)
      setRevealed(false)
      setRevealIndex(0)
    },
    [cardMode, isShuffled, allCards],
  )

  // Rebuild queue whenever configuration changes or allCards changes length
  // (new card added / card deleted externally)
  useEffect(() => {
    buildQueue()
  }, [cardMode, isShuffled, allCards.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-hide keyboard hints after 5 s of inactivity
  useEffect(() => {
    clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setShowHints(false), 5000)
    return () => clearTimeout(hintTimer.current)
  }, [])

  // ─── Derived ───────────────────────────────────────────────────────────────
  const current  = queue[index] ?? null
  const dueCount = getDueCards(allCards).length

  // ─── Actions ───────────────────────────────────────────────────────────────
  function advance() {
    if (index < queue.length - 1) {
      setIndex(i => i + 1)
      setRevealed(false)
      setRevealIndex(0)
    }
  }

  function retreat() {
    if (index > 0) {
      setIndex(i => i - 1)
      setRevealed(false)
      setRevealIndex(0)
    }
  }

  function handleFlipCallback(forcedFlipState) {
    if (!current) return;
    
    if (!current.parsedList) {
      setRevealed(forcedFlipState !== undefined ? forcedFlipState : !revealed);
      playFlip();
    } else {
      if (!revealed && (forcedFlipState === true || forcedFlipState === undefined)) {
        setRevealed(true);
        setRevealIndex(1);
        playFlip();
      } else if (revealed) {
        if (revealIndex < current.parsedList.length) {
          setRevealIndex(i => i + 1);
          playFlip();
        } else if (forcedFlipState === false) {
           setRevealed(false);
           setRevealIndex(0);
           playFlip();
        }
      }
    }
    
    setShowHints(true) // re-show hints briefly on interaction
    clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setShowHints(false), 4000)
  }

  const isFullyRevealed = !current?.parsedList || revealIndex >= current.parsedList.length;

  function commitAnswer(wasCorrect) {
    if (!current || done) return
    if (wasCorrect) {
      markCardCorrect(current.id)
      playSuccess()
    } else {
      markCardIncorrect(current.id)
      playError()
    }

    const newLog = [...sessionLog, { cardId: current.id, wasCorrect }]
    setSessionLog(newLog)

    const isLastCard = index >= queue.length - 1

    if (isLastCard) {
      setDone(true)
      const correctCount = newLog.filter(l => l.wasCorrect).length
      if (correctCount === newLog.length) {
        triggerVictoryConfetti()
      } else if (correctCount / newLog.length >= 0.6) {
        triggerBurstConfetti()
      }
    } else {
      setIndex(i => i + 1)
      setRevealed(false)
      setRevealIndex(0)
    }
  }

  function handleKnowIt()        { commitAnswer(true)  }
  function handleStillLearning() { commitAnswer(false) }

  function retryMissed() {
    const missedIds = new Set(
      sessionLog.filter(l => !l.wasCorrect).map(l => l.cardId)
    )
    const missedCards = allCards.filter(c => missedIds.has(c.id))
    buildQueue(isShuffled ? fisherYates(missedCards) : missedCards)
  }

  // ─── Keyboard navigation ────────────────────────────────────────────────────
  useKeyboardShortcuts({
    ' ': () => {
      if (done || !current) return
      if (!revealed) {
        handleFlipCallback(true)
      } else if (revealed && !isFullyRevealed) {
        handleFlipCallback()
      } else {
        setRevealed(false)
        setRevealIndex(0)
        playFlip()
      }
    },
    'ArrowRight': () => {
      if (done) return
      advance()
    },
    'ArrowLeft': () => {
      if (done) return
      retreat()
    },
    '1': () => {
      if (done) return
      handleStillLearning()
    },
    '2': () => {
      if (done) return
      handleKnowIt()
    }
  }, true)

  // ─── Guard: deck not found ──────────────────────────────────────────────────
  if (!deck) {
    return (
      <div className="text-center py-24 animate-fade-in">
        <p className="text-gray-400 text-sm">Deck not found.</p>
        <Link to="/" className="text-indigo-600 text-sm mt-3 inline-block hover:underline">
          ← Home
        </Link>
      </div>
    )
  }

  // ─── Guard: empty deck ─────────────────────────────────────────────────────
  if (allCards.length === 0) {
    return (
      <div className="text-center py-24 animate-fade-in">
        <div className="text-4xl mb-3">🃏</div>
        <p className="text-gray-500 font-medium">No cards in this deck.</p>
        <Link
          to={`/deck/${deckId}`}
          className="text-indigo-400 text-sm mt-3 inline-block hover:underline"
        >
          ← Back to Deck
        </Link>
      </div>
    )
  }

  // ─── Session complete ───────────────────────────────────────────────────────
  if (done) {
    const correctCount   = sessionLog.filter(l => l.wasCorrect).length
    const incorrectCount = sessionLog.length - correctCount
    const pct            = Math.round((correctCount / sessionLog.length) * 100)
    const deckStats      = computeDeckStats(allCards)

    return (
      <div className="max-w-md mx-auto text-center py-10 animate-slide-up">
        {/* Trophy / emoji */}
        <div className="text-5xl mb-3">
          {pct === 100 ? '🏆' : pct >= 75 ? '🎉' : pct >= 50 ? '💪' : '📚'}
        </div>
        <h2 className="text-2xl font-bold text-gray-900">
          {pct === 100
            ? 'Perfect Session!'
            : pct >= 75
            ? 'Great Work!'
            : pct >= 50
            ? 'Keep Pushing!'
            : 'Keep Studying!'}
        </h2>
        <p className="text-sm text-gray-500 mt-1">{deck.title}</p>

        {/* Session stats */}
        <div className="mt-6 bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div className="grid grid-cols-3 divide-x divide-gray-100 mb-4 text-center">
            <div>
              <div className="text-2xl font-bold text-gray-900">{sessionLog.length}</div>
              <div className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">
                Reviewed
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-emerald-500">{correctCount}</div>
              <div className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">
                Know It
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-red-500">{incorrectCount}</div>
              <div className="text-[10px] text-gray-400 mt-0.5 uppercase tracking-wide">
                Learning
              </div>
            </div>
          </div>
          <ProgressBar value={correctCount} max={sessionLog.length} showLabel />
        </div>

        {/* Deck mastery overview */}
        <div className="mt-4 bg-indigo-50 rounded-2xl border border-indigo-100 p-4 text-left">
          <p className="text-[10px] font-semibold text-indigo-700 uppercase tracking-wider mb-2">
            Deck Mastery
          </p>
          <ProgressBar
            value={deckStats.pct}
            max={100}
            color="bg-indigo-500"
            showLabel
          />
          <p className="text-[11px] text-indigo-700 mt-1.5">
            {deckStats.almostThere + deckStats.mastered} of {deckStats.total} cards at
            mastery level
          </p>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={() => buildQueue()}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors shadow-sm"
          >
            Study Again
          </button>

          {incorrectCount > 0 && (
            <button
              onClick={retryMissed}
              className="w-full bg-red-50 hover:bg-red-100 text-red-600 font-semibold py-2.5 rounded-xl text-sm transition-colors"
            >
              Retry {incorrectCount} Missed Card{incorrectCount !== 1 ? 's' : ''}
            </button>
          )}

          <Link
            to={`/deck/${deckId}`}
            className="w-full border border-gray-200 hover:bg-gray-50 text-gray-600 font-semibold py-2.5 rounded-xl text-sm text-center transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  // ─── Main study UI ──────────────────────────────────────────────────────────
  return (
    <div className="max-w-2xl mx-auto animate-fade-in">

      {/* ── Top bar ─────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        {/* Breadcrumb */}
        <Link
          to={`/deck/${deckId}`}
          className="text-xs text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-1"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M8 10L4 6l4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {deck.title}
        </Link>

        {/* Controls cluster */}
        <div className="flex items-center gap-2">
          {/* Shuffle toggle */}
          <button
            onClick={() => setIsShuffled(s => !s)}
            title={isShuffled ? 'Shuffled — click to restore order' : 'In order — click to shuffle'}
            className={[
              'w-7 h-7 rounded-lg flex items-center justify-center transition-all',
              isShuffled
                ? 'bg-indigo-100 text-indigo-600'
                : 'text-gray-300 hover:text-gray-500 hover:bg-gray-100',
            ].join(' ')}
          >
            {/* Shuffle icon */}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path
                d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          {/* Due-only toggle (only show when some cards aren't due) */}
          {dueCount < allCards.length && (
            <button
              onClick={() =>
                setCardMode(m =>
                  m === CARD_MODE.ALL ? CARD_MODE.DUE : CARD_MODE.ALL,
                )
              }
              className={[
                'text-[11px] font-medium px-2.5 py-1 rounded-full transition-all',
                cardMode === CARD_MODE.DUE
                  ? 'bg-indigo-600 text-white'
                  : 'bg-gray-100 text-gray-500 hover:bg-gray-200',
              ].join(' ')}
            >
              {cardMode === CARD_MODE.DUE
                ? `Due: ${dueCount}`
                : `All: ${allCards.length}`}
            </button>
          )}

          {/* Card counter */}
          <span className="text-xs text-gray-400 tabular-nums min-w-[40px] text-right">
            {index + 1}
            <span className="text-gray-200"> / </span>
            {queue.length}
          </span>
        </div>
      </div>

      {/* ── Progress bar ──────────────────────────────────── */}
      <ProgressBar value={index} max={Math.max(queue.length, 1)} className="mb-7" />

      {/* ── Card (animated swap on index change) ─────────── */}
      <AnimatePresence mode="wait" initial={false}>
        {current && (
          <motion.div
            key={`${current.id}-${index}`}
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -28 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <FlashCard3D card={current} flipped={revealed} onFlip={handleFlipCallback} revealIndex={revealIndex} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Mastery chip + stats ───────────────────────────── */}
      {current && (
        <div className="mt-3 flex items-center justify-center gap-2 flex-wrap">
          <span
            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${getMasteryBg(
              current.boxLevel,
              true
            )}`}
          >
            {getMasteryLabel(current.boxLevel, true)}
          </span>
          <span className="text-[10px] text-gray-400">·</span>
          <span className="text-[10px] text-gray-500">Box {current.boxLevel}/5</span>
          {current.timesCorrect > 0 && (
            <>
              <span className="text-[10px] text-gray-400">·</span>
              <span className="text-[10px] text-emerald-500">
                ✓ {current.timesCorrect}
              </span>
            </>
          )}
          {current.timesIncorrect > 0 && (
            <>
              <span className="text-[10px] text-gray-400">·</span>
              <span className="text-[10px] text-red-500">
                ✗ {current.timesIncorrect}
              </span>
            </>
          )}
        </div>
      )}

      {/* ── Leitner action buttons ─────────────────────────── */}
      <div className="mt-6 flex items-stretch gap-3">
        {/* Still Learning */}
        <button
          onClick={handleStillLearning}
          disabled={!current || (revealed && !isFullyRevealed)}
          className="flex-1 flex flex-col items-center justify-center py-3 rounded-xl border-2 border-red-200 text-red-500 font-semibold text-sm hover:bg-red-50 active:scale-95 transition-all duration-150 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          Still Learning
          <span className="text-[9px] text-red-400 font-normal mt-0.5">
            [1] — resets to Box 1
          </span>
        </button>

        {/* Prev / Next arrows */}
        <div className="flex flex-col items-center justify-center gap-1.5">
          <button
            onClick={retreat}
            disabled={index === 0}
            className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-600 disabled:opacity-20 active:scale-90 transition-all"
            aria-label="Previous card"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path
                d="M9 11L5 7l4-4"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            onClick={advance}
            disabled={index >= queue.length - 1}
            className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-gray-600 disabled:opacity-20 active:scale-90 transition-all"
            aria-label="Next card"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path
                d="M5 3l4 4-4 4"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {/* Know It */}
        <button
          onClick={handleKnowIt}
          disabled={!current || (revealed && !isFullyRevealed)}
          className="flex-1 flex flex-col items-center justify-center py-3 rounded-xl border-2 border-emerald-300 text-emerald-600 font-semibold text-sm hover:bg-emerald-50 active:scale-95 transition-all duration-150 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          Know It ✓
          <span className="text-[9px] text-emerald-400 font-normal mt-0.5">
            [2] — advances box
          </span>
        </button>
      </div>

      {/* ── Session mini-progress ────────────────────────── */}
      {sessionLog.length > 0 && (
        <div className="mt-5 flex items-center justify-center gap-1">
          {sessionLog.map((entry, i) => (
            <div
              key={i}
              className={`w-1.5 h-1.5 rounded-full ${
                entry.wasCorrect ? 'bg-emerald-400' : 'bg-red-300'
              }`}
            />
          ))}
          {queue.length - sessionLog.length > 0 && (
            <div className="w-1.5 h-1.5 rounded-full bg-gray-200" />
          )}
        </div>
      )}

      {/* ── Keyboard hints (auto-fade) ───────────────────── */}
      <AnimatePresence>
        {showHints && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="text-center text-[11px] text-gray-400 mt-5 tracking-wide"
          >
            Space to flip &nbsp;·&nbsp; ← → navigate &nbsp;·&nbsp; 1 = Still Learning
            &nbsp;·&nbsp; 2 = Know It
          </motion.p>
        )}
      </AnimatePresence>

    </div>
  )
}
