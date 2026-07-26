import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { v4 as uuidv4 } from 'uuid'

function parseDefinitionPoints(definition) {
  if (!definition) return null
  const lines = definition.split(/\n/).map(l => l.trim()).filter(Boolean)
  const numbered = lines.filter(l => /^\d+\.\s/.test(l))
  if (numbered.length >= 2) {
    return numbered
  }
  return null
}

// ─── Storage helpers ───────────────────────────────────────────────────────────
const KEYS = {
  DECKS: 'qc_decks',
  CARDS: 'qc_cards',
  PROGRESS: 'qc_progress',
  SEEDED: 'qc_seeded',
  // ── NEW ───────────────────────────────────────────────────
  BLAST_SCORES: 'qc_blast_scores',  // { [deckId]: number (best score) }
  ANKI_DATA: 'qc_anki_data',     // { [cardId]: AnkiCardData }
}

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw !== null ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    console.error('[QuizCraft] localStorage write failed:', e)
  }
}

// ─── Seed data (shown on first launch) ────────────────────────────────────────
const SEED_DECK_ID = 'seed-cell-biology'

const SEED_DECK = {
  id: SEED_DECK_ID,
  title: '🧬 Cell Biology Basics',
  description: 'Sample deck — try all six study modes!',
  color: '#4F46E5',
  createdAt: new Date().toISOString(),
}

const SEED_PAIRS = [
  ['Mitochondria', 'Powerhouse of the cell; generates ATP via cellular respiration'],
  ['Nucleus', 'Control center; contains DNA and directs cell activities'],
  ['Cell Membrane', 'Semi-permeable phospholipid bilayer controlling what enters/exits'],
  ['Ribosome', 'Site of protein synthesis; translates mRNA into polypeptides'],
  ['Chloroplast', 'Site of photosynthesis; converts light energy into glucose'],
  ['Vacuole', 'Storage organelle; regulates water balance and stores nutrients'],
  ['Lysosome', 'Contains digestive enzymes; breaks down cellular waste'],
  ['Endoplasmic Reticulum', 'Rough ER makes proteins; smooth ER synthesises lipids'],
  ['Golgi Apparatus', 'Packages and ships proteins — the "post office" of the cell'],
  ['Cytoplasm', 'Gel-like fluid filling the cell; medium for chemical reactions'],
  ['Cell Wall', 'Rigid outer layer in plant/fungal cells; provides structure'],
  ['Centriole', 'Organises the mitotic spindle during cell division'],
  ['Chromatin', 'DNA + proteins in an uncondensed state; found in nucleus'],
  ['Cytoskeleton', 'Network of fibres giving the cell shape and enabling movement'],
]

const SEED_CARDS = SEED_PAIRS.map(([term, definition], i) => ({
  id: `seed-card-${i}`,
  deckId: SEED_DECK_ID,
  term,
  definition,
  boxLevel: 1,
  lastReviewed: null,
  timesCorrect: 0,
  timesIncorrect: 0,
}))

// ─── AnkiCardData type (for reference) ────────────────────────────────────────
// {
//   interval:   number,  — days until next review (SM-2)
//   easeFactor: number,  — multiplier, default 2.5, range [1.3, 3.0]
//   dueDate:    string,  — ISO date string
//   reviews:    number,  — lifetime review count for this card
// }
const DEFAULT_ANKI_DATA = { interval: 1, easeFactor: 2.5, dueDate: null, reviews: 0, consecutiveCorrect: 0 }

// ─── Context ───────────────────────────────────────────────────────────────────
const AppContext = createContext(null)

export function AppProvider({ children }) {
  // ── Original persisted slices ──────────────────────────────────────────────
  const [decks, setDecks] = useState(() => load(KEYS.DECKS, []))
  const [cards, setCards] = useState(() => load(KEYS.CARDS, []))
  const [progress, setProgress] = useState(() => load(KEYS.PROGRESS, {}))

  // ── NEW persisted slices ───────────────────────────────────────────────────
  const [blastScores, setBlastScores] = useState(() => load(KEYS.BLAST_SCORES, {}))
  const [ankiData, setAnkiData] = useState(() => load(KEYS.ANKI_DATA, {}))

  // ── NEW transient slice (session-only — not persisted) ─────────────────────
  // The Anki session queue is a flat array of cardIds ordered for this session.
  // Operations always work on the HEAD of the queue.
  const [ankiSessionQueue, setAnkiSessionQueue] = useState([]) // string[]

  // ── Seed once on very first visit ─────────────────────────────────────────
  useEffect(() => {
    if (!load(KEYS.SEEDED, false)) {
      setDecks([SEED_DECK])
      setCards(SEED_CARDS)
      save(KEYS.SEEDED, true)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Persist every slice to localStorage on change ─────────────────────────
  useEffect(() => { save(KEYS.DECKS, decks) }, [decks])
  useEffect(() => { save(KEYS.CARDS, cards) }, [cards])
  useEffect(() => { save(KEYS.PROGRESS, progress) }, [progress])
  useEffect(() => { save(KEYS.BLAST_SCORES, blastScores) }, [blastScores])
  useEffect(() => { save(KEYS.ANKI_DATA, ankiData) }, [ankiData])

  // ══════════════════════════════════════════════════════════════════════════
  // DECK OPERATIONS
  // ══════════════════════════════════════════════════════════════════════════

  const createDeck = useCallback((title, description = '', color = '#4F46E5') => {
    const deck = {
      id: uuidv4(),
      title,
      description,
      color,
      createdAt: new Date().toISOString(),
    }
    setDecks(prev => [...prev, deck])
    return deck
  }, [])

  const updateDeck = useCallback((id, updates) => {
    setDecks(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d))
  }, [])

  const deleteDeck = useCallback((id) => {
    setDecks(prev => prev.filter(d => d.id !== id))
    setCards(prev => prev.filter(c => c.deckId !== id))
    setProgress(prev => { const n = { ...prev }; delete n[id]; return n })
    // Clean up blast scores for this deck
    setBlastScores(prev => { const n = { ...prev }; delete n[id]; return n })
    // Clean up anki data for all cards of this deck
    setAnkiData(prev => {
      // We don't have deckId on ankiData keys (they're cardIds), so we need
      // to cross-reference with the current cards list. Use a snapshot.
      const deckCardIds = new Set(
        Object.keys(prev).filter(cardId =>
          // cards state is captured in closure; this is fine for deletion
          cards.some(c => c.id === cardId && c.deckId === id)
        )
      )
      if (deckCardIds.size === 0) return prev
      const next = { ...prev }
      deckCardIds.forEach(cid => delete next[cid])
      return next
    })
  }, [cards])

  const getDeckById = useCallback((id) => decks.find(d => d.id === id) ?? null, [decks])

  // ══════════════════════════════════════════════════════════════════════════
  // CARD OPERATIONS
  // ══════════════════════════════════════════════════════════════════════════

  const createCards = useCallback((deckId, cardData) => {
    const newCards = cardData.map(({ term, definition }) => ({
      id: uuidv4(),
      deckId,
      term: term.trim(),
      definition: definition.trim(),
      boxLevel: 1,
      lastReviewed: null,
      timesCorrect: 0,
      timesIncorrect: 0,
    }))
    setCards(prev => [...prev, ...newCards])
    return newCards
  }, [])

  const updateCard = useCallback((id, updates) => {
    setCards(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c))
  }, [])

  const deleteCard = useCallback((id) => {
    setCards(prev => prev.filter(c => c.id !== id))
    setAnkiData(prev => { const n = { ...prev }; delete n[id]; return n })
  }, [])

  const getCardsByDeckId = useCallback(
    (deckId) => cards
      .filter(c => c.deckId === deckId)
      .map(c => ({ ...c, parsedList: parseDefinitionPoints(c.definition) })),
    [cards],
  )

  const getActiveCardsByDeckId = useCallback(
    (deckId) => cards
      .filter(c => c.deckId === deckId && c.isActive !== false)
      .map(c => ({ ...c, parsedList: parseDefinitionPoints(c.definition) })),
    [cards],
  )

  // Leitner: correct → advance box (max 5), incorrect → reset to 1
  const markCardCorrect = useCallback((cardId) => {
    setCards(prev => prev.map(c => {
      if (c.id !== cardId) return c
      return {
        ...c,
        boxLevel: Math.min(5, c.boxLevel + 1),
        timesCorrect: c.timesCorrect + 1,
        lastReviewed: new Date().toISOString(),
      }
    }))
  }, [])

  const markCardIncorrect = useCallback((cardId) => {
    setCards(prev => prev.map(c => {
      if (c.id !== cardId) return c
      return {
        ...c,
        boxLevel: Math.max(1, c.boxLevel - 1),
        timesIncorrect: c.timesIncorrect + 1,
        lastReviewed: new Date().toISOString(),
      }
    }))
  }, [])

  const resetDeckProgress = useCallback((deckId) => {
    setCards(prev => prev.map(c => {
      if (c.deckId !== deckId) return c
      return { ...c, boxLevel: 1, lastReviewed: null, timesCorrect: 0, timesIncorrect: 0 }
    }))
    // Also reset Anki intervals for this deck's cards
    setAnkiData(prev => {
      const deckCardIds = cards
        .filter(c => c.deckId === deckId)
        .map(c => c.id)
      if (deckCardIds.length === 0) return prev
      const next = { ...prev }
      deckCardIds.forEach(id => delete next[id])
      return next
    })
  }, [cards])

  // ══════════════════════════════════════════════════════════════════════════
  // PROGRESS / SCORING  (original)
  // ══════════════════════════════════════════════════════════════════════════

  const getMasteryPct = useCallback((deckId) => {
    const dc = cards.filter(c => c.deckId === deckId)
    if (!dc.length) return 0
    const mastered = dc.filter(c => c.boxLevel >= 4).length
    return Math.round((mastered / dc.length) * 100)
  }, [cards])

  const getMatchHighScore = useCallback(
    (deckId) => progress[deckId]?.matchHighScore ?? null,
    [progress],
  )

  const setMatchHighScore = useCallback((deckId, timeMs) => {
    setProgress(prev => ({
      ...prev,
      [deckId]: { ...(prev[deckId] ?? {}), matchHighScore: timeMs },
    }))
  }, [])

  const getTestScores = useCallback(
    (deckId) => progress[deckId]?.testScores ?? [],
    [progress],
  )

  const addTestScore = useCallback((deckId, pct) => {
    setProgress(prev => ({
      ...prev,
      [deckId]: {
        ...(prev[deckId] ?? {}),
        testScores: [...(prev[deckId]?.testScores ?? []), pct],
      },
    }))
  }, [])

  // ══════════════════════════════════════════════════════════════════════════
  // BLAST GAME  (NEW)
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Returns the all-time best Blast score for a deck (integer, or null if
   * never played).
   */
  const getBlastHighScore = useCallback(
    (deckId) => blastScores[deckId] ?? null,
    [blastScores],
  )

  /**
   * Records a Blast score. Only persists if it improves on the current best.
   * Returns true if a new record was set.
   */
  const recordBlastScore = useCallback((deckId, score) => {
    const current = blastScores[deckId] ?? 0
    if (score > current) {
      setBlastScores(prev => ({ ...prev, [deckId]: score }))
      return true
    }
    return false
  }, [blastScores])

  // ══════════════════════════════════════════════════════════════════════════
  // ANKI MODE  (NEW)
  // ══════════════════════════════════════════════════════════════════════════

  /**
   * Returns the SM-2 metadata for a single card.
   * Defaults to { interval:1, easeFactor:2.5, dueDate:null, reviews:0 }
   * if this card has never been studied in Anki mode.
   */
  const getAnkiCardData = useCallback(
    (cardId) => ankiData[cardId] ?? { ...DEFAULT_ANKI_DATA },
    [ankiData],
  )

  /**
   * Applies an Anki rating to a card, updating SM-2 interval and ease factor.
   *
   * Rating → effect on interval / ease factor:
   *   'again' → interval = 1d,          EF -= 0.20  (min 1.3)
   *   'hard'  → interval *= 1.2,        EF -= 0.15  (min 1.3)
   *   'good'  → interval *= EF,         EF unchanged
   *   'easy'  → interval *= EF * 1.3,   EF += 0.15  (max 3.0)
   */
  const applyAnkiRating = useCallback((cardId, rating) => {
    setAnkiData(prev => {
      const current = prev[cardId] ?? { ...DEFAULT_ANKI_DATA }
      let { interval, easeFactor, reviews = 0, consecutiveCorrect = 0 } = current

      // More accurate SM-2 derived algorithm
      switch (rating) {
        case 'again':
          interval = 1
          consecutiveCorrect = 0
          easeFactor = Math.max(1.3, easeFactor - 0.20)
          break
        case 'hard':
          interval = Math.max(1, Math.ceil(interval * 1.2))
          easeFactor = Math.max(1.3, easeFactor - 0.15)
          // Hard is technically a pass, but we won't drastically increase consecutiveCorrect
          break
        case 'good':
          if (consecutiveCorrect === 0) interval = 1
          else if (consecutiveCorrect === 1) interval = 6
          else interval = Math.max(interval + 1, Math.ceil(interval * easeFactor))
          
          consecutiveCorrect += 1
          break
        case 'easy':
          if (consecutiveCorrect === 0) interval = 4
          else if (consecutiveCorrect === 1) interval = 8
          else interval = Math.max(interval + 2, Math.ceil(interval * easeFactor * 1.3))
          
          consecutiveCorrect += 1
          easeFactor = Math.min(3.0, easeFactor + 0.15)
          break
        default:
          break
      }

      const due = new Date()
      due.setDate(due.getDate() + interval)

      return {
        ...prev,
        [cardId]: {
          interval,
          easeFactor: parseFloat(easeFactor.toFixed(2)),
          dueDate: due.toISOString(),
          reviews: reviews + 1,
          consecutiveCorrect,
        },
      }
    })
  }, [])

  /**
   * Returns cards from a deck that are due for Anki review right now.
   * Cards with no Anki data (never studied) are always due.
   */
  const getAnkiDueCards = useCallback((deckId) => {
    const deckCards = cards.filter(c => c.deckId === deckId && c.isActive !== false)
    const now = new Date()
    return deckCards.filter(c => {
      const data = ankiData[c.id]
      if (!data || !data.dueDate) return true          // never reviewed → always due
      return new Date(data.dueDate) <= now
    })
  }, [cards, ankiData])

  // ── Session queue management (queue-as-stack: always operate on head) ──────

  /**
   * Initialises a fresh Anki session with the provided card IDs.
   * Shuffles the list so every session has a different order.
   *
   * Call this from AnkiMode on mount, passing `dueCards.map(c => c.id)`.
   */
  const initAnkiSession = useCallback((cardIds) => {
    const shuffled = [...cardIds].sort(() => Math.random() - 0.5)
    setAnkiSessionQueue(shuffled)
  }, [])

  /**
   * Re-injects the head card `offset` positions later in the queue.
   * The next card immediately becomes the new head.
   *
   * Used for: Again (offset=2), Hard (offset=5), Good (offset=10).
   *
   * Example — offset=2, queue=[A,B,C,D,E]:
   *   Remove A → [B,C,D,E]
   *   Insert A at pos 2 → [B,C,A,D,E]
   *   Next shown: B
   */
  const reinjectAnkiCard = useCallback((offset) => {
    setAnkiSessionQueue(prev => {
      if (prev.length === 0) return prev
      const [current, ...rest] = prev
      const insertAt = Math.min(offset, rest.length)
      return [
        ...rest.slice(0, insertAt),
        current,
        ...rest.slice(insertAt),
      ]
    })
  }, [])

  /**
   * Removes the head card from the session queue entirely.
   * Used for: Easy (card mastered for this session).
   */
  const dismissAnkiCard = useCallback(() => {
    setAnkiSessionQueue(prev => prev.slice(1))
  }, [])

  /** Returns the cardId of the current (head) card, or null if session is empty. */
  const getCurrentAnkiCardId = useCallback(
    () => ankiSessionQueue[0] ?? null,
    [ankiSessionQueue],
  )

  /**
   * Returns a snapshot of the current session's progress.
   * { remaining: number, total: number }
   * `total` is not tracked separately — we only know remaining.
   * Components should cache their own `initialTotal` on session init.
   */
  const getAnkiSessionStats = useCallback(
    () => ({ remaining: ankiSessionQueue.length }),
    [ankiSessionQueue],
  )

  /**
   * Computes the PREDICTED next interval (in days) for a given card + rating,
   * without committing it to state. Used by AnkiMode to display interval
   * predictions above buttons.
   */
  const previewAnkiInterval = useCallback((cardId, rating) => {
    const { interval, easeFactor } = ankiData[cardId] ?? { ...DEFAULT_ANKI_DATA }
    switch (rating) {
      case 'again': return 1
      case 'hard': return Math.max(1, Math.ceil(interval * 1.2))
      case 'good': return Math.max(1, Math.ceil(interval * easeFactor))
      case 'easy': return Math.max(1, Math.ceil(interval * easeFactor * 1.3))
      default: return interval
    }
  }, [ankiData])

  // ══════════════════════════════════════════════════════════════════════════
  // CONTEXT VALUE
  // ══════════════════════════════════════════════════════════════════════════

  const value = {
    decks,
    cards,
    // ── Decks ──────────────────────────────────────────────────────────────
    createDeck, updateDeck, deleteDeck, getDeckById,
    // ── Cards ──────────────────────────────────────────────────────────────
    createCards,
    updateCard,
    deleteCard,
    getCardsByDeckId,
    getActiveCardsByDeckId,
    markCardCorrect,
    markCardIncorrect,
    resetDeckProgress,
    // ── Progress (original) ────────────────────────────────────────────────
    getMasteryPct,
    getMatchHighScore, setMatchHighScore,
    getTestScores, addTestScore,
    // ── Blast (NEW) ────────────────────────────────────────────────────────
    getBlastHighScore, recordBlastScore,
    // ── Anki (NEW) ─────────────────────────────────────────────────────────
    ankiSessionQueue,        // expose for components that need to observe length
    getAnkiCardData,
    applyAnkiRating,
    previewAnkiInterval,
    getAnkiDueCards,
    initAnkiSession,
    reinjectAnkiCard,
    dismissAnkiCard,
    getCurrentAnkiCardId,
    getAnkiSessionStats,
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be inside <AppProvider>')
  return ctx
}
