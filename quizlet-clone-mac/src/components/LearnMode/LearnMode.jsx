import { useState, useEffect, useCallback, useRef } from 'react'
import PomodoroTimer from '../shared/PomodoroTimer'
import { useParams, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import ProgressBar from '../shared/ProgressBar'
import { useAudio } from '../../hooks/useAudio'
import { triggerVictoryConfetti, triggerBurstConfetti, triggerStarConfetti } from '../../utils/confetti'
import { buildQuizRound } from '../../utils/distractors'
import { getMasteryBg } from '../../utils/leitner'

// ─── Constants ─────────────────────────────────────────────────────────────────
const ADVANCE_DELAY_MS  = 950  // pause after answering before next question
const STREAK_THRESHOLD  = 3    // consecutive correct to show streak animation

// ─── Option status ─────────────────────────────────────────────────────────────
const OPT = {
  IDLE:    'idle',
  CORRECT: 'correct',
  WRONG:   'wrong',
  DIMMED:  'dimmed',
}

function optionStyle(status) {
  switch (status) {
    case OPT.CORRECT: return 'border-emerald-500 bg-emerald-500/10 text-emerald-800 shadow-[0_0_0_3px_rgba(16,185,129,0.3)] font-semibold'
    case OPT.WRONG:   return 'border-red-500 bg-red-500/10 text-red-800 shadow-[0_0_0_3px_rgba(239,68,68,0.3)] font-semibold'
    case OPT.DIMMED:  return 'border-gray-100 text-gray-300 bg-gray-50/50'
    default:          return 'border-zinc-800 text-gray-700 bg-zinc-900 border-zinc-800 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-600'
  }
}

function optionIcon(status) {
  if (status === OPT.CORRECT)
    return (
      <span className="ml-auto shrink-0 w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2 5l2.5 2.5L8 3" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </span>
    )
  if (status === OPT.WRONG)
    return (
      <span className="ml-auto shrink-0 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
          <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/>
        </svg>
      </span>
    )
  return null
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function LearnMode() {
  const { deckId } = useParams()
  const {
    getDeckById,
    getActiveCardsByDeckId,
    markCardCorrect,
    markCardIncorrect,
  } = useApp()
  const { playSuccess, playError } = useAudio()

  const deck     = getDeckById(deckId)
  const allCards = getActiveCardsByDeckId(deckId)

  // ── Quiz state ──
  const [questions,     setQuestions]     = useState([])   // built from buildQuizRound
  const [qIndex,        setQIndex]        = useState(0)
  const [optionStates,  setOptionStates]  = useState({})   // id → OPT status
  const [answered,      setAnswered]      = useState(false) // lock after pick
  const [score,         setScore]         = useState(0)
  const [streak,        setStreak]        = useState(0)
  const [peakStreak,    setPeakStreak]    = useState(0)
  const [wrongLog,      setWrongLog]      = useState([])   // { question, pickedDef }
  const [done,          setDone]          = useState(false)
  const [showStreakAnim,setShowStreakAnim] = useState(false)

  const advanceTimer = useRef(null)

  // ─── Build a quiz round from current cards ──────────────────────────────────
  const buildRound = useCallback(() => {
    if (allCards.length < 2) return
    const qs = buildQuizRound(allCards)
    setQuestions(qs)
    setQIndex(0)
    setOptionStates({})
    setAnswered(false)
    setScore(0)
    setStreak(0)
    setPeakStreak(0)
    setWrongLog([])
    setDone(false)
    setShowStreakAnim(false)
  }, [allCards])

  useEffect(() => {
    buildRound()
    return () => clearTimeout(advanceTimer.current)
  }, [allCards.length]) // eslint-disable-line

  // ─── Derived ────────────────────────────────────────────────────────────────
  const currentQ = questions[qIndex] ?? null

  // ─── Option selection handler ───────────────────────────────────────────────
  function handleSelectOption(option) {
    if (answered || !currentQ) return

    setAnswered(true)

    const isCorrect = option.isCorrect

    // Build option state map: correct=green, picked-wrong=red, rest=dimmed
    const newStates = {}
    currentQ.options.forEach(opt => {
      if (opt.isCorrect) {
        newStates[opt.id] = OPT.CORRECT
      } else if (opt.id === option.id && !option.isCorrect) {
        newStates[opt.id] = OPT.WRONG
      } else {
        newStates[opt.id] = OPT.DIMMED
      }
    })
    setOptionStates(newStates)

    if (isCorrect) {
      playSuccess()
      markCardCorrect(currentQ.correctId)
      setScore(s => s + 1)

      const newStreak = streak + 1
      setStreak(newStreak)
      setPeakStreak(p => Math.max(p, newStreak))

      if (newStreak > 0 && newStreak % STREAK_THRESHOLD === 0) {
        triggerStarConfetti()
        setShowStreakAnim(true)
        setTimeout(() => setShowStreakAnim(false), 1500)
      }
    } else {
      playError()
      markCardIncorrect(currentQ.correctId)
      setStreak(0)
      setWrongLog(prev => [
        ...prev,
        {
          question:  currentQ.prompt,
          correct:   currentQ.options.find(o => o.isCorrect)?.definition ?? '',
          picked:    option.definition,
        },
      ])
    }

    // Auto-advance after delay
    advanceTimer.current = setTimeout(() => {
      const isLast = qIndex + 1 >= questions.length
      if (isLast) {
        setDone(true)
        const finalScore = isCorrect ? score + 1 : score
        const pct = Math.round((finalScore / questions.length) * 100)
        if (pct === 100) triggerVictoryConfetti()
        else if (pct >= 70) triggerBurstConfetti()
      } else {
        setQIndex(i => i + 1)
        setOptionStates({})
        setAnswered(false)
      }
    }, ADVANCE_DELAY_MS)
  }

  // ─── Keyboard shortcut: 1–4 to pick an option ──────────────────────────────
  const handleKeyDown = useCallback((e) => {
    if (!currentQ || answered || done) return
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return
    const numMap = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }
    if (numMap[e.code] !== undefined) {
      e.preventDefault()
      const opt = currentQ.options[numMap[e.code]]
      if (opt) handleSelectOption(opt)
    }
  }, [currentQ, answered, done]) // eslint-disable-line

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleKeyDown])

  // ─── Guards ──────────────────────────────────────────────────────────────────
  if (!deck) {
    return (
      <div className="text-center py-24 animate-fade-in">
        <p className="text-gray-400 text-sm">Deck not found.</p>
        <Link to="/" className="text-indigo-600 text-sm mt-3 inline-block hover:underline">← Home</Link>
      </div>
    )
  }

  if (allCards.length < 2) {
    return (
      <div className="max-w-md mx-auto text-center py-24 animate-fade-in">
        <div className="text-4xl mb-3">🧠</div>
        <p className="text-zinc-400 font-medium">Need at least 2 cards for Learn mode.</p>
        <p className="text-gray-400 text-sm mt-1">
          Add more cards to this deck to unlock adaptive quizzing.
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

  // ─── Session complete screen ─────────────────────────────────────────────────
  if (done) {
    const pct   = Math.round((score / questions.length) * 100)
    const grade =
      pct === 100 ? 'A+' :
      pct >= 90   ? 'A'  :
      pct >= 80   ? 'B'  :
      pct >= 70   ? 'C'  :
      pct >= 60   ? 'D'  : 'F'

    const gradeColor =
      pct >= 90 ? 'text-emerald-500' :
      pct >= 70 ? 'text-indigo-500'  :
      pct >= 60 ? 'text-yellow-500'  : 'text-red-500'

    return (
      <div className="max-w-xl mx-auto animate-slide-up">
        {/* Score header */}
        <div className="bg-zinc-900 border-zinc-800 rounded-2xl border border-gray-100 shadow-card p-7 mb-4 text-center">
          <div className={`text-6xl font-black tracking-tight ${gradeColor}`}>{grade}</div>
          <div className="text-3xl font-bold text-zinc-100 mt-1">{pct}%</div>
          <p className="text-sm text-zinc-500 mt-1">
            {score} of {questions.length} correct
            {peakStreak >= STREAK_THRESHOLD && (
              <span className="ml-2 text-amber-600 font-medium">
                · 🔥 Peak streak: {peakStreak}
              </span>
            )}
          </p>
        </div>

        {/* Wrong answers review */}
        {wrongLog.length > 0 && (
          <div className="bg-zinc-900 border-zinc-800 rounded-2xl border border-gray-100 shadow-card p-5 mb-4">
            <h3 className="text-sm font-semibold text-zinc-500 mb-3">
              Review Missed ({wrongLog.length})
            </h3>
            <div className="space-y-3">
              {wrongLog.map((entry, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-gray-100 bg-gray-50 p-3.5 text-sm"
                >
                  <p className="font-semibold text-gray-800 mb-1">
                    {entry.question}
                  </p>
                  <p className="text-red-600 text-xs">
                    Your answer: {entry.picked}
                  </p>
                  <p className="text-emerald-600 text-xs mt-0.5">
                    Correct: {entry.correct}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            onClick={buildRound}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors shadow-sm"
          >
            New Round
          </button>
          <Link
            to={`/deck/${deckId}`}
            className="flex-1 border border-zinc-800 hover:bg-gray-50 text-gray-700 font-semibold py-2.5 rounded-xl text-sm text-center transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  // ─── Main quiz UI ────────────────────────────────────────────────────────────
  return (
    <div className="max-w-xl mx-auto animate-fade-in">

      {/* ── Top bar ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between mb-4">
        <Link
          to={`/deck/${deckId}`}
          className="text-xs text-gray-400 hover:text-zinc-400 transition-colors flex items-center gap-1"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M8 10L4 6l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          {deck.title}
        </Link>

        <div className="flex items-center gap-3">
          {/* Streak badge */}
          {streak >= 2 && (
            <motion.div
              key={streak}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex items-center gap-1 text-[11px] font-semibold text-amber-500 bg-amber-50 px-2 py-0.5 rounded-full"
            >
              🔥 {streak}
            </motion.div>
          )}
          {/* Score */}
          <span className="text-xs text-gray-400 tabular-nums">
            {score}
            <span className="text-gray-400"> / </span>
            {qIndex}
          </span>
          {/* Counter */}
          <span className="text-xs text-gray-400 tabular-nums">
            Q{qIndex + 1}/{questions.length}
          </span>
        </div>
      </div>

      {/* ── Progress bar ─────────────────────────────────────── */}
      <ProgressBar
        value={qIndex}
        max={Math.max(questions.length, 1)}
        className="mb-6"
      />

      {/* ── Streak animation overlay ─────────────────────────── */}
      <AnimatePresence>
        {showStreakAnim && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            className="text-center text-2xl mb-4 select-none"
          >
            🔥 {streak} in a row!
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Question card ─────────────────────────────────────── */}
      <AnimatePresence mode="wait" initial={false}>
        {currentQ && (
          <motion.div
            key={qIndex}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {/* Prompt */}
            <div className="bg-zinc-900 border-zinc-800 rounded-2xl border border-gray-100 shadow-card p-6 mb-4 text-center">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-400 mb-2">
                Which definition matches?
              </p>
              <h2 className="text-xl sm:text-2xl font-bold text-zinc-100 leading-snug">
                {currentQ.prompt}
              </h2>

              {/* Show box level of the target card */}
              {(() => {
                const targetCard = allCards.find(c => c.id === currentQ.correctId)
                return targetCard ? (
                  <span
                    className={`inline-block mt-3 text-[10px] font-semibold px-2 py-0.5 rounded-full ${getMasteryBg(
                      targetCard.boxLevel,
                      true
                    )}`}
                  >
                    Box {targetCard.boxLevel}
                  </span>
                ) : null
              })()}
            </div>

            {/* Options */}
            <div className="space-y-2.5">
              {currentQ.options.map((option, i) => {
                const status = optionStates[option.id] ?? OPT.IDLE
                return (
                  <button
                    key={option.id}
                    onClick={() => handleSelectOption(option)}
                    disabled={answered}
                    className={[
                      'w-full text-left flex items-center gap-3 px-4 py-3.5 rounded-xl border-2 text-sm font-medium',
                      'transition-all duration-200 disabled:cursor-default',
                      optionStyle(status),
                    ].join(' ')}
                  >
                    {/* Number badge */}
                    <span
                      className={[
                        'shrink-0 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center',
                        status === OPT.IDLE
                          ? 'bg-gray-100 text-gray-400'
                          : 'bg-transparent text-inherit opacity-40',
                      ].join(' ')}
                    >
                      {i + 1}
                    </span>
                    <span className="flex-1 leading-snug">{option.definition}</span>
                    {optionIcon(status)}
                  </button>
                )
              })}
            </div>

            {/* Keyboard hint */}
            <p className="text-center text-[11px] text-gray-400 mt-4">
              Press 1–{currentQ.options.length} to select
            </p>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  )
}
