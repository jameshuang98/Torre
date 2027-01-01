import type { Game } from '../../games/model';
import { countOf } from '../../lib/countOf';

const RESULT = { won: 'Won', lost: 'Lost', drawn: 'Drew' } as const;
const SPEED = { blitz: 'Blitz', rapid: 'Rapid', daily: 'Daily' } as const;

export const resultWord = ({ result }: Game) => RESULT[result];
/** "Lost to opponent", "Beat opponent" */
export const headline = ({ result, opponent }: Game) => `${{ won: 'Beat', lost: 'Lost to', drawn: 'Drew with' }[result]} ${opponent}`;
/** "Rapid 10+0", or "Daily, 1 day a move" */
export const clockWords = ({ speed, clock }: Game) => `${SPEED[speed]}${speed === 'daily' ? ',' : ''} ${clock}`;
/** "28 Dec", with the year if it isn't this one. */
export function dateWords({ at }: Game): string {
  const date = new Date(at);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year });
}
export const blunderCount = (n: number) => (n === 0 ? 'No blunders' : countOf(n, 'blunder'));
