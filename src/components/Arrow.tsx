const Shaft = () => (
  <svg viewBox="0 0 20 12" width="20" height="12" focusable="false">
    <path d="M0 6h18M13 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.25" />
  </svg>
);

/** On hover the arrow leaves to the right and a second one arrives from the left. */
export function Arrow() {
  return (
    <span className="arrow" aria-hidden="true">
      <Shaft />
      <Shaft />
    </span>
  );
}
