import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useApp } from '../../context/AppContext'
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts'
import Popover from '../shared/Popover'

// ─── Helpers ────────────────────────────────────────────────────────────────────

/** Split a definition string into meaningful key phrases */
function splitDefinition(definition) {
  if (!definition) return []
  // Split on semicolons, then on periods, then on commas — but keep phrases meaningful
  const parts = definition
    .split(/[;]/)
    .flatMap(s => s.split(/(?<=\w)\.\s+/))
    .flatMap(s => {
      // Only split on commas if the segment is long enough
      if (s.length > 60) return s.split(/,\s*/)
      return [s]
    })
    .map(s => s.trim().replace(/\.+$/, ''))
    .filter(s => s.length > 0)
  return parts
}

/** Calculate node positions in a circle */
function getNodePositions(count, centerX, centerY, radius) {
  const positions = []
  for (let i = 0; i < count; i++) {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2 // Start from top
    const x = centerX + radius * Math.cos(angle)
    const y = centerY + radius * Math.sin(angle)
    positions.push({ x, y, angle })
  }
  return positions
}

// ─── Sub-components ─────────────────────────────────────────────────────────────

function ViewToggle({ viewMode, setViewMode }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-white p-1 border border-gray-200 shadow-sm">
      {['card', 'deck'].map(mode => (
        <button
          key={mode}
          onClick={() => setViewMode(mode)}
          className={`
            relative px-5 py-2 rounded-full text-sm font-medium transition-all duration-300 capitalize
            min-h-[44px] min-w-[44px]
            ${viewMode === mode
              ? 'text-gray-900'
              : 'text-gray-500 hover:text-gray-700'}
          `}
        >
          {viewMode === mode && (
            <motion.div
              layoutId="viewTogglePill"
              className="absolute inset-0 rounded-full bg-gray-100 border border-gray-200"
              transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            />
          )}
          <span className="relative z-10">
            {mode === 'card' ? 'Card View' : 'Deck View'}
          </span>
        </button>
      ))}
    </div>
  )
}

function CardNavigator({ currentIndex, totalCards, onPrev, onNext }) {
  return (
    <div className="flex items-center gap-4">
      <button
        onClick={onPrev}
        disabled={currentIndex === 0}
        className="w-11 h-11 rounded-full bg-white border border-gray-200 shadow-sm
                   flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-50
                   transition-all duration-200 disabled:opacity-20 disabled:cursor-not-allowed"
        aria-label="Previous card"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <span className="text-gray-500 text-sm font-medium tabular-nums">
        {currentIndex + 1} / {totalCards}
      </span>
      <button
        onClick={onNext}
        disabled={currentIndex === totalCards - 1}
        className="w-11 h-11 rounded-full bg-white border border-gray-200 shadow-sm
                   flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-50
                   transition-all duration-200 disabled:opacity-20 disabled:cursor-not-allowed"
        aria-label="Next card"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    </div>
  )
}

function RadialNode({ x, y, label, isRevealed, onClick, index, isMobile, isCenter = false }) {
  const nodeSize = isCenter
    ? (isMobile ? 120 : 160)
    : (isMobile ? 80 : 110)

  const fontSize = isCenter
    ? (isMobile ? 'text-sm' : 'text-base')
    : (isMobile ? 'text-xs' : 'text-sm')

  const nodeRef = useRef(null)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 })

  const handleDoubleClick = useCallback((e) => {
    e.stopPropagation()
    if (nodeRef.current) {
      const rect = nodeRef.current.getBoundingClientRect()
      setPopoverPos({ top: rect.bottom + 8, left: rect.left })
      setPopoverOpen(true)
    }
  }, [])

  return (
    <>
    <motion.g
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{
        type: 'spring',
        stiffness: 260,
        damping: 20,
        delay: isCenter ? 0 : 0.08 + index * 0.06,
      }}
      style={{ originX: `${x}px`, originY: `${y}px` }}
    >
      <foreignObject
        x={x - nodeSize / 2}
        y={y - nodeSize / 2}
        width={nodeSize}
        height={nodeSize}
        className="overflow-visible"
      >
        <div
          ref={nodeRef}
          xmlns="http://www.w3.org/1999/xhtml"
          onClick={isCenter ? undefined : onClick}
          onDoubleClick={handleDoubleClick}
          className={`
            w-full h-full rounded-full flex items-center justify-center p-3 text-center
            transition-all duration-300
            ${isCenter ? 'cursor-default' : 'cursor-pointer'}
            ${isCenter
              ? 'bg-white border-2 border-indigo-100 shadow-card'
              : isRevealed
                ? 'bg-white border border-gray-200 shadow-sm hover:border-indigo-200 hover:shadow-md'
                : 'bg-gray-50 border border-gray-100 hover:bg-gray-100 hover:border-gray-200'
            }
          `}
        >
          <span
            className={`
              ${fontSize} leading-tight transition-all duration-300 select-none
              ${isCenter
                ? 'text-gray-900 font-semibold tracking-tight'
                : isRevealed
                  ? 'text-gray-800 font-medium'
                  : 'text-gray-400 font-bold text-3xl sm:text-4xl'
              }
            `}
            style={{
              display: '-webkit-box',
              WebkitLineClamp: isCenter ? 4 : 3,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {isCenter ? label : (isRevealed ? label : '?')}
          </span>
        </div>
      </foreignObject>
    </motion.g>
    <Popover
      isOpen={popoverOpen}
      onClose={() => setPopoverOpen(false)}
      text={label}
      position={popoverPos}
    />
    </>
  )
}

function DeckViewTooltip({ card, position, onClose, isMobile }) {
  if (!card || !position) return null

  const tooltipWidth = isMobile ? 200 : 260

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, y: 6 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="fixed z-[110] pointer-events-auto"
      style={{
        left: Math.max(12, Math.min(position.x - tooltipWidth / 2, (typeof window !== 'undefined' ? window.innerWidth : 800) - tooltipWidth - 12)),
        top: position.y + 8,
      }}
    >
      <div
        className="rounded-2xl bg-white border border-gray-200 p-4 shadow-xl"
        style={{ width: tooltipWidth }}
      >
        <div className="flex items-start justify-between gap-2 mb-2">
          <h4 className="text-gray-900 font-semibold text-sm">{card.term}</h4>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors flex-shrink-0 w-6 h-6 flex items-center justify-center"
            aria-label="Close tooltip"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <p className="text-gray-600 text-xs leading-relaxed">{card.definition}</p>
      </div>
    </motion.div>
  )
}

// ─── Main Component ─────────────────────────────────────────────────────────────

export default function RadialDiagramMode() {
  const { deckId } = useParams()
  const navigate = useNavigate()
  const { getDeckById, getActiveCardsByDeckId } = useApp()
  const deck = getDeckById(deckId)

  const originalCards = getActiveCardsByDeckId(deckId)
  const [cards] = useState(() => [...originalCards].sort(() => Math.random() - 0.5))

  // ── State ───────────────────────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState('card') // 'card' | 'deck'
  const [currentCardIndex, setCurrentCardIndex] = useState(0)
  const [revealedNodes, setRevealedNodes] = useState(new Set())
  const [dimensions, setDimensions] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 800,
    height: typeof window !== 'undefined' ? window.innerHeight : 600,
  })
  const [tooltipCard, setTooltipCard] = useState(null) // card object for deck view
  const [tooltipPosition, setTooltipPosition] = useState(null)

  // ── Derived values ──────────────────────────────────────────────────────────
  const isMobile = dimensions.width < 640
  const centerX = dimensions.width / 2
  const centerY = dimensions.height / 2 + (isMobile ? 10 : 0)
  const radius = Math.min(dimensions.width, dimensions.height) * (isMobile ? 0.28 : 0.3)

  const currentCard = cards[currentCardIndex] ?? null

  const phrases = useMemo(() => {
    if (!currentCard) return []
    if (currentCard.parsedList && currentCard.parsedList.length > 0) return currentCard.parsedList
    return splitDefinition(currentCard.definition)
  }, [currentCard])

  // The items in the radial: either definition phrases (card view) or card terms (deck view)
  const radialItems = viewMode === 'card' ? phrases : cards.map(c => c.term)

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────
  useKeyboardShortcuts({
    'ArrowLeft': () => {
      if (viewMode === 'card') {
        setCurrentCardIndex(i => Math.max(0, i - 1))
      }
    },
    'ArrowRight': () => {
      if (viewMode === 'card') {
        setCurrentCardIndex(i => Math.min(cards.length - 1, i + 1))
      }
    },
    ' ': () => {
      setRevealedNodes(prev => {
        if (prev.size >= radialItems.length) return prev
        const next = new Set(prev)
        for (let i = 0; i < radialItems.length; i++) {
          if (!next.has(i)) {
            next.add(i)
            break
          }
        }
        return next
      })
    }
  })

  // ── Resize listener ─────────────────────────────────────────────────────────
  useEffect(() => {
    function handleResize() {
      setDimensions({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const nodePositions = useMemo(
    () => getNodePositions(radialItems.length, centerX, centerY, radius),
    [radialItems.length, centerX, centerY, radius]
  )

  // ── Reset revealed nodes when card/view changes ─────────────────────────────
  useEffect(() => {
    setRevealedNodes(new Set())
    setTooltipCard(null)
    setTooltipPosition(null)
  }, [viewMode, currentCardIndex])

  // ── Auto-reveal all on mount for a pleasant first impression ────────────────
  // (users can hide them to study)

  // ── Handlers ────────────────────────────────────────────────────────────────
  const toggleNode = useCallback((index) => {
    setRevealedNodes(prev => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }, [])

  const handleNodeClick = useCallback((index, event) => {
    if (viewMode === 'deck') {
      // In deck view, clicking a node shows its definition in a tooltip
      const card = cards[index]
      if (tooltipCard?.id === card?.id) {
        setTooltipCard(null)
        setTooltipPosition(null)
      } else {
        setTooltipCard(card)
        // Get position from the node center
        const pos = nodePositions[index]
        if (pos) {
          setTooltipPosition({ x: pos.x, y: pos.y + (isMobile ? 50 : 65) })
        }
      }
    }
    toggleNode(index)
  }, [viewMode, cards, nodePositions, toggleNode, tooltipCard, isMobile])

  const showAll = useCallback(() => {
    const all = new Set()
    for (let i = 0; i < radialItems.length; i++) all.add(i)
    setRevealedNodes(all)
  }, [radialItems.length])

  const hideAll = useCallback(() => {
    setRevealedNodes(new Set())
    setTooltipCard(null)
    setTooltipPosition(null)
  }, [])

  const allRevealed = revealedNodes.size === radialItems.length && radialItems.length > 0

  // ── Guard: deck not found ───────────────────────────────────────────────────
  if (!deck) {
    return (
      <div className="fixed inset-0 z-[100] bg-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 text-lg mb-4">Deck not found</p>
          <button
            onClick={() => navigate('/')}
            className="px-6 py-3 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 transition-colors text-sm"
          >
            Go Home
          </button>
        </div>
      </div>
    )
  }

  if (cards.length === 0) {
    return (
      <div className="fixed inset-0 z-[100] bg-white flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 text-lg mb-2">No cards in this deck</p>
          <p className="text-gray-400 text-sm mb-6">Add some cards to use the radial diagram.</p>
          <button
            onClick={() => navigate(`/deck/${deckId}`)}
            className="px-6 py-3 rounded-full bg-indigo-600 text-white hover:bg-indigo-700 transition-colors text-sm"
          >
            Back to Deck
          </button>
        </div>
      </div>
    )
  }

  const centerLabel = viewMode === 'card' ? (currentCard?.term ?? '') : (deck.title ?? '')

  return (
    <motion.div
      className="fixed inset-0 z-[100] bg-white overflow-hidden select-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* ── Ambient background glow ──────────────────────────────────────────── */}
      <div
        className="absolute pointer-events-none"
        style={{
          left: centerX - 300,
          top: centerY - 300,
          width: 600,
          height: 600,
          background: 'radial-gradient(circle, rgba(99,102,241,0.08) 0%, rgba(99,102,241,0.03) 40%, transparent 70%)',
        }}
      />
      <div
        className="absolute pointer-events-none"
        style={{
          left: centerX - 200,
          top: centerY - 200,
          width: 400,
          height: 400,
          background: 'radial-gradient(circle, rgba(139,92,246,0.06) 0%, transparent 60%)',
        }}
      />

      {/* ── Top bar ──────────────────────────────────────────────────────────── */}
      <div className="absolute top-0 left-0 right-0 z-[105] flex items-center justify-between px-4 sm:px-6 py-4">
        {/* Left: view toggle */}
        <ViewToggle viewMode={viewMode} setViewMode={setViewMode} />

        {/* Center: card navigator (only in card view) */}
        <div className="hidden sm:flex">
          {viewMode === 'card' && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <CardNavigator
                currentIndex={currentCardIndex}
                totalCards={cards.length}
                onPrev={() => setCurrentCardIndex(i => Math.max(0, i - 1))}
                onNext={() => setCurrentCardIndex(i => Math.min(cards.length - 1, i + 1))}
              />
            </motion.div>
          )}
        </div>

        {/* Right: close button */}
        <button
          onClick={() => navigate(`/deck/${deckId}`)}
          className="w-11 h-11 rounded-full bg-white border border-gray-200 shadow-sm
                     flex items-center justify-center text-gray-500 hover:text-gray-700 hover:bg-gray-50
                     transition-all duration-200"
          aria-label="Close radial diagram"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* ── Mobile card navigator ────────────────────────────────────────────── */}
      {viewMode === 'card' && isMobile && (
        <div className="absolute top-[72px] left-0 right-0 z-[105] flex justify-center">
          <CardNavigator
            currentIndex={currentCardIndex}
            totalCards={cards.length}
            onPrev={() => setCurrentCardIndex(i => Math.max(0, i - 1))}
            onNext={() => setCurrentCardIndex(i => Math.min(cards.length - 1, i + 1))}
          />
        </div>
      )}

      {/* ── SVG radial diagram ───────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.svg
          key={viewMode === 'card' ? `card-${currentCardIndex}` : 'deck'}
          className="absolute inset-0 w-full h-full"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          {/* Connection lines */}
          {nodePositions.map((pos, i) => (
            <motion.line
              key={`line-${i}`}
              x1={centerX}
              y1={centerY}
              x2={pos.x}
              y2={pos.y}
              stroke="#9CA3AF"
              strokeOpacity={revealedNodes.has(i) ? 0.4 : 0.15}
              strokeWidth={1}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{
                duration: 0.5,
                delay: 0.1 + i * 0.05,
                ease: 'easeOut',
              }}
            />
          ))}

          {/* Surrounding nodes */}
          <AnimatePresence>
            {nodePositions.map((pos, i) => (
              <RadialNode
                key={`node-${i}`}
                x={pos.x}
                y={pos.y}
                label={radialItems[i]}
                isRevealed={revealedNodes.has(i)}
                onClick={(e) => handleNodeClick(i, e)}
                index={i}
                isMobile={isMobile}
              />
            ))}
          </AnimatePresence>

          {/* Center node */}
          <RadialNode
            x={centerX}
            y={centerY}
            label={centerLabel}
            isRevealed={true}
            onClick={() => {}}
            index={-1}
            isMobile={isMobile}
            isCenter
          />
        </motion.svg>
      </AnimatePresence>

      {/* ── Deck view tooltip ────────────────────────────────────────────────── */}
      <AnimatePresence>
        {viewMode === 'deck' && tooltipCard && tooltipPosition && (
          <DeckViewTooltip
            card={tooltipCard}
            position={tooltipPosition}
            onClose={() => { setTooltipCard(null); setTooltipPosition(null) }}
            isMobile={isMobile}
          />
        )}
      </AnimatePresence>

      {/* ── Bottom controls ──────────────────────────────────────────────────── */}
      <div className="absolute bottom-0 left-0 right-0 z-[105] flex flex-col items-center gap-3 pb-6 px-4">
        {/* Info text */}
        <motion.p
          className="text-gray-400 text-xs text-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
        >
          {viewMode === 'card'
            ? 'Tap nodes to reveal key phrases from the definition'
            : 'Tap a term to see its definition'
          }
        </motion.p>

        {/* Show / Hide All button */}
        <motion.button
          onClick={allRevealed ? hideAll : showAll}
          className="px-6 py-3 rounded-full bg-white border border-gray-200 shadow-sm
                     text-gray-600 hover:text-gray-900 hover:bg-gray-50 hover:border-gray-300
                     transition-all duration-300 text-sm font-medium min-h-[44px]"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          whileTap={{ scale: 0.95 }}
        >
          {allRevealed ? 'Hide All' : 'Show All'}
        </motion.button>
      </div>
    </motion.div>
  )
}
