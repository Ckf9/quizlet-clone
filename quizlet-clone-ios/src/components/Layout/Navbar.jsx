import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useSidebar } from '../../context/SidebarContext'

export default function Navbar({ userMenu }) {
  const { pathname } = useLocation()
  const navigate     = useNavigate()
  const { isOpen, toggleSidebar } = useSidebar()

  // Back button: any route that isn't home or new-deck
  const showBack = pathname !== '/' && pathname !== '/deck/new'
  const isHome   = pathname === '/'
  const isInStudyMode = pathname.startsWith('/deck/') && pathname.split('/').length > 3

  return (
    <nav className="bg-white border-b border-gray-200 shadow-sm sticky top-0 z-50 transition-colors">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">

          {/* Left: toggle, logo or back button */}
          <div className="flex items-center gap-3">


            {showBack && !isInStudyMode && (
              <button
                onClick={() => navigate(-1)}
                className="flex items-center justify-center w-8 h-8 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 transition-colors"
                aria-label="Go back"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <path d="M10 12L6 8l4-4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </button>
            )}

            <Link to="/" className="flex items-center gap-2 group ml-1">
              <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center shadow-sm group-hover:bg-indigo-500 transition-colors">
                <span className="text-white text-xs font-bold tracking-tight select-none">Q</span>
              </div>
              <span className="font-bold text-gray-900 text-[15px] tracking-tight hidden sm:block group-hover:text-indigo-600 transition-colors">
                QuizCraft
              </span>
            </Link>
          </div>

          {/* Right: user menu and action button */}
          <div className="flex items-center gap-4">
            {isHome && (
              <Link
                to="/deck/new"
                className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-3.5 py-1.5 rounded-lg transition-colors shadow-sm"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"/>
                </svg>
                New Deck
              </Link>
            )}
            {userMenu}
          </div>
        </div>
      </div>
    </nav>
  )
}
