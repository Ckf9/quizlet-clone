import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

/**
 * FlashCard3D
 * @param {object}   card      — { id, term, definition }
 * @param {function} onFlip    — called whenever the card flips
 * @param {boolean}  forceBack — externally force showing the back face
 */
export default function FlashCard3D({ card, flipped, onFlip, revealIndex = 0 }) {
  function handleFlip() {
    onFlip?.()
  }

  return (
    /* Perspective wrapper — must NOT be the motion element */
    <div
      className="card-scene w-full cursor-pointer select-none"
      onClick={handleFlip}
      role="button"
      tabIndex={0}
      aria-label={flipped ? `Back: ${card.definition}` : `Front: ${card.term}. Click to flip.`}
      onKeyDown={e => { if (e.code === 'Enter' || e.code === 'Space') handleFlip() }}
    >
      <motion.div
        className="card-wrapper"
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 28 }}
        style={{ height: '18rem', transformStyle: 'preserve-3d' }}
      >
        {/* ── FRONT ──────────────────────────────────────────────── */}
        <div className="card-face bg-white rounded-2xl border border-gray-100 shadow-card flex flex-col items-center justify-center p-8 gap-4">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">
            Term
          </span>
          <p className="text-xl sm:text-2xl font-semibold text-gray-800 text-center leading-snug">
            {card.term}
          </p>
          <span className="absolute bottom-4 text-[10px] text-gray-300 tracking-wide">
            click · space
          </span>
        </div>

        {/* ── BACK ───────────────────────────────────────────────── */}
        <div className="card-face card-face--back bg-white rounded-2xl border border-gray-100 shadow-card flex flex-col items-center justify-center p-8 gap-4 overflow-hidden relative">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400 absolute top-8">
            Definition
          </span>
          <div className="w-full flex-1 flex flex-col justify-center items-center overflow-y-auto mt-8 mb-4">
            {card.parsedList ? (
              <ul className="text-lg sm:text-xl font-medium text-gray-800 leading-relaxed text-left space-y-2 w-full max-w-sm mx-auto">
                {card.parsedList.map((item, idx) => (
                  <motion.li 
                    key={idx}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: idx < revealIndex ? 1 : 0, y: idx < revealIndex ? 0 : 10 }}
                    className={idx < revealIndex ? '' : 'invisible h-0'}
                  >
                    {item}
                  </motion.li>
                ))}
              </ul>
            ) : (
              <p className="text-lg sm:text-xl font-medium text-gray-800 text-center leading-relaxed">
                {card.definition}
              </p>
            )}
          </div>
          {card.parsedList && revealIndex < card.parsedList.length && (
            <span className="absolute bottom-4 text-[10px] text-gray-400 animate-pulse">
              click · space to reveal more
            </span>
          )}
        </div>
      </motion.div>
    </div>
  )
}
