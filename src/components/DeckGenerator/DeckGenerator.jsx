import { useState, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { parseRawText, detectFormat } from '../../utils/parser'
import { useApp } from '../../context/AppContext'
import { useAudio } from '../../hooks/useAudio'
import { motion, AnimatePresence } from 'framer-motion'
import { generateDeckFromDocument } from '../../utils/geminiGrader'

const PALETTE = [
  { hex: '#4F46E5', name: 'Indigo'   },
  { hex: '#7C3AED', name: 'Violet'   },
  { hex: '#DB2777', name: 'Pink'     },
  { hex: '#059669', name: 'Emerald'  },
  { hex: '#D97706', name: 'Amber'    },
  { hex: '#DC2626', name: 'Red'      },
  { hex: '#0891B2', name: 'Cyan'     },
  { hex: '#64748B', name: 'Slate'    },
]

const SAMPLE_TEXT = `Mitochondria\tPowerhouse of the cell; generates ATP via cellular respiration
Nucleus\tControl center; contains DNA and directs cell activities
Cell Membrane\tSemi-permeable phospholipid bilayer controlling what enters/exits
Ribosome\tSite of protein synthesis; translates mRNA into polypeptides
Chloroplast\tSite of photosynthesis; converts light energy into glucose
Vacuole\tStorage organelle; regulates water balance and stores nutrients
Lysosome\tContains digestive enzymes; breaks down cellular waste
Golgi Apparatus\tPackages and ships proteins — the "post office" of the cell`

export default function DeckGenerator() {
  const navigate            = useNavigate()
  const { createDeck, createCards } = useApp()
  const { playFlip }        = useAudio()
  const textareaRef         = useRef(null)

  const [title,       setTitle]       = useState('')
  const [description, setDescription] = useState('')
  const [rawText,     setRawText]     = useState('')
  const [color,       setColor]       = useState(PALETTE[0].hex)
  const [submitting,  setSubmitting]  = useState(false)
  const [showPreview, setShowPreview] = useState(true)
  const [showAllPreview, setShowAllPreview] = useState(false)
  
  const [aiCards, setAiCards] = useState(null)
  const [isGeneratingAI, setIsGeneratingAI] = useState(false)

  const parsedCards = useMemo(() => aiCards || parseRawText(rawText), [rawText, aiCards])
  const detectedFmt = useMemo(() => detectFormat(rawText), [rawText])
  const canSubmit   = title.trim().length > 0 && parsedCards.length > 0 && !submitting

  // Clear AI cards if user manually edits the text significantly
  useMemo(() => {
    if (aiCards) {
      setAiCards(null)
    }
  }, [rawText])

  async function handleGenerateAI() {
    if (!rawText.trim()) return
    setIsGeneratingAI(true)
    try {
      const generated = await generateDeckFromDocument(rawText)
      if (generated && generated.length > 0) {
        setAiCards(generated)
        setShowPreview(true)
      }
    } catch (err) {
      console.error('Failed to generate with AI:', err)
      alert('Failed to generate with AI. Please make sure you have a valid Gemini API key.')
    } finally {
      setIsGeneratingAI(false)
    }
  }

  function handleLoadSample() {
    setRawText(SAMPLE_TEXT)
    if (!title) setTitle('Cell Biology Basics')
    textareaRef.current?.focus()
  }

  function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    const deck = createDeck(title.trim(), description.trim(), color)
    createCards(deck.id, parsedCards)
    navigate(`/deck/${deck.id}`)
  }

  return (
    <div className="max-w-2xl mx-auto animate-slide-up">

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">Create New Deck</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Paste tab-, comma-, or line-separated study material — we parse it instantly.
        </p>
      </div>

      <div className="space-y-4">

        {/* ── Title + Description ── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
              Deck Title *
            </label>
            <input
              type="text"
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="e.g. Biology Chapter 7, Spanish Verbs…"
              maxLength={80}
              className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition shadow-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
              Description <span className="font-normal normal-case text-gray-400">(optional)</span>
            </label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Short description…"
              maxLength={120}
              className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition shadow-sm"
            />
          </div>

          {/* Colour picker */}
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
              Accent Colour
            </label>
            <div className="flex gap-2">
              {PALETTE.map(p => (
                <button
                  key={p.hex}
                  title={p.name}
                  onClick={() => setColor(p.hex)}
                  className={[
                    'w-6 h-6 rounded-full transition-transform',
                    color === p.hex
                      ? 'scale-125 ring-2 ring-offset-2 ring-gray-300'
                      : 'hover:scale-110',
                  ].join(' ')}
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ── Paste Area ── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
              Study Material *
            </label>
            <div className="flex gap-4 items-center">
              <button
                onClick={handleGenerateAI}
                disabled={isGeneratingAI || !rawText.trim()}
                className="flex items-center gap-1.5 text-[11px] font-semibold bg-gradient-to-r from-indigo-500 to-purple-500 text-white px-3 py-1.5 rounded-full hover:shadow-md hover:scale-105 transition-all disabled:opacity-50 disabled:scale-100 disabled:cursor-not-allowed"
              >
                {isGeneratingAI ? (
                  <>
                    <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>✨ Auto-Generate with AI</>
                )}
              </button>
              <button
                onClick={handleLoadSample}
                className="text-[11px] text-indigo-500 hover:text-indigo-700 font-medium transition-colors"
              >
                Load sample data ↗
              </button>
            </div>
          </div>

          <textarea
            ref={textareaRef}
            value={rawText}
            onChange={e => setRawText(e.target.value)}
            rows={11}
            spellCheck={false}
            placeholder={
              'Paste your data here. Supported formats:\n\n' +
              'Tab-separated (TSV):\n  Mitochondria  →  Powerhouse of the cell\n\n' +
              'Comma-separated (CSV):\n  Hydrogen, The lightest element\n\n' +
              'Alternate lines:\n  Photosynthesis\n  Conversion of light to energy'
            }
            className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent resize-none leading-relaxed shadow-sm"
          />

          {/* Format detector */}
          {rawText && (
            <div className="mt-2 flex items-center gap-2">
              {detectedFmt ? (
                <span className="text-[11px] text-emerald-400 font-medium">
                  ✓ Detected: {detectedFmt}
                </span>
              ) : (
                <span className="text-[11px] text-gray-400">Paste text above to detect format</span>
              )}
            </div>
          )}
        </div>

        {/* ── Live Preview ── */}
        {parsedCards.length > 0 && (
          <div className="bg-indigo-50/50 rounded-2xl border border-indigo-100 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wider">Preview</span>
                <span className="text-xs bg-indigo-500 text-white font-bold px-2 py-0.5 rounded-full">
                  {parsedCards.length} cards
                </span>
              </div>
              <button
                onClick={() => {
                  setShowPreview(v => !v)
                  playFlip()
                }}
                className="text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold transition-colors"
              >
                {showPreview ? 'Hide' : 'Show'}
              </button>
            </div>

            <AnimatePresence>
              {showPreview && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="relative mt-3 overflow-hidden"
                >
                  <div className={`space-y-2 relative transition-all duration-300 ${showAllPreview ? 'max-h-64 overflow-y-auto pr-1' : ''}`}>
                    {parsedCards.slice(0, showAllPreview ? parsedCards.length : 3).map((card, i) => {
                      const isLastOfPreview = !showAllPreview && i === 2 && parsedCards.length > 3
                      return (
                        <motion.div
                          layout
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          key={card.term + i}
                          className={`bg-white rounded-xl border border-gray-100 p-4 flex gap-4 items-start shadow-sm transition-all duration-300 relative ${isLastOfPreview ? 'opacity-40 blur-[1px]' : ''}`}
                        >
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 shrink-0">
                            #{i + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="font-medium text-gray-900 text-sm">{card.term}</div>
                            <div className="text-xs text-gray-600 mt-0.5 leading-relaxed whitespace-pre-wrap">
                              {card.definition}
                            </div>
                          </div>
                          {isLastOfPreview && (
                            <div className="absolute inset-0 bg-gradient-to-t from-gray-50 to-transparent pointer-events-none rounded-xl" />
                          )}
                        </motion.div>
                      )
                    })}
                  </div>
                  {parsedCards.length > 3 && (
                    <div className="mt-3">
                      <button
                        onClick={() => {
                          setShowAllPreview(!showAllPreview)
                          playFlip()
                        }}
                        className="w-full flex items-center justify-center gap-2 bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md hover:border-indigo-300 hover:bg-indigo-50 hover:-translate-y-0.5 transition-all duration-300 group"
                      >
                        <span className="text-sm font-semibold text-gray-700 group-hover:text-indigo-600 transition-colors">
                          {showAllPreview ? 'Hide preview' : `+${parsedCards.length - 3} show more`}
                        </span>
                        <svg
                          className={`shrink-0 text-gray-400 group-hover:text-indigo-500 transition-all duration-300 ${showAllPreview ? 'rotate-180' : ''}`}
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          fill="none"
                        >
                          <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Parse error state */}
        {rawText && parsedCards.length === 0 && (
          <div className="bg-red-550/10 bg-red-50 rounded-2xl border border-red-100 p-4 text-sm text-red-700">
            <strong className="font-semibold">Couldn't parse any cards.</strong>{' '}
            Make sure terms and definitions are separated by a tab, comma, colon, or on alternating lines/blocks.
          </div>
        )}

        {/* ── Submit ── */}
        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          className={[
            'w-full py-3 rounded-xl font-semibold text-sm transition-all shadow-sm',
            canSubmit
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-md'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed border border-gray-200',
          ].join(' ')}
        >
          {submitting
            ? 'Creating deck…'
            : parsedCards.length > 0
            ? `Create Deck · ${parsedCards.length} cards`
            : 'Create Deck'}
        </button>

      </div>
    </div>
  )
}
