import { useState, type CSSProperties, type PointerEvent } from 'react';

export interface Flag {
  /** The position it stands on: how many moves had been played. */
  at: number;
  label: string;
}

interface RidgeProps {
  /** Your winning chances in percent at the start and after each move. */
  chances: readonly number[];
  /** How many positions the whole game has, if they aren't all here yet. */
  total?: number;
  /** What to call each position, e.g. "22. Ne5". */
  names: readonly string[];
  flags?: readonly Flag[];
  /** The flag you're at. */
  active?: number;
  onPick?: (flag: number) => void;
}

const place = (at: number, total: number, chance: number): CSSProperties => ({ left: `${(at / Math.max(1, total - 1)) * 100}%`, top: `${100 - chance}%` });

/** The outline, stretched to fill its box. */
function Outline({ chances, total }: { chances: readonly number[]; total: number }) {
  if (chances.length === 0) return null;
  const x = (i: number) => ((i / Math.max(1, total - 1)) * 1000).toFixed(1);
  const line = chances.map((chance, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${100 - chance}`).join('');
  return (
    <>
      <path className="ridge__area" d={`${line}L${x(chances.length - 1)} 100L0 100Z`} />
      <path className="ridge__line" d={line} vectorEffect="non-scaling-stroke" />
    </>
  );
}

/** A small picture of a whole game. */
export function RidgeLine({ chances }: { chances: readonly number[] }) {
  return (
    <svg className="ridge-line" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      <Outline chances={chances} total={chances.length} />
    </svg>
  );
}

/** Your winning chances over a game, as a ridge you walk along, with a flag at each blunder. */
export function Ridge({ chances, total = chances.length, names, flags = [], active, onPick }: RidgeProps) {
  const [over, setOver] = useState<number | null>(null);
  const pointed = over !== null && over < chances.length ? over : null;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return; // a finger is scrolling, or tapping a flag
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setOver(Math.max(0, Math.round(((event.clientX - left) / width) * (total - 1))));
  };

  // One label every 10 moves, or every 20 in a long game.
  const step = total > 120 ? 40 : 20;
  const ticks = Array.from({ length: Math.floor((total - 1) / step) }, (_, i) => (i + 1) * step);
  return (
    <div className="ridge">
      <p className="ridge__caption">
        {pointed === null ? 'Your winning chances' : `${names[pointed]}: ${chances[pointed]}%`}
      </p>
      <div className="ridge__scale" aria-hidden="true">
        <span>100%</span>
        <span>50%</span>
        <span>0%</span>
      </div>
      <div className="ridge__plot" onPointerMove={point} onPointerLeave={() => setOver(null)}>
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label={summary(chances)}>
          <line className="ridge__even" x1="0" x2="1000" y1="50" y2="50" vectorEffect="non-scaling-stroke" />
          <Outline chances={chances} total={total} />
        </svg>
        {pointed === null ? null : <span className="ridge__pointer" style={place(pointed, total, chances[pointed]!)} />}
        {flags.map(({ at, label }, i) => (
          <button
            key={at}
            type="button"
            className="flag"
            style={place(at, total, chances[at]!)}
            aria-pressed={i === active}
            aria-label={`Blunder ${i + 1}: ${label}`}
            onClick={() => onPick?.(i)}
          >
            <span className="flag__cloth">{i + 1}</span>
          </button>
        ))}
      </div>
      <div className="ridge__moves" aria-hidden="true">
        {ticks.map((at) => (
          <span key={at} style={{ left: `${(at / (total - 1)) * 100}%` }}>
            move {at / 2}
          </span>
        ))}
      </div>
    </div>
  );
}

function summary(chances: readonly number[]): string {
  if (chances.length === 0) return 'Your winning chances';
  return `Your winning chances: ${chances[0]}% at the start, between ${Math.min(...chances)}% and ${Math.max(...chances)}%, and ${chances.at(-1)}% at the end`;
}
