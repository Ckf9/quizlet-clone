/**
 * Returns CSS styling classes for badge background, text, and border based on Leitner box level or mastery score.
 */
export function getMasteryBg(scoreOrLevel, isBoxLevel = false) {
  const lvl = typeof scoreOrLevel === 'number' ? scoreOrLevel : 1
  if (isBoxLevel) {
    if (lvl === 5) return 'bg-emerald-50 text-emerald-700 border border-emerald-200'
    if (lvl === 4) return 'bg-blue-50 text-blue-600 border border-blue-200'
    if (lvl === 3) return 'bg-yellow-50 text-yellow-700 border border-yellow-200'
    if (lvl === 2) return 'bg-orange-50 text-orange-600 border border-orange-200'
    return 'bg-red-50 text-red-600 border border-red-200'
  }
  if (lvl >= 80) return 'bg-emerald-50 text-emerald-700 border border-emerald-200'
  if (lvl >= 60) return 'bg-blue-50 text-blue-600 border border-blue-200'
  if (lvl >= 40) return 'bg-yellow-50 text-yellow-700 border border-yellow-200'
  if (lvl >= 20) return 'bg-orange-50 text-orange-600 border border-orange-200'
  return 'bg-orange-50 text-orange-600 border border-orange-200'
}

/**
 * Returns human-readable label for Leitner box level or mastery score.
 */
export function getMasteryLabel(scoreOrLevel, isBoxLevel = false) {
  const lvl = typeof scoreOrLevel === 'number' ? scoreOrLevel : 1
  if (isBoxLevel) {
    if (lvl === 5) return 'Mastered'
    if (lvl === 4) return 'Almost There'
    if (lvl === 3) return 'Reviewing'
    if (lvl === 2) return 'Learning'
    return 'Learning'
  }
  if (lvl >= 80) return 'Mastered'
  if (lvl >= 60) return 'Almost There'
  if (lvl >= 40) return 'Reviewing'
  if (lvl >= 20) return 'Learning'
  return 'Learning'
}

/**
 * Filters due cards for Leitner system review, optionally filtering by specific box level.
 */
export function getDueCards(cards = [], box) {
  if (!Array.isArray(cards)) return []
  if (typeof box === 'number') {
    return cards.filter(c => (c.boxLevel ?? 1) === box)
  }
  // Return all cards that are not yet fully mastered (boxLevel < 5)
  return cards.filter(c => (c.boxLevel ?? 1) < 5)
}

/**
 * Computes deck Leitner mastery stats including total, box counts, and overall mastery percentage.
 */
export function computeDeckStats(cards = []) {
  if (!Array.isArray(cards) || cards.length === 0) {
    return {
      total: 0,
      learning: 0,
      familiar: 0,
      reviewing: 0,
      almostThere: 0,
      mastered: 0,
      pct: 0,
      boxCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    }
  }

  let learning = 0
  let familiar = 0
  let reviewing = 0
  let almostThere = 0
  let mastered = 0

  cards.forEach(card => {
    const lvl = card.boxLevel ?? 1
    if (lvl <= 1) learning++
    else if (lvl === 2) familiar++
    else if (lvl === 3) reviewing++
    else if (lvl === 4) almostThere++
    else mastered++
  })

  const total = cards.length
  // Percentage calculated weighted by progress towards mastery
  const weightedSum = learning * 0.1 + familiar * 0.35 + reviewing * 0.6 + almostThere * 0.85 + mastered * 1.0
  const pct = total > 0 ? Math.min(100, Math.round((weightedSum / total) * 100)) : 0

  return {
    total,
    learning,
    familiar,
    reviewing,
    almostThere,
    mastered,
    pct,
    boxCounts: {
      1: learning,
      2: familiar,
      3: reviewing,
      4: almostThere,
      5: mastered,
    },
  }
}
