import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const FOCUS_TIME_MS = 25 * 60 * 1000;
const BREAK_TIME_MS = 5 * 60 * 1000;

export default function PomodoroTimer() {
  const [timeLeft, setTimeLeft] = useState(FOCUS_TIME_MS);
  const [isBreak, setIsBreak] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1000) {
          if (!isBreak) {
            setIsBreak(true);
            return BREAK_TIME_MS;
          } else {
            setIsBreak(false);
            return FOCUS_TIME_MS;
          }
        }
        return prev - 1000;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isBreak]);

  const mins = Math.floor(timeLeft / 60000);
  const secs = Math.floor((timeLeft % 60000) / 1000);
  const formatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

  return (
    <>
      <div className="flex justify-center mb-4">
        <div className={`px-4 py-1 rounded-full text-xs font-semibold ${isBreak ? 'bg-blue-900/50 text-blue-300' : 'bg-zinc-800 text-zinc-400'}`}>
          {isBreak ? 'Break Time ' : 'Focus Time '} - {formatted}
        </div>
      </div>

      <AnimatePresence>
        {isBreak && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md"
          >
            <div className="text-center p-8 bg-zinc-900 border border-zinc-800 rounded-2xl max-w-sm">
              <h2 className="text-2xl font-bold text-white mb-4">Brain Fog Protocol</h2>
              <p className="text-zinc-400 mb-6">Stand up, drink water, and look at something 20 feet away.</p>
              <div className="text-4xl font-mono text-blue-400">{formatted}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
