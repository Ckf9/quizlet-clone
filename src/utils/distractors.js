/**
 * Fisher-Yates array shuffle helper.
 */
function shuffle(array) {
  const arr = [...array]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/**
 * Builds multiple choice quiz questions or round with generated distractor options.
 *
 * Supports both signatures:
 *   1. buildQuizRound(cardsArray) -> returns array of question objects for all cards in cardsArray.
 *   2. buildQuizRound(currentCard, allCards, count) -> returns a single question object with distractor options.
 */
export function buildQuizRound(currentCard, allCards, count = 4) {
  // Case 1: Called with a list of cards to generate full quiz round
  if (Array.isArray(currentCard)) {
    const cards = currentCard
    if (cards.length === 0) return []

    return cards.map(card => {
      const otherCards = cards.filter(c => c.id !== card.id)
      const sampledDistractors = shuffle(otherCards).slice(0, Math.max(1, count - 1))

      const correctOpt = {
        id: card.id,
        definition: card.definition,
        text: card.definition,
        isCorrect: true,
      }

      const distractorOpts = sampledDistractors.map(d => ({
        id: `distractor-${d.id}`,
        definition: d.definition,
        text: d.definition,
        isCorrect: false,
      }))

      const options = shuffle([correctOpt, ...distractorOpts])

      return {
        id: card.id,
        cardId: card.id,
        correctId: card.id,
        prompt: card.term,
        term: card.term,
        definition: card.definition,
        options,
      }
    })
  }

  // Case 2: Called with currentCard object, allCards array, count
  if (!currentCard || !Array.isArray(allCards)) return []

  const otherCards = allCards.filter(c => c.id !== currentCard.id)
  const sampledDistractors = shuffle(otherCards).slice(0, Math.max(1, count - 1))

  const correctOpt = {
    id: currentCard.id,
    definition: currentCard.definition,
    text: currentCard.definition,
    isCorrect: true,
  }

  const distractorOpts = sampledDistractors.map(d => ({
    id: `distractor-${d.id}`,
    definition: d.definition,
    text: d.definition,
    isCorrect: false,
  }))

  const options = shuffle([correctOpt, ...distractorOpts])

  return {
    id: currentCard.id,
    cardId: currentCard.id,
    correctId: currentCard.id,
    prompt: currentCard.term,
    term: currentCard.term,
    definition: currentCard.definition,
    options,
  }
}
