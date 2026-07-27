/**
 * ProgressBar — animated horizontal progress fill.
 *
 * @param {number}  value      — current value
 * @param {number}  max        — maximum value (default 100)
 * @param {string}  color      — Tailwind bg class (default indigo)
 * @param {string}  className  — extra classes on the track
 * @param {boolean} showLabel  — show "XX%" label to the right
 */
export default function ProgressBar({
  value,
  max       = 100,
  color     = 'bg-indigo-500',
  className = '',
  showLabel = false,
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} rounded-full transition-all duration-500 ease-out`}
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      {showLabel && (
        <span className="text-xs tabular-nums text-gray-400 shrink-0 w-8 text-right">
          {pct}%
        </span>
      )}
    </div>
  )
}
