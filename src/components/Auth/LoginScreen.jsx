import { motion } from 'framer-motion'

export default function LoginScreen({ onSignIn }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-hidden bg-gray-950">
      {/* ── Animated gradient mesh background ── */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="login-gradient-mesh absolute inset-0" />
      </div>

      {/* ── Floating ambient orbs ── */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="login-orb login-orb-1 absolute w-[420px] h-[420px] rounded-full bg-indigo-500/20 blur-[120px]" />
        <div className="login-orb login-orb-2 absolute w-[360px] h-[360px] rounded-full bg-violet-500/20 blur-[100px]" />
        <div className="login-orb login-orb-3 absolute w-[300px] h-[300px] rounded-full bg-blue-500/15 blur-[100px]" />
      </div>

      {/* ── Center Card ── */}
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[420px] mx-4"
      >
        <div className="backdrop-blur-xl glass-optimized bg-white/10 border border-white/20 rounded-3xl shadow-2xl px-8 py-10 sm:px-10 sm:py-12 flex flex-col items-center text-center">
          {/* Logo */}
          <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/25 mb-5">
            <span className="text-white text-xl font-bold tracking-tight select-none">Q</span>
          </div>

          {/* Title */}
          <h1 className="text-white text-2xl sm:text-3xl font-bold tracking-tight mb-2">
            QuizCraft
          </h1>

          {/* Subtitle */}
          <p className="text-white/60 text-sm sm:text-base leading-relaxed mb-8">
            Master anything with intelligent flashcards
          </p>

          {/* Divider */}
          <div className="w-full h-px bg-white/10 mb-8" />

          {/* Sign in with Google button */}
          <button
            onClick={onSignIn}
            className="group w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-50 active:bg-gray-100 text-gray-800 font-semibold text-[15px] rounded-xl px-6 py-3.5 shadow-lg shadow-black/10 transition-all duration-200 hover:shadow-xl hover:shadow-black/15 hover:-translate-y-0.5 active:translate-y-0"
          >
            {/* Google "G" SVG — standard multi-color logo */}
            <svg width="20" height="20" viewBox="0 0 48 48" className="flex-shrink-0">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.97-6.19a24.01 24.01 0 0 0 0 21.56l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
              <path fill="none" d="M0 0h48v48H0z" />
            </svg>
            Sign in with Google
          </button>

          {/* Fine print */}
          <p className="mt-6 text-white/30 text-xs leading-relaxed">
            By signing in, you agree to our Terms of Service
          </p>
        </div>
      </motion.div>

      {/* ── Inline CSS for gradient mesh + orb animations ── */}
      <style>{`
        .login-gradient-mesh {
          background: linear-gradient(
            -45deg,
            #0f0a2e,
            #1a103d,
            #0c1445,
            #15063a,
            #0a0e2e,
            #1c0f3f
          );
          background-size: 400% 400%;
          animation: login-mesh-shift 16s ease infinite;
        }
        @keyframes login-mesh-shift {
          0%   { background-position: 0% 50%; }
          25%  { background-position: 100% 0%; }
          50%  { background-position: 100% 100%; }
          75%  { background-position: 0% 100%; }
          100% { background-position: 0% 50%; }
        }

        .login-orb-1 {
          top: -10%;
          left: -8%;
          animation: login-orb-drift-1 12s ease-in-out infinite;
        }
        .login-orb-2 {
          bottom: -5%;
          right: -10%;
          animation: login-orb-drift-2 14s ease-in-out infinite;
        }
        .login-orb-3 {
          top: 40%;
          right: 15%;
          animation: login-orb-drift-3 10s ease-in-out infinite;
        }

        @keyframes login-orb-drift-1 {
          0%, 100% { transform: translate(0, 0) scale(1);    opacity: 0.6; }
          33%      { transform: translate(60px, 40px) scale(1.15); opacity: 0.8; }
          66%      { transform: translate(-30px, 80px) scale(0.9); opacity: 0.5; }
        }
        @keyframes login-orb-drift-2 {
          0%, 100% { transform: translate(0, 0) scale(1);     opacity: 0.5; }
          40%      { transform: translate(-50px, -60px) scale(1.2); opacity: 0.7; }
          70%      { transform: translate(30px, -20px) scale(0.85); opacity: 0.4; }
        }
        @keyframes login-orb-drift-3 {
          0%, 100% { transform: translate(0, 0) scale(1);    opacity: 0.4; }
          50%      { transform: translate(-40px, 50px) scale(1.1); opacity: 0.65; }
        }
      `}</style>
    </div>
  )
}
