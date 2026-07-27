import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { useAuth } from './AuthContext'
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
  const [ankiSessionQueue, setAnkiSessionQueue] = useState([])

  const { user, loadDataFromCloud, syncDataToCloud } = useAuth();

  // Load initial data on mount/login
  useEffect(() => {
    if (user && loadDataFromCloud) {
       loadDataFromCloud().then((cloudData) => {
           if (cloudData) {
               if (cloudData.decks) setDecks(cloudData.decks);
               if (cloudData.cards) setCards(cloudData.cards);
               if (cloudData.ankiData) setAnkiData(cloudData.ankiData);
               if (cloudData.progress) setProgress(cloudData.progress);
           }
       });
    }
  }, [user]);

  // Sync back to cloud on state changes (throttled/debounced ideally, but we trigger on changes)
  useEffect(() => {
    if (user && syncDataToCloud) {
       const timer = setTimeout(() => {
           syncDataToCloud({
               decks,
               cards,
               ankiData,
               progress
           });
       }, 2000); // 2s debounce
       return () => clearTimeout(timer);
    }
  }, [user, decks, cards, ankiData, progress]);
 // string[]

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
  // ── FSRS-v4 + IRT Time Weighting Algorithm ──
  const applyAnkiRating = useCallback((cardId, rating, timeTakenMs = 0) => {
    setAnkiData(prev => {
      const current = prev[cardId] ?? { ...DEFAULT_ANKI_DATA }

      // Backwards compatibility: calculate difficulty from old easeFactor (1.3 to 3.0) -> (1 to 10)
      // and stability from old interval.
      let difficulty = current.difficulty !== undefined
          ? current.difficulty
          : (current.easeFactor !== undefined ? Math.max(1, Math.min(10, 10 - ((current.easeFactor - 1.3) / 1.7) * 9)) : 5);

      let stability = current.stability !== undefined
          ? current.stability
          : (current.interval !== undefined ? current.interval : 1);

      let interval = current.interval || 1;
      let reviews = current.reviews || 0;
      let consecutiveCorrect = current.consecutiveCorrect || 0;

      // Ensure FSRS baseline variables are floats/numbers
      difficulty = parseFloat(difficulty);
      stability = parseFloat(stability);

      // IRT: If it took too long (> 10s) and they rated it good/easy, penalize
      const wasSlow = timeTakenMs > 10000;

      switch (rating) {
        case 'again':
        case 10: // 10 on scale
          difficulty = Math.min(10, difficulty + 2.0);
          stability = Math.max(0.5, stability * Math.exp(-0.3 * difficulty));
          interval = 1;
          consecutiveCorrect = 0;
          break;
        case 'hard':
        case 7:
        case 8:
        case 9:
          difficulty = Math.min(10, difficulty + 1.0);
          stability = stability * 1.2;
          interval = Math.ceil(stability);
          break;
        case 'good':
        case 4:
        case 5:
        case 6:
          difficulty = Math.max(1, difficulty - 0.5);
          stability = stability * (1 + Math.exp(0.1 * difficulty));
          interval = Math.ceil(stability);
          consecutiveCorrect += 1;
          
          // IRT Penalty
          if (wasSlow) {
              difficulty = Math.min(10, difficulty + 0.5);
              stability = Math.max(1, stability * 0.9);
              interval = Math.max(1, Math.ceil(stability));
          }
          break;
        case 'easy':
        case 1:
        case 2:
        case 3:
          difficulty = Math.max(1, difficulty - 2.0);
          stability = stability * (1 + Math.exp(0.2 * difficulty)) * 1.3;
          interval = Math.ceil(stability);
          consecutiveCorrect += 1;
          
          // IRT Penalty
          if (wasSlow) {
              difficulty = Math.min(10, difficulty + 0.5);
              stability = Math.max(1, stability * 0.9);
              interval = Math.max(1, Math.ceil(stability));
          }
          break;
        default:
          break;
      }

      const due = new Date();
      due.setDate(due.getDate() + interval);

      return {
        ...prev,
        [cardId]: {
          interval,
          difficulty: parseFloat(difficulty.toFixed(2)),
          stability: parseFloat(stability.toFixed(2)),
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
    // Micro-chunking: only start with 5-7 cards
    setAnkiSessionQueue(shuffled.slice(0, 7))
    // We should ideally keep the rest in a master queue, but for this clone
    // sticking to the active session limit of 7 prevents brain fog immediately.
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
