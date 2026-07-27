/**
 * Normalizes input string by removing punctuation, extra spaces, and converting to lowercase.
 */
function normalizeString(str) {
  if (typeof str !== 'string') return ''
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
}

/**
 * Calculates Levenshtein distance between two strings.
 */
function levenshteinDistance(a, b) {
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length

  const matrix = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))

  for (let i = 0; i <= a.length; i++) matrix[i][0] = i
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,       // deletion
        matrix[i][j - 1] + 1,       // insertion
        matrix[i - 1][j - 1] + cost // substitution
      )
    }
  }

  return matrix[a.length][b.length]
}

/**
 * Wrapper with AI Fallback
 */
export async function gradeWithAIFallback(userAnswer, correctAnswer, genAI = null) {
  const localResult = gradeWritten(userAnswer, correctAnswer);

  if (localResult.score >= 75) {
    return localResult; // immediately correct
  }

  if (localResult.score < 40) {
    return localResult; // immediately incorrect
  }

  // Score is between 40 and 74, trigger AI if available
  if (genAI || typeof window !== 'undefined') {
      try {
         // dynamic import to avoid circular dependency
         const { gradeWithGemini } = await import('./geminiGrader.js');
         const aiResult = await gradeWithGemini("Evaluate this answer exactly.", userAnswer, correctAnswer);
         if (aiResult.isCorrect) {
             return {
                 score: 100,
                 isCorrect: true,
                 feedback: "AI verified: Conceptually correct!\n" + aiResult.feedback
             };
         }
      } catch (e) {
          console.warn("AI Fallback failed", e);
      }
  }

  return localResult;
}

/**
 * Grades a written answer against a correct answer using string normalization,
 * Jaccard token overlap, and Levenshtein edit distance algorithms.
 * Returns { score, isCorrect, feedback }.
 */
export function gradeWritten(userAnswer, correctAnswer) {
  const normUser = normalizeString(userAnswer)
  const normCorrect = normalizeString(correctAnswer)

  if (!normUser && !normCorrect) {
    const rawUser = (userAnswer || '').trim().toLowerCase()
    const rawCorrect = (correctAnswer || '').trim().toLowerCase()
    const isMatch = rawUser === rawCorrect
    return {
      score: isMatch ? 100 : 0,
      isCorrect: isMatch,
      feedback: isMatch ? 'Exact match.' : `The expected answer was: ${correctAnswer || ''}`,
    }
  }

  if (!normUser || !normCorrect) {
    return {
      score: 0,
      isCorrect: false,
      feedback: `The expected answer was: ${correctAnswer || ''}`,
    }
  }

  // 1. Exact match
  if (normUser === normCorrect) {
    return { score: 100, isCorrect: true, feedback: 'Exact match! Great job.' }
  }

  // 2. Token overlap (Jaccard similarity)
  const userTokens = new Set(normUser.split(' '))
  const correctTokens = new Set(normCorrect.split(' '))

  let intersection = 0
  userTokens.forEach(token => {
    if (correctTokens.has(token)) intersection++
  })

  const unionSize = new Set([...userTokens, ...correctTokens]).size
  const jaccardScore = unionSize > 0 ? intersection / unionSize : 0

  // 3. String edit distance (Levenshtein similarity)
  const maxLen = Math.max(normUser.length, normCorrect.length)
  const levDist = levenshteinDistance(normUser, normCorrect)
  const levScore = maxLen > 0 ? 1 - levDist / maxLen : 0

  // 4. Substring containment boost
  const isSubstring = normUser.includes(normCorrect) || normCorrect.includes(normUser)
  const substringBonus = isSubstring ? 0.2 : 0

  // Combined score (0 to 100)
  const combined = Math.min(1.0, Math.max(jaccardScore, levScore) + substringBonus)
  const score = Math.round(combined * 100)

  const isCorrect = score >= 70

  const feedback = isCorrect
    ? score === 100
      ? 'Exact match!'
      : `Good job! (${score}% similarity match)`
    : `The expected answer was: ${correctAnswer}`

  return { score, isCorrect, feedback }
}
