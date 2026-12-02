'use client';
/**
 * Sessão remota no navegador: relay WSS → WebCodecs (H.264) ou JPEG → <canvas>.
 * Mesmo protocolo de frames do relay (vídeo H.264/JPEG + comandos).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { FRAME_FILE_CHUNK, FRAME_H264_DELTA, FRAME_H264_KEY, FRAME_JPEG, type DeviceToViewer, type QualityMsg, type ViewerCmd } from '@nodegate/protocol';
import { api } from './api';

export type Phase = 'starting' | 'connecting' | 'waiting_device' | 'live' | 'device_offline' | 'denied' | 'ended' | 'error' | 'auth';
/** Quando phase==='auth': o que o aparelho pede para liberar. */
export type AuthMode = 'password' | 'consent';

export interface Stats { fps: number; kbps: number; codec: string; res: string; dropped: number; viewers: number; latencyHint?: number }

export const PROFILES = {
  auto: { label: 'Automática', auto: true, kbps: 2500, lado: 1280, q: 45, fps: 30 },
  leve: { label: 'Leve', auto: false, kbps: 600, lado: 960, q: 35, fps: 12 },
  media: { label: 'Média', auto: false, kbps: 1500, lado: 1280, q: 45, fps: 24 },
  alta: { label: 'Alta', auto: false, kbps: 4000, lado: 1920, q: 65, fps: 30 },
  maxima: { label: 'Máxima', auto: false, kbps: 8000, lado: 2560, q: 80, fps: 60 },
} as const;
export type ProfileKey = keyof typeof PROFILES;

/** Cursor do computador remoto, desenhado pelo painel (sem esperar o vídeo). */
export interface RemoteCursor {
  shapes: Map<string, { url: string; hx: number; hy: number }>;
  x: number; y: number; visible: boolean; id: string | null;
  /** já recebeu alguma posição: o agente suporta cursor no painel */
  active: boolean;
  listeners: Set<() => void>;
}

/** Arquivo enviado ao computador durante a sessão. */
export interface FileTransfer {
  id: number;
  name: string;
  size: number;
  sent: number; // bytes já gravados no computador (confirmados)
  status: 'queued' | 'sending' | 'done' | 'error' | 'canceled';
  path?: string;
  error?: string;
}

const FILE_CHUNK = 64 * 1024;
const FILE_WINDOW = 2 * 1024 * 1024; // bytes em trânsito sem confirmação (latência alta pede janela maior)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const HAS_WEBCODECS = typeof window !== 'undefined' && typeof window.VideoDecoder === 'function';

function codecFromSps(buf: Uint8Array): string {
  for (let i = 0; i + 4 < buf.length; i++) {
    if (buf[i] === 0 && buf[i + 1] === 0 && buf[i + 2] === 1 && (buf[i + 3] & 0x1f) === 7) {
      const h = (x: number) => x.toString(16).padStart(2, '0');
      return 'avc1.' + h(buf[i + 4]) + h(buf[i + 5]) + h(buf[i + 6]);
    }
  }
  return 'avc1.42e01f';
}

export function useRemoteSession(deviceId: string, canvas: React.RefObject<HTMLCanvasElement | null>) {
  const [phase, setPhase] = useState<Phase>('starting');
  const [message, setMessage] = useState('');
  const [state, setState] = useState<Extract<DeviceToViewer, { t: 'state' }>>({ t: 'state' });
  // O codec só é conhecido no navegador: começa neutro para o HTML do servidor bater com o do cliente.
  const [stats, setStats] = useState<Stats>({ fps: 0, kbps: 0, codec: '—', res: '', dropped: 0, viewers: 1 });
  useEffect(() => { setStats((st) => (st.codec === '—' ? { ...st, codec: HAS_WEBCODECS ? 'H.264' : 'JPEG' } : st)); }, []);
  const [profile, setProfileState] = useState<ProfileKey>('leve');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [authMode, setAuthMode] = useState<AuthMode>('password');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const authPoll = useRef<ReturnType<typeof setInterval> | null>(null);
  const triedAuth = useRef(false);

  const ws = useRef<WebSocket | null>(null);
  const sid = useRef<string | null>(null);
  const ended = useRef(false);
  const decoder = useRef<VideoDecoder | null>(null);
  const decCodec = useRef<string | null>(null);
  const waitingKey = useRef(true);
  const ts = useRef(0);
  const frames = useRef(0);
  const codec = useRef<'h264' | 'jpeg'>(HAS_WEBCODECS ? 'h264' : 'jpeg');
  const profileRef = useRef<ProfileKey>('leve');
  const reconTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offlineTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deadline = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef(false);
  const img = useRef<HTMLImageElement | null>(null);
  const cursor = useRef<RemoteCursor>({ shapes: new Map(), x: 0.5, y: 0.5, visible: false, id: null, active: false, listeners: new Set() });
  const notifyCursor = () => cursor.current.listeners.forEach((f) => f());
  const [files, setFiles] = useState<FileTransfer[]>([]);
  // Estado vivo dos envios (o loop de envio lê daqui; o React só recebe cópias para desenhar)
  const fileq = useRef<{ queue: { id: number; file: File }[]; acked: Map<number, number>; result: Map<number, { path?: string; name?: string; error?: string }>; canceled: Set<number>; running: boolean }>(
    { queue: [], acked: new Map(), result: new Map(), canceled: new Set(), running: false });

  const addLog = useCallback((s: string) => setLog((l) => [`${new Date().toLocaleTimeString('pt-BR')} ${s}`, ...l].slice(0, 80)), []);

  const send = useCallback((o: unknown) => {
    const w = ws.current;
    if (w && w.readyState === 1) { w.send(JSON.stringify(o)); return true; }
    return false;
  }, []);

  const sendQuality = useCallback(() => {
    const p = PROFILES[profileRef.current];
    const q: QualityMsg = { t: 'quality', codec: codec.current, auto: p.auto, kbps: p.kbps, lado: p.lado, fps: p.fps, q: p.q, cursor: true };
    send(q);
  }, [send]);

  const draw = useCallback((src: CanvasImageSource, w: number, h: number) => {
    const cv = canvas.current;
    if (!cv) return;
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.getContext('2d')!.drawImage(src, 0, 0);
    frames.current++;
    if (!live.current) {
      live.current = true;
      setPhase('live'); setMessage('');
      if (authPoll.current) { clearInterval(authPoll.current); authPoll.current = null; }
      if (deadline.current) { clearTimeout(deadline.current); deadline.current = null; }
    }
  }, [canvas]);

  const resetDecoder = useCallback((reason?: string) => {
    if (decoder.current) { try { decoder.current.close(); } catch { /* */ } }
    decoder.current = null; decCodec.current = null; waitingKey.current = true;
    if (reason) addLog('decoder: ' + reason);
    send({ t: 'keyframe' });
  }, [addLog, send]);

  const useJpeg = useCallback((reason: string) => {
    if (codec.current === 'jpeg') return;
    codec.current = 'jpeg';
    addLog('usando JPEG: ' + reason);
    setStats((s) => ({ ...s, codec: 'JPEG' }));
    sendQuality();
  }, [addLog, sendQuality]);

  const onVideo = useCallback((buf: Uint8Array) => {
    const type = buf[0], data = buf.subarray(1);
    if (type === FRAME_H264_KEY) {
      const c = codecFromSps(data);
      try {
        if (!decoder.current || decoder.current.state === 'closed' || decCodec.current !== c) {
          if (decoder.current) try { decoder.current.close(); } catch { /* */ }
          const d = new VideoDecoder({
            output: (frame) => { draw(frame, frame.displayWidth, frame.displayHeight); frame.close(); },
            error: (e) => resetDecoder('erro ' + e.message),
          });
          d.configure({ codec: c, optimizeForLatency: true, hardwareAcceleration: 'no-preference' });
          decoder.current = d; decCodec.current = c;
        }
        waitingKey.current = false;
        decoder.current.decode(new EncodedVideoChunk({ type: 'key', timestamp: (ts.current += 33333), data }));
      } catch (e) {
        resetDecoder('falha ao decodificar: ' + (e as Error).message);
        if (!decoder.current) useJpeg('o navegador não decodifica esse vídeo');
      }
    } else if (type === FRAME_H264_DELTA) {
      const d = decoder.current;
      if (waitingKey.current || !d || d.state !== 'configured') return;
      // Fila do decoder acumulando = computador lento: pula até o próximo quadro-chave.
      if (d.decodeQueueSize > 6) { resetDecoder('atrasado, pulando quadros'); return; }
      try { d.decode(new EncodedVideoChunk({ type: 'delta', timestamp: (ts.current += 33333), data })); }
      catch (e) { resetDecoder('delta: ' + (e as Error).message); }
    }
  }, [draw, resetDecoder, useJpeg]);

  const onJpeg = useCallback((data: ArrayBuffer) => {
    // O JPEG vai cru: o 0xFF do protocolo é o próprio marcador SOI (FF D8) do arquivo.
    const u = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' }));
    const im = img.current ?? (img.current = new Image());
    im.onload = () => { draw(im, im.naturalWidth, im.naturalHeight); URL.revokeObjectURL(u); };
    im.src = u;
  }, [draw]);

  const armDeadline = useCallback(() => {
    if (deadline.current) clearTimeout(deadline.current);
    deadline.current = setTimeout(() => {
      if (!live.current && !ended.current) { setMessage('O aparelho está demorando para responder. Ele pode estar pedindo permissão de captura na tela.'); }
    }, 25000);
  }, []);

  const clearOffline = () => { if (offlineTimer.current) { clearTimeout(offlineTimer.current); offlineTimer.current = null; } };

  const onDeviceGone = useCallback(() => {
    // Se o aparelho não voltar em ~6 s (reinício/queda de rede), reenvia o pedido (mesmo sid).
    clearOffline();
    const tick = async () => {
      if (ended.current || !sid.current) return;
      try { await api(`/api/remote/${sid.current}/ensure`, { method: 'POST' }); addLog('chamando o aparelho de volta…'); } catch { /* */ }
      offlineTimer.current = setTimeout(tick, 8000);
    };
    offlineTimer.current = setTimeout(tick, 6000);
  }, [addLog]);

  const connect = useCallback((url: string) => {
    if (ws.current) { ws.current.onclose = null; try { ws.current.close(); } catch { /* */ } }
    cursor.current.active = false; cursor.current.shapes.clear(); notifyCursor();
    resetDecoder();
    live.current = false;
    setPhase('connecting');
    const w = new WebSocket(url);
    w.binaryType = 'arraybuffer';
    ws.current = w;
    w.onopen = () => { setPhase('waiting_device'); sendQuality(); };
    w.onclose = () => { if (!ended.current) { live.current = false; setPhase('connecting'); scheduleRecon(); } };
    w.onerror = () => addLog('erro de conexão com o relay');
    w.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        const o = JSON.parse(ev.data);
        if (o.t === 'device_online') { clearOffline(); addLog('aparelho conectado'); }
        else if (o.t === 'device_waiting') { live.current = false; setPhase('waiting_device'); armDeadline(); onDeviceGone(); }
        else if (o.t === 'device_offline') { live.current = false; setPhase('device_offline'); armDeadline(); onDeviceGone(); }
        else if (o.t === 'viewers') setStats((s) => ({ ...s, viewers: o.n }));
        else if (o.t === 'cursor') {
          const c = cursor.current;
          c.x = o.x; c.y = o.y; c.visible = !!o.v; c.id = o.id ?? null; c.active = true;
          notifyCursor();
        } else if (o.t === 'cursor_shape') {
          cursor.current.shapes.set(o.id, { url: `data:image/png;base64,${o.png}`, hx: o.hx, hy: o.hy });
          notifyCursor();
        }
        else if (o.t === 'net') setStats((s) => ({ ...s, kbps: o.kbps, codec: o.modo === 'h264' ? 'H.264' : 'JPEG', dropped: o.descartados ?? 0 }));
        else if (o.t === 'state') {
          setState((p) => ({ ...p, ...o }));
          if (o.state === 'capture_ready') clearOffline();
          if (o.state === 'capture_denied') { setPhase('denied'); }
        } else if (o.t === 'file_ack') {
          fileq.current.acked.set(o.id, Math.max(o.got, fileq.current.acked.get(o.id) ?? 0));
        } else if (o.t === 'file_done' || o.t === 'file_error') {
          fileq.current.result.set(o.id, o.t === 'file_done' ? { path: o.path, name: o.name } : { error: o.error });
        } else if (o.t === 'clipboard' && o.v) {
          navigator.clipboard?.writeText(o.v).then(() => addLog('área de transferência do aparelho copiada')).catch(() => {});
        }
        return;
      }
      const b = new Uint8Array(ev.data);
      if (b[0] === FRAME_JPEG) onJpeg(ev.data); else onVideo(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addLog, armDeadline, onDeviceGone, onJpeg, onVideo, resetDecoder, sendQuality]);

  const scheduleRecon = useCallback(() => {
    if (ended.current || reconTimer.current) return;
    reconTimer.current = setTimeout(async () => {
      reconTimer.current = null;
      if (ended.current || !sid.current) return;
      try {
        const r = await api<{ viewerUrl: string }>(`/api/remote/${sid.current}/ticket`);
        addLog('reconectando…');
        connect(r.viewerUrl);
      } catch (e) {
        if ((e as { status?: number }).status === 404) { ended.current = true; setPhase('ended'); setMessage('A sessão foi encerrada em outra janela ou pelo aparelho.'); }
        else scheduleRecon();
      }
    }, 1500);
  }, [addLog, connect]);

  const clearAuthPoll = () => { if (authPoll.current) { clearInterval(authPoll.current); authPoll.current = null; } };

  // Enquanto espera, o aparelho pode exigir senha / confirmação na tela. Acompanha o desfecho.
  const pollAuth = useCallback(() => {
    clearAuthPoll();
    authPoll.current = setInterval(async () => {
      if (ended.current || !sid.current || live.current) { clearAuthPoll(); return; }
      try {
        const r = await api<{ authStatus: string | null; ended: boolean }>(`/api/remote/${sid.current}/state`);
        if (r.authStatus === 'password') {
          clearAuthPoll();
          setAuthMode('password'); setPhase('auth');
          setMessage(triedAuth.current ? 'Senha incorreta. Tente de novo.' : 'Este aparelho pede uma senha para o acesso.');
        } else if (r.authStatus === 'prompt') {
          setAuthMode('consent'); setPhase('auth');
          setMessage('Aguardando a confirmação na tela do aparelho. Se preferir, digite o código mostrado nele.');
        } else if (r.authStatus === 'blocked') {
          clearAuthPoll();
          setPhase('denied'); setMessage('O acesso a este computador está bloqueado pelo usuário no app NodeGate.');
        } else if (r.authStatus === 'locked') {
          clearAuthPoll();
          setPhase('denied'); setMessage('Muitas senhas erradas: o acesso por senha está travado por alguns minutos neste computador.');
        } else if (r.authStatus === 'denied' || r.ended) {
          clearAuthPoll();
          setPhase('denied'); setMessage('O acesso foi recusado no aparelho.');
        } else if (r.authStatus === 'ok') {
          clearAuthPoll();
        }
      } catch { /* sessão pode ter saído; o loop de reconexão trata */ }
    }, 1500);
  }, []);

  const begin = useCallback(async (creds?: { password?: string; otp?: string }) => {
    ended.current = false; live.current = false;
    setPhase(creds ? 'connecting' : 'starting'); setMessage('');
    if (creds) triedAuth.current = true;
    setErrorCode(null);
    try {
      const r = await api<{ sid: string; viewerUrl: string; online: boolean; delivered: boolean; access: { password: boolean; consent: boolean } }>(
        `/api/devices/${deviceId}/remote`, { method: 'POST', body: creds ?? {} });
      sid.current = r.sid;
      setStartedAt((s) => s ?? Date.now());
      // Pede a senha antes de abrir o vídeo (sem consumir uma tentativa à toa).
      if (r.access.password && !creds && !triedAuth.current) {
        setAuthMode('password'); setPhase('auth');
        setMessage('Este aparelho pede uma senha para o acesso.');
        return;
      }
      if (!r.online) addLog('aparelho offline: aguardando ele conectar');
      armDeadline();
      connect(r.viewerUrl);
      if (r.access.password || r.access.consent) pollAuth();
    } catch (e) {
      setPhase('error'); setMessage((e as Error).message);
      setErrorCode((e as { code?: string }).code ?? null);
    }
  }, [addLog, armDeadline, connect, deviceId, pollAuth]);

  const start = useCallback(() => { triedAuth.current = false; return begin(); }, [begin]);
  /** Reenvia com a senha digitada ou o código mostrado no aparelho. */
  const authorize = useCallback((password?: string, otp?: string) => begin({ password, otp }), [begin]);

  const stop = useCallback(async () => {
    if (ended.current) return;
    ended.current = true; live.current = false;
    clearOffline(); clearAuthPoll();
    if (reconTimer.current) { clearTimeout(reconTimer.current); reconTimer.current = null; }
    if (sid.current) await api(`/api/remote/${sid.current}/stop`, { method: 'POST' }).catch(() => {});
    if (ws.current) { ws.current.onclose = null; try { ws.current.close(); } catch { /* */ } }
    resetDecoder();
    sid.current = null;
    setPhase('ended'); setMessage('');
  }, [resetDecoder]);

  // ───── Envio de arquivos (um por vez, pelo canal da sessão) ─────
  const patchFile = (id: number, p: Partial<FileTransfer>) => setFiles((l) => l.map((f) => (f.id === id ? { ...f, ...p } : f)));

  const sendOne = useCallback(async (id: number, file: File) => {
    const q = fileq.current;
    const w = ws.current;
    if (!w || w.readyState !== 1) throw new Error('Sem conexão com o aparelho');
    const alive = () => !ended.current && ws.current === w && w.readyState === 1;
    w.send(JSON.stringify({ t: 'file_begin', id, name: file.name, size: file.size }));

    // Primeira confirmação: o computador abriu o arquivo. Sem resposta = agente antigo.
    for (let t = 0; !q.acked.has(id); t += 50) {
      const r = q.result.get(id);
      if (r?.error) throw new Error(r.error);
      if (!alive()) throw new Error('A conexão com o aparelho caiu');
      if (t > 12000) throw new Error('O computador não respondeu. Atualize o NodeGate nele para receber arquivos.');
      await sleep(50);
    }
    patchFile(id, { status: 'sending' });

    let off = 0, lastUi = 0, lastProgress = Date.now(), lastAck = 0;
    while (off < file.size) {
      if (q.canceled.has(id)) { if (alive()) w.send(JSON.stringify({ t: 'file_cancel', id })); throw Object.assign(new Error('Cancelado'), { canceled: true }); }
      const r = q.result.get(id);
      if (r?.error) throw new Error(r.error);
      if (!alive()) throw new Error('A conexão com o aparelho caiu');
      const acked = q.acked.get(id) ?? 0;
      if (acked !== lastAck) { lastAck = acked; lastProgress = Date.now(); }
      if (off - acked >= FILE_WINDOW || w.bufferedAmount > FILE_WINDOW / 2) {
        if (Date.now() - lastProgress > 30000) throw new Error('O envio parou de avançar');
        await sleep(25); continue;
      }
      const end = Math.min(file.size, off + FILE_CHUNK);
      const body = new Uint8Array(await file.slice(off, end).arrayBuffer());
      const buf = new Uint8Array(5 + body.length);
      buf[0] = FRAME_FILE_CHUNK;
      new DataView(buf.buffer).setUint32(1, id);
      buf.set(body, 5);
      w.send(buf);
      off = end;
      if (Date.now() - lastUi > 200) { lastUi = Date.now(); patchFile(id, { sent: acked }); }
    }
    w.send(JSON.stringify({ t: 'file_end', id }));
    for (let t = 0; ; t += 50) {
      const r = q.result.get(id);
      if (r?.error) throw new Error(r.error);
      if (r?.path) return r;
      if (!alive()) throw new Error('A conexão com o aparelho caiu');
      if (t > 60000) throw new Error('O computador não confirmou o fim do envio');
      patchFile(id, { sent: q.acked.get(id) ?? 0 });
      await sleep(50);
    }
  }, []);

  const pumpFiles = useCallback(async () => {
    const q = fileq.current;
    if (q.running) return;
    q.running = true;
    try {
      for (;;) {
        const next = q.queue.shift();
        if (!next) break;
        const { id, file } = next;
        if (q.canceled.has(id)) continue;
        try {
          const r = await sendOne(id, file);
          patchFile(id, { status: 'done', sent: file.size, path: r.path, name: r.name ?? file.name });
          addLog(`arquivo enviado: ${r.path}`);
        } catch (e) {
          const canceled = (e as { canceled?: boolean }).canceled;
          patchFile(id, canceled ? { status: 'canceled' } : { status: 'error', error: (e as Error).message });
          if (!canceled) addLog(`falha ao enviar ${file.name}: ${(e as Error).message}`);
        } finally {
          q.acked.delete(id); q.result.delete(id); q.canceled.delete(id);
        }
      }
    } finally { q.running = false; }
  }, [addLog, sendOne]);

  /** Envia arquivos ao computador (salvos em Downloads do usuário logado). */
  const sendFiles = useCallback((list: FileList | File[]) => {
    const q = fileq.current;
    const add: FileTransfer[] = [];
    for (const f of Array.from(list)) {
      const id = (crypto.getRandomValues(new Uint32Array(1))[0] >>> 0) || 1;
      q.queue.push({ id, file: f });
      add.push({ id, name: f.name, size: f.size, sent: 0, status: 'queued' });
    }
    if (!add.length) return;
    setFiles((l) => [...add, ...l].slice(0, 30));
    pumpFiles();
  }, [pumpFiles]);

  const cancelFile = useCallback((id: number) => {
    const q = fileq.current;
    const i = q.queue.findIndex((x) => x.id === id);
    if (i >= 0) { q.queue.splice(i, 1); patchFile(id, { status: 'canceled' }); } else q.canceled.add(id);
  }, []);
  const revealFile = useCallback((id: number) => send({ t: 'file_reveal', id }), [send]);
  const clearFiles = useCallback(() => setFiles((l) => l.filter((f) => f.status === 'queued' || f.status === 'sending')), []);

  const setProfile = useCallback((p: ProfileKey) => { profileRef.current = p; setProfileState(p); sendQuality(); }, [sendQuality]);
  const cmd = useCallback((c: ViewerCmd) => send({ t: 'cmd', ...c }), [send]);

  // FPS do visualizador
  useEffect(() => {
    let last = Date.now();
    const t = setInterval(() => {
      const now = Date.now();
      const fps = Math.round(frames.current / ((now - last) / 1000));
      frames.current = 0; last = now;
      const cv = canvas.current;
      setStats((s) => ({ ...s, fps, res: cv && cv.width > 1 ? `${cv.width}×${cv.height}` : s.res }));
    }, 1000);
    return () => clearInterval(t);
  }, [canvas]);

  // Inicia ao montar; encerra ao fechar a aba.
  useEffect(() => {
    start();
    const onHide = () => {
      if (ended.current || !sid.current) return;
      navigator.sendBeacon(`/api/remote/${sid.current}/stop`, new Blob(['{}'], { type: 'application/json' }));
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      // Saiu da tela pelo próprio painel (voltar, outro menu): encerra no aparelho também.
      onHide();
      ended.current = true;
      if (ws.current) { ws.current.onclose = null; try { ws.current.close(); } catch { /* */ } }
      clearOffline();
      if (authPoll.current) clearInterval(authPoll.current);
      if (reconTimer.current) clearTimeout(reconTimer.current);
      if (deadline.current) clearTimeout(deadline.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId]);

  return { phase, message, state, stats, profile, setProfile, startedAt, log, cmd, send, start, stop, sid, cursor, authMode, authorize, errorCode, files, sendFiles, cancelFile, revealFile, clearFiles };
}
