'use client';
import { clsx } from 'clsx';
import { Eye, EyeOff, Loader2, Search, X } from 'lucide-react';
import { useState } from 'react';
import Link from 'next/link';
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

export const cn = clsx;

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-gradient-brand text-white shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_8px_24px_-10px_rgba(10,92,255,.85)] hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,.22),0_10px_30px_-10px_rgba(0,200,255,.7)] active:scale-[.98]',
  secondary: 'bg-surface-3 text-fg hover:bg-line-2 active:scale-[.98]',
  outline: 'border border-line-2 bg-surface/60 text-fg shadow-[inset_0_1px_0_rgba(255,255,255,.04)] hover:border-fg-3/40 hover:bg-surface-2 active:scale-[.98]',
  ghost: 'text-fg-2 hover:text-fg hover:bg-surface-2',
  danger: 'bg-err/12 text-err hover:bg-err/20 border border-err/30 active:scale-[.98]',
};
const SIZES = { sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg', md: 'h-10 px-4 text-sm gap-2 rounded-xl', lg: 'h-12 px-6 text-[15px] gap-2 rounded-xl', icon: 'h-9 w-9 justify-center rounded-xl' };

export function Button({ variant = 'primary', size = 'md', loading, className, children, href, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES; loading?: boolean; href?: string }) {
  const cls = cn('inline-flex items-center justify-center font-medium transition duration-150 disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap', VARIANTS[variant], SIZES[size], className);
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return (
    <button className={cls} disabled={loading || p.disabled} {...p}>
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('surface-card rounded-2xl', className)} {...p}>{children}</div>;
}

export function CardHeader({ title, desc, action, icon }: { title: ReactNode; desc?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line/70 px-5 py-4">
      <div className="flex min-w-0 items-center gap-3">
        {icon && <IconTile>{icon}</IconTile>}
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-semibold">{title}</h3>
          {desc && <p className="mt-0.5 text-[13px] text-fg-3">{desc}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'ok' | 'warn' | 'err' | 'brand'; children: ReactNode; className?: string }) {
  const t = {
    neutral: 'bg-surface-3 text-fg-2 border-line-2',
    ok: 'bg-ok/12 text-ok border-ok/25',
    warn: 'bg-warn/12 text-warn border-warn/25',
    err: 'bg-err/12 text-err border-err/25',
    brand: 'bg-brand/15 text-brand-400 border-brand/30',
  }[tone];
  return <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4', t, className)}>{children}</span>;
}

export function StatusDot({ online, className }: { online: boolean; className?: string }) {
  return <span className={cn('inline-block h-2 w-2 rounded-full', online ? 'bg-ok dot-online' : 'bg-fg-3', className)} />;
}

export function Input({ label, hint, error, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string; error?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-fg-2">{label}</span>}
      <input
        className={cn('h-10 w-full rounded-xl border border-line-2 bg-bg-2/80 px-3 text-sm text-fg shadow-[inset_0_1px_2px_rgba(0,0,0,.25)] outline-none transition placeholder:text-fg-3 hover:border-fg-3/40 focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-60', error && 'border-err', className)}
        {...p}
      />
      {(error || hint) && <span className={cn('mt-1 block text-xs', error ? 'text-err' : 'text-fg-3')}>{error || hint}</span>}
    </label>
  );
}

export function PasswordInput({ label, hint, error, className, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label?: string; hint?: string; error?: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-fg-2">{label}</span>}
      <span className="relative block">
        <input
          type={show ? 'text' : 'password'}
          className={cn('h-10 w-full rounded-xl border border-line-2 bg-bg-2/80 pl-3 pr-10 text-sm text-fg shadow-[inset_0_1px_2px_rgba(0,0,0,.25)] outline-none transition placeholder:text-fg-3 hover:border-fg-3/40 focus:border-brand focus:ring-4 focus:ring-brand/15', error && 'border-err', className)}
          {...p}
        />
        <button type="button" tabIndex={-1} onClick={() => setShow((v) => !v)}
          className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-fg-3 transition hover:bg-surface-2 hover:text-fg"
          aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
      {(error || hint) && <span className={cn('mt-1 block text-xs', error ? 'text-err' : 'text-fg-3')}>{error || hint}</span>}
    </label>
  );
}

export function Select({ label, className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-fg-2">{label}</span>}
      <select className={cn('h-10 w-full rounded-xl border border-line-2 bg-bg-2/80 px-3 text-sm text-fg outline-none transition hover:border-fg-3/40 focus:border-brand focus:ring-4 focus:ring-brand/15', className)} {...p}>
        {children}
      </select>
    </label>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="anim-fade fixed inset-0 z-50 grid place-items-center bg-[#020512]/70 p-4 backdrop-blur-md" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal className={cn('anim-pop relative w-full overflow-hidden rounded-2xl border border-line-2 bg-surface shadow-[0_30px_80px_-20px_rgba(0,0,0,.8),inset_0_1px_0_rgba(255,255,255,.06)]', wide ? 'max-w-2xl' : 'max-w-md')}>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan/50 to-transparent" />
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h3 className="font-display text-base font-semibold">{title}</h3>
          <button onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-fg-3 transition hover:bg-surface-2 hover:text-fg"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="relative mb-5">
        <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-brand/20 blur-2xl" />
        <div className="grid h-16 w-16 place-items-center rounded-2xl border border-brand/30 bg-gradient-to-b from-brand/20 to-brand/5 text-brand-400 shadow-[inset_0_1px_0_rgba(255,255,255,.08)]">{icon}</div>
      </div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {desc && <p className="mt-1 max-w-sm text-sm text-fg-3">{desc}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, desc, actions, eyebrow }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-xs font-semibold uppercase tracking-[.14em] text-cyan-300/80">{eyebrow}</div>}
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-tight sm:text-[28px]">{title}</h1>
        {desc && <div className="mt-1.5 text-sm text-fg-3">{desc}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-5 w-5 animate-spin text-fg-3', className)} />;
}

export function Kv({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[minmax(110px,auto)_1fr] gap-x-4 gap-y-2.5 text-sm">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-fg-3">{k}</dt>
          <dd className="min-w-0 truncate text-fg">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Ícone em "azulejo" com degradê sutil — usado em cabeçalhos e estatísticas. */
export function IconTile({ children, tone = 'brand', className }: { children: ReactNode; tone?: 'brand' | 'ok' | 'warn' | 'err' | 'cyan' | 'neutral'; className?: string }) {
  const t = {
    brand: 'from-brand/25 to-brand/5 text-brand-400 border-brand/25',
    cyan: 'from-cyan/20 to-cyan/5 text-cyan-300 border-cyan/25',
    ok: 'from-ok/20 to-ok/5 text-ok border-ok/25',
    warn: 'from-warn/20 to-warn/5 text-warn border-warn/25',
    err: 'from-err/20 to-err/5 text-err border-err/25',
    neutral: 'from-surface-3 to-surface-2 text-fg-2 border-line-2',
  }[tone];
  return <div className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl border bg-gradient-to-b shadow-[inset_0_1px_0_rgba(255,255,255,.06)]', t, className)}>{children}</div>;
}

/** Controle segmentado (filtros de status, modo de exibição…). */
export function Segmented<T extends string | number | undefined>({ value, onChange, options, className }:
  { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; title?: string }[]; className?: string }) {
  return (
    <div className={cn('inline-flex shrink-0 rounded-xl border border-line bg-bg-2/70 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,.3)]', className)}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" title={o.title} onClick={() => onChange(o.value)} aria-pressed={value === o.value}
          className={cn('flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition',
            value === o.value ? 'bg-surface-3 text-fg shadow-[0_1px_2px_rgba(0,0,0,.4),inset_0_1px_0_rgba(255,255,255,.06)]' : 'text-fg-3 hover:text-fg')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Campo de busca com ícone. */
export function SearchInput({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-3" />
      <input {...p}
        className="h-10 w-full rounded-xl border border-line bg-bg-2/70 pl-9 pr-3 text-sm shadow-[inset_0_1px_2px_rgba(0,0,0,.3)] outline-none transition placeholder:text-fg-3 hover:border-line-2 focus:border-brand focus:ring-4 focus:ring-brand/15" />
    </div>
  );
}

/** Barra de progresso fina. */
export function Progress({ value, tone, className }: { value: number; tone?: 'ok' | 'warn' | 'err'; className?: string }) {
  const color = tone === 'err' ? 'bg-err' : tone === 'warn' ? 'bg-warn' : tone === 'ok' ? 'bg-ok' : 'bg-gradient-brand';
  return (
    <div className={cn('h-1.5 overflow-hidden rounded-full bg-surface-3/80', className)}>
      <div className={cn('h-full rounded-full transition-[width] duration-700 ease-out', color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

/** Iniciais para avatares. */
export const initials = (name?: string | null) => (name ?? '').split(' ').filter(Boolean).map((p) => p[0]).slice(0, 2).join('').toUpperCase() || '··';

export function Avatar({ name, className }: { name?: string | null; className?: string }) {
  return (
    <div className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-brand text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3)] ring-2 ring-brand/30 ring-offset-2 ring-offset-bg', className)}>
      {initials(name)}
    </div>
  );
}
