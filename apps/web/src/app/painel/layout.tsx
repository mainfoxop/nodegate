'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Check, ChevronsUpDown, CreditCard, Github, KeyRound, History, LayoutDashboard, LayoutGrid, LogOut, Megaphone, Menu, MonitorSmartphone, Search, Settings, ShieldAlert, ShieldCheck, Sparkles, Users, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import { ROLE_LABEL } from '@/lib/format';
import { Logo } from '@/components/Logo';
import { CommandPalette } from '@/components/CommandPalette';
import { InstallMenuItem } from '@/components/InstallApp';
import { GITHUB_URL } from '@/lib/github';
import { Avatar, cn, initials, Progress, Spinner } from '@/components/ui';

const SECTIONS = [
  {
    title: 'Operação',
    items: [
      { href: '/painel', label: 'Visão geral', icon: LayoutDashboard, exact: true },
      { href: '/painel/aparelhos', label: 'Aparelhos', icon: MonitorSmartphone },
      { href: '/painel/mural', label: 'Mural de telas', icon: LayoutGrid },
    ],
  },
  {
    title: 'Segurança',
    items: [
      { href: '/painel/sessoes', label: 'Sessões', icon: History },
      { href: '/painel/auditoria', label: 'Auditoria', icon: ShieldCheck },
    ],
  },
  {
    title: 'Conta',
    items: [
      { href: '/painel/equipe', label: 'Equipe', icon: Users },
      { href: '/painel/plano', label: 'Plano', icon: CreditCard },
      // Loja de licenças do app Android: só na nuvem NodeGate (NEXT_PUBLIC_LICENSE_STORE=1 no build).
      ...(process.env.NEXT_PUBLIC_LICENSE_STORE === '1' ? [{ href: '/painel/licencas', label: 'Licenças Android', icon: KeyRound }] : []),
      { href: '/painel/configuracoes', label: 'Configurações', icon: Settings },
    ],
  },
];
const NAV = SECTIONS.flatMap((s) => s.items);
const TRIAL_DAYS = 5; // igual a config.trialDays da API

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [orgMenu, setOrgMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform));
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((v) => !v); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => { setOpen(false); setMenu(false); setOrgMenu(false); }, [path]);

  // O visualizador remoto ocupa a tela inteira, sem o menu.
  if (/^\/painel\/aparelhos\/[^/]+\/remoto/.test(path)) return <>{children}</>;

  const isActive = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path.startsWith(n.href));
  const current = [...NAV].reverse().find(isActive);
  const trialDays = me?.org.trialEndsAt && me.org.plan === 'trial'
    ? Math.max(0, Math.ceil((new Date(me.org.trialEndsAt).getTime() - Date.now()) / 86400_000)) : null;

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }
  async function switchOrg(id: string) {
    await api('/api/me/org', { body: { orgId: id } });
    location.reload();
  }
  async function stopImpersonation() {
    try { await api('/api/admin/impersonate/stop', { method: 'POST' }); location.href = '/admin/empresas/' + me!.org.id; }
    catch (e) { toast.error((e as Error).message); }
  }
  const ann = me?.announcement;
  const annCls = ann?.tone === 'err' ? 'border-err/30 bg-err/10 text-err' : ann?.tone === 'warn' ? 'border-warn/30 bg-warn/10 text-warn' : 'border-brand/30 bg-brand/10 text-brand-400';

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center px-5"><Link href="/painel"><Logo className="text-xl" /></Link></div>

      {/* Empresa atual / troca de empresa */}
      <div className="relative px-3 pb-2">
        <button onClick={() => me && me.orgs.length > 1 && setOrgMenu(!orgMenu)}
          className={cn('flex w-full items-center gap-3 rounded-xl border border-line bg-surface/60 px-3 py-2.5 text-left transition', me && me.orgs.length > 1 && 'hover:border-line-2 hover:bg-surface-2')}>
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-surface-3 to-line text-[11px] font-bold text-fg-2">{initials(me?.org.name)}</div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{me?.org.name ?? '…'}</div>
            <div className="text-[11px] text-fg-3">{me ? ROLE_LABEL[me.role] : ''}</div>
          </div>
          {me && me.orgs.length > 1 && <ChevronsUpDown className="h-4 w-4 text-fg-3" />}
        </button>
        {orgMenu && me && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOrgMenu(false)} />
            <div className="anim-pop absolute inset-x-3 top-full z-20 mt-1 overflow-hidden rounded-xl border border-line-2 bg-surface p-1 shadow-2xl">
              {me.orgs.map((o) => (
                <button key={o.id} onClick={() => switchOrg(o.id)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2">
                  <span className="truncate">{o.name}</span>
                  {o.id === me.org.id && <Check className="ml-auto h-4 w-4 text-brand-400" />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3">
        {SECTIONS.map((s) => (
          <div key={s.title} className="mt-4">
            <div className="mb-1.5 px-3 text-[10.5px] font-semibold uppercase tracking-[.14em] text-fg-3/80">{s.title}</div>
            <div className="space-y-0.5">
              {s.items.map((n) => {
                const active = n === current;
                return (
                  <Link key={n.href} href={n.href}
                    className={cn('group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition',
                      active ? 'nav-active text-fg' : 'text-fg-2 hover:bg-surface-2/70 hover:text-fg')}>
                    <n.icon className={cn('h-[18px] w-[18px] transition', active ? 'text-cyan-300' : 'text-fg-3 group-hover:text-fg-2')} />
                    {n.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {trialDays !== null && (
        <div className="relative m-3 overflow-hidden rounded-2xl border border-brand/30 bg-gradient-to-br from-brand/20 via-brand/5 to-cyan/10 p-4">
          <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-cyan/25 blur-2xl" />
          <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="h-4 w-4 text-cyan-300" />Teste grátis</div>
          <p className="mt-1 text-xs text-fg-2">{trialDays} dia{trialDays === 1 ? '' : 's'} restante{trialDays === 1 ? '' : 's'}</p>
          <Progress value={(trialDays / TRIAL_DAYS) * 100} className="mt-3 bg-bg/50" />
          <Link href="/painel/plano" className="mt-3 block rounded-lg bg-gradient-brand py-2 text-center text-xs font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)] transition hover:brightness-110">Escolher plano</Link>
        </div>
      )}
    </nav>
  );

  return (
    <div className="min-h-screen bg-bg">
      <div className="app-ambient" aria-hidden />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-line/80 bg-bg-2/80 backdrop-blur-xl lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="anim-fade absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="anim-slide absolute inset-y-0 left-0 w-[284px] border-r border-line bg-bg-2 shadow-2xl">
            <button aria-label="Fechar menu" className="absolute right-3 top-4 z-10 rounded-lg p-2 text-fg-3 hover:bg-surface-2 hover:text-fg" onClick={() => setOpen(false)}><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="relative z-10 lg:pl-[264px]">
        {me?.impersonator && (
          <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-warn/40 bg-warn px-4 py-2 text-sm font-medium text-[#1a1200] sm:px-6">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate">Modo suporte: você está vendo como <b>{me.user.name}</b> ({me.org.name}). Tudo que fizer fica registrado na auditoria desta empresa.</span>
            <button onClick={stopImpersonation} className="shrink-0 rounded-lg bg-[#1a1200]/15 px-3 py-1 text-xs font-semibold transition hover:bg-[#1a1200]/25">Voltar à administração</button>
          </div>
        )}
        <header className={cn('sticky z-20 flex h-16 items-center gap-3 border-b border-line/70 bg-bg/70 px-4 backdrop-blur-xl sm:px-6', me?.impersonator ? 'top-[41px]' : 'top-0')}>
          <button aria-label="Abrir menu" className="rounded-lg p-2 text-fg-2 hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></button>
          <div className="hidden min-w-0 items-center gap-2 text-sm md:flex">
            <span className="truncate text-fg-3">{me?.org.name}</span>
            {current && <><span className="text-line-2">/</span><span className="truncate font-medium text-fg">{current.label}</span></>}
          </div>

          <button onClick={() => setPalette(true)}
            className="ml-auto flex h-9 w-full max-w-[340px] items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 text-sm text-fg-3 transition hover:border-line-2 hover:text-fg-2 md:ml-6 md:mr-auto">
            <Search className="h-4 w-4" />
            <span className="flex-1 truncate text-left">Buscar aparelho ou página…</span>
            <span className="hidden items-center gap-1 sm:flex"><span className="kbd">{isMac ? '⌘' : 'Ctrl'}</span><span className="kbd">K</span></span>
          </button>

          <div className="relative">
            <button onClick={() => setMenu(!menu)} aria-label="Menu da conta" className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 transition hover:bg-surface-2 sm:px-2">
              <Avatar name={me?.user.name} />
              <div className="hidden text-left sm:block">
                <div className="max-w-[160px] truncate text-sm font-medium leading-tight">{me?.user.name ?? <Spinner className="h-3 w-3" />}</div>
                <div className="text-[11px] text-fg-3">{me ? ROLE_LABEL[me.role] : ''}</div>
              </div>
              <ChevronsUpDown className="hidden h-4 w-4 text-fg-3 sm:block" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="anim-pop absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-2xl border border-line-2 bg-surface p-1.5 shadow-[0_24px_60px_-16px_rgba(0,0,0,.8)]">
                  <div className="flex items-center gap-3 px-3 py-3">
                    <Avatar name={me?.user.name} className="h-9 w-9" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{me?.user.name}</div>
                      <div className="truncate text-xs text-fg-3">{me?.user.email}</div>
                    </div>
                  </div>
                  <div className="my-1 h-px bg-line" />
                  <Link href="/painel/configuracoes" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg"><Settings className="h-4 w-4" />Minha conta</Link>
                  <Link href="/painel/plano" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg"><CreditCard className="h-4 w-4" />Plano e cobrança</Link>
                  <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" onClick={() => setMenu(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg"><Github className="h-4 w-4" />Código aberto no GitHub</a>
                  <InstallMenuItem />
                  {me?.user.isPlatformAdmin && (
                    <>
                      <div className="my-1 h-px bg-line" />
                      <Link href="/admin" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-warn hover:bg-warn/10"><ShieldAlert className="h-4 w-4" />Administração da plataforma</Link>
                    </>
                  )}
                  <div className="my-1 h-px bg-line" />
                  <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-err hover:bg-err/10"><LogOut className="h-4 w-4" />Sair</button>
                </div>
              </>
            )}
          </div>
        </header>
        <main key={path} className="anim-page mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
          {ann && (
            <div className={cn('mb-5 flex items-center gap-3 rounded-xl border px-4 py-2.5 text-sm', annCls)}>
              <Megaphone className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1">{ann.text}</span>
              {ann.url && <a href={ann.url} target="_blank" rel="noreferrer" className="shrink-0 font-medium underline">Saiba mais</a>}
            </div>
          )}
          {children}
        </main>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} links={NAV} />
    </div>
  );
}
