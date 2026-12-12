interface VibraLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export function VibraLogo({ size = 'md', showTagline = false }: VibraLogoProps) {
  const iconDim = size === 'lg' ? 'h-10 w-10' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize =
    size === 'lg'
      ? 'text-3xl sm:text-4xl'
      : size === 'sm'
      ? 'text-lg'
      : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0 drop-shadow-[0_0_12px_rgba(34,211,238,0.45)]`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="vibraGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#22D3EE" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="11"
          fill="url(#vibraGrad)"
          fillOpacity="0.16"
          stroke="url(#vibraGrad)"
          strokeWidth="2"
        />
        <path
          d="M11.5 13.5L19.2 28.5C19.55 29.18 20.45 29.18 20.8 28.5L28.5 13.5"
          stroke="url(#vibraGrad)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 12.5L20 20.5L24 12.5"
          stroke="#E0F2FE"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display ${textSize} font-extrabold tracking-[0.14em] bg-gradient-to-r from-cyan-300 via-sky-400 to-violet-400 bg-clip-text text-transparent`}
        >
          VIBRA
        </span>
        {showTagline && (
          <span className="mt-1 text-[11px] font-medium tracking-wider text-slate-400">
            Connect. Share. Vibe.
          </span>
        )}
      </div>
    </div>
  );
}
