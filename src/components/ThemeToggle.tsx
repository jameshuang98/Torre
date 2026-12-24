import { THEMES } from '../theme/theme';
import { useTheme } from '../theme/useTheme';

/** Switches between the two themes. On small screens only the icon shows. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const other = theme === 'classic' ? 'wayfarer' : 'classic';
  const current = `Theme: ${THEMES[theme].label}`;
  return (
    <button
      type="button"
      className="btn btn--small theme-toggle"
      aria-label={`${current}. Switch to ${THEMES[other].label}.`}
      title={`Switch to ${THEMES[other].label}`}
      onClick={() => setTheme(other)}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
        <path d="M2.5 2h11v5.5c0 3.2-2.2 5.4-5.5 6.8-3.3-1.4-5.5-3.6-5.5-6.8z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M8 2v12.3c3.3-1.4 5.5-3.6 5.5-6.8V2z" fill="currentColor" />
      </svg>
      <span className="theme-toggle__label">{current}</span>
    </button>
  );
}
