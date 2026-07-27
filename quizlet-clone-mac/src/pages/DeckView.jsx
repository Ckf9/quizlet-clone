import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { computeDeckStats, getMasteryBg, getMasteryLabel } from '../utils/leitner'
import ProgressBar from '../components/shared/ProgressBar'
import { STUDY_MODES } from '../constants/studyModes'

export default function DeckView() {
  const { deckId } = useParams()
  const [isExpanded, setIsExpanded] = useState(false)
  const [cardSearch, setCardSearch] = useState('')
  const [menuOpenId, setMenuOpenId] = useState(null)
  const [editingCardId, setEditingCardId] = useState(null)
  const [editTerm, setEditTerm] = useState('')
  const [editDef, setEditDef] = useState('')
  const {
    getDeckById,
    getCardsByDeckId,
    getActiveCardsByDeckId,
    updateCard,
    deleteCard,
    createCards,
    resetDeckProgress,
    getTestScores,
    getBlastHighScore,
    getAnkiDueCards,
  } = useApp()

  const deck = getDeckById(deckId)
  const allCards = getCardsByDeckId(deckId)
  const cards = getActiveCardsByDeckId(deckId)
  const stats = computeDeckStats(allCards)
  const testScores = getTestScores(deckId)
  const bestTest = testScores.length > 0 ? Math.max(...testScores) : null
  const blastBest = getBlastHighScore(deckId)
  const ankiDue = getAnkiDueCards(deckId)

  const filteredCards = allCards
    .filter(c =>
      c.term.toLowerCase().includes(cardSearch.toLowerCase()) ||
      c.definition.toLowerCase().includes(cardSearch.toLowerCase())
    )
    .sort((a, b) => a.boxLevel - b.boxLevel)

  if (!deck) {
    return (
      <div className="text-center py-24 animate-fade-in">
        <p className="text-gray-400 text-sm">Deck not found.</p>
        <Link to="/" className="text-indigo-600 text-sm mt-3 inline-block hover:underline">
          ← All Decks
        </Link>
      </div>
    )
  }

  function handleReset() {
    if (window.confirm('Reset all Leitner + Anki progress for this deck? This cannot be undone.')) {
      resetDeckProgress(deck.id)
    }
  }

  return (
    <div className="max-w-2xl mx-auto animate-fade-in">

      {/* ── Breadcrumb ──────────────────────────────────────────── */}
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 mb-4 transition-colors"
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
        All Decks
      </Link>

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-start gap-3 mb-6">
        <div
          className="w-3 h-3 rounded-full mt-2 shrink-0 shadow-[0_0_10px_currentColor] opacity-80"
          style={{ backgroundColor: deck.color, color: deck.color }}
        />
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 leading-tight">
            {deck.title}
          </h1>
          {deck.description && (
            <p className="text-sm text-gray-500 mt-0.5">{deck.description}</p>
          )}
        </div>
      </div>

      {/* ── Stats panel ─────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-card p-5 mb-5">
        {/* Leitner box breakdown */}
        <div className="grid grid-cols-4 gap-2 mb-4 text-center">
          {[
            { label: 'Total', value: stats.total, color: 'text-gray-800' },
            { label: 'Learning', value: stats.learning, color: 'text-red-500' },
            { label: 'Reviewing', value: stats.familiar + stats.reviewing, color: 'text-yellow-500' },
            { label: 'Mastered', value: stats.almostThere + stats.mastered, color: 'text-emerald-500' },
          ].map(s => (
            <div key={s.label}>
              <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
              <div className="text-[10px] text-gray-400 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-xs text-gray-500 font-medium">Overall Mastery</span>
          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${getMasteryBg(stats.pct, false)}`}>
            {getMasteryLabel(stats.pct, false)} ({stats.pct}%)
          </span>
        </div>
        <ProgressBar value={stats.pct} max={100} />

        {/* Secondary metrics row */}
        <div className="flex items-center justify-between mt-3 gap-4 flex-wrap">
          <div className="flex items-center gap-3 text-[11px] text-gray-500 flex-wrap">
            {bestTest !== null && (
              <span>Best test: <strong className="text-gray-900">{bestTest}%</strong></span>
            )}
            {blastBest !== null && (
              <span>Blast best: <strong className="text-gray-900">{blastBest} pts</strong></span>
            )}
            {ankiDue.length > 0 && (
              <span className="text-indigo-600 font-medium">
                {ankiDue.length} card{ankiDue.length !== 1 ? 's' : ''} due (Anki)
              </span>
            )}
          </div>
          <button
            onClick={handleReset}
            className="text-[11px] text-gray-400 hover:text-red-500 transition-colors shrink-0"
          >
            Reset progress
          </button>
        </div>
      </div>

      {/* ── Study mode cards ─────────────────────────────────────── */}
      {cards.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
          {STUDY_MODES.map(mode => {
            const disabled = cards.length < mode.minCards
            const El = disabled ? 'div' : Link

            return (
              <El
                key={mode.path}
                to={disabled ? undefined : `/deck/${deckId}/${mode.path}`}
                className={[
                  'relative flex items-center gap-4 p-4 bg-white rounded-2xl border shadow-sm',
                  'transition-all duration-300 overflow-hidden',
                  disabled
                    ? 'border-gray-100 opacity-50 cursor-not-allowed bg-gray-50'
                    : 'border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 hover:-translate-y-0.5 cursor-pointer group hover:shadow-md',
                ].join(' ')}
              >
                {/* Emoji */}
                <span className="text-2xl shrink-0 leading-none">{mode.emoji}</span>

                {/* Text */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={[
                        'text-sm font-semibold transition-colors',
                        disabled
                          ? 'text-gray-400'
                          : 'text-gray-900 group-hover:text-indigo-600',
                      ].join(' ')}
                    >
                      {mode.label}
                    </span>
                    {mode.isNew && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200 leading-none tracking-wide">
                        NEW
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 truncate mt-0.5">
                    {disabled
                      ? `Needs ${mode.minCards}+ cards`
                      : mode.desc}
                  </p>
                </div>

                {/* Chevron for enabled modes */}
                {!disabled && (
                  <svg
                    className="shrink-0 text-gray-300 group-hover:text-indigo-400 transition-colors"
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    fill="none"
                  >
                    <path
                      d="M5 3l4 4-4 4"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </El>
            )
          })}
        </div>
      ) : (
        <div className="text-center py-10 text-gray-400 text-sm bg-white rounded-2xl border border-gray-100 shadow-sm mb-8">
          No cards in this deck yet.
        </div>
      )}

      {/* ── Deck Stats ────────────────────────────────────────────── */}
      {allCards.length > 0 && (
        <div className="mb-8 bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-gray-800 mb-4">Your Mastery Progress</h3>
          <div className="flex flex-wrap gap-2 md:gap-4 justify-between items-center text-center">
            <div className="flex-1 bg-emerald-50 rounded-xl p-3">
              <div className="text-2xl font-black text-emerald-600 leading-none">{stats.mastered}</div>
              <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider mt-1">Mastered</div>
            </div>
            <div className="flex-1 bg-teal-50 rounded-xl p-3">
              <div className="text-2xl font-black text-teal-600 leading-none">{stats.almostThere}</div>
              <div className="text-[10px] font-bold text-teal-700 uppercase tracking-wider mt-1">Almost There</div>
            </div>
            <div className="flex-1 bg-yellow-50 rounded-xl p-3">
              <div className="text-2xl font-black text-yellow-600 leading-none">{stats.reviewing}</div>
              <div className="text-[10px] font-bold text-yellow-700 uppercase tracking-wider mt-1">Reviewing</div>
            </div>
            <div className="flex-1 bg-orange-50 rounded-xl p-3">
              <div className="text-2xl font-black text-orange-600 leading-none">{stats.familiar}</div>
              <div className="text-[10px] font-bold text-orange-700 uppercase tracking-wider mt-1">Familiar</div>
            </div>
            <div className="flex-1 bg-red-50 rounded-xl p-3">
              <div className="text-2xl font-black text-red-600 leading-none">{stats.learning}</div>
              <div className="text-[10px] font-bold text-red-700 uppercase tracking-wider mt-1">Learning</div>
            </div>
          </div>
        </div>
      )}

      {/* ── Card list ────────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
              Cards ({allCards.length})
            </h2>
            <button
              onClick={() => {
                const anyActive = allCards.some(c => c.isActive !== false)
                allCards.forEach(c => updateCard(c.id, { isActive: !anyActive }))
              }}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-500 hover:bg-indigo-100 hover:text-indigo-600 transition-colors"
              title={allCards.some(c => c.isActive !== false) ? 'Deactivate all cards' : 'Activate all cards'}
            >
              {allCards.some(c => c.isActive !== false) ? 'Deselect All' : 'Select All'}
            </button>
          </div>
          <button
            onClick={() => {
              const newCards = createCards(deckId, [{ term: '', definition: '' }])
              if (newCards && newCards.length > 0) {
                setEditingCardId(newCards[0].id)
                setEditTerm('')
                setEditDef('')
              }
            }}
            className="flex items-center gap-1 text-xs font-semibold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Add Card
          </button>
        </div>

        {/* Search bar */}
        <div className="relative mb-3">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            type="text"
            value={cardSearch}
            onChange={e => setCardSearch(e.target.value)}
            placeholder="Search cards by question..."
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 transition-all"
          />
          {cardSearch && (
            <button
              type="button"
              onClick={() => setCardSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition-colors"
              aria-label="Clear search"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4">
                <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
              </svg>
            </button>
          )}
        </div>

        <div className="space-y-2 relative">
          {(isExpanded ? filteredCards : filteredCards.slice(0, 3)).map((card, idx) => {
            const isLastOfPreview = !isExpanded && idx === 2 && filteredCards.length > 3;
            const isEditing = editingCardId === card.id;

            return (
              <div
                key={card.id}
                className={`bg-white rounded-xl border border-gray-100 p-4 shadow-sm transition-all duration-300 relative ${isLastOfPreview ? 'opacity-40 blur-[1px]' : ''}`}
              >
                {isEditing ? (
                  /* ── Inline edit mode ── */
                  <div className="space-y-3">
                    <input
                      value={editTerm}
                      onChange={e => setEditTerm(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
                      placeholder="Term / Question"
                      autoFocus
                    />
                    <textarea
                      value={editDef}
                      onChange={e => setEditDef(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-none"
                      placeholder="Definition / Answer"
                      rows={3}
                    />
                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={() => setEditingCardId(null)}
                        className="text-sm text-gray-500 hover:text-gray-700 px-3 py-1.5"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => {
                          if (editTerm.trim() && editDef.trim()) {
                            updateCard(card.id, { term: editTerm.trim(), definition: editDef.trim() })
                            setEditingCardId(null)
                          }
                        }}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-4 py-1.5 rounded-lg transition-colors"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  /* ── Display mode ── */
                  <div className="flex gap-4 items-start">
                    {/* Toggle active */}
                    <button
                      onClick={() => updateCard(card.id, { isActive: card.isActive === false ? true : false })}
                      title={card.isActive === false ? 'Excluded from study — click to include' : 'Included in study — click to exclude'}
                      className={`mt-1 shrink-0 w-8 h-[18px] rounded-full relative transition-colors duration-75 ${
                        card.isActive === false ? 'bg-gray-300' : 'bg-indigo-500'
                      }`}
                      style={{ touchAction: 'manipulation' }}
                    >
                      <span
                        className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow-sm transition-transform duration-75 ${
                          card.isActive === false ? 'left-[2px]' : 'left-[14px]'
                        }`}
                      />
                    </button>

                    <div className={`flex-1 min-w-0 ${card.isActive === false ? 'opacity-40' : ''}`}>
                      <div className="font-medium text-gray-900 text-sm">{card.term}</div>
                      <div className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                        {card.definition}
                      </div>
                    </div>

                    {/* Mastery badge */}
                    <span
                      className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${getMasteryBg(card.boxLevel, true)}`}
                    >
                      {getMasteryLabel(card.boxLevel, true)}
                    </span>

                    {/* Three-dot menu */}
                    <div className="relative shrink-0">
                      <button
                        onClick={() => setMenuOpenId(menuOpenId === card.id ? null : card.id)}
                        className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                          <circle cx="8" cy="3" r="1.5" />
                          <circle cx="8" cy="8" r="1.5" />
                          <circle cx="8" cy="13" r="1.5" />
                        </svg>
                      </button>

                      {menuOpenId === card.id && (
                        <div className="absolute right-0 top-8 z-50 bg-white border border-gray-200 rounded-xl shadow-lg py-1 w-36 animate-fade-in">
                          <button
                            onClick={() => {
                              setEditingCardId(card.id)
                              setEditTerm(card.term)
                              setEditDef(card.definition)
                              setMenuOpenId(null)
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                            Edit
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm('Delete this card?')) {
                                deleteCard(card.id)
                              }
                              setMenuOpenId(null)
                            }}
                            className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Gradient fade overlay on the last preview card */}
                {isLastOfPreview && (
                  <div className="absolute inset-0 bg-gradient-to-t from-gray-50 to-transparent pointer-events-none rounded-xl" />
                )}
              </div>
            )
          })}

          {/* Show more / Hide button */}
          {filteredCards.length > 3 && (
            <div className="mt-3">
              <button
                onClick={() => {
                  setIsExpanded(!isExpanded)
                  if ('vibrate' in navigator) navigator.vibrate(10)
                }}
                className="w-full flex items-center justify-center gap-2 bg-white rounded-xl border border-gray-200 p-4 shadow-sm hover:shadow-md hover:border-indigo-300 hover:bg-indigo-50 hover:-translate-y-0.5 transition-all duration-300 group"
              >
                <span className="text-sm font-semibold text-gray-700 group-hover:text-indigo-600 transition-colors">
                  {isExpanded ? 'Hide preview' : `+${filteredCards.length - 3} show more`}
                </span>
                <svg
                  className={`shrink-0 text-gray-400 group-hover:text-indigo-500 transition-all duration-300 ${isExpanded ? 'rotate-180' : ''}`}
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                >
                  <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </div>

    </div>
  )
}
