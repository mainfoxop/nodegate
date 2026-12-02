'use client';
import { useEffect, useState } from 'react';
import { Download, MoreVertical, Share, SquarePlus, Smartphone, X } from 'lucide-react';
import { toast } from 'sonner';
import { registerServiceWorker, usePwa } from '@/lib/pwa';
import { Button, cn, Modal } from '@/components/ui';

/** Registra o service worker (no layout raiz). */
export function PwaBoot() {
  useEffect(() => { registerServiceWorker(); }, []);
  return null;
}

/**
 * Lógica do "Instalar o app": no Android/Chrome abre o convite nativo; no iPhone (que não tem
 * botão de instalar) e nos demais navegadores mostra o passo a passo.
 */
export function useInstall() {
  const pwa = usePwa();
  const [guide, setGuide] = useState(false);
  const run = async () => {
    if (pwa.canPrompt) {
      if (await pwa.prompt()) toast.success('NodeGate instalado! Abra pelo ícone na tela inicial.');
      return;
    }
    setGuide(true);
  };
  const available = pwa.ready && !pwa.standalone && !pwa.installed;
  const modal = <InstallGuide open={guide} onClose={() => setGuide(false)} ios={pwa.ios} />;
  return { pwa, available, run, modal };
}

function InstallGuide({ open, onClose, ios }: { open: boolean; onClose: () => void; ios: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title="Instalar o NodeGate no celular">
      {ios ? (
        <ol className="space-y-4 text-sm">
          <Step n={1}>Abra <b>nodegate.com.br/painel</b> no <b>Safari</b> (no iPhone, só o Safari instala apps da web).</Step>
          <Step n={2}>Toque em <b>Compartilhar</b> <Share className="inline h-4 w-4 align-[-3px] text-brand-400" /> na barra de baixo.</Step>
          <Step n={3}>Role e toque em <b>Adicionar à Tela de Início</b> <SquarePlus className="inline h-4 w-4 align-[-3px] text-brand-400" />, depois em <b>Adicionar</b>.</Step>
          <Step n={4}>Abra o <b>NodeGate</b> pelo ícone: ele abre em tela cheia, como um app.</Step>
        </ol>
      ) : (
        <ol className="space-y-4 text-sm">
          <Step n={1}>Abra <b>nodegate.com.br/painel</b> no <b>Chrome</b> (ou Edge/Samsung Internet).</Step>
          <Step n={2}>Toque no menu <MoreVertical className="inline h-4 w-4 align-[-3px] text-brand-400" /> no canto de cima.</Step>
          <Step n={3}>Toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>) e confirme.</Step>
          <Step n={4}>Abra o <b>NodeGate</b> pelo ícone na tela inicial.</Step>
        </ol>
      )}
      <p className="mt-5 rounded-xl border border-line bg-bg-2/60 p-3 text-xs text-fg-3">
        O app instalado é o próprio painel: acesse as telas, gerencie aparelhos e receba as mesmas atualizações, sem baixar nada da loja.
      </p>
      <div className="mt-4 flex justify-end"><Button onClick={onClose}>Entendi</Button></div>
    </Modal>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand-400">{n}</span>
      <span className="text-fg-2">{children}</span>
    </li>
  );
}

const DISMISS_KEY = 'ng.install.dismissed';

/** Cartão no painel (só no celular, fora do app instalado): convida a instalar. */
export function InstallCard({ className }: { className?: string }) {
  const { pwa, available, run, modal } = useInstall();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try { setHidden(Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now()); } catch { setHidden(false); }
  }, []);
  if (!available || !pwa.mobile || hidden) return modal;
  const dismiss = () => {
    setHidden(true);
    try { localStorage.setItem(DISMISS_KEY, String(Date.now() + 14 * 86400_000)); } catch { /* */ }
  };
  return (
    <>
      <div className={cn('relative overflow-hidden rounded-2xl border border-brand/30 bg-gradient-to-br from-brand/20 via-brand/5 to-cyan/10 p-4', className)}>
        <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-cyan/25 blur-2xl" />
        <button onClick={dismiss} aria-label="Agora não" className="absolute right-2 top-2 rounded-lg p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg"><X className="h-4 w-4" /></button>
        <div className="flex items-center gap-3 pr-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-maskable-192.png" alt="" className="h-12 w-12 shrink-0 rounded-xl shadow-[0_8px_24px_-8px_rgba(10,92,255,.8)]" />
          <div className="min-w-0">
            <div className="text-sm font-semibold">Instale o NodeGate no celular</div>
            <div className="text-xs text-fg-2">Abra pelo ícone, em tela cheia, e acesse seus aparelhos de qualquer lugar.</div>
          </div>
        </div>
        <Button onClick={run} className="mt-3 w-full justify-center"><Download className="h-4 w-4" />Instalar o app</Button>
      </div>
      {modal}
    </>
  );
}

/** Item do menu da conta. */
export function InstallMenuItem() {
  const { available, run, modal } = useInstall();
  if (!available) return modal;
  return (
    <>
      <button onClick={run} className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-fg-2 hover:bg-surface-2 hover:text-fg">
        <Smartphone className="h-4 w-4" />Instalar o app
      </button>
      {modal}
    </>
  );
}

/** Cartão da página de download do site. */
export function InstallPanelCard() {
  const { pwa, run, modal } = useInstall();
  return (
    <>
      <Button onClick={run} variant="outline" className="w-full justify-center" disabled={pwa.standalone}>
        <Smartphone className="h-4 w-4" />{pwa.standalone ? 'Você já está no app' : 'Instalar o app do painel'}
      </Button>
      {modal}
    </>
  );
}
