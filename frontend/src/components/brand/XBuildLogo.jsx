/**
 * Official XBuild product mark — same geometry as public/favicon.svg
 * (blue rounded square + white X). Used on landing, auth, and chrome.
 */
export function XBuildMark({ size = 32, className }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="32" height="32" rx="8" fill="#1D4ED8" />
      <path
        fill="#FFFFFF"
        d="M9.1 8.2c.55-.55 1.45-.55 2 0L16 13.1l4.9-4.9c.55-.55 1.45-.55 2 0 .55.55.55 1.45 0 2L18 15.1l4.9 4.9c.55.55.55 1.45 0 2-.55.55-1.45.55-2 0L16 17.1l-4.9 4.9c-.55.55-1.45.55-2 0-.55-.55-.55-1.45 0-2l4.9-4.9-4.9-4.9c-.55-.55-.55-1.45 0-2z"
      />
    </svg>
  );
}

export function XBuildLogo({
  size = 32,
  showWordmark = true,
  className,
  markClassName,
  wordmarkClassName,
  wordmark = 'XBuild',
}) {
  return (
    <span className={className}>
      <XBuildMark size={size} className={markClassName} />
      {showWordmark ? <span className={wordmarkClassName}>{wordmark}</span> : null}
    </span>
  );
}
