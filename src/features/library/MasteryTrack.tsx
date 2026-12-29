import { CheckIcon } from '../../components/icons';
import { LEVEL_LABEL, LEVELS, type Mastery } from '../../drills/mastery';

/** What to do for the next level. */
function nextStep({ level, positions, right, settled }: Mastery, inRepertoire: boolean): string {
  if (level === 'mastered') return 'Every position is 3 or more weeks out.';
  if (level === 'drilled') return `Get every position 3 or more weeks out: ${settled} of ${positions}.`;
  if (level === 'studied') {
    return inRepertoire
      ? `Get every position right once: ${right} of ${positions}.`
      : `Add it to your repertoire and get every position right once: ${right} of ${positions}.`;
  }
  return 'Practice the main line to the end.';
}

/** The four levels of an opening, and what the next one needs. */
export function MasteryTrack({ mastery, inRepertoire }: { mastery: Mastery; inRepertoire: boolean }) {
  const reached = mastery.level ? LEVELS.indexOf(mastery.level) : -1;
  return (
    <section className="mastery" aria-label="Mastery">
      <ol className="mastery__levels">
        {LEVELS.map((level, i) => (
          <li key={level} className={`mastery__level${i <= reached ? ' is-reached' : ''}`} aria-current={i === reached ? 'step' : undefined}>
            <span className="mastery__mark">{i <= reached ? <CheckIcon /> : null}</span>
            {LEVEL_LABEL[level]}
          </li>
        ))}
      </ol>
      <p className="mastery__next">{nextStep(mastery, inRepertoire)}</p>
    </section>
  );
}
