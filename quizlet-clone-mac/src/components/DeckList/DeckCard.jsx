import { Link } from 'react-router-dom'
import { useApp } from '../../context/AppContext'
import { computeDeckStats, getMasteryBg, getMasteryLabel } from '../../utils/leitner'
import ProgressBar from '../shared/ProgressBar'

export default function DeckCard({ deck }) {
  const { getCardsByDeckId, deleteDeck } = useApp()
  const cards = getCardsByDeckId(deck.id)
  const stats = computeDeckStats(cards)

  function handleDelete(e) {
    e.preventDefault()
    e.stopPropagation()
    if (window.confirm(`Delete "${deck.title}"? This cannot be undone.`)) {
      deleteDeck(deck.id)
    }
  }

  return (
    <Link
      to={`/deck/${deck.id}`}
      className="group relative flex flex-col bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-indigo-100 hover:-translate-y-0.5 transition-all duration-300 overflow-hidden"
    >
      {/* Colour accent bar */}
      <div className="h-1" style={{ backgroundColor: deck.color ?? '#4F46E5' }} />

      <div className="flex flex-col gap-3 p-5 flex-1">
        {/* Title row */}
        <div className="flex items-start gap-2">
          <h3 className="font-semibold text-gray-900 text-[15px] leading-snug line-clamp-2 flex-1 min-w-0">
            {deck.title}
          </h3>
          {/* Delete — only visible on hover */}
          <button
            onClick={handleDelete}
            title="Delete deck"
            className="shrink-0 opacity-0 group-hover:opacity-100 w-6 h-6 flex items-center justify-center rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all -mr-1 -mt-0.5"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
          </button>
        </div>

        {/* Description */}
        {deck.description && (
          <p className="text-xs text-gray-500 line-clamp-1 -mt-1">{deck.description}</p>
        )}

        {/* Spacer */}
        <div className="flex-1" />

        {/* Footer: card count + mastery bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>{stats.total} card{stats.total !== 1 ? 's' : ''}</span>
            {stats.total > 0 && (
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${getMasteryBg(stats.pct, false)}`}>
                {getMasteryLabel(stats.pct, false)} ({stats.pct}%)
              </span>
            )}
          </div>
          {stats.total > 0 && (
            <ProgressBar value={stats.pct} max={100} />
          )}
        </div>

        {/* Stats pills */}
        {stats.total > 0 && (
          <div className="flex gap-1.5 flex-wrap">
            {stats.learning > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-100">
                {stats.learning} learning
              </span>
            )}
            {(stats.familiar + stats.reviewing) > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-yellow-50 text-yellow-700 border border-yellow-200">
                {stats.familiar + stats.reviewing} reviewing
              </span>
            )}
            {(stats.almostThere + stats.mastered) > 0 && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                {stats.almostThere + stats.mastered} mastered
              </span>
            )}
          </div>
        )}
      </div>
    </Link>
  )
}
