'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Check, ArrowRight } from 'lucide-react';
import { PLANS, ENTERPRISE, type Plan } from '@/lib/plans';
import { cn } from '@/components/ui';

type Billing = 'month' | 'year';

function Toggle({ value, onChange }: { value: Billing; onChange: (v: Billing) => void }) {
  const opts: { v: Billing; label: React.ReactNode }[] = [
    { v: 'month', label: 'Mensal' },
    { v: 'year', label: <span className="flex items-center gap-1.5">Anual <span className="rounded-full bg-ok/20 px-1.5 py-0.5 text-[10px] font-bold text-ok">−20%</span></span> },
  ];
  return (
    <div className="inline-flex rounded-xl border border-line-2 bg-bg-2 p-1">
      {opts.map((o) => (
        <button key={o.v} onClick={() => onChange(o.v)}
          className={cn('rounded-lg px-5 py-2 text-sm font-medium transition', value === o.v ? 'bg-gradient-brand text-white shadow-[0_8px_24px_-12px_rgba(10,92,255,.9)]' : 'text-fg-2 hover:text-fg')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PlanCard({ p, billing }: { p: Plan; billing: Billing }) {
  const price = billing === 'year' ? p.annual : p.price;
  return (
    <div className={cn('relative flex h-full flex-col rounded-2xl border bg-surface p-7 transition hover:-translate-y-1',
      p.highlight ? 'border-brand shadow-[0_30px_80px_-30px_rgba(10,92,255,.8)]' : 'border-line hover:border-brand/40')}>
      {p.highlight && <span className="absolute -top-3 left-7 rounded-full bg-gradient-brand px-3 py-1 text-xs font-semibold text-white">Mais escolhido</span>}
      <h3 className="font-display text-xl font-semibold">{p.name}</h3>
      {p.tagline && <p className="mt-1 text-sm text-fg-3">{p.tagline}</p>}
      <div className="mt-5 flex items-baseline gap-1">
        <span className="font-display text-5xl font-bold">R$ {price}</span>
        <span className="text-fg-3">/mês</span>
      </div>
      <div className="mt-1 h-4 text-xs text-cyan-300">{billing === 'year' ? `Cobrado anualmente · economize R$ ${(p.price - p.annual) * 12}/ano` : ' '}</div>

      {/* Três eixos do plano — acessos simultâneos em destaque */}
      <div className="mt-5 grid grid-cols-3 overflow-hidden rounded-xl border border-line-2 text-center">
        <div className="bg-brand/10 px-2 py-3">
          <div className="font-display text-2xl font-bold text-cyan-300">{p.connections}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-fg-2">acessos<br />simultâneos</div>
        </div>
        <div className="border-x border-line-2 px-2 py-3">
          <div className="font-display text-2xl font-bold">{p.seats}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-fg-3">{p.seats > 1 ? 'usuários' : 'usuário'}</div>
        </div>
        <div className="px-2 py-3">
          <div className="font-display text-2xl font-bold">{p.devices}</div>
          <div className="mt-0.5 text-[11px] leading-tight text-fg-3">telas<br />cadastradas</div>
        </div>
      </div>

      <ul className="mt-6 flex-1 space-y-3 text-sm text-fg-2">
        {p.features.map((f) => <li key={f} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />{f}</li>)}
      </ul>
      <Link href="/cadastro" className={cn('mt-8 flex h-11 items-center justify-center rounded-xl font-medium transition', p.highlight ? 'bg-gradient-brand text-white hover:brightness-110' : 'border border-line-2 hover:bg-surface-2')}>
        Começar teste grátis
      </Link>
    </div>
  );
}

export function Pricing() {
  const [billing, setBilling] = useState<Billing>('month');

  return (
    <div>
      <div className="flex justify-center">
        <Toggle value={billing} onChange={setBilling} />
      </div>

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {PLANS.map((p) => <PlanCard key={p.id} p={p} billing={billing} />)}
      </div>

      {/* Enterprise */}
      <div className="mt-6 flex flex-col items-start justify-between gap-5 rounded-2xl border border-line bg-bg-2/60 p-7 sm:flex-row sm:items-center">
        <div>
          <h3 className="font-display text-lg font-semibold">{ENTERPRISE.name}</h3>
          <p className="mt-1 text-sm text-fg-3">{ENTERPRISE.tagline}</p>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-fg-2">
            {ENTERPRISE.features.map((f) => <span key={f} className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-cyan" />{f}</span>)}
          </div>
        </div>
        <a href="mailto:contato@nodegate.com.br?subject=NodeGate%20Enterprise" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line-2 px-6 font-medium transition hover:bg-surface-2">
          Falar com vendas<ArrowRight className="h-4 w-4" />
        </a>
      </div>
    </div>
  );
}
