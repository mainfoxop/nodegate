import Script from 'next/script';

/**
 * Widget de chat de atendimento (opcional). Só é carregado quando NEXT_PUBLIC_CHAT_WIDGET_KEY
 * estiver definida no build. NEXT_PUBLIC_CHAT_WIDGET_SRC permite trocar o script do provedor.
 */
const CHAT_KEY = process.env.NEXT_PUBLIC_CHAT_WIDGET_KEY || '';
const CHAT_SRC = process.env.NEXT_PUBLIC_CHAT_WIDGET_SRC || 'https://app.unera.com.br/widget.js';

export function ChatWidget() {
  if (!CHAT_KEY) return null;
  return <Script src={CHAT_SRC} data-key={CHAT_KEY} strategy="lazyOnload" />;
}
