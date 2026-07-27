import { useState, useMemo, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import { triggerVictoryConfetti, triggerBurstConfetti } from '../../utils/confetti'
import { gradeWithGemini } from '../../utils/geminiGrader'
import { gradeWithAIFallback } from '../../utils/localGrader'

// ─── Minimum cards ─────────────────────────────────────────────────────────────
const MIN_CARDS = 2

// ─── Question generators ────────────────────────────────────────────────────────

function makeTF(card, allCards) {
  // 50/50 chance: show the real definition, or a randomly-selected wrong one
  const isReal   = Math.random() > 0.5
  const others   = allCards.filter(c => c.id !== card.id)
  const wrongCard = others[Math.floor(Math.random() * others.length)]
  const shownDef = isReal ? card.definition : (wrongCard?.definition ?? card.definition)
  // Re-evaluate truth in case pool was exhausted and we got the same def
  const actuallyTrue = shownDef === card.definition
  return {
    id:            'tf-' + card.id,
    cardId:        card.id,
    type:          'tf',
    term:          card.term,
    shownDef,
    correctAnswer: actuallyTrue ? 'true' : 'false',
    correctDef:    card.definition,
  }
}

function makeMC(card, allCards) {
  const distractors = [...allCards]
    .filter(c => c.id !== card.id)
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)

  const options = [
    { id: 'correct-' + card.id, text: card.definition, isCorrect: true  },
    ...distractors.map(d => ({ id: 'wrong-' + d.id, text: d.definition, isCorrect: false })),
  ].sort(() => Math.random() - 0.5)

  return {
    id:            'mc-' + card.id,
    cardId:        card.id,
    type:          'mc',
    term:          card.term,
    options,
    correctAnswer: card.definition,
    correctDef:    card.definition,
  }
}

function makeWritten(card) {
  return {
    id:            'wr-' + card.id,
    cardId:        card.id,
    type:          'written',
    term:          card.term,
    correctAnswer: card.definition,
    correctDef:    card.definition,
  }
}

function buildTest(cards) {
  const shuffled = [...cards].sort(() => Math.random() - 0.5)
  const cycle    = ['mc', 'tf', 'written']
  return shuffled.map((card, i) => {
    switch (cycle[i % cycle.length]) {
      case 'tf':      return makeTF(card, cards)
      case 'mc':      return makeMC(card, cards)
      default:        return makeWritten(card)
    }
  })
}



// ─── Grader ────────────────────────────────────────────────────────────────────
async function gradeTestAsync(questions, answers) {
  const gradedPromises = questions.map(async (q) => {
    const raw = (answers[q.id] ?? '').toString().trim()
    let isCorrect = false
    let isGradedLocally = false
    let feedback = ''

    if (q.type === 'tf') {
      isCorrect = raw.toLowerCase() === q.correctAnswer.toLowerCase()
    } else if (q.type === 'mc') {
      isCorrect = raw === q.correctAnswer
    } else {
      // Async Gemini grading for written
      const geminiResult = await gradeWithGemini(q.term, raw, q.correctAnswer)
      if (geminiResult) {
        isCorrect = geminiResult.isCorrect
        feedback = geminiResult.feedback
        isGradedLocally = Boolean(geminiResult.isLocalFallback ?? !geminiResult.isAiGraded)
      } else {
        // Fallback to local
        const localRes = await gradeWithAIFallback(raw, q.correctAnswer)
        isCorrect = typeof localRes === 'object' ? localRes.isCorrect : Boolean(localRes)
        isGradedLocally = true
      }
    }

    return { ...q, userAnswer: raw, isCorrect, isGradedLocally, feedback }
  })
  return Promise.all(gradedPromises)
}

// ─── Letter grade + colour ─────────────────────────────────────────────────────
function toLetterGrade(pct) {
  if (pct >= 97) return 'A+'
  if (pct >= 93) return 'A'
  if (pct >= 90) return 'A−'
  if (pct >= 87) return 'B+'
  if (pct >= 83) return 'B'
  if (pct >= 80) return 'B−'
  if (pct >= 77) return 'C+'
  if (pct >= 73) return 'C'
  if (pct >= 70) return 'C−'
  if (pct >= 67) return 'D+'
  if (pct >= 63) return 'D'
  if (pct >= 60) return 'D−'
  return 'F'
}

function gradeColor(pct) {
  if (pct >= 90) return 'text-emerald-500'
  if (pct >= 70) return 'text-indigo-500'
  if (pct >= 60) return 'text-yellow-500'
  return 'text-red-500'
}

function typeLabel(type) {
  if (type === 'tf')      return 'True / False'
  if (type === 'mc')      return 'Multiple Choice'
  return 'Written Response'
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function TestMode() {
  const { deckId } = useParams()
  const { getDeckById, getActiveCardsByDeckId, addTestScore, markCardCorrect, markCardIncorrect } = useApp()

  const deck     = getDeckById(deckId)
  const allCards = getActiveCardsByDeckId(deckId)

  // Build a fixed test on mount; rebuild when card count changes
  const questions = useMemo(
    () => (allCards.length >= MIN_CARDS ? buildTest(allCards) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allCards.length],
  )

  const [answers,   setAnswers]   = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [results,   setResults]   = useState(null)
  const [isGrading, setIsGrading] = useState(false)
  const topRef                    = useRef(null)

  function setAnswer(qId, value) {
    setAnswers(prev => ({ ...prev, [qId]: value }))
  }

  async function handleSubmit() {
    setIsGrading(true)
    const graded  = await gradeTestAsync(questions, answers)
    const correct = graded.filter(q => q.isCorrect).length
    const pct     = Math.round((correct / graded.length) * 100)
    setResults({ graded, correct, total: graded.length, pct })
    setIsGrading(false)
    setSubmitted(true)
    addTestScore(deckId, pct)
    
    // Apply adaptive mastery for all questions
    graded.forEach(q => {
      if (q.isCorrect) markCardCorrect(q.cardId)
      else markCardIncorrect(q.cardId)
    })

    if (pct >= 90) triggerVictoryConfetti()
    else if (pct >= 70) triggerBurstConfetti()
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth' }), 80)
  }

  function handleRetake() {
    setAnswers({})
    setSubmitted(false)
    setResults(null)
    setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth' }), 80)
  }

  // ── Guards ───────────────────────────────────────────────────────────────────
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
        <div className="text-4xl mb-3">📝</div>
        <p className="text-gray-600 font-medium">
          Need at least {MIN_CARDS} cards for Test mode.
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

  // ── Results view ─────────────────────────────────────────────────────────────
  if (submitted && results) {
    const { graded, correct, total, pct } = results
    const grade  = toLetterGrade(pct)
    const color  = gradeColor(pct)

    // Per-type breakdown
    const tfRight  = graded.filter(q => q.type === 'tf'      && q.isCorrect).length
    const tfTotal  = graded.filter(q => q.type === 'tf').length
    const mcRight  = graded.filter(q => q.type === 'mc'      && q.isCorrect).length
    const mcTotal  = graded.filter(q => q.type === 'mc').length
    const wrRight  = graded.filter(q => q.type === 'written' && q.isCorrect).length
    const wrTotal  = graded.filter(q => q.type === 'written').length

    return (
      <div ref={topRef} className="max-w-2xl mx-auto animate-slide-up">

        {/* ── Score header ───────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-7 mb-5 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest mb-2">Final Score</p>
          <div className={`text-7xl font-black tracking-tighter leading-none ${color}`}>
            {grade}
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">{pct}%</div>
          <p className="text-sm text-gray-500 mt-1">
            {correct} of {total} correct
          </p>

          {/* Type breakdown */}
          <div className="mt-5 grid grid-cols-3 divide-x divide-gray-100 text-center">
            {[
              { label: 'True / False',     right: tfRight, total: tfTotal },
              { label: 'Multiple Choice',  right: mcRight, total: mcTotal },
              { label: 'Written',          right: wrRight, total: wrTotal },
            ].map(row => (
              <div key={row.label} className="px-2">
                <div className="text-sm font-semibold text-gray-700">
                  {row.right}/{row.total}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">{row.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Per-question breakdown ────────────────────────────── */}
        <div className="space-y-3 mb-6">
          {graded.map((q, i) => (
            <div
              key={q.id}
              className={[
                'bg-white rounded-xl border p-4 shadow-sm transition-colors',
                q.isCorrect ? 'border-emerald-500/30' : 'border-red-500/30',
              ].join(' ')}
            >
              <div className="flex items-start gap-3">
                {/* Status icon */}
                <div
                  className={[
                    'shrink-0 w-6 h-6 rounded-full flex items-center justify-center mt-0.5',
                    q.isCorrect ? 'bg-emerald-500/20' : 'bg-red-500/20',
                  ].join(' ')}
                >
                  {q.isCorrect ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <path d="M2 5l2.5 2.5L8 3" stroke="#10B981" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                      <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round"/>
                    </svg>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  {/* Number + type tag */}
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-bold text-gray-300">Q{i + 1}</span>
                    <span className="text-[10px] text-gray-200">·</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                      {typeLabel(q.type)}
                    </span>
                    {q.type === 'written' && (
                      <span className="text-[10px] italic text-gray-300 ml-auto">
                        {q.isGradedLocally ? '(graded locally)' : '(graded by AI)'}
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-gray-900">{q.term}</p>

                  {/* For TF: show which definition was tested */}
                  {q.type === 'tf' && (
                    <p className="text-xs text-gray-500 mt-0.5 italic leading-relaxed">
                      Shown: "{q.shownDef}"
                    </p>
                  )}

                  {/* Show mismatch details or AI feedback */}
                  {(!q.isCorrect || q.feedback) && (
                    <div className="mt-2 space-y-1 text-xs">
                      {!q.isCorrect && (
                        <>
                          <p>
                            <span className="font-medium text-red-700">Your answer: </span>
                            <span className="text-red-700">
                              {q.userAnswer || '(no answer)'}
                            </span>
                          </p>
                          <p>
                            <span className="font-medium text-emerald-600">Correct: </span>
                            <span className="text-emerald-700">{q.correctDef}</span>
                          </p>
                        </>
                      )}
                      {q.feedback && (
                        <p className="mt-1.5 p-2 bg-indigo-50/50 rounded-lg text-indigo-700 border border-indigo-100/50">
                          <span className="font-semibold mr-1">AI Feedback:</span>
                          {q.feedback}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Actions ──────────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row gap-2.5 pb-10">
          <button
            onClick={handleRetake}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl text-sm transition-colors shadow-sm"
          >
            Retake Test
          </button>
          <Link
            to={`/deck/${deckId}`}
            className="flex-1 border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold py-2.5 rounded-xl text-sm text-center transition-colors"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  // ── Test form ─────────────────────────────────────────────────────────────────
  const answeredCount = questions.filter(q => {
    const a = answers[q.id]
    return a !== undefined && a !== ''
  }).length

  return (
    <div ref={topRef} className="max-w-2xl mx-auto animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <Link
            to={`/deck/${deckId}`}
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors flex items-center gap-1 mb-1"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M8 10L4 6l4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            {deck.title}
          </Link>
          <h1 className="text-lg font-bold text-gray-900">Test</h1>
        </div>
        <div className="text-right">
          <div className="text-xs font-medium text-gray-500">
            {answeredCount}/{questions.length} answered
          </div>
          <div className="text-[10px] text-gray-400 mt-0.5">
            {questions.filter(q => q.type === 'mc').length} MC ·{' '}
            {questions.filter(q => q.type === 'tf').length} TF ·{' '}
            {questions.filter(q => q.type === 'written').length} Written
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-gray-100 rounded-full overflow-hidden mb-7">
        <div
          className="h-full bg-indigo-500 rounded-full transition-all duration-300"
          style={{ width: `${questions.length > 0 ? (answeredCount / questions.length) * 100 : 0}%` }}
        />
      </div>

      {/* Questions */}
      <div className="space-y-5">
        {questions.map((q, i) => (
          <QuestionBlock
            key={q.id}
            question={q}
            index={i}
            answer={answers[q.id]}
            onChange={val => setAnswer(q.id, val)}
          />
        ))}
      </div>

      {/* Submit area */}
      <div className="mt-8 pb-10">
        {answeredCount < questions.length && (
          <p className="text-center text-xs text-gray-400 mb-3">
            {questions.length - answeredCount} question
            {questions.length - answeredCount !== 1 ? 's' : ''} unanswered — you can still submit
          </p>
        )}
        <button
          onClick={handleSubmit}
          disabled={isGrading}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3.5 rounded-xl text-sm transition-colors shadow-sm disabled:opacity-50 disabled:cursor-wait flex items-center justify-center gap-2"
        >
          {isGrading ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Grading with AI...
            </>
          ) : (
            'Submit Test'
          )}
        </button>
      </div>
    </div>
  )
}

// ─── Question block ────────────────────────────────────────────────────────────
function QuestionBlock({ question: q, index, answer, onChange }) {
  const isAnswered = answer !== undefined && answer !== ''

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, delay: Math.min(index * 0.022, 0.4) }}
      className="bg-white rounded-2xl border border-gray-100 shadow-card p-5"
    >
      {/* Type label + answered badge */}
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[10px] font-bold text-gray-300">Q{index + 1}</span>
        <span className="text-[10px] text-gray-200">·</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
          {typeLabel(q.type)}
        </span>
        {isAnswered && (
          <span className="ml-auto text-[10px] font-semibold text-emerald-600">
            ✓ Answered
          </span>
        )}
      </div>

      <div className="mb-4">
        {q.type === 'tf' ? (
          <>
            <p className="text-xs text-gray-500 mb-2">
              Is this the correct definition of{' '}
              <span className="font-semibold text-indigo-600 not-italic">{q.term}</span>?
            </p>
            <p className="text-sm text-gray-800 bg-gray-50 rounded-xl p-3.5 border border-gray-100 leading-relaxed italic">
              "{q.shownDef}"
            </p>
          </>
        ) : (
          <p className="text-sm font-semibold text-gray-900">
            {q.type === 'written'
              ? <>Define: <span className="text-indigo-600">{q.term}</span></>
              : <>What is the definition of <span className="text-indigo-600">"{q.term}"</span>?</>
            }
          </p>
        )}
      </div>

      {/* Input */}
      {q.type === 'tf' && (
        <TrueFalseInput value={answer ?? ''} onChange={onChange} />
      )}
      {q.type === 'mc' && (
        <MCInput options={q.options} value={answer ?? ''} onChange={onChange} />
      )}
      {q.type === 'written' && (
        <WrittenInput value={answer ?? ''} onChange={onChange} />
      )}
    </motion.div>
  )
}

// ─── True / False input ────────────────────────────────────────────────────────
function TrueFalseInput({ value, onChange }) {
  return (
    <div className="flex gap-2.5">
      {['true', 'false'].map(opt => (
        <button
          key={opt}
          onClick={() => onChange(opt)}
          className={[
            'flex-1 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold capitalize transition-all bg-white hover:bg-gray-50 hover:border-gray-300',
            value === opt
              ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-700 shadow-[0_0_0_3px_rgba(99,102,241,0.3)]'
              : 'text-gray-500',
          ].join(' ')}
        >
          {opt === 'true' ? '✓ True' : '✗ False'}
        </button>
      ))}
    </div>
  )
}

// ─── Multiple choice input ─────────────────────────────────────────────────────
function MCInput({ options, value, onChange }) {
  return (
    <div className="space-y-2">
      {options.map((opt, i) => {
        const isSelected = value === opt.text
        return (
          <button
            key={opt.id}
            onClick={() => onChange(opt.text)}
            className={[
              'w-full text-left flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-sm transition-all bg-white hover:bg-gray-50 hover:border-gray-300',
              isSelected
                ? 'border-indigo-500/50 bg-indigo-50 text-indigo-700 font-medium shadow-[0_0_0_3px_rgba(99,102,241,0.3)]'
                : 'border-gray-200 text-gray-500',
            ].join(' ')}
          >
            <span
              className={[
                'shrink-0 w-5 h-5 rounded-full border text-[10px] font-bold flex items-center justify-center transition-all',
                isSelected
                  ? 'border-indigo-500 bg-indigo-500 text-white'
                  : 'border-gray-300 text-gray-400',
              ].join(' ')}
            >
              {i + 1}
            </span>
            <span className="leading-snug flex-1">{opt.text}</span>
          </button>
        )
      })}
    </div>
  )
}

// ─── Written response input ────────────────────────────────────────────────────
function WrittenInput({ value, onChange }) {
  return (
    <div className="relative">
      <textarea
        rows={3}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder="Type your answer here…"
        className={[
          'w-full border rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400',
          'focus:outline-none transition-colors resize-none leading-relaxed bg-white border-gray-200',
          value
            ? 'border-indigo-400 bg-indigo-50 focus:border-indigo-500'
            : 'border-gray-200 focus:border-indigo-400 focus:bg-white shadow-sm',
        ].join(' ')}
      />
      {value && (
        <span className="absolute bottom-2.5 right-3 text-[10px] text-gray-400">
          {value.trim().split(/\s+/).filter(Boolean).length} words
        </span>
      )}
    </div>
  )
}
