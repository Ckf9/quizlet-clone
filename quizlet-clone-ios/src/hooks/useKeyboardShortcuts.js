import { useEffect } from 'react'

/**
 * Custom React hook for attaching keyboard shortcut listeners to window.
 *
 * @param {Record<string, (e: KeyboardEvent) => void>} shortcuts - Map of key names (e.g. ' ', 'ArrowRight', 'Escape') to callback handlers.
 */
export function useKeyboardShortcuts(shortcuts = {}) {
  useEffect(() => {
    if (!shortcuts || typeof shortcuts !== 'object') return

    function handleKeyDown(e) {
      // Ignore shortcuts when user is focused inside text input fields
      const target = e.target
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      if (isInput && e.key !== 'Escape') {
        return
      }

      // Check key matches (e.g., ' ', 'Space', 'ArrowRight', 'ArrowLeft', 'Enter', 'Escape')
      let matchedHandler = shortcuts[e.key]
      if (!matchedHandler && e.key === ' ') {
        matchedHandler = shortcuts['Space'] || shortcuts['space']
      }
      if (!matchedHandler && e.code) {
        matchedHandler = shortcuts[e.code]
      }
      if (!matchedHandler) {
        // Case-insensitive fallback check for letters
        const lowerKey = e.key.toLowerCase()
        const foundKey = Object.keys(shortcuts).find(k => k.toLowerCase() === lowerKey)
        if (foundKey) {
          matchedHandler = shortcuts[foundKey]
        }
      }

      if (typeof matchedHandler === 'function') {
        if (e.key === ' ' || e.key.startsWith('Arrow')) {
          e.preventDefault()
        }
        matchedHandler(e)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [shortcuts])
}
