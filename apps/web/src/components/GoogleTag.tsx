'use client';
import Link from 'next/link';
import Script from 'next/script';
import { useEffect, useState } from 'react';

/** Tag do Google Ads (conversões), opcional: só carrega com NEXT_PUBLIC_GOOGLE_ADS_ID no build. O aviso fica à esquerda (celular: acima) para não cobrir o botão do chat. Roda em Consent Mode v2: nada de cookie de anúncio até o visitante aceitar. */
export const GOOGLE_ADS_ID = process.env.NEXT_PUBLIC_GOOGLE_ADS_ID || '';
const KEY = 'ng-consent';

type Choice = 'granted' | 'denied';

const BOOT = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
var c = null; try { c = localStorage.getItem('${KEY}'); } catch (e) {}
var v = c === 'granted' ? 'granted' : 'denied';
gtag('consent', 'default', { ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v, wait_for_update: 500 });
gtag('js', new Date());
gtag('config', '${GOOGLE_ADS_ID}');
`;

function setConsent(choice: Choice) {
  try { localStorage.setItem(KEY, choice); } catch { /* navegação privada */ }
  const w = window as unknown as { gtag?: (...args: unknown[]) => void };
  w.gtag?.('consent', 'update', { ad_storage: choice, ad_user_data: choice, ad_personalization: choice, analytics_storage: choice });
}

export function GoogleTag() {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* navegação privada */ }
    setAsk(saved !== 'granted' && saved !== 'denied');
  }, []);

  const choose = (choice: Choice) => { setConsent(choice); setAsk(false); };
  if (!GOOGLE_ADS_ID) return null;

  return (
    <>
      <Script id="gtag-boot" strategy="afterInteractive">{BOOT}</Script>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}`} strategy="afterInteractive" />
      {ask && (
        <div role="dialog" aria-label="Preferências de cookies"
          className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-xl rounded-2xl border border-line/80 bg-bg-2/95 p-4 text-sm text-fg shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:bottom-4 sm:left-4"
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}>
          <p className="text-fg-2">
            Usamos cookies essenciais para o site funcionar e, com a sua permissão, cookies do Google para medir os resultados
            dos nossos anúncios. Saiba mais na <Link href="/cookies" className="underline">Política de cookies</Link>.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => choose('denied')}
              className="flex h-10 flex-1 items-center justify-center rounded-xl border border-line-2 font-medium">Recusar</button>
            <button type="button" onClick={() => choose('granted')}
              className="flex h-10 flex-1 items-center justify-center rounded-xl bg-gradient-brand font-semibold text-white">Aceitar</button>
          </div>
        </div>
      )}
    </>
  );
}
