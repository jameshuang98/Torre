import { lazy, Suspense, type ComponentType } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeToggle } from './components/ThemeToggle';
import BoardPage from './features/board/BoardPage';
import HomePage from './features/home/HomePage';

// These load only when you open them, with their content.
const AscentPage = lazy(() => import('./features/ascent/AscentPage'));
const LessonPage = lazy(() => import('./features/ascent/LessonPage'));
const GatePage = lazy(() => import('./features/ascent/GatePage'));
const LibraryPage = lazy(() => import('./features/library/LibraryPage'));
const OpeningPage = lazy(() => import('./features/library/OpeningPage'));
const ReviewPage = lazy(() => import('./features/drills/ReviewPage'));
const PuzzlesPage = lazy(() => import('./features/puzzles/PuzzlesPage'));
const GamesPage = lazy(() => import('./features/games/GamesPage'));
const GamePage = lazy(() => import('./features/games/GamePage'));
const BlunderPuzzlesPage = lazy(() => import('./features/games/BlunderPuzzlesPage'));

// It needs your openings and their schedule, so it isn't in the first download. Without it the app
// still works, and what it has to say waits for the next visit.
const SystemNotices = lazy<ComponentType>(() => import('./features/ascent/SystemNotices').catch(() => ({ default: () => null })));

const NAV = [
  { to: '/ascent', label: 'Ascent' },
  { to: '/puzzles', label: 'Puzzles' },
  { to: '/library', label: 'Library' },
  { to: '/games', label: 'Games' },
  { to: '/board', label: 'Board' },
];

export default function App() {
  const { pathname } = useLocation();
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="wordmark" aria-label="Torre home">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={26} height={26} />
          <span>Torre</span>
        </Link>
        <nav className="topnav" aria-label="Main">
          {NAV.map(({ to, label }) => (
            <NavLink key={to} to={to} className="topnav__link">
              {label}
            </NavLink>
          ))}
        </nav>
        <ThemeToggle />
      </header>

      <Suspense fallback={null}>
        <SystemNotices />
      </Suspense>

      <main className="main">
        {/* Keyed by path, so leaving a crashed page clears the error. */}
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/ascent" element={<AscentPage />} />
              <Route path="/ascent/:floor" element={<LessonPage />} />
              <Route path="/ascent/:floor/gate" element={<GatePage />} />
              <Route path="/puzzles" element={<PuzzlesPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/library/review" element={<ReviewPage />} />
              <Route path="/library/:slug" element={<OpeningPage />} />
              <Route path="/games" element={<GamesPage />} />
              <Route path="/games/puzzles" element={<BlunderPuzzlesPage />} />
              <Route path="/games/:id" element={<GamePage />} />
              <Route path="/board" element={<BoardPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

function NotFound() {
  return (
    <div className="page page--narrow">
      <h1>Nothing on this floor</h1>
      <p className="muted">That page doesn't exist.</p>
      <Link to="/" className="btn">
        Back to Torre
      </Link>
    </div>
  );
}
