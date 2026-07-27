import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/**
 * A premium, glassmorphic Popover component that renders in a Portal.
 * Positions itself relative to a trigger's target rect, ensuring it stays visible
 * and doesn't get clipped by parent containers.
 *
 * @param {object} props
 * @param {boolean} props.isOpen - Whether the popover is open.
 * @param {() => void} props.onClose - Callback to close the popover.
 * @param {string} props.text - The text/content to show in the popover.
 * @param {{ top: number, left: number }} props.position - Coordinates for placing the popover.
 */
export default function Popover({ isOpen, onClose, text, position }) {
  const popoverRef = useRef(null);
  const [adjustedPos, setAdjustedPos] = useState({ top: 0, left: 0 });

  // Handle click outside to close
  useEffect(() => {
    if (!isOpen) return;

    function handleMouseDown(e) {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        onClose();
      }
    }

    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [isOpen, onClose]);

  // Adjust position to stay within the viewport bounds
  useEffect(() => {
    if (!isOpen || !position) return;

    // Default to the provided position
    let newTop = position.top;
    let newLeft = position.left;

    // Small delay to allow element to render and get layout dimensions
    const timer = setTimeout(() => {
      if (!popoverRef.current) return;

      const rect = popoverRef.current.getBoundingClientRect();
      const padding = 16; // Minimum spacing from viewport edges

      // Prevent clipping on the right edge
      if (newLeft + rect.width > window.innerWidth - padding) {
        newLeft = window.innerWidth - rect.width - padding;
      }
      // Prevent clipping on the left edge
      if (newLeft < padding) {
        newLeft = padding;
      }

      // Prevent clipping on the bottom edge (flip upward if needed)
      if (newTop + rect.height > window.innerHeight - padding) {
        // Position it above the trigger element (estimating trigger is ~40px tall)
        const triggerEstimatedHeight = 48;
        newTop = Math.max(padding, position.top - rect.height - triggerEstimatedHeight);
      }

      setAdjustedPos({ top: newTop, left: newLeft });
    }, 10);

    return () => clearTimeout(timer);
  }, [isOpen, position, text]);

  // If not open, we don't render anything
  if (!isOpen) return null;

  const content = (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] pointer-events-none">
        {/* Backdrop overlay to catch dismiss clicks */}
        <div 
          className="absolute inset-0 bg-transparent pointer-events-auto" 
          onClick={onClose} 
        />
        
        <motion.div
          ref={popoverRef}
          initial={{ opacity: 0, scale: 0.95, y: -4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -4 }}
          transition={{ type: "spring", stiffness: 450, damping: 28 }}
          style={{
            top: adjustedPos.top || position.top,
            left: adjustedPos.left || position.left,
          }}
          className="absolute z-[10000] max-w-sm w-[calc(100vw-2rem)] pointer-events-auto rounded-2xl border border-white/20 bg-white/80 dark:bg-gray-950/80 p-5 shadow-2xl backdrop-blur-xl transition-colors duration-200"
        >
          {/* Decorative ambient background glow */}
          <div className="absolute -inset-px -z-10 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 opacity-100" />
          
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Expanded View
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-900 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                aria-label="Close popover"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-4 w-4"
                >
                  <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                </svg>
              </button>
            </div>
            
            <div className="max-h-[60vh] overflow-y-auto pr-1 text-sm font-medium leading-relaxed text-gray-800 dark:text-gray-100 select-text">
              {text}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );

  return createPortal(content, document.body);
}
