import { useState, useRef, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import { gradeWithGemini } from '../../utils/geminiGrader'
import { gradeWithAIFallback } from '../../utils/localGrader'
import { triggerBurstConfetti, triggerVictoryConfetti } from '../../utils/confetti'
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts'

export default function SmartQAMode() {
  const { deckId } = useParams()
  const { getDeckById, getActiveCardsByDeckId, markCardCorrect, markCardIncorrect } = useApp()
  const deck = getDeckById(deckId)
  const cards = getActiveCardsByDeckId(deckId)

  const [queue, setQueue] = useState(() => {
    return cards.length > 0 ? [...cards].sort(() => Math.random() - 0.5) : []
  })
  const [batchStart, setBatchStart] = useState(0)
  const [inputs, setInputs] = useState({})
  const [isGrading, setIsGrading] = useState(false)
  const [results, setResults] = useState(null)
  const [done, setDone] = useState(false)
  const [score, setScore] = useState(0)

  const BATCH_SIZE = 5
  const currentBatch = queue.slice(batchStart, batchStart + BATCH_SIZE)

  // Shortcuts
  useKeyboardShortcuts({
    'Enter': () => {
      if (results) {
        handleNextBatch()
      }
    }
  }, false)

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

  if (cards.length === 0) {
    return (
      <div className="max-w-md mx-auto text-center py-24 animate-fade-in">
        <div className="text-4xl mb-3">🤖</div>
        <p className="text-gray-600 font-medium">No cards in this deck.</p>
        <Link
          to={`/deck/${deckId}`}
          className="text-indigo-600 text-sm mt-4 inline-block hover:underline"
        >
          Back to Deck
        </Link>
      </div>
    )
  }

  const handleSubmit = async () => {
    if (isGrading) return
    const hasAnyInput = currentBatch.some(card => (inputs[card.id] || '').trim())
    if (!hasAnyInput) return
    setIsGrading(true)

    const batchResults = {}
    let batchCorrect = 0

    await Promise.all(
      currentBatch.map(async (card) => {
        const userAnswer = (inputs[card.id] || '').trim()
        if (!userAnswer) {
          markCardIncorrect(card.id)
          batchResults[card.id] = { isCorrect: false }
          return
        }
        const gradingResult = await gradeWithGemini(card.term, userAnswer, card.definition)
        
        let isCorrect = false
        let feedback = ''
        let isAiGraded = gradingResult?.isAiGraded ?? false
        let isLocalFallback = gradingResult?.isLocalFallback ?? true

        if (gradingResult) {
          isCorrect = gradingResult.isCorrect
          feedback = gradingResult.feedback
        } else {
          // Fallback to local
          const localRes = gradeWithAIFallback(userAnswer, card.definition)
          isCorrect = typeof localRes === 'object' ? localRes.isCorrect : Boolean(localRes)
          feedback = isCorrect 
            ? 'Correct (graded locally)' 
            : `The expected answer was: ${card.definition}`
          isAiGraded = false
          isLocalFallback = true
        }

        if (isCorrect) {
          markCardCorrect(card.id)
          batchResults[card.id] = { isCorrect: true, feedback, isAiGraded, isLocalFallback }
          batchCorrect++
        } else {
          markCardIncorrect(card.id)
          batchResults[card.id] = { isCorrect: false, feedback, isAiGraded, isLocalFallback }
        }
      })
    )

    setScore(s => s + batchCorrect)
    setResults(batchResults)
    setIsGrading(false)
  }

  const handleOverride = (cardId) => {
    setResults(prev => ({
      ...prev,
      [cardId]: {
        ...prev[cardId],
        isCorrect: true,
        feedback: "Overridden by user. Marked as correct.",
      }
    }))
    markCardCorrect(cardId)
    setScore(s => s + 1)
  }

  const handleNextBatch = () => {
    const nextStart = batchStart + BATCH_SIZE
    if (nextStart >= queue.length) {
      setDone(true)
      const finalScore = score
      if (finalScore === queue.length) {
        triggerVictoryConfetti()
      } else if (finalScore / queue.length >= 0.6) {
        triggerBurstConfetti()
      }
    } else {
      setBatchStart(nextStart)
      setInputs({})
      setResults(null)
    }
  }

  if (done) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 animate-fade-in text-center">
        <h2 className="text-3xl font-bold text-gray-900 mb-4">Smart Q&A Complete!</h2>
        <p className="text-gray-600 mb-8">You scored {score} out of {queue.length}</p>
        <div className="flex gap-4 justify-center">
          <button
            onClick={() => {
              setQueue([...cards].sort(() => Math.random() - 0.5))
              setBatchStart(0)
              setScore(0)
              setDone(false)
              setResults(null)
              setInputs({})
            }}
            className="px-6 py-3 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-500 transition-colors"
          >
            Study Again
          </button>
          <Link
            to={`/deck/${deckId}`}
            className="px-6 py-3 rounded-xl bg-white text-gray-700 font-medium hover:bg-gray-50 transition-colors border border-gray-200"
          >
            Back to Deck
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 relative min-h-[calc(100vh-8rem)] flex flex-col">
      <div className="flex items-center justify-between mb-8">
        <span className="text-sm font-semibold text-gray-500 tracking-wider uppercase">
          Smart Q&A
        </span>
        <span className="text-sm font-medium text-gray-500 tabular-nums">
          {Math.min(batchStart + BATCH_SIZE, queue.length)} / {queue.length}
        </span>
      </div>

      <div className="flex-1 flex flex-col gap-6 max-w-xl mx-auto w-full">
        {currentBatch.map((card, i) => (
          <motion.div
            key={card.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="bg-white border border-gray-100 rounded-3xl p-6 shadow-card"
          >
            {/* Question */}
            <div className="mb-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                  Question {batchStart + i + 1}
                </span>
                {results && results[card.id] && (
                  <span className="text-xs italic text-gray-400">
                    {results[card.id].isAiGraded || !results[card.id].isLocalFallback ? '(graded by AI)' : '(graded locally)'}
                  </span>
                )}
              </div>
              <h3 className="text-lg font-semibold text-gray-900 leading-relaxed mt-1">
                {card.term}
              </h3>
            </div>

            {/* Answer Input */}
            <div className="relative">
              <textarea
                value={inputs[card.id] || ''}
                onChange={e => setInputs(prev => ({ ...prev, [card.id]: e.target.value }))}
                disabled={isGrading || results !== null}
                placeholder="Type your answer here..."
                className="w-full bg-gray-50 border border-gray-200 rounded-xl p-4 text-gray-900 text-base placeholder-gray-400 focus:outline-none focus:border-indigo-400 focus:bg-white shadow-sm transition-all duration-300 resize-none h-24 disabled:opacity-50"
              />

              {/* Inline Feedback */}
              {results && results[card.id] && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mt-2 rounded-xl px-4 py-3 text-sm font-medium ${
                    results[card.id].isCorrect
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {results[card.id].isCorrect ? (
                    '✓ Correct!'
                  ) : (
                    <>
                      ✗ Not quite right.
                      <span className="block text-gray-600 mt-1 font-normal">
                        Correct answer: <span className="font-semibold">{card.definition}</span>
                      </span>
                    </>
                  )}
                  {results[card.id].feedback && (
                    <span className="block mt-2 text-gray-600 font-normal italic opacity-90 border-t border-current pt-2">
                      "{results[card.id].feedback}"
                    </span>
                  )}
                  {!results[card.id].isCorrect && (
                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() => handleOverride(card.id)}
                        className="text-xs font-semibold bg-white text-gray-700 border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
                      >
                        I was right (Override)
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          </motion.div>
        ))}

        {/* Action Buttons */}
        <div className="flex justify-end pb-8">
          {!results ? (
            <button
              onClick={handleSubmit}
              disabled={isGrading || !currentBatch.some(card => (inputs[card.id] || '').trim())}
              className="px-8 py-3 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-md"
            >
              {isGrading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Grading...
                </>
              ) : (
                <>Submit All</>  
              )}
            </button>
          ) : (
            <button
              onClick={handleNextBatch}
              className="px-8 py-3 rounded-xl bg-indigo-600 text-white font-medium hover:bg-indigo-500 transition-colors flex items-center gap-2 shadow-md"
            >
              {batchStart + BATCH_SIZE >= queue.length ? 'See Results' : 'Next Batch'}
              <span className="text-indigo-300 text-sm ml-1">↵</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
