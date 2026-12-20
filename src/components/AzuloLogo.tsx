interface AzuloLogoProps {
  size?: number;
  className?: string;
}

export function AzuloLogo({ size = 28, className = '' }: AzuloLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      role="img"
      aria-label="Logo Azulo"
      className={`shrink-0 ${className}`}
    >
      <rect width="512" height="512" rx="112" fill="var(--accent)" />
      <polygon
        points="180,140 374,256 180,372"
        fill="#ffffff"
        stroke="#ffffff"
        strokeWidth="28"
        strokeLinejoin="round"
      />
      <polygon
        points="180,256 374,256 180,372"
        fill="var(--accent-light)"
        stroke="var(--accent-light)"
        strokeWidth="20"
        strokeLinejoin="round"
      />
    </svg>
  );
}
