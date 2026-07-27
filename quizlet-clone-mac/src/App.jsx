import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  NavLink,
  Outlet,
  useParams,
  useMatch,
} from 'react-router-dom'
import { AppProvider, useApp } from './context/AppContext'
import { useAuth } from './context/AuthContext'
import { SidebarProvider, useSidebar } from './context/SidebarContext'
import Navbar from './components/Layout/Navbar'
import Home from './pages/Home'
import DeckView from './pages/DeckView'
import DeckGenerator from './components/DeckGenerator/DeckGenerator'
import FlashcardMode from './components/Flashcard/FlashcardMode'
import LearnMode from './components/LearnMode/LearnMode'
import MatchGame from './components/MatchGame/MatchGame'
import TestMode from './components/TestMode/TestMode'
import BlastGame from './components/BlastGame/BlastGame'
import AnkiMode from './components/AnkiMode/AnkiMode'
import RadialDiagramMode from './components/RadialDiagram/RadialDiagramMode'
import SmartQAMode from './components/SmartQAMode/SmartQAMode'
import LoginScreen from './components/Auth/LoginScreen'
import UserMenu from './components/Auth/UserMenu'
// STUDY_MODES lives in its own module to prevent the App ↔ DeckView circular dep
import { STUDY_MODES } from './constants/studyModes'

// ─── Pathless layout: centered max-width for non-study pages ─────────────────
function CenteredLayout() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Outlet />
    </div>
  )
}

// ─── Study Sidebar ─────────────────────────────────────────────────────────────
/**
 * Persistent left-hand navigation that appears for all study-mode routes.
 *
 * Responsive behaviour:
 *   < sm  → 56px wide, emoji icons only, labels hidden
 *   ≥ sm  → 208px wide, emoji + label + description
 *
 * Active route is highlighted with a filled indigo pill.
 * Disabled modes (not enough cards) render at 30% opacity and block navigation.
 * NEW badge appears on Blast and Anki.
 */
function StudySidebar({ deckId, deck, cardCount }) {
  const { isOpen, toggleSidebar } = useSidebar()

  return (
    <aside
      className={`shrink-0 flex flex-col bg-white border-r border-gray-200 transition-all duration-300 ${isOpen ? 'w-52' : 'w-12'}`}
      aria-label="Study mode navigation"
    >
      {/* ── Toggle Button ─────────────────────────────────────────── */}
      <div className="flex items-center justify-center py-3 border-b border-gray-200 shrink-0 h-14">
        <button
          onClick={toggleSidebar}
          className="flex flex-col items-center justify-center w-8 h-8 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-all duration-200"
          aria-label="Toggle sidebar"
        >
          {isOpen ? (
            // 3 lines (Hamburger)
            <div className="flex flex-col gap-[3px] items-center justify-center">
              <span className="w-4 h-[2px] bg-current rounded-full" />
              <span className="w-4 h-[2px] bg-current rounded-full" />
              <span className="w-4 h-[2px] bg-current rounded-full" />
            </div>
          ) : (
            // 3 dots
            <div className="flex gap-[3px] items-center justify-center">
              <span className="w-1 h-1 bg-current rounded-full" />
              <span className="w-1 h-1 bg-current rounded-full" />
              <span className="w-1 h-1 bg-current rounded-full" />
            </div>
          )}
        </button>
      </div>

      {/* ── Back to Deck Overview ─────────────────────────────────── */}
      {isOpen && <NavLink
        to={`/deck/${deckId}`}
        end
        title="Back to deck overview"
        className="flex items-center gap-2.5 px-2 sm:px-3.5 py-3.5 border-b border-gray-200 group shrink-0 transition-colors hover:bg-gray-50 overflow-hidden"
      >
        {/* Arrow icon wrapped in a pill */}
        <span className="w-7 h-7 shrink-0 rounded-lg bg-gray-100 flex items-center justify-center text-gray-500 group-hover:bg-gray-200 group-hover:text-gray-900 transition-colors">
          <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
            <path
              d="M7.5 9.5L3.5 5.5l4-4"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>

        {/* Deck name — hidden on mobile, unless explicitly handled. Here we hide when closed. */}
        <div className={`overflow-hidden transition-opacity ${isOpen ? 'opacity-100 block' : 'opacity-0 hidden sm:block'}`}>
          <p className="text-[9px] font-bold text-gray-400 uppercase tracking-widest leading-none mb-0.5">
            Deck
          </p>
          <p className="text-[12px] font-semibold text-gray-900 truncate leading-snug group-hover:text-indigo-600 transition-colors">
            {deck?.title ?? '…'}
          </p>
        </div>
      </NavLink>}

      {/* ── Mode Items ────────────────────────────────────────────── */}
      {isOpen && <nav className="flex-1 flex flex-col gap-0.5 py-2 px-1.5 sm:px-2 overflow-y-auto min-h-0">
        {STUDY_MODES.map(mode => {
          const disabled = cardCount < mode.minCards

          return (
            <NavLink
              key={mode.path}
              to={disabled ? '#' : `/deck/${deckId}/${mode.path}`}
              onClick={disabled ? e => e.preventDefault() : undefined}
              aria-label={mode.label}
              aria-disabled={disabled}
              title={
                disabled
                  ? `${mode.label} — needs ${mode.minCards}+ cards`
                  : `${mode.label}: ${mode.desc}`
              }
              className={({ isActive }) =>
                [
                  'relative flex items-center gap-2.5 rounded-xl transition-all duration-150',
                  'px-2 sm:px-2.5 min-h-[2.375rem] py-1.5',
                  // Disabled
                  disabled ? 'opacity-30 cursor-not-allowed pointer-events-none' : '',
                  // Active
                  !disabled && isActive
                    ? 'bg-indigo-50 text-indigo-700 border border-indigo-100'
                    : '',
                  // Idle hover
                  !disabled && !isActive
                    ? 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    : '',
                ]
                  .filter(Boolean)
                  .join(' ')
              }
            >
              {/* ── Emoji icon ── */}
              <span className="text-[18px] sm:text-[16px] leading-none shrink-0 select-none">
                {mode.emoji}
              </span>

              {/* ── Label + description ── */}
              <div className={`flex-col min-w-0 flex-1 overflow-hidden transition-opacity ${isOpen ? 'flex' : 'hidden sm:flex'}`}>
                <span className="text-[12px] font-semibold leading-tight truncate text-gray-900">
                  {mode.label}
                </span>
                <span className="text-[10px] leading-tight truncate mt-0.5 opacity-55 text-gray-500">
                  {mode.desc}
                </span>
              </div>

              {/* ── NEW badge ── */}
              {mode.isNew && (
                <span
                  className={[
                    `absolute right-2.5 top-1/2 -translate-y-1/2 ${isOpen ? 'inline-flex' : 'hidden sm:inline-flex'}`,
                    'text-[8px] font-black tracking-wider px-1.5 py-0.5 rounded-full leading-none',
                    'bg-indigo-100 text-indigo-700 border border-indigo-200',
                  ].join(' ')}
                  aria-label="New feature"
                >
                  NEW
                </span>
              )}
            </NavLink>
          )
        })}
      </nav>}

      {/* ── Footer: card count ────────────────────────────────────── */}
      {isOpen && <div className="border-t border-gray-200 px-3.5 py-2.5 shrink-0">
        <p className="text-[10px] text-gray-500 font-medium">
          {cardCount} card{cardCount !== 1 ? 's' : ''}
        </p>
      </div>}
    </aside>
  )
}

// ─── Deck Hub Layout ──────────────────────────────────────────────────────────
/**
 * Parent layout for ALL /deck/:deckId/* routes.
 *
 * Renders differently based on current path:
 *   /deck/:deckId          → DeckView dashboard, centred, no sidebar
 *   /deck/:deckId/<mode>   → StudySidebar + scrollable content pane
 *
 * `useMatch('/deck/:deckId')` returns non-null ONLY for the exact index path.
 * For any child route (/deck/:deckId/flashcards etc.) it returns null.
 */
function DeckHubLayout() {
  const { deckId }    = useParams()
  const { getDeckById, getCardsByDeckId } = useApp()

  const isIndexRoute  = !!useMatch('/deck/:deckId')
  const deck          = getDeckById(deckId)
  const cards         = getCardsByDeckId(deckId ?? '')
  const cardCount     = cards.length

  // ── DeckView dashboard (index) — centered, full-width, no sidebar ────────
  if (isIndexRoute) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
      </div>
    )
  }

  // ── Study-mode routes — sidebar + scrollable content ─────────────────────
  //
  // Height: viewport minus the sticky navbar (3.5rem = h-14 = 56 px).
  // `overflow-hidden` on the wrapper prevents page-level scroll;
  // only the inner content pane scrolls.
  return (
    <div
      className="flex overflow-hidden"
      style={{ height: 'calc(100vh - 3.5rem)' }}
    >
      <StudySidebar
        deckId={deckId}
        deck={deck}
        cardCount={cardCount}
      />

      {/* ── Scrollable content pane ─────────────────────────────── */}
      <div className="flex-1 min-w-0 overflow-y-auto relative">
        {/* We can hide the content completely on mobile if sidebar is open, but leaving it as is works well enough if w-14 isn't too obtrusive */}
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <Outlet />
        </div>
      </div>
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────
export default function App() {
  const { user, loading, signInWithGoogle, signOut, isSupabaseReady } = useAuth()

  // Show loading spinner while checking auth session
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
      </div>
    )
  }

  // Gate: unauthenticated users see the login screen
  // (skip gate if Supabase isn't configured — allows local-only dev)
  if (!user && isSupabaseReady) {
    return <LoginScreen onSignIn={signInWithGoogle} />
  }

  return (
    <AppProvider>
      <SidebarProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
            <Navbar
              userMenu={
                user ? <UserMenu user={user} onSignOut={signOut} /> : null
              }
            />

            <Routes>
              {/* ── Pathless layout: centered pages ──────────────── */}
            <Route element={<CenteredLayout />}>
              <Route path="/"         element={<Home />} />
              <Route path="/deck/new" element={<DeckGenerator />} />
            </Route>

            {/* ── Deck hub: index dashboard + all 8 study modes ── */}
            <Route path="/deck/:deckId" element={<DeckHubLayout />}>
              <Route index             element={<DeckView />} />
              <Route path="flashcards" element={<FlashcardMode />} />
              <Route path="learn"      element={<LearnMode />} />
              <Route path="match"      element={<MatchGame />} />
              <Route path="test"       element={<TestMode />} />
              <Route path="blast"      element={<BlastGame />} />
              <Route path="anki"       element={<AnkiMode />} />
              <Route path="radial"     element={<RadialDiagramMode />} />
              <Route path="smart-qa"   element={<SmartQAMode />} />
            </Route>

            </Routes>
          </div>
        </BrowserRouter>
      </SidebarProvider>
    </AppProvider>
  )
}
