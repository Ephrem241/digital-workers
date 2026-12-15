/** Brush-stroke underline, for example under "Near You.". Decorative; colour from `text-*`. */
export function Swoosh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 18" preserveAspectRatio="none" aria-hidden="true" focusable="false" className={className}>
      <path d="M3 13C70 5 170 2 297 6" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
