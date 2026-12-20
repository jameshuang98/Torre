import { useId } from 'react';
import { DIFFICULTIES } from '../../puzzles/select';
import type { PuzzlePrefs } from '../../puzzles/store';
import { themeName, themeOptions } from './themes';

interface PuzzleControlsProps {
  prefs: PuzzlePrefs;
  /** Theme counts from the manifest. */
  themeCounts: Readonly<Record<string, number>>;
  total: number;
  onChange: (prefs: Partial<PuzzlePrefs>) => void;
  /** Shown under the controls, e.g. that changes apply from the next puzzle. */
  note?: string;
}

/** The theme filter and the difficulty switch. */
export function PuzzleControls({ prefs, themeCounts, total, onChange, note }: PuzzleControlsProps) {
  const themeId = useId();
  const groups = themeOptions(themeCounts);
  const listed = groups.some((g) => g.options.some((o) => o.tag === prefs.theme));
  // A theme that has puzzles but isn't in the list (it can't be picked here, but may be saved) still shows.
  const extra = prefs.theme && !listed && (themeCounts[prefs.theme] ?? 0) > 0 ? prefs.theme : null;
  const theme = prefs.theme && (listed || extra) ? prefs.theme : '';

  return (
    <div className="puzzle-controls">
      <div className="puzzle-controls__field">
        <label htmlFor={themeId} className="puzzle-controls__label">
          Theme
        </label>
        <select
          id={themeId}
          className="input puzzle-controls__select"
          value={theme}
          onChange={(e) => onChange({ theme: e.target.value || null })}
        >
          <option value="">All themes ({total.toLocaleString()})</option>
          {extra ? (
            <option value={extra}>
              {themeName(extra)} ({(themeCounts[extra] ?? 0).toLocaleString()})
            </option>
          ) : null}
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((o) => (
                <option key={o.tag} value={o.tag}>
                  {o.name} ({o.count.toLocaleString()})
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <div className="puzzle-controls__field">
        <span className="puzzle-controls__label" id={`${themeId}-difficulty`}>
          Difficulty
        </span>
        <div className="segmented" role="group" aria-labelledby={`${themeId}-difficulty`}>
          {DIFFICULTIES.map((d) => (
            <button
              key={d.value}
              type="button"
              className={`segmented__option${prefs.difficulty === d.value ? ' is-active' : ''}`}
              aria-pressed={prefs.difficulty === d.value}
              onClick={() => onChange({ difficulty: d.value })}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
      {note ? <p className="hint puzzle-controls__note">{note}</p> : null}
    </div>
  );
}
