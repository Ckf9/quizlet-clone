import confetti from 'canvas-confetti'

/**
 * Triggers a grand multi-stage victory confetti celebration across the screen.
 */
export function triggerVictoryConfetti() {
  const duration = 2.5 * 1000
  const animationEnd = Date.now() + duration
  const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 9999 }

  function randomInRange(min, max) {
    return Math.random() * (max - min) + min
  }

  const interval = setInterval(() => {
    const timeLeft = animationEnd - Date.now()

    if (timeLeft <= 0) {
      return clearInterval(interval)
    }

    const particleCount = 50 * (timeLeft / duration)

    confetti({
      ...defaults,
      particleCount,
      origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
    })
    confetti({
      ...defaults,
      particleCount,
      origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
    })
  }, 250)
}

/**
 * Triggers a localized burst of colorful confetti.
 */
export function triggerBurstConfetti() {
  confetti({
    particleCount: 80,
    spread: 70,
    origin: { y: 0.6 },
    zIndex: 9999,
  })
}

/**
 * Triggers a star-shaped golden confetti effect for streak milestones.
 */
export function triggerStarConfetti() {
  const defaults = {
    spread: 360,
    ticks: 50,
    gravity: 0,
    decay: 0.94,
    startVelocity: 30,
    colors: ['#FFE400', '#FFBD00', '#E89D00', '#FFCA6C', '#FDFFB6'],
    zIndex: 9999,
  }

  try {
    confetti({
      ...defaults,
      particleCount: 40,
      scalar: 1.2,
      shapes: ['star'],
    })

    confetti({
      ...defaults,
      particleCount: 20,
      scalar: 0.75,
      shapes: ['circle'],
    })
  } catch {
    // Fallback if star shape is unsupported in canvas-confetti version
    confetti({
      ...defaults,
      particleCount: 50,
      scalar: 1,
    })
  }
}
