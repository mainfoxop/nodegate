'use client';
import { useEffect, useState } from 'react';

/**
 * App instalável (PWA). O convite de instalação do Chrome/Edge/Samsung (beforeinstallprompt)
 * é capturado por um script inline no <head> (chega antes do React) e guardado em
 * window.__ngInstall; aqui ele é lido e usado no botão "Instalar o app".
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type W = Window & { __ngInstall?: InstallEvent | null; __ngInstalled?: boolean };

/** Script do <head>: guarda o convite antes da hidratação e avisa o React quando chegar. */
export const PWA_HEAD_SCRIPT = `
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__ngInstall=e;window.dispatchEvent(new Event('ng-install'));});
window.addEventListener('appinstalled',function(){window.__ngInstall=null;window.__ngInstalled=true;window.dispatchEvent(new Event('ng-install'));});
`;

export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  // Só em produção (https): em dev o cache atrapalharia o recarregamento.
  if (location.protocol !== 'https:') return;
  navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* navegador sem suporte */ });
}

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isMobile() {
  return window.matchMedia('(pointer: coarse)').matches || /android|iphone|ipad|mobile/i.test(navigator.userAgent);
}

export interface PwaState {
  ready: boolean;
  /** O navegador oferece o botão nativo de instalação. */
  canPrompt: boolean;
  /** Já está rodando como app instalado. */
  standalone: boolean;
  /** iPhone/iPad: instala pelo menu Compartilhar. */
  ios: boolean;
  mobile: boolean;
  installed: boolean;
  /** Abre o convite nativo; devolve true se a pessoa aceitou. */
  prompt: () => Promise<boolean>;
}

export function usePwa(): PwaState {
  const [, tick] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    const f = () => tick((x) => x + 1);
    window.addEventListener('ng-install', f);
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', f);
    return () => { window.removeEventListener('ng-install', f); mq.removeEventListener?.('change', f); };
  }, []);
  if (!ready) return { ready, canPrompt: false, standalone: false, ios: false, mobile: false, installed: false, prompt: async () => false };
  const w = window as W;
  return {
    ready,
    canPrompt: !!w.__ngInstall,
    standalone: isStandalone(),
    ios: isIOS(),
    mobile: isMobile(),
    installed: !!w.__ngInstalled,
    prompt: async () => {
      const e = w.__ngInstall;
      if (!e) return false;
      await e.prompt();
      const c = await e.userChoice;
      w.__ngInstall = null;
      window.dispatchEvent(new Event('ng-install'));
      return c.outcome === 'accepted';
    },
  };
}
