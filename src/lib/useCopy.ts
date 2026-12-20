import { useCallback, useEffect, useRef, useState } from 'react';

export type CopyResult = { key: string; ok: boolean } | null;

/**
 * Copies text to the clipboard and remembers which button did it, so the
 * button can briefly say "Copied" (or "Copy failed": the clipboard API is
 * missing on plain-http addresses, e.g. testing on a phone over the LAN).
 */
export function useCopy(resetMs = 1500) {
  const [result, setResult] = useState<CopyResult>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = useCallback(
    async (key: string, text: string) => {
      clearTimeout(timer.current);
      let ok = false;
      try {
        if (!navigator.clipboard) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(text);
        ok = true;
      } catch {
        ok = false;
      }
      setResult({ key, ok });
      timer.current = setTimeout(() => setResult(null), resetMs);
    },
    [resetMs],
  );

  /** The label for a copy button: "Copied", "Copy failed", or its normal text. */
  const label = (key: string, idle: string) => {
    if (result?.key !== key) return idle;
    return result.ok ? 'Copied' : 'Copy failed';
  };

  return { copy, label };
}
