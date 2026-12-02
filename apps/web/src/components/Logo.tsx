import { clsx } from 'clsx';

/** Logotipo em texto, fiel à logo oficial ("Node" sólido + "Gate" em degradê azul→ciano). */
export function Logo({ className, mark = true }: { className?: string; mark?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 font-display font-extrabold tracking-tight', className)}>
      {mark && (
        <svg viewBox="0 0 64 64" className="h-[1.35em] w-[1.35em]" aria-hidden>
          <defs>
            <linearGradient id="nglg" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#0a5cff" />
              <stop offset="1" stopColor="#00c8ff" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill="#0b1a4a" />
          <path d="M18 46V18h6l16 18V18h6v28h-6L24 28v18z" fill="url(#nglg)" />
        </svg>
      )}
      <span>
        <span className="text-fg">Node</span>
        <span className="text-gradient">Gate</span>
      </span>
    </span>
  );
}
