import { gradeWithAIFallback } from './localGrader'

/**
 * Grades a written answer using Google Gemini API (if VITE_GEMINI_API_KEY is configured).
 * Gracefully falls back to local similarity grading if API call fails or key is missing.
 *
 * @param {string} question - The prompt/term question
 * @param {string} userAnswer - The user's typed response (or target answer if swapped)
 * @param {string} correctAnswer - The expected target definition (or user answer if swapped)
 * @returns {Promise<{ score: number, isCorrect: boolean, feedback: string, conceptsMissed: string[] }>}
 */
export async function gradeWithGemini(question, userAnswer, correctAnswer) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY

  // Normalize/disambiguate arguments if caller passed (question, correctAnswer, userAnswer)
  let userText = userAnswer || ''
  let targetText = correctAnswer || ''

  // Run local fallback check first to obtain a base fallback
  const localResult1 = await gradeWithAIFallback(userText, targetText)
  const localResult2 = await gradeWithAIFallback(targetText, userText)
  const bestLocal = localResult1.score >= localResult2.score ? localResult1 : localResult2

  const fallback = {
    score: bestLocal.score,
    isCorrect: bestLocal.isCorrect,
    feedback: bestLocal.feedback,
    conceptsMissed: bestLocal.isCorrect ? [] : ['Review key concept details'],
    isAiGraded: false,
    isLocalFallback: true,
  }

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '' || apiKey === 'your_gemini_api_key') {
    return fallback
  }

  try {
    const promptText = `You are an educational AI grader evaluating a student's answer.
Question: "${question || ''}"
Target Answer: "${targetText || ''}"
Student Answer: "${userText || ''}"

Evaluate the student's answer accuracy on a scale of 0 to 100.
Return ONLY a valid JSON object matching this exact schema:
{
  "score": number (0-100),
  "isCorrect": boolean (true if score >= 70),
  "feedback": string (constructive feedback explaining what was right/wrong),
  "conceptsMissed": array of strings (list of missing key concepts or terms)
}`

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 6000)

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
        }),
      }
    )
    clearTimeout(timeoutId)

    if (!response.ok) {
      console.warn('Gemini API call failed with status:', response.status)
      return fallback
    }

    const data = await response.json()
    const textOutput = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!textOutput) return fallback

    // Extract JSON block from output
    const jsonMatch = textOutput.match(/\{[\s\S]*\}/)
    if (!jsonMatch) return fallback

    const parsed = JSON.parse(jsonMatch[0])
    const score = typeof parsed.score === 'number' ? Math.min(100, Math.max(0, Math.round(parsed.score))) : fallback.score
    const isCorrect = typeof parsed.isCorrect === 'boolean' ? parsed.isCorrect : score >= 70
    const feedback = typeof parsed.feedback === 'string' ? parsed.feedback : fallback.feedback
    const conceptsMissed = Array.isArray(parsed.conceptsMissed) ? parsed.conceptsMissed : fallback.conceptsMissed

    return { score, isCorrect, feedback, conceptsMissed, isAiGraded: true, isLocalFallback: false }
  } catch (err) {
    console.warn('Gemini grading error, returning local fallback:', err)
    return fallback
  }
}

/**
 * Automatically generates a flashcard deck from a given document text using Gemini.
 * @param {string} documentText 
 * @returns {Promise<Array<{term: string, definition: string, parsedList?: string[]}>>}
 */
export async function generateDeckFromDocument(documentText) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '' || apiKey === 'your_gemini_api_key') {
    throw new Error('No valid Gemini API key found. Please configure VITE_GEMINI_API_KEY in your .env file.')
  }

  const promptText = `You are an educational AI assistant that extracts flashcards from documents.
Read the following document and generate a list of flashcards. Each flashcard should have a "term" and a "definition".
If a definition has multiple parts, points, or steps, break it down into an array of strings called "parsedList". If it's a simple definition, you can omit "parsedList" or leave it empty.

Document:
"""
${documentText}
"""

Return ONLY a valid JSON array of objects matching this exact schema, with NO markdown formatting, NO backticks, and NO extra text:
[
  {
    "term": "string",
    "definition": "string (the full definition combined)",
    "parsedList": ["string", "string"] (optional, use if definition has multiple points)
  }
]`

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          responseMimeType: "application/json",
        }
      }),
    }
  )

  if (!response.ok) {
    throw new Error(`Gemini API call failed with status: ${response.status}`)
  }

  const data = await response.json()
  const textOutput = data?.candidates?.[0]?.content?.parts?.[0]?.text
  if (!textOutput) throw new Error('No output from Gemini')

  try {
    const jsonMatch = textOutput.match(/\[[\s\S]*\]/)
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : textOutput)
    if (Array.isArray(parsed)) {
      return parsed
    }
    throw new Error("Output was not an array")
  } catch (err) {
    throw new Error('Failed to parse Gemini output as JSON')
  }
}
