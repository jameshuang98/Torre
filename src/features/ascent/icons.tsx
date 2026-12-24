/** Small icons in the text's color. Decorative: whatever they mean is also written out. */
const icon = { className: 'icon', viewBox: '0 0 16 16', 'aria-hidden': true } as const;

export function CheckIcon() {
  return (
    <svg {...icon}>
      <path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg {...icon}>
      <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
    </svg>
  );
}

export function CrossIcon() {
  return (
    <svg {...icon}>
      <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function CrownIcon() {
  return (
    <svg {...icon}>
      <path d="M2 4.5 5 8l3-5 3 5 3-3.5L13 12H3z" fill="currentColor" />
      <rect x="3" y="12.8" width="10" height="1.4" fill="currentColor" />
    </svg>
  );
}
