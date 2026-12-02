import Link from 'next/link';
import { MonitorPlay, ShieldCheck, Zap } from 'lucide-react';
import { Logo } from '@/components/Logo';

const POINTS = [
  { icon: MonitorPlay, t: 'Acesso remoto em tempo real', d: 'Veja a tela ao vivo e controle com mouse e teclado.' },
  { icon: Zap, t: 'Gestão de frota em massa', d: 'Organize por grupos e aja em centenas de aparelhos.' },
  { icon: ShieldCheck, t: 'Seguro por padrão', d: 'Criptografia, senha de acesso e auditoria completa.' },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Lado institucional (desktop) */}
      <div className="relative hidden overflow-hidden border-r border-line bg-bg-2 lg:block">
        <div className="grid-bg absolute inset-0 opacity-40 [mask-image:radial-gradient(ellipse_at_30%_20%,black,transparent_75%)]" />
        <div className="absolute -left-40 top-1/3 h-[520px] w-[520px] rounded-full bg-brand/25 blur-[120px]" />
        <div className="absolute -right-24 bottom-0 h-[380px] w-[380px] rounded-full bg-cyan/15 blur-[110px]" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <Link href="/" className="inline-flex"><Logo className="text-2xl" /></Link>

          <div className="max-w-lg">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-brand/30 bg-brand/10 px-3 py-1 text-xs font-medium text-cyan-300">
              Acesso remoto · Android TV · Android · Windows
            </div>
            <h2 className="font-display text-4xl font-semibold leading-tight tracking-tight">
              Todas as suas telas,<br /><span className="text-gradient">a um clique de distância.</span>
            </h2>
            <p className="mt-4 text-fg-2">Acesse TVs, TV Boxes, celulares e PCs em tempo real, organize por grupos e resolva problemas sem sair do lugar.</p>

            <div className="mt-9 space-y-4">
              {POINTS.map((p, i) => (
                <div key={p.t} className="floaty flex items-start gap-3.5" style={{ animationDelay: `${i * 0.8}s` }}>
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand/25 to-cyan/10 text-cyan-300"><p.icon className="h-5 w-5" /></div>
                  <div>
                    <div className="font-medium text-fg">{p.t}</div>
                    <div className="text-sm text-fg-3">{p.d}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-fg-3">© {new Date().getFullYear()} NodeGate · Feito no Brasil</p>
        </div>
      </div>

      {/* Formulário */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-10 inline-block lg:hidden"><Logo className="text-2xl" /></Link>
          {children}
        </div>
      </div>
    </div>
  );
}
