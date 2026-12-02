'use client';
import { useEffect, useState } from 'react';
import useSWR from 'swr';
import { QRCodeSVG } from 'qrcode.react';
import { CheckCircle2, Copy, Download, Monitor, Smartphone, Tv } from 'lucide-react';
import { toast } from 'sonner';
import { api, fetcher } from '@/lib/api';
import { useGroups } from '@/lib/hooks';
import { Button, cn, Modal, Select, Spinner } from './ui';

type Step = 'platform' | 'code';
const PLATFORMS = [
  { id: 'tv', label: 'Android TV / TV Box', icon: Tv, desc: 'Instale o app NodeGate na TV' },
  { id: 'android', label: 'Celular ou tablet', icon: Smartphone, desc: 'Android 7 ou superior' },
  { id: 'windows', label: 'Computador Windows', icon: Monitor, desc: 'Windows 10 ou 11' },
];

export function AddDeviceModal({ open, onClose, onPaired }: { open: boolean; onClose: () => void; onPaired: (id: string) => void }) {
  const [step, setStep] = useState<Step>('platform');
  const [platform, setPlatform] = useState('tv');
  const [groupId, setGroupId] = useState('');
  const [code, setCode] = useState<{ code: string; display: string; expiresAt: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const { data: groups } = useGroups();
  const { data: status } = useSWR<{ usedAt: string | null; deviceId: string | null }>(code ? `/api/pairing-codes/${code.code}` : null, fetcher, { refreshInterval: 2000 });

  useEffect(() => { if (!open) { setStep('platform'); setCode(null); } }, [open]);
  useEffect(() => {
    if (status?.deviceId) { toast.success('Aparelho vinculado!'); onPaired(status.deviceId); }
  }, [status?.deviceId, onPaired]);

  async function gerar() {
    setLoading(true);
    try {
      setCode(await api('/api/pairing-codes', { body: { groupId: groupId || null } }));
      setStep('code');
    } catch (e) { toast.error((e as Error).message); } finally { setLoading(false); }
  }

  // Nuvem NodeGate: o APK sai daqui mesmo. Servidor próprio: o app Android é comprado (licença por aparelho).
  const cloud = process.env.NEXT_PUBLIC_LICENSE_STORE === '1';
  const android = platform !== 'windows';
  const download = !android ? '/downloads/NodeGate-Setup.exe' : cloud ? '/downloads/NodeGate.apk' : 'https://app.nodegate.com.br/painel/licencas';
  const server = typeof window !== 'undefined' ? window.location.origin : '';
  const qr = `nodegate://pair?code=${code?.code ?? ''}${server ? `&server=${encodeURIComponent(server)}` : ''}`;

  return (
    <Modal open={open} onClose={onClose} title="Adicionar aparelho" wide>
      {step === 'platform' ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {PLATFORMS.map((p) => (
              <button key={p.id} onClick={() => setPlatform(p.id)}
                className={cn('rounded-2xl border p-4 text-left transition', platform === p.id ? 'border-brand bg-brand/10' : 'border-line hover:border-line-2')}>
                <p.icon className={cn('mb-3 h-6 w-6', platform === p.id ? 'text-brand-400' : 'text-fg-3')} />
                <div className="text-sm font-semibold">{p.label}</div>
                <div className="mt-0.5 text-xs text-fg-3">{p.desc}</div>
              </button>
            ))}
          </div>
          {groups && groups.groups.length > 0 && (
            <Select label="Adicionar ao grupo (opcional)" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">Sem grupo</option>
              {groups.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </Select>
          )}
          <div className="flex justify-end"><Button onClick={gerar} loading={loading}>Gerar código de vinculação</Button></div>
        </div>
      ) : code && (
        <div className="grid gap-6 sm:grid-cols-[1fr_auto]">
          <ol className="space-y-4 text-sm">
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand-400">1</span>
              <div>
                <div className="font-medium">Instale o app NodeGate no aparelho</div>
                <a href={download} download={platform === 'windows' ? `NodeGate-Setup-${code.display}.exe` : undefined}
                  target={android && !cloud ? '_blank' : undefined} rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 text-brand-400 hover:underline"><Download className="h-3.5 w-3.5" />{android && !cloud ? 'Comprar licença e baixar o APK' : `Baixar ${platform === 'windows' ? 'instalador' : 'APK'}`}</a>
                {android && !cloud && <div className="mt-1 text-xs text-fg-3">Cada aparelho Android precisa de uma licença vitalícia NodeGate. No app, informe o servidor <b className="text-fg-2">{server}</b> e a chave da licença.</div>}
                {platform === 'windows' && <div className="mt-1 text-xs text-fg-3">Este instalador já leva o código abaixo: ao instalar, o computador se vincula sozinho.</div>}
                {android && cloud && <div className="mt-1 text-xs text-fg-3">Na TV, use o navegador ou o app Downloader com o endereço <b className="text-fg-2">nodegate.com.br/apk</b></div>}
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand-400">2</span>
              <div className="w-full">
                <div className="font-medium">Digite este código no app</div>
                <div className="mt-2 flex items-center gap-2">
                  <div className="rounded-xl border border-line-2 bg-bg-2 px-4 py-3 font-mono text-2xl font-bold tracking-[0.2em] text-gradient">{code.display}</div>
                  <Button variant="ghost" size="icon" onClick={() => { navigator.clipboard.writeText(code.code); toast.success('Código copiado'); }}><Copy className="h-4 w-4" /></Button>
                </div>
                <div className="mt-1 text-xs text-fg-3">Válido por 24 horas · uso único</div>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-bold text-brand-400">3</span>
              <div className="flex items-center gap-2 font-medium">
                {status?.usedAt ? <><CheckCircle2 className="h-4 w-4 text-ok" />Vinculado!</> : <><Spinner className="h-4 w-4" />Aguardando o aparelho…</>}
              </div>
            </li>
          </ol>
          <div className="rounded-2xl bg-white p-3">
            <QRCodeSVG value={qr} size={150} />
            <div className="mt-1 text-center text-[11px] text-slate-500">Escaneie no celular</div>
          </div>
        </div>
      )}
    </Modal>
  );
}
