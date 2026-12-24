/** A bar filled from 0 to 1. The numbers are always written next to it. */
export function Meter({ value }: { value: number }) {
  return (
    <span className="meter" aria-hidden="true">
      <span className="meter__fill" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </span>
  );
}
