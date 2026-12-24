export const DAY_MS = 864e5;

/** The local calendar day as a whole number, so two days can be subtracted. Clock changes don't shift it. */
export function localDay(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS;
}
