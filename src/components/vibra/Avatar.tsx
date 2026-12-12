interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: 'none' | 'unviewed' | 'viewed';
  isOnline?: boolean;
}

const SIZE_MAP = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
};

export function Avatar({
  src,
  name,
  size = 'sm',
  ring = 'none',
  isOnline = false,
}: AvatarProps) {
  const initials = (name || 'V')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const ringClass =
    ring === 'unviewed'
      ? 'p-[2px] bg-gradient-to-tr from-cyan-400 via-sky-500 to-violet-500'
      : ring === 'viewed'
      ? 'p-[2px] bg-slate-300 dark:bg-slate-700'
      : '';

  return (
    <div className={`relative inline-flex shrink-0 rounded-full ${ringClass}`}>
      <div
        className={`${SIZE_MAP[size]} rounded-full overflow-hidden bg-gradient-to-br from-slate-800 to-slate-900 text-white font-semibold flex items-center justify-center border border-white/15`}
      >
        {src ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{initials || 'V'}</span>
        )}
      </div>
      {isOnline && (
        <span
          title="Online"
          className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#05060B]"
        />
      )}
    </div>
  );
}
