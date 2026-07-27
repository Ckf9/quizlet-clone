import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

export default function UserMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef(null)

  // Close on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    if (open) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  const meta = user?.user_metadata || {}
  const avatarUrl = meta.avatar_url || meta.picture || null
  const displayName =
    meta.full_name || meta.name || user?.email?.split('@')[0] || 'User'
  const email = user?.email || ''
  const initial = (displayName[0] || 'U').toUpperCase()

  return (
    <div className="relative" ref={menuRef}>
      {/* ── Avatar trigger ── */}
      <button
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center justify-center w-8 h-8 rounded-full overflow-hidden ring-2 ring-transparent hover:ring-indigo-200 transition-all duration-200 focus:outline-none focus:ring-indigo-300"
        aria-label="User menu"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-8 h-8 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center">
            <span className="text-white text-xs font-bold select-none">
              {initial}
            </span>
          </div>
        )}
      </button>

      {/* ── Dropdown ── */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: 'top right' }}
            className="absolute right-0 mt-2 w-64 bg-white/95 backdrop-blur-md glass-optimized border border-gray-200/50 rounded-xl shadow-xl overflow-hidden z-50"
          >
            {/* User info */}
            <div className="px-4 py-3.5">
              <p className="text-sm font-semibold text-gray-900 truncate">
                {displayName}
              </p>
              {email && (
                <p className="text-xs text-gray-500 truncate mt-0.5">
                  {email}
                </p>
              )}
            </div>

            {/* Divider */}
            <div className="h-px bg-gray-200/70" />

            {/* Sign Out */}
            <div className="p-1.5">
              <button
                onClick={() => {
                  setOpen(false)
                  onSignOut()
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 hover:text-gray-900 rounded-lg transition-colors duration-150"
              >
                {/* Logout icon */}
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  className="text-gray-400 flex-shrink-0"
                >
                  <path
                    d="M6 14H3.333A1.333 1.333 0 0 1 2 12.667V3.333A1.333 1.333 0 0 1 3.333 2H6M10.667 11.333 14 8l-3.333-3.333M14 8H6"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Sign Out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
