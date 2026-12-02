'use client';
/** Peças compartilhadas do painel admin: estatísticas, paginação, badges, confirmação. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Badge, Button, Card, cn, IconTile, Modal, Progress } from '@/components/ui';
import { PLAN_LABEL } from '@/lib/format';
import { orgStatus } from '@/lib/admin';

type Tone = 'brand' | 'ok' | 'warn' | 'cyan' | 'err' | 'neutral';
const TONE_TEXT: Record<Tone, string> = { brand: 'text-fg', ok: 'text-ok', warn: 'text-warn', cyan: 'text-fg', err: 'text-err', neutral: 'text-fg' };
const TONE_GLOW: Record<Tone, string> = { brand: 'bg-brand', ok: 'bg-ok', warn: 'bg-warn', cyan: 'bg-cyan', err: 'bg-err', neutral: 'bg-fg-3' };

export function Stat({ label, value, sub, icon: I, tone = 'brand', href, progress, children }:
  { label: string; value: ReactNode; sub?: ReactNode; icon: React.ElementType; tone?: Tone; href?: string; progress?: number; children?: ReactNode }) {
  const body = (
    <Card className={cn('group relative h-full overflow-hidden p-5 transition duration-200', href && 'hover:-translate-y-0.5 hover:border-line-2')}>
      <div className={cn('pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-[.14] blur-2xl transition-opacity group-hover:opacity-25', TONE_GLOW[tone])} />
      <div className="flex items-start justify-between">
        <span className="text-[13px] font-medium text-fg-3">{label}</span>
        <IconTile tone={tone}><I className="h-[18px] w-[18px]" /></IconTile>
      </div>
      <div className={cn('mt-1 font-display text-[30px] font-semibold leading-none tracking-tight tabular-nums', TONE_TEXT[tone])}>{value}</div>
      {progress !== undefined && <Progress value={progress} tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : tone === 'err' ? 'err' : undefined} className="mt-4" />}
      {sub && <div className="mt-2.5 flex items-center gap-1 text-xs text-fg-3">{sub}{href && <ArrowUpRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />}</div>}
      {children}
    </Card>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function PlanBadge({ plan }: { plan: string }) {
  const tone = plan === 'pro' ? 'brand' : plan === 'team' ? 'ok' : plan === 'solo' ? 'neutral' : plan === 'trial' ? 'warn' : plan === 'custom' ? 'brand' : 'err';
  return <Badge tone={tone}>{PLAN_LABEL[plan] ?? plan}</Badge>;
}

export function OrgStatusBadge({ org }: { org: { plan: string; subscriptionStatus: string | null; trialEndsAt: string | null } }) {
  const s = orgStatus(org);
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

/** Paginação simples (skip/take). */
export function Pager({ total, skip, take, onChange }: { total: number; skip: number; take: number; onChange: (skip: number) => void }) {
  if (total <= take) return null;
  const page = Math.floor(skip / take) + 1, pages = Math.ceil(total / take);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line/70 px-5 py-3 text-sm text-fg-3">
      <span>{skip + 1}–{Math.min(total, skip + take)} de {total.toLocaleString('pt-BR')}</span>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" disabled={page <= 1} onClick={() => onChange(Math.max(0, skip - take))} aria-label="Anterior"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="px-2 tabular-nums">{page} / {pages}</span>
        <Button variant="ghost" size="icon" disabled={page >= pages} onClick={() => onChange(skip + take)} aria-label="Próxima"><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

/** Confirmação para ações destrutivas; opcionalmente exige digitar um texto. */
export function Confirm({ open, onClose, onConfirm, title, desc, confirmText, danger = true, word }:
  { open: boolean; onClose: () => void; onConfirm: () => Promise<unknown> | void; title: string; desc?: ReactNode; confirmText?: string; danger?: boolean; word?: string }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = !word || typed === word;
  return (
    <Modal open={open} onClose={() => { setTyped(''); onClose(); }} title={title}>
      {danger && <div className="mb-4 flex items-start gap-3 rounded-xl border border-err/30 bg-err/10 p-3 text-sm text-err"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>Esta ação não pode ser desfeita.</span></div>}
      {desc && <div className="text-sm text-fg-2">{desc}</div>}
      {word && (
        <label className="mt-4 block text-sm">
          <span className="text-fg-3">Digite <b className="font-mono text-fg">{word}</b> para confirmar</span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} className="mt-1.5 h-10 w-full rounded-xl border border-line-2 bg-bg-2/80 px-3 font-mono text-sm outline-none focus:border-err" autoFocus />
        </label>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => { setTyped(''); onClose(); }}>Cancelar</Button>
        <Button variant={danger ? 'danger' : 'primary'} disabled={!ok} loading={busy}
          onClick={async () => { setBusy(true); try { await onConfirm(); setTyped(''); onClose(); } finally { setBusy(false); } }}>
          {confirmText ?? 'Confirmar'}
        </Button>
      </div>
    </Modal>
  );
}

/** Linha de tabela em "cartão" no celular. */
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th className={cn('px-4 py-3 text-left', className)}>{children}</th>;
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return <div className="space-y-2 p-5">{Array.from({ length: rows }).map((_, i) => <div key={i} className="skeleton h-9 rounded-lg" />)}</div>;
}

export const relTime = (d: string | Date | null | undefined, empty = '—') => {
  if (!d) return empty;
  const diff = new Date(d).getTime() - Date.now();
  const abs = Math.abs(diff), s = Math.round(abs / 1000);
  const f = (n: number, u: string) => (diff < 0 ? `há ${n} ${u}` : `em ${n} ${u}`);
  if (s < 60) return diff < 0 ? 'agora' : 'em instantes';
  const m = Math.round(s / 60); if (m < 60) return f(m, 'min');
  const h = Math.round(m / 60); if (h < 24) return f(h, 'h');
  const dd = Math.round(h / 24); if (dd < 60) return f(dd, dd === 1 ? 'dia' : 'dias');
  return new Date(d).toLocaleDateString('pt-BR');
};
