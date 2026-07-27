import { useState } from "react";
import { motion } from "framer-motion";

/**
 * A sticky, glassmorphic search bar for filtering decks by title.
 *
 * @param {{ value: string, onChange: (newValue: string) => void }} props
 */
export default function DeckSearchBar({ value, onChange }) {
  const [isFocused, setIsFocused] = useState(false);

  return (
    <div className="sticky top-[4.25rem] z-40 px-4 py-3 sm:px-6 lg:px-8">
      <motion.div
        animate={{
          scale: isFocused ? 1.01 : 1,
          borderColor: isFocused
            ? "rgba(99, 102, 241, 0.5)"
            : "rgba(0, 0, 0, 0.1)",
          boxShadow: isFocused
            ? "0 8px 32px rgba(99, 102, 241, 0.15), 0 0 0 1px rgba(99, 102, 241, 0.3)"
            : "0 4px 16px rgba(0, 0, 0, 0.05)",
        }}
        transition={{ type: "spring", stiffness: 400, damping: 25 }}
        className="mx-auto flex max-w-2xl items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-2.5 shadow-md"
      >
        {/* Magnifying glass icon */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-5 w-5 shrink-0 text-gray-400"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
            clipRule="evenodd"
          />
        </svg>

        {/* Search input */}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder="Search decks..."
          className="min-w-0 flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-400 outline-none sm:text-base"
          aria-label="Search decks"
        />

        {/* Clear button — only visible when there is text */}
        <motion.button
          type="button"
          onClick={() => onChange("")}
          initial={false}
          animate={{
            opacity: value ? 1 : 0,
            scale: value ? 1 : 0.6,
          }}
          transition={{ duration: 0.15 }}
          className={`shrink-0 rounded-full p-1 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 ${
            value ? "pointer-events-auto" : "pointer-events-none"
          }`}
          aria-label="Clear search"
          tabIndex={value ? 0 : -1}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
          </svg>
        </motion.button>
      </motion.div>
    </div>
  );
}
