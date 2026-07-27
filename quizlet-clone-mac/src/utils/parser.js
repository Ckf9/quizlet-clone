/**
 * Detects the delimiter format of input text based on common flashcard separators.
 * Returns 'tab', 'comma', 'colon', 'dash', or 'newline'.
 */
export function detectFormat(text) {
  if (typeof text !== 'string' || !text.trim()) return 'tab'

  const lines = text.split('\n').filter(l => l.trim().length > 0)
  if (lines.length === 0) return 'tab'

  let tabCount = 0
  let commaCount = 0
  let colonCount = 0
  let dashCount = 0

  lines.slice(0, 10).forEach(line => {
    if (line.includes('\t')) tabCount++
    if (line.includes(',')) commaCount++
    if (line.includes(':')) colonCount++
    if (line.includes(' - ') || line.includes(' – ') || line.includes('-')) dashCount++
  })

  if (tabCount > 0) return 'tab'
  if (commaCount >= lines.length / 2) return 'comma'
  if (colonCount >= lines.length / 2) return 'colon'
  if (dashCount >= lines.length / 2) return 'dash'
  return 'tab'
}

/**
 * Parses raw text into an array of { term, definition } card objects.
 * Supports delimiters: tab, comma, colon, dash, or automatic delimiter detection.
 */
export function parseRawText(text, format) {
  if (typeof text !== 'string' || !text.trim()) return []

  const fmt = format || detectFormat(text)
  const lines = text.split(/\r?\n/)
  const cards = []

  lines.forEach(line => {
    const trimmed = line.trim()
    if (!trimmed) return

    let term = ''
    let definition = ''

    if (trimmed.includes('\t')) {
      const parts = trimmed.split('\t')
      term = parts[0]
      definition = parts.slice(1).join('\t')
    } else if (fmt === 'tab') {
      if (trimmed.includes(':')) {
        const idx = trimmed.indexOf(':')
        term = trimmed.slice(0, idx)
        definition = trimmed.slice(idx + 1)
      } else if (trimmed.includes(',')) {
        const idx = trimmed.indexOf(',')
        term = trimmed.slice(0, idx)
        definition = trimmed.slice(idx + 1)
      } else if (/\s+[-–]\s+/.test(trimmed)) {
        const match = trimmed.split(/\s+[-–]\s+/)
        term = match[0]
        definition = match.slice(1).join(' - ')
      } else {
        const match = trimmed.match(/^(\S+)\s+(.+)$/)
        if (match) {
          term = match[1]
          definition = match[2]
        } else {
          term = trimmed
          definition = ''
        }
      }
    } else if (fmt === 'comma' && trimmed.includes(',')) {
      const idx = trimmed.indexOf(',')
      term = trimmed.slice(0, idx)
      definition = trimmed.slice(idx + 1)
    } else if (fmt === 'colon' && trimmed.includes(':')) {
      const idx = trimmed.indexOf(':')
      term = trimmed.slice(0, idx)
      definition = trimmed.slice(idx + 1)
    } else if (fmt === 'dash' && (trimmed.includes(' - ') || trimmed.includes(' – ') || /\s+[-–]\s+/.test(trimmed))) {
      const match = trimmed.split(/\s+[-–]\s+/)
      term = match[0]
      definition = match.slice(1).join(' - ')
    } else {
      // Fallback: split by first colon, comma, space-dash-space, or space
      if (trimmed.includes(':')) {
        const idx = trimmed.indexOf(':')
        term = trimmed.slice(0, idx)
        definition = trimmed.slice(idx + 1)
      } else if (trimmed.includes(',')) {
        const idx = trimmed.indexOf(',')
        term = trimmed.slice(0, idx)
        definition = trimmed.slice(idx + 1)
      } else if (/\s+[-–]\s+/.test(trimmed)) {
        const match = trimmed.split(/\s+[-–]\s+/)
        term = match[0]
        definition = match.slice(1).join(' - ')
      } else {
        const match = trimmed.match(/^(\S+)\s+(.+)$/)
        if (match) {
          term = match[1]
          definition = match[2]
        } else {
          term = trimmed
          definition = ''
        }
      }
    }

    term = term.trim()
    definition = definition.trim()

    let parsedList = null
    if (definition.includes('•')) {
      parsedList = definition.split('•').map(s => s.trim()).filter(Boolean)
    } else if (definition.includes(';')) {
      parsedList = definition.split(';').map(s => s.trim()).filter(Boolean)
    } else if (definition.includes('\n-') || definition.startsWith('- ')) {
      parsedList = definition.split(/\n?- /).map(s => s.trim()).filter(Boolean)
    }

    if (term || definition) {
      const card = {
        term: term || 'Untitled Term',
        definition: definition || 'No definition',
      }
      if (parsedList && parsedList.length > 1) {
        card.parsedList = parsedList
      }
      cards.push(card)
    }
  })

  return cards
}
