import { useCallback, useRef } from 'react'

/**
 * Custom React hook that detects long-press (press and hold) mouse and touch events.
 *
 * Supports signatures:
 *   1. useLongPress(callback, ms)
 *   2. useLongPress(onLongPress, onClick, { delay, shouldPreventDefault })
 *
 * Returns event handler props: { onMouseDown, onTouchStart, onMouseUp, onMouseLeave, onTouchEnd }
 */
export function useLongPress(onLongPress, onClickOrMs, options = {}) {
  const timerRef = useRef(null)
  const isLongPressRef = useRef(false)

  let onClick = null
  let delay = 400
  let shouldPreventDefault = true

  if (typeof onClickOrMs === 'number') {
    delay = onClickOrMs
  } else if (typeof onClickOrMs === 'function') {
    onClick = onClickOrMs
  }

  if (typeof options === 'number') {
    delay = options
  } else if (options && typeof options === 'object') {
    if (typeof options.delay === 'number') delay = options.delay
    if (typeof options.shouldPreventDefault === 'boolean') {
      shouldPreventDefault = options.shouldPreventDefault
    }
  }

  const start = useCallback(
    (e) => {
      isLongPressRef.current = false
      if (timerRef.current) clearTimeout(timerRef.current)

      timerRef.current = setTimeout(() => {
        isLongPressRef.current = true
        if (typeof onLongPress === 'function') {
          onLongPress(e)
        }
      }, delay)
    },
    [onLongPress, delay]
  )

  const clear = useCallback(
    (e, shouldTriggerClick = true) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (shouldTriggerClick && !isLongPressRef.current && typeof onClick === 'function') {
        onClick(e)
      }
    },
    [onClick]
  )

  return {
    onMouseDown: (e) => start(e),
    onTouchStart: (e) => start(e),
    onMouseUp: (e) => clear(e, true),
    onMouseLeave: (e) => clear(e, false),
    onTouchEnd: (e) => clear(e, true),
  }
}
