import { CheckIcon, CrossIcon } from './icons';

interface PipsProps {
  /** Right or missed, in order. */
  results: readonly boolean[];
  total: number;
  /** Mark the one after the results as the one you're on. */
  current: boolean;
  /** What they say, for screen readers. */
  label: string;
  /** Show at most this many, around the current one. */
  limit?: number;
}

/** A row of pips, one per puzzle or position, that fill in as you go. */
export function Pips({ results, total, current, label, limit = total }: PipsProps) {
  const first = Math.max(0, Math.min(results.length - Math.floor(limit / 2), total - limit));
  return (
    <div className="pips" role="img" aria-label={label}>
      {Array.from({ length: Math.min(limit, total) }, (_, offset) => {
        const i = first + offset;
        const kind = i < results.length ? (results[i] ? 'solved' : 'missed') : i === results.length && current ? 'current' : 'ahead';
        return (
          <span key={i} className={`pip pip--${kind}`}>
            {kind === 'solved' ? <CheckIcon /> : kind === 'missed' ? <CrossIcon /> : null}
          </span>
        );
      })}
    </div>
  );
}
