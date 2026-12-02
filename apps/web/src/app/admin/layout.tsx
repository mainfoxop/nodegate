'use client';
/**
 * Casca do painel do super admin. Visual com acento âmbar para nunca confundir com o painel do cliente.
 * Quem não é admin da plataforma é mandado de volta ao /painel.
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Activity, ArrowLeft, Building2, CreditCard, KeyRound, History, LayoutDashboard, LogOut, Menu, MonitorSmartphone, Search, ServerCog, ShieldAlert, ShieldCheck, Users, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import { Logo } from '@/components/Logo';
import { Avatar, cn, Spinner } from '@/components/ui';

const SECTIONS = [
  { title: 'Plataforma', items: [
    { href: '/admin', label: 'Visão geral', icon: LayoutDashboard, exact: true },
    { href: '/admin/empresas', label: 'Empresas', icon: Building2 },
    { href: '/admin/usuarios', label: 'Usuários', icon: Users },
    { href: '/admin/aparelhos', label: 'Aparelhos', icon: MonitorSmartphone },
  ] },
  { title: 'Operação', items: [
    { href: '/admin/sessoes', label: 'Sessões ao vivo', icon: Activity },
    { href: '/admin/auditoria', label: 'Auditoria global', icon: ShieldCheck },
  ] },
  { title: 'Negócio', items: [
    { href: '/admin/receita', label: 'Receita', icon: CreditCard },
    ...(process.env.NEXT_PUBLIC_LICENSE_STORE === '1' ? [{ href: '/admin/licencas', label: 'Licenças Android', icon: KeyRound }] : []),
    { href: '/admin/sistema', label: 'Sistema', icon: ServerCog },
  ] },
];
const NAV = SECTIONS.flatMap((s) => s.items);

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { data: me, error } = useMe();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  useEffect(() => { setOpen(false); setMenu(false); }, [path]);
  // Sem banner de cookies nem chat de vendas na administração.
  useEffect(() => { document.documentElement.classList.add('ng-admin'); return () => document.documentElement.classList.remove('ng-admin'); }, []);
  useEffect(() => {
    if (error) router.replace('/login?next=' + encodeURIComponent(path));
    else if (me && !me.user.isPlatformAdmin) router.replace('/painel');
  }, [me, error, router, path]);

  // Atalho: "/" foca a busca da página (se houver).
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
        const el = document.querySelector<HTMLInputElement>('[data-admin-search]');
        if (el) { e.preventDefault(); el.focus(); }
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const isActive = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path.startsWith(n.href));
  const current = [...NAV].reverse().find(isActive);

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  if (!me || !me.user.isPlatformAdmin) {
    return <div className="grid min-h-screen place-items-center bg-bg"><Spinner /></div>;
  }

  const sidebar = (
    <nav className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center gap-2.5 px-5">
        <Link href="/admin"><Logo className="text-xl" /></Link>
        <span className="rounded-md border border-warn/40 bg-warn/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-warn">Admin</span>
      </div>

      <div className="px-3 pb-2">
        <div className="flex items-center gap-3 rounded-xl border border-warn/25 bg-gradient-to-br from-warn/15 to-transparent px-3 py-2.5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-warn/20 text-warn"><ShieldAlert className="h-4 w-4" /></div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">Administração</div>
            <div className="text-[11px] text-fg-3">Toda a plataforma</div>
          </div>
        </div>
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
                      active ? 'nav-active-admin text-fg' : 'text-fg-2 hover:bg-surface-2/70 hover:text-fg')}>
                    <n.icon className={cn('h-[18px] w-[18px] transition', active ? 'text-warn' : 'text-fg-3 group-hover:text-fg-2')} />
                    {n.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="m-3">
        <Link href="/painel" className="flex items-center gap-2.5 rounded-xl border border-line bg-surface/60 px-3 py-2.5 text-sm text-fg-2 transition hover:border-line-2 hover:bg-surface-2 hover:text-fg">
          <ArrowLeft className="h-4 w-4 text-fg-3" />Voltar ao painel
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-bg">
      <div className="app-ambient admin-ambient" aria-hidden />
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
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-warn/20 bg-bg/70 px-4 backdrop-blur-xl sm:px-6">
          <button aria-label="Abrir menu" className="rounded-lg p-2 text-fg-2 hover:bg-surface-2 lg:hidden" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></button>
          <div className="hidden min-w-0 items-center gap-2 text-sm md:flex">
            <span className="text-warn">Administração</span>
            {current && <><span className="text-line-2">/</span><span className="truncate font-medium text-fg">{current.label}</span></>}
          </div>
          <div className="ml-auto hidden items-center gap-1.5 text-xs text-fg-3 sm:flex"><Search className="h-3.5 w-3.5" />Tecle <span className="kbd">/</span> para buscar</div>

          <div className="relative ml-auto sm:ml-4">
            <button onClick={() => setMenu(!menu)} aria-label="Menu da conta" className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 transition hover:bg-surface-2 sm:px-2">
              <Avatar name={me.user.name} className="ring-warn/40" />
              <div className="hidden text-left sm:block">
                <div className="max-w-[160px] truncate text-sm font-medium leading-tight">{me.user.name}</div>
                <div className="text-[11px] text-warn">Super admin</div>
              </div>
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="anim-pop absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-2xl border border-line-2 bg-surface p-1.5 shadow-[0_24px_60px_-16px_rgba(0,0,0,.8)]">
                  <div className="px-3 py-2.5"><div className="truncate text-sm font-medium">{me.user.name}</div><div className="truncate text-xs text-fg-3">{me.user.email}</div></div>
                  <div className="my-1 h-px bg-line" />
                  <Link href="/painel" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-fg-2 hover:bg-surface-2 hover:text-fg"><ArrowLeft className="h-4 w-4" />Painel do cliente</Link>
                  <button onClick={logout} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-err hover:bg-err/10"><LogOut className="h-4 w-4" />Sair</button>
                </div>
              </>
            )}
          </div>
        </header>
        <main key={path} className="anim-page mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
