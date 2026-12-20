import { Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { ErrorBoundary } from './components/ErrorBoundary';
import AscentPage from './features/ascent/AscentPage';
import BoardPage from './features/board/BoardPage';
import HomePage from './features/home/HomePage';

const NAV = [
  { to: '/ascent', label: 'Ascent' },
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
      </header>

      <main className="main">
        {/* Keyed by path, so leaving a crashed page clears the error. */}
        <ErrorBoundary key={pathname}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/ascent" element={<AscentPage />} />
            <Route path="/board" element={<BoardPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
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
