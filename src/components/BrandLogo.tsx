export function BrandLogoMark({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Warm rounded sunlit badge */}
      <rect width="64" height="64" rx="18" fill="#fef08a" stroke="#facc15" strokeWidth="2.5" />
      {/* Mini tuft */}
      <path d="M29 14 C27 7, 33 7, 33 14" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
      <path d="M34 14 C37 8, 42 10, 38 16" stroke="#ea580c" strokeWidth="2.6" strokeLinecap="round" />
      {/* Headphone band */}
      <path d="M13 33 C13 15, 51 15, 51 33" stroke="#0284c7" strokeWidth="3.5" strokeLinecap="round" />
      {/* Fluffy chick face */}
      <circle cx="32" cy="36" r="18" fill="#facc15" stroke="#eab308" strokeWidth="2.2" />
      {/* Headphone cups */}
      <rect x="9.5" y="29" width="7" height="13" rx="3.5" fill="#0284c7" />
      <rect x="47.5" y="29" width="7" height="13" rx="3.5" fill="#0284c7" />
      {/* Eyes */}
      <circle cx="25.5" cy="34" r="2.8" fill="#1f242d" />
      <circle cx="38.5" cy="34" r="2.8" fill="#1f242d" />
      <circle cx="24.5" cy="33" r="1" fill="#ffffff" />
      <circle cx="37.5" cy="33" r="1" fill="#ffffff" />
      {/* Blush */}
      <ellipse cx="20" cy="40" rx="3.4" ry="2" fill="#fb7185" opacity="0.52" />
      <ellipse cx="44" cy="40" rx="3.4" ry="2" fill="#fb7185" opacity="0.52" />
      {/* Orange beak */}
      <path d="M27.5 39 Q32 45 36.5 39 Q32 35 27.5 39 Z" fill="#fb923c" stroke="#ea580c" strokeWidth="1.2" />
    </svg>
  );
}
