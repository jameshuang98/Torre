/**
 * Glicko-2 ratings, as described in Mark Glickman's "Example of the Glicko-2
 * system" (http://www.glicko.net/glicko/glicko2.pdf). Each puzzle is one rating
 * period with one game: solving it is a win against the puzzle, failing it a loss.
 */

export interface RatingState {
  rating: number;
  /** Rating deviation: how unsure the rating is. */
  rd: number;
  volatility: number;
}

export interface GameResult {
  opponentRating: number;
  opponentRd: number;
  /** 1 for a win, 0 for a loss, 0.5 for a draw. */
  score: number;
}

export const INITIAL_RATING: Readonly<RatingState> = { rating: 1000, rd: 350, volatility: 0.06 };
/** The system constant: how much the volatility may change. */
export const TAU = 0.5;
/** Puzzle ratings are treated as well established. */
export const PUZZLE_RD = 75;
/** Never more uncertain than a new player. */
export const MAX_RD = 350;

const SCALE = 173.7178;
const EPSILON = 0.000001;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expected = (mu: number, muJ: number, phiJ: number) => 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));

/** One Glicko-2 rating period: the player's new rating after `results`. */
export function glicko2(player: RatingState, results: readonly GameResult[], tau: number = TAU): RatingState {
  // Step 2: convert to the Glicko-2 scale.
  const mu = (player.rating - 1500) / SCALE;
  const phi = player.rd / SCALE;
  const sigma = player.volatility;

  if (results.length === 0) {
    // No games: only the deviation grows.
    return { ...player, rd: Math.min(MAX_RD, Math.sqrt(phi * phi + sigma * sigma) * SCALE) };
  }

  const games = results.map((r) => {
    const muJ = (r.opponentRating - 1500) / SCALE;
    const phiJ = r.opponentRd / SCALE;
    return { gPhi: g(phiJ), e: expected(mu, muJ, phiJ), score: r.score };
  });

  // Step 3: the estimated variance of the rating, based on game outcomes only.
  const v = 1 / games.reduce((sum, { gPhi, e }) => sum + gPhi * gPhi * e * (1 - e), 0);
  // Step 4: the estimated improvement.
  const improvement = games.reduce((sum, { gPhi, e, score }) => sum + gPhi * (score - e), 0);
  const delta = v * improvement;

  // Step 5: the new volatility, by the Illinois algorithm.
  const a = Math.log(sigma * sigma);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - phi * phi - v - ex)) / (2 * d * d) - (x - a) / (tau * tau);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) {
    B = Math.log(delta * delta - phi * phi - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0) k += 1;
    B = a - k * tau;
  }
  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > EPSILON) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  const newSigma = Math.exp(A / 2);

  // Steps 6 and 7: the new deviation and rating.
  const phiStar = Math.sqrt(phi * phi + newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = mu + newPhi * newPhi * improvement;

  // Step 8: back to the Glicko scale.
  return { rating: newMu * SCALE + 1500, rd: Math.min(MAX_RD, newPhi * SCALE), volatility: newSigma };
}

/** The player's new rating after solving (a win) or failing (a loss) a puzzle. */
export function ratePuzzle(player: RatingState, puzzleRating: number, solved: boolean): RatingState {
  return glicko2(player, [{ opponentRating: puzzleRating, opponentRd: PUZZLE_RD, score: solved ? 1 : 0 }]);
}

/** Above this deviation a rating is provisional (Lichess's convention): shown with a "?". */
export const PROVISIONAL_RD = 110;

export function isProvisional(player: Pick<RatingState, 'rd'>): boolean {
  return player.rd > PROVISIONAL_RD;
}

/**
 * About how many more puzzles until the rating stops being provisional. Near
 * your own level the deviation shrinks the same way whether you solve or fail,
 * so this plays puzzles at your rating until it settles.
 */
export function puzzlesUntilSettled(player: RatingState): number {
  let state = player;
  let count = 0;
  while (isProvisional(state) && count < 100) {
    state = ratePuzzle(state, state.rating, true);
    count++;
  }
  return count;
}

/** The rating as shown everywhere: rounded to a whole number. Ranks use the same rounding. */
export function displayRating(rating: number): number {
  return Math.round(rating);
}

/** "+12", "−8" (a real minus sign) or "±0", from the ratings as shown. */
export function formatRatingChange(before: number, after: number): string {
  const change = displayRating(after) - displayRating(before);
  if (change > 0) return `+${change}`;
  if (change < 0) return `−${-change}`;
  return '±0';
}
