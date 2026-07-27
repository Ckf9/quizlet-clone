import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import DeckCard from '../components/DeckList/DeckCard'
import DeckSearchBar from '../components/shared/DeckSearchBar'

export default function Home() {
  const { decks } = useApp()
  const [searchQuery, setSearchQuery] = useState('')

  const filteredDecks = decks.filter(d => !searchQuery.trim() || d.title.toLowerCase().includes(searchQuery.toLowerCase()))

  if (decks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-28 gap-5 animate-fade-in">
        <div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center text-3xl shadow-sm">
          📚
        </div>
        <div className="text-center">
          <h1 className="text-xl font-bold text-gray-800">No decks yet</h1>
          <p className="text-sm text-gray-400 mt-1 max-w-xs">
            Paste in your study material and we'll turn it into flashcards instantly.
          </p>
        </div>
        <Link
          to="/deck/new"
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm px-5 py-2.5 rounded-xl shadow-sm transition-colors"
        >
          Create Your First Deck
        </Link>
      </div>
    )
  }

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Your Decks</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {filteredDecks.length} deck{filteredDecks.length !== 1 ? 's' : ''}{searchQuery.trim() && ` of ${decks.length}`}
          </p>
        </div>
      </div>

      <DeckSearchBar value={searchQuery} onChange={setSearchQuery} />

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-6">
        {filteredDecks.length === 0 && searchQuery.trim() && (
          <div className="text-center py-16 animate-fade-in col-span-full">
            <div className="text-4xl mb-3">🔍</div>
            <p className="text-gray-400 text-sm">No decks matching "{searchQuery}"</p>
          </div>
        )}

        {filteredDecks.map(deck => (
          <DeckCard key={deck.id} deck={deck} />
        ))}

        {/* Add deck tile */}
        <Link
          to="/deck/new"
          className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-2xl p-8 text-gray-300 hover:border-indigo-300 hover:text-indigo-400 hover:bg-indigo-50/50 transition-all duration-200 min-h-[140px]"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"/>
          </svg>
          <span className="text-sm font-medium">New Deck</span>
        </Link>
      </div>
    </div>
  )
}
