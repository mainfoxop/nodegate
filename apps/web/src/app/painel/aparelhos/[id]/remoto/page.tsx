'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, ArrowDown, Check, FileUp, FolderOpen, X, ArrowLeft, ArrowRight, ArrowUp, Camera, ChevronLeft, Circle, ClipboardPaste, Command, Gauge, Hand, Home, Keyboard,
  Loader2, Lock, Maximize, Minimize, MonitorPlay, MonitorSmartphone, MoreHorizontal, MousePointerClick, PanelRight, Power, RotateCcw, Send, Square, Users, Volume1, Volume2, VolumeX, ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Key } from '@nodegate/protocol';
import { useDevice } from '@/lib/hooks';
import { PROFILES, useRemoteSession, type FileTransfer, type ProfileKey } from '@/lib/remote';
import { PLATFORM_LABEL } from '@/lib/format';
import { Button, cn } from '@/components/ui';
import { Logo } from '@/components/Logo';

const PHASE_TEXT: Record<string, [string, string]> = {
  starting: ['Iniciando sessão', 'Preparando a conexão segura…'],
  connecting: ['Conectando', 'Abrindo o canal de vídeo…'],
  waiting_device: ['Chamando o aparelho', 'O aparelho está iniciando a captura de tela…'],
  device_offline: ['O aparelho desconectou', 'Tentando trazê-lo de volta…'],
  denied: ['Captura de tela negada', 'O aparelho recusou a permissão de captura. Autorize na tela do aparelho e tente de novo.'],
  ended: ['Sessão encerrada', 'O aparelho voltou ao uso normal.'],
  error: ['Não foi possível iniciar', ''],
};

const MAX_ZOOM = 5;
const LONG_PRESS_MS = 520;
const MOVE_SLOP = 9; // px: abaixo disso ainda é um toque

function Timer({ since }: { since: number | null }) {
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  if (!since) return null;
  const s = Math.floor((Date.now() - since) / 1000);
  return <span className="font-mono text-xs text-fg-3">{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

type Sheet = null | 'keys' | 'more';

export default function RemotePage() {
  const { id } = useParams<{ id: string }>();
  const { data } = useDevice(id);
  const device = data?.device;
  const desktop = device?.platform === 'WINDOWS';
  const tv = device?.platform === 'ANDROID_TV';

  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const curImg = useRef<HTMLImageElement>(null);
  const kbInput = useRef<HTMLInputElement>(null);
  const s = useRemoteSession(id, canvas);
  const [side, setSide] = useState(true);
  const [kbd, setKbd] = useState(false);
  const [full, setFull] = useState(false);
  const [text, setText] = useState('');
  const [authInput, setAuthInput] = useState('');
  const [recording, setRecording] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const doneShown = useRef(new Set<number>());
  const live = s.phase === 'live';
  const canCtrl = s.state.a11y === true || !!s.state.root || desktop;

  // Celular/tablet: barra inferior, gestos de toque e teclado do próprio aparelho.
  const [touchUi, setTouchUi] = useState(false);
  const [ios, setIos] = useState(false);
  const [android, setAndroid] = useState(false);
  // Altura visível de verdade (no iPhone o teclado cobre a página sem redimensionar).
  const [vvh, setVvh] = useState<number | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [softKbd, setSoftKbd] = useState(false);
  const [mods, setMods] = useState<string[]>([]);
  const [rightNext, setRightNext] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [rotateHint, setRotateHint] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const f = () => setTouchUi(mq.matches);
    f(); mq.addEventListener?.('change', f);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    setAndroid(/android/i.test(navigator.userAgent));
    const vv = window.visualViewport;
    const onVv = () => {
      if (!vv) return;
      // Só quando o teclado encolhe a área visível; senão deixa o 100dvh do CSS.
      setVvh(vv.height < window.innerHeight - 80 ? Math.round(vv.height) : null);
      if (vv.offsetTop) window.scrollTo(0, 0);
    };
    vv?.addEventListener('resize', onVv); vv?.addEventListener('scroll', onVv);
    // Sem chat flutuante e sem "puxar para atualizar" nesta tela.
    document.documentElement.classList.add('ng-remote');
    return () => {
      mq.removeEventListener?.('change', f); document.documentElement.classList.remove('ng-remote');
      vv?.removeEventListener('resize', onVv); vv?.removeEventListener('scroll', onVv);
    };
  }, []);

  useEffect(() => { try { if (localStorage.getItem('ng.remote.side') === '0') setSide(false); } catch { /* */ } }, []);
  const toggleSide = () => { setSide((v) => { try { localStorage.setItem('ng.remote.side', v ? '0' : '1'); } catch { /* */ } return !v; }); };

  // ───── Coordenadas normalizadas 0–1 sobre a imagem real (canvas com object-contain) ─────
  // getBoundingClientRect já inclui o zoom (transform), então funciona com a tela ampliada.
  const norm = useCallback((ev: { clientX: number; clientY: number }) => {
    const cv = canvas.current!;
    const r = cv.getBoundingClientRect();
    const ar = cv.width / cv.height, br = r.width / r.height;
    let w = r.width, h = r.height, ox = 0, oy = 0;
    if (ar > br) { h = r.width / ar; oy = (r.height - h) / 2; } else { w = r.height * ar; ox = (r.width - w) / 2; }
    return { x: Math.min(1, Math.max(0, (ev.clientX - r.left - ox) / w)), y: Math.min(1, Math.max(0, (ev.clientY - r.top - oy) / h)) };
  }, []);

  const ripple = (pt: { clientX: number; clientY: number }, long = false) => {
    const b = box.current!.getBoundingClientRect();
    const d = document.createElement('span');
    d.className = 'tap-ripple' + (long ? ' long' : '');
    d.style.left = pt.clientX - b.left + 'px'; d.style.top = pt.clientY - b.top + 'px';
    box.current!.appendChild(d);
    setTimeout(() => d.remove(), 500);
  };

  // Tela de computador num celular em pé fica pequena: sugere girar (uma vez por sessão, some sozinha).
  useEffect(() => {
    if (!live || !touchUi || !desktop) return;
    try { if (sessionStorage.getItem('ng.rotate.hint')) return; sessionStorage.setItem('ng.rotate.hint', '1'); } catch { /* */ }
    if (window.innerHeight <= window.innerWidth) return;
    setRotateHint(true);
    const t = setTimeout(() => setRotateHint(false), 5000);
    return () => clearTimeout(t);
  }, [live, touchUi, desktop]);

  // ───── Zoom e deslocamento (pinça) ─────
  const view = useRef({ z: 1, tx: 0, ty: 0 });
  const applyView = useCallback(() => {
    const st = stage.current, bx = box.current;
    if (!st || !bx) return;
    const v = view.current;
    const W = bx.clientWidth, H = bx.clientHeight;
    v.z = Math.min(MAX_ZOOM, Math.max(1, v.z));
    v.tx = Math.min(0, Math.max(W - W * v.z, v.tx));
    v.ty = Math.min(0, Math.max(H - H * v.z, v.ty));
    st.style.transform = v.z === 1 ? '' : `translate(${v.tx}px, ${v.ty}px) scale(${v.z})`;
    setZoomed(v.z > 1.01);
  }, []);
  const resetZoom = useCallback(() => { view.current = { z: 1, tx: 0, ty: 0 }; applyView(); }, [applyView]);
  useEffect(() => {
    const f = () => applyView();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [applyView]);
  useEffect(() => { applyView(); }, [vvh, applyView]);

  // ───── Cursor do PC remoto ─────
  // Enquanto o técnico mexe o mouse sobre a tela, o próprio cursor do navegador assume a forma do
  // cursor remoto (resposta instantânea). Parado ou fora da tela, mostra o cursor remoto na posição real.
  const hover = useRef(false);
  const lastLocal = useRef(0);
  const paintCursor = useCallback(() => {
    const c = s.cursor.current, cv = canvas.current, im = curImg.current, bx = box.current;
    if (!cv || !im || !bx) return;
    const shape = c.active && c.visible && c.id ? c.shapes.get(c.id) : undefined;
    const want = !c.active ? '' : shape ? `url(${shape.url}) ${shape.hx} ${shape.hy}, default` : 'default';
    if (cv.style.cursor !== want) cv.style.cursor = want;
    const showRemote = live && !!shape && (!hover.current || performance.now() - lastLocal.current > 1200);
    if (!showRemote || !shape) { im.style.display = 'none'; return; }
    const r = cv.getBoundingClientRect(), b = bx.getBoundingClientRect();
    const ar = cv.width / cv.height, br = r.width / r.height;
    let w = r.width, h = r.height, ox = 0, oy = 0;
    if (ar > br) { h = r.width / ar; oy = (r.height - h) / 2; } else { w = r.height * ar; ox = (r.width - w) / 2; }
    if (c.x < 0 || c.y < 0 || c.x > 1 || c.y > 1) { im.style.display = 'none'; return; }
    if (im.getAttribute('src') !== shape.url) im.src = shape.url;
    im.style.transform = `translate(${r.left - b.left + ox + c.x * w - shape.hx}px, ${r.top - b.top + oy + c.y * h - shape.hy}px)`;
    im.style.display = 'block';
  }, [s.cursor, live]);
  useEffect(() => {
    const ls = s.cursor.current.listeners;
    ls.add(paintCursor); paintCursor();
    // Técnico parou o mouse: depois de um tempo volta a mostrar a posição real do cursor remoto.
    const t = setInterval(paintCursor, 400);
    return () => { ls.delete(paintCursor); clearInterval(t); };
  }, [s.cursor, paintCursor]);

  // ───── Mouse / caneta ─────
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const pendingMove = useRef<{ x: number; y: number } | null>(null);
  const moveFrame = useRef(0);
  const sendMove = (p: { x: number; y: number }) => {
    // Um envio por quadro de tela, sempre com a posição mais recente (a última nunca se perde).
    pendingMove.current = p;
    if (moveFrame.current) return;
    moveFrame.current = requestAnimationFrame(() => {
      moveFrame.current = 0;
      const q = pendingMove.current;
      pendingMove.current = null;
      if (q) s.cmd({ a: 'mmove', x: +q.x.toFixed(5), y: +q.y.toFixed(5) });
    });
  };
  const flushMove = () => {
    if (moveFrame.current) { cancelAnimationFrame(moveFrame.current); moveFrame.current = 0; }
    pendingMove.current = null;
  };

  // ───── Toque (celular/tablet) ─────
  // Um dedo: tocar = clique · segurar = clique direito (PC) / toque longo · arrastar = arrastar
  // (com zoom: move a tela). Dois dedos: pinça = zoom · deslizar = rolar (PC).
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef({
    mode: 'none' as 'none' | 'pending' | 'drag' | 'pan' | 'swipe' | 'two' | 'pinch' | 'scroll' | 'done',
    x0: 0, y0: 0, t0: 0, lx: 0, ly: 0, longTimer: 0 as unknown as ReturnType<typeof setTimeout>,
    d0: 0, mx0: 0, my0: 0, z0: 1, tx0: 0, ty0: 0, scrollAcc: 0,
  });
  const twoFinger = () => {
    const [a, b] = [...touches.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  };
  const onTouchDown = (ev: React.PointerEvent) => {
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
    const st = g.current;
    if (touches.current.size === 1) {
      Object.assign(st, { mode: 'pending', x0: ev.clientX, y0: ev.clientY, lx: ev.clientX, ly: ev.clientY, t0: Date.now() });
      clearTimeout(st.longTimer);
      const pt = { clientX: ev.clientX, clientY: ev.clientY };
      st.longTimer = setTimeout(() => {
        if (st.mode !== 'pending' || !live) return;
        st.mode = 'done';
        const p = norm(pt);
        s.cmd({ a: 'long', x: p.x, y: p.y });
        ripple(pt, true);
        navigator.vibrate?.(15);
      }, LONG_PRESS_MS);
    } else if (touches.current.size === 2) {
      clearTimeout(st.longTimer);
      if (st.mode === 'drag') { flushMove(); const p = norm({ clientX: st.lx, clientY: st.ly }); s.cmd({ a: 'mup', x: p.x, y: p.y, b: 0 }); }
      const t = twoFinger(), b = box.current!.getBoundingClientRect();
      Object.assign(st, { mode: 'two', d0: t.d, mx0: t.mx - b.left, my0: t.my - b.top, ly: t.my - b.top, z0: view.current.z, tx0: view.current.tx, ty0: view.current.ty, scrollAcc: 0 });
    }
  };
  const onTouchMove = (ev: React.PointerEvent) => {
    if (!touches.current.has(ev.pointerId)) return;
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const st = g.current;
    if (touches.current.size === 1) {
      const dx = ev.clientX - st.lx, dy = ev.clientY - st.ly;
      if (st.mode === 'pending' && Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) > MOVE_SLOP) {
        clearTimeout(st.longTimer);
        if (view.current.z > 1.01) st.mode = 'pan';
        else if (desktop) { st.mode = 'drag'; const p = norm({ clientX: st.x0, clientY: st.y0 }); s.cmd({ a: 'mdown', x: p.x, y: p.y, b: 0 }); }
        else st.mode = 'swipe';
      }
      if (st.mode === 'pan') { view.current.tx += dx; view.current.ty += dy; applyView(); }
      else if (st.mode === 'drag') sendMove(norm(ev));
      st.lx = ev.clientX; st.ly = ev.clientY;
    } else if (touches.current.size === 2 && (st.mode === 'two' || st.mode === 'pinch' || st.mode === 'scroll')) {
      const t = twoFinger(), b = box.current!.getBoundingClientRect();
      const mx = t.mx - b.left, my = t.my - b.top;
      if (st.mode === 'two') {
        // Decide pelo começo do gesto: abrir/fechar os dedos = zoom; os dois juntos na vertical = rolar (PC).
        if (Math.abs(t.d - st.d0) > 14) st.mode = 'pinch';
        else if (desktop && Math.abs(my - st.my0) > 12) st.mode = 'scroll';
      }
      if (st.mode === 'pinch') {
        const z = Math.min(MAX_ZOOM, Math.max(1, st.z0 * (t.d / st.d0)));
        // O ponto do conteúdo que estava sob os dedos continua sob os dedos.
        const cx = (st.mx0 - st.tx0) / st.z0, cy = (st.my0 - st.ty0) / st.z0;
        view.current = { z, tx: mx - cx * z, ty: my - cy * z };
        applyView();
      } else if (st.mode === 'scroll') {
        st.scrollAcc += my - st.ly;
        const steps = Math.trunc(st.scrollAcc / 28);
        if (steps) {
          st.scrollAcc -= steps * 28;
          const p = norm({ clientX: t.mx, clientY: t.my });
          s.cmd({ a: 'wheel', x: p.x, y: p.y, dy: -Math.sign(steps) * Math.min(5, Math.abs(steps)) });
        }
      }
      st.ly = my;
    }
  };
  const onTouchUp = (ev: React.PointerEvent) => {
    if (!touches.current.has(ev.pointerId)) return;
    touches.current.delete(ev.pointerId);
    const st = g.current;
    if (touches.current.size > 0) {
      // Saiu um dos dois dedos: o que ficou não vira toque/arrasto.
      if (st.mode === 'two' || st.mode === 'pinch' || st.mode === 'scroll') st.mode = 'done';
      return;
    }
    clearTimeout(st.longTimer);
    if (!live) { st.mode = 'none'; return; }
    const pt = { clientX: ev.clientX, clientY: ev.clientY };
    if (st.mode === 'pending') {
      const p = norm(pt);
      if (rightNext) { s.cmd({ a: 'long', x: p.x, y: p.y }); setRightNext(false); ripple(pt, true); }
      else { s.cmd({ a: 'tap', x: p.x, y: p.y }); ripple(pt); }
    } else if (st.mode === 'drag') {
      flushMove();
      const p = norm(pt);
      s.cmd({ a: 'mup', x: p.x, y: p.y, b: 0 });
    } else if (st.mode === 'swipe') {
      const a = norm({ clientX: st.x0, clientY: st.y0 }), b = norm(pt);
      s.cmd({ a: 'swipe', x1: a.x, y1: a.y, x2: b.x, y2: b.y, ms: Math.min(700, Math.max(120, Date.now() - st.t0)) });
    }
    st.mode = 'none';
  };

  const onPointerDown = (ev: React.PointerEvent) => {
    if (!live) return;
    if (ev.pointerType === 'touch') { onTouchDown(ev); ev.preventDefault(); return; }
    // Clicou na tela: tira o foco de botões/campos do painel para as teclas irem ao aparelho.
    const ae = document.activeElement as HTMLElement | null;
    if (ae && ae !== document.body) ae.blur();
    const p = norm(ev);
    if (desktop) {
      flushMove();
      s.cmd({ a: 'mdown', x: p.x, y: p.y, b: (ev.button as 0 | 1 | 2) });
      (ev.target as HTMLElement).setPointerCapture(ev.pointerId); // arrastar para fora da tela não perde o "soltar"
      ev.preventDefault(); return;
    }
    if (ev.button === 2) { s.cmd({ a: 'long', x: p.x, y: p.y }); ripple(ev, true); ev.preventDefault(); return; }
    if (ev.button === 1) { s.cmd({ a: 'back' }); ev.preventDefault(); return; }
    down.current = { ...p, t: Date.now() };
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
  };
  const onPointerMove = (ev: React.PointerEvent) => {
    if (!live) return;
    if (ev.pointerType === 'touch') { onTouchMove(ev); return; }
    if (!desktop) return;
    hover.current = true; lastLocal.current = performance.now();
    if (curImg.current && curImg.current.style.display !== 'none') curImg.current.style.display = 'none';
    sendMove(norm(ev));
  };
  const onPointerUp = (ev: React.PointerEvent) => {
    if (ev.pointerType === 'touch') { onTouchUp(ev); return; }
    if (!live) return;
    const u = norm(ev);
    if (desktop) { flushMove(); s.cmd({ a: 'mup', x: u.x, y: u.y, b: (ev.button as 0 | 1 | 2) }); return; }
    const d = down.current;
    if (!d) return;
    const dist = Math.hypot(u.x - d.x, u.y - d.y), dt = Date.now() - d.t;
    if (dist > 0.025) s.cmd({ a: 'swipe', x1: d.x, y1: d.y, x2: u.x, y2: u.y, ms: Math.min(700, Math.max(120, dt)) });
    else if (dt > 550) { s.cmd({ a: 'long', x: u.x, y: u.y }); ripple(ev, true); }
    else { s.cmd({ a: 'tap', x: u.x, y: u.y }); ripple(ev); }
    down.current = null;
  };
  const onPointerCancel = (ev: React.PointerEvent) => {
    if (ev.pointerType !== 'touch') return;
    touches.current.delete(ev.pointerId);
    clearTimeout(g.current.longTimer);
    if (g.current.mode === 'drag' && live) { flushMove(); const p = norm({ clientX: g.current.lx, clientY: g.current.ly }); s.cmd({ a: 'mup', x: p.x, y: p.y, b: 0 }); }
    if (!touches.current.size) g.current.mode = 'none';
  };

  // Rodinha: no Windows rola de verdade; no Android vira um deslize curto. Ctrl+rodinha = zoom local.
  const wheel = useRef({ acc: 0, timer: null as ReturnType<typeof setTimeout> | null, pos: { x: 0.5, y: 0.5 } });
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const onWheel = (ev: WheelEvent) => {
      if (!live) return;
      ev.preventDefault();
      if (ev.ctrlKey) {
        // Pinça no touchpad do notebook / Ctrl+rodinha: amplia a imagem aqui (não manda ao aparelho).
        const b = box.current!.getBoundingClientRect(), v = view.current;
        const mx = ev.clientX - b.left, my = ev.clientY - b.top;
        const z = Math.min(MAX_ZOOM, Math.max(1, v.z * Math.exp(-ev.deltaY / 300)));
        const cx = (mx - v.tx) / v.z, cy = (my - v.ty) / v.z;
        view.current = { z, tx: mx - cx * z, ty: my - cy * z };
        applyView();
        return;
      }
      const p = norm(ev);
      if (desktop) { s.cmd({ a: 'wheel', x: p.x, y: p.y, dy: Math.sign(ev.deltaY) * Math.min(5, Math.ceil(Math.abs(ev.deltaY) / 100)), dx: ev.deltaX ? Math.sign(ev.deltaX) : undefined }); return; }
      const w = wheel.current;
      w.acc += ev.deltaY; w.pos = p;
      if (w.timer) return;
      w.timer = setTimeout(() => {
        w.timer = null;
        const d = Math.max(-0.35, Math.min(0.35, -w.acc / 1200)); w.acc = 0;
        if (Math.abs(d) < 0.02) return;
        const y1 = Math.min(0.92, Math.max(0.08, w.pos.y)), y2 = Math.min(0.97, Math.max(0.03, y1 + d));
        s.cmd({ a: 'swipe', x1: w.pos.x, y1, x2: w.pos.x, y2, ms: 220 });
      }, 90);
    };
    cv.addEventListener('wheel', onWheel, { passive: false });
    return () => cv.removeEventListener('wheel', onWheel);
  }, [live, desktop, norm, s, applyView]);

  // ───── Teclado físico ─────
  // No computador o teclado vai para o PC remoto desde o início (o botão de teclado desliga).
  const kbdInit = useRef(false);
  useEffect(() => { if (desktop && !kbdInit.current) { kbdInit.current = true; setKbd(true); } }, [desktop]);
  // Teclas apertadas no PC remoto: soltas ao trocar de janela, senão ficam "presas" lá (ex.: Alt após Alt+Tab).
  const held = useRef(new Map<string, string>());
  // A tecla Win é do sistema: o navegador só a recebe em tela cheia. Fora dela, o botão "Win" trava e a próxima tecla vai como Win+tecla.
  const [winNext, setWinNext] = useState(false);
  const winSwallow = useRef<string | null>(null);
  const releaseAll = useCallback(() => {
    for (const [code, key] of held.current) s.cmd({ a: 'kup', code, key });
    held.current.clear();
  }, [s]);
  useEffect(() => {
    if (!kbd || !live) releaseAll();
    const off = () => releaseAll();
    const vis = () => { if (document.hidden) releaseAll(); };
    window.addEventListener('blur', off); document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('blur', off); document.removeEventListener('visibilitychange', vis); };
  }, [kbd, live, releaseAll]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent, isDown: boolean) => {
      const ae = document.activeElement as HTMLElement | null;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT')) return;
      if (!live) return;
      if (desktop) {
        if (!kbd) return;
        if (ev.key === 'F11') return;
        if (!isDown && winSwallow.current === ev.code) { winSwallow.current = null; ev.preventDefault(); return; }
        if (isDown && winNext && !['Control', 'Shift', 'Alt', 'Meta', 'OS'].includes(ev.key)) {
          // Win+L bloqueia por caminho próprio no agente; o resto vai como teclas físicas (Win+setas, Win+. …).
          if (ev.code === 'KeyL' && !ev.ctrlKey && !ev.shiftKey && !ev.altKey) s.cmd({ a: 'combo', keys: ['Meta', 'l'] });
          else {
            s.cmd({ a: 'kdown', code: 'MetaLeft', key: 'Meta' });
            s.cmd({ a: 'kdown', code: ev.code, key: ev.key });
            s.cmd({ a: 'kup', code: ev.code, key: ev.key });
            s.cmd({ a: 'kup', code: 'MetaLeft', key: 'Meta' });
          }
          winSwallow.current = ev.code; setWinNext(false);
          ev.preventDefault(); ev.stopPropagation();
          return;
        }
        if (isDown) held.current.set(ev.code, ev.key); else held.current.delete(ev.code);
        s.cmd({ a: isDown ? 'kdown' : 'kup', code: ev.code, key: ev.key });
        ev.preventDefault(); ev.stopPropagation();
        return;
      }
      if (!isDown) return;
      const nav: Record<string, Key> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
      if (!kbd) {
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        if (nav[ev.key]) { s.cmd({ a: 'key', k: nav[ev.key] }); ev.preventDefault(); }
        else if (ev.key === 'Enter') { s.cmd({ a: 'key', k: 'ok' }); ev.preventDefault(); }
        else if (ev.key === 'Backspace' || (ev.key === 'Escape' && !document.fullscreenElement)) { s.cmd({ a: 'back' }); ev.preventDefault(); }
        else if (ev.key === 't' || ev.key === 'T') { setKbd(true); ev.preventDefault(); }
        else if (ev.key === 'f' || ev.key === 'F') { toggleFull(); ev.preventDefault(); }
        return;
      }
      if (ev.ctrlKey && ev.key === 'v') return; // colar tratado no evento paste
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Escape') { setKbd(false); ev.preventDefault(); }
      else if (ev.key === 'Enter') { s.cmd({ a: 'enter' }); ev.preventDefault(); }
      else if (ev.key === 'Backspace') { s.cmd({ a: 'del' }); ev.preventDefault(); }
      else if (ev.key.length === 1) { s.cmd({ a: 'char', c: ev.key }); ev.preventDefault(); }
      else if (nav[ev.key]) { s.cmd({ a: 'key', k: nav[ev.key] }); ev.preventDefault(); }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    const paste = (e: ClipboardEvent) => {
      const ae = document.activeElement as HTMLElement | null;
      if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
      const t = e.clipboardData?.getData('text');
      if (t && live && kbd) { desktop ? s.send({ t: 'clipboard', v: t }) : s.cmd({ a: 'text', v: t }); toast.success('Texto colado'); e.preventDefault(); }
    };
    window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true); window.addEventListener('paste', paste);
    return () => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); window.removeEventListener('paste', paste); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, kbd, desktop, winNext, s.cmd, s.send]);

  // ───── Teclado do celular ─────
  // Um campo invisível recebe o que é digitado no teclado virtual e repassa ao aparelho. Fica sempre
  // com um caractere "sentinela" para o apagar (⌫) gerar evento mesmo com o campo "vazio".
  const SENTINEL = '​​';
  const composing = useRef(false);
  const modsRef = useRef<string[]>([]);
  modsRef.current = mods;
  const resetKb = () => { const el = kbInput.current; if (el) { el.value = SENTINEL; el.setSelectionRange(SENTINEL.length, SENTINEL.length); } };
  const typeText = useCallback((t: string) => {
    if (!t || !live) return;
    const m = modsRef.current;
    if (desktop && m.length) {
      // Ctrl/Alt/Win travados: a próxima tecla vai junto (Ctrl+C, Alt+F4…).
      for (const ch of t) s.cmd({ a: 'combo', keys: [...m, ch.length === 1 ? ch.toLowerCase() : ch] });
      setMods([]);
      return;
    }
    s.cmd({ a: 'text', v: t });
  }, [live, desktop, s]);
  const specialKey = (key: string, code: string) => {
    if (!live) return;
    const m = modsRef.current;
    if (desktop) {
      if (m.length) { s.cmd({ a: 'combo', keys: [...m, key] }); setMods([]); return; }
      s.cmd({ a: 'kdown', code, key }); s.cmd({ a: 'kup', code, key });
      return;
    }
    const nav: Record<string, Key> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok' };
    if (key === 'Backspace') s.cmd({ a: 'del' });
    else if (key === 'Escape') s.cmd({ a: 'back' });
    else if (nav[key]) s.cmd({ a: 'key', k: nav[key] });
  };
  const toggleMod = (m: string) => setMods((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));
  const openSoftKbd = () => {
    const el = kbInput.current;
    if (!el) return;
    if (softKbd) { el.blur(); return; }
    resetKb();
    el.focus({ preventScroll: true });
  };
  const onKbBeforeInput = (e: InputEvent) => {
    const ie = e;
    if (ie.isComposing) return;
    switch (ie.inputType) {
      case 'insertText': case 'insertReplacementText':
        if (ie.data) typeText(ie.data);
        e.preventDefault(); break;
      case 'deleteContentBackward': case 'deleteWordBackward':
        specialKey('Backspace', 'Backspace'); e.preventDefault(); break;
      case 'insertLineBreak': case 'insertParagraph':
        if (desktop) specialKey('Enter', 'Enter'); else s.cmd({ a: 'enter' });
        e.preventDefault(); break;
    }
  };
  // React não repassa o beforeinput nativo (com inputType): escuta direto no campo.
  const kbHandler = useRef(onKbBeforeInput);
  kbHandler.current = onKbBeforeInput;
  useEffect(() => {
    const el = kbInput.current;
    if (!el) return;
    const f = (e: Event) => kbHandler.current(e as InputEvent);
    el.addEventListener('beforeinput', f);
    return () => el.removeEventListener('beforeinput', f);
  }, []);
  const onKbInput = () => {
    // Navegadores que não deixam cancelar (composição/IME): compara com a sentinela.
    if (composing.current) return;
    const el = kbInput.current!;
    const v = el.value;
    if (v.length < SENTINEL.length) specialKey('Backspace', 'Backspace');
    else { const extra = v.replace(/​/g, ''); if (extra) typeText(extra); }
    resetKb();
  };
  const onKbKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Teclas que o teclado virtual (ou um teclado Bluetooth) manda como tecla de verdade.
    const map: Record<string, string> = { Enter: 'Enter', Tab: 'Tab', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', Delete: 'Delete' };
    if (map[e.key]) { specialKey(e.key, map[e.key]); e.preventDefault(); }
    else if (e.key === 'Backspace' && kbInput.current && kbInput.current.value === SENTINEL) { specialKey('Backspace', 'Backspace'); e.preventDefault(); }
  };

  // ───── Barra superior ─────
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else box.current?.parentElement?.parentElement?.requestFullscreen().catch(() => toast.error('O navegador não permitiu tela cheia'));
  }
  useEffect(() => {
    const kb = (navigator as Navigator & { keyboard?: { lock?: (k?: string[]) => Promise<void>; unlock?: () => void } }).keyboard;
    const f = () => {
      const on = !!document.fullscreenElement;
      setFull(on);
      // Em tela cheia o Chrome/Edge deixam capturar Win, Alt+Tab, Esc, Ctrl+W… (segure Esc para sair).
      if (on && desktop && kbd && !touchUi) kb?.lock?.().catch(() => {}); else kb?.unlock?.();
      setTimeout(applyView, 50);
    };
    f();
    document.addEventListener('fullscreenchange', f);
    return () => { document.removeEventListener('fullscreenchange', f); kb?.unlock?.(); };
  }, [desktop, kbd, touchUi, applyView]);

  function screenshot() {
    if (!live) return toast.error('Ainda não há imagem');
    canvas.current!.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b!);
      a.download = `${device?.name ?? 'tela'}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast.success('Captura salva');
    }, 'image/png');
  }

  function toggleRecord() {
    if (recording) { rec.current?.stop(); return; }
    if (!live) return toast.error('Ainda não há imagem');
    if (typeof MediaRecorder === 'undefined') return toast.error('Este navegador não grava a tela');
    const stream = canvas.current!.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4';
    const r = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = () => {
      setRecording(false);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(chunks, { type: mime.split(';')[0] }));
      a.download = `${device?.name ?? 'sessao'}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${mime.includes('mp4') ? 'mp4' : 'webm'}`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast.success('Gravação salva');
    };
    r.start(1000); rec.current = r; setRecording(true);
  }

  // ───── Envio de arquivos (Windows) ─────
  const pickFiles = () => {
    if (!live) return toast.error('Aguarde a sessão conectar');
    fileInput.current?.click();
  };
  const onFiles = (list: FileList | null) => {
    if (!list?.length) return;
    s.sendFiles(list);
    if (!side && !touchUi) toggleSide(); // mostra o progresso
    if (touchUi) setSheet('more');
    toast(list.length === 1 ? `Enviando ${list[0].name}…` : `Enviando ${list.length} arquivos…`);
  };
  // Avisa quando cada envio termina (com atalho para abrir a pasta no computador) ou falha.
  useEffect(() => {
    for (const f of s.files) {
      if (doneShown.current.has(f.id) || (f.status !== 'done' && f.status !== 'error')) continue;
      doneShown.current.add(f.id);
      if (f.status === 'done') toast.success(`${f.name} salvo no computador`, { description: f.path, action: { label: 'Mostrar no PC', onClick: () => s.revealFile(f.id) } });
      else toast.error(`${f.name}: ${f.error}`);
    }
  }, [s.files, s.revealFile]);
  const dropProps = desktop ? {
    onDragEnter: (e: React.DragEvent) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); dragDepth.current++; setDragging(true); },
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = live ? 'copy' : 'none'; } },
    onDragLeave: () => { if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); dragDepth.current = 0; setDragging(false);
      if (!live) { toast.error('Aguarde a sessão conectar'); return; }
      onFiles(e.dataTransfer.files);
    },
  } : {};

  const key = (k: Key) => s.cmd({ a: 'key', k });
  const sendText = () => { if (text && s.cmd({ a: 'text', v: text })) { toast.success('Texto enviado'); setText(''); } };
  const pasteClipboard = async () => {
    try { const t = await navigator.clipboard.readText(); if (t) { desktop ? s.send({ t: 'clipboard', v: t }) : s.cmd({ a: 'text', v: t }); toast.success('Enviado'); } }
    catch { toast.error('Sem acesso à área de transferência'); }
  };
  const [title, desc] = PHASE_TEXT[s.phase] ?? ['', ''];
  const showOverlay = !live;

  // ───── Blocos reaproveitados no painel lateral (computador) e nas gavetas (celular) ─────
  const navPad = (
    <Section title="Navegação">
      <div className="mx-auto grid w-[180px] grid-cols-3 gap-1.5">
        <span /><Pad onClick={() => key('up')}><ArrowUp className="h-5 w-5" /></Pad><span />
        <Pad onClick={() => key('left')}><ArrowLeft className="h-5 w-5" /></Pad>
        <Pad onClick={() => key('ok')} className="bg-gradient-brand text-white">OK</Pad>
        <Pad onClick={() => key('right')}><ArrowRight className="h-5 w-5" /></Pad>
        <span /><Pad onClick={() => key('down')}><ArrowDown className="h-5 w-5" /></Pad><span />
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <SysBtn onClick={() => s.cmd({ a: 'back' })} icon={ChevronLeft} label="Voltar" />
        <SysBtn onClick={() => s.cmd({ a: 'home' })} icon={Home} label="Início" />
        <SysBtn onClick={() => s.cmd({ a: 'recents' })} icon={Command} label="Recentes" />
      </div>
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        <SysBtn onClick={() => key('vol_down')} icon={Volume1} aria-label="Diminuir volume" />
        <SysBtn onClick={() => key('vol_up')} icon={Volume2} aria-label="Aumentar volume" />
        <SysBtn onClick={() => key('mute')} icon={VolumeX} aria-label="Mudo" />
        <SysBtn onClick={() => key('power')} icon={Power} aria-label="Energia" />
      </div>
      {!tv && <button onClick={() => s.cmd({ a: 'notifications' })} className="mt-1.5 w-full rounded-lg bg-surface py-2 text-xs text-fg-2 hover:bg-surface-2">Abrir notificações</button>}
    </Section>
  );

  const shortcuts = (
    <Section title="Atalhos">
      <div className="grid grid-cols-2 gap-1.5">
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Control', 'Alt', 'Delete'] })} label="Ctrl+Alt+Del" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Meta'] })} label="Iniciar" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Meta', 'd'] })} label="Área de trabalho" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Meta', 'l'] })} label="Bloquear" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Control', 'Shift', 'Escape'] })} label="Gerenciador" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Alt', 'Tab'] })} label="Alt+Tab" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Meta', 'e'] })} label="Explorer (Win+E)" />
        <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Meta', 'r'] })} label="Executar (Win+R)" />
        {touchUi && <>
          <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Alt', 'F4'] })} label="Fechar janela" />
          <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Control', 'c'] })} label="Copiar (Ctrl+C)" />
          <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Control', 'v'] })} label="Colar (Ctrl+V)" />
          <SysBtn onClick={() => s.cmd({ a: 'combo', keys: ['Control', 'z'] })} label="Desfazer (Ctrl+Z)" />
        </>}
      </div>
      {!touchUi && (
        <button onClick={(e) => { e.currentTarget.blur(); if (!kbd) setKbd(true); setWinNext((v) => !v); }}
          className={cn('mt-1.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg px-2 text-xs transition active:scale-95',
            winNext ? 'bg-brand text-white' : 'bg-surface text-fg-2 hover:bg-surface-2 hover:text-fg')}>
          {winNext ? 'Win travada: aperte a próxima tecla…' : 'Win + próxima tecla'}
        </button>
      )}
      {s.state.monitors && s.state.monitors.length > 1 && (
        <div className="mt-3">
          <div className="mb-1.5 text-xs text-fg-3">Monitor</div>
          <div className="flex gap-1.5">
            {s.state.monitors.map((m) => <SysBtn key={m.i} onClick={() => { s.cmd({ a: 'monitor', i: m.i }); resetZoom(); }} label={`${m.i + 1}${m.primary ? ' ★' : ''}`} />)}
          </div>
        </div>
      )}
    </Section>
  );

  const filesBlock = (
    <Section title="Arquivos">
      <button onClick={pickFiles} disabled={!live}
        className="flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-line bg-surface px-3 py-3 text-xs text-fg-2 transition hover:border-brand hover:bg-surface-2 disabled:opacity-50">
        <FileUp className="h-5 w-5 text-brand-400" />
        <span className="font-medium">Enviar arquivo ao computador</span>
        <span className="text-[11px] text-fg-3">{touchUi ? 'fotos, documentos…' : 'ou arraste sobre a tela'} · na pasta escolhida no computador</span>
      </button>
      {s.files.length > 0 && (
        <div className="mt-2 space-y-1.5">
          {s.files.map((f) => <FileRow key={f.id} f={f} onCancel={() => s.cancelFile(f.id)} onReveal={() => s.revealFile(f.id)} />)}
          {s.files.some((f) => f.status !== 'queued' && f.status !== 'sending') && (
            <button onClick={s.clearFiles} className="text-[11px] text-fg-3 hover:text-fg">Limpar concluídos</button>
          )}
        </div>
      )}
    </Section>
  );

  const textBlock = (
    <Section title="Enviar texto">
      <div className="flex gap-1.5">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendText()} placeholder="Digite e envie…"
          className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-base outline-none focus:border-brand sm:h-9 sm:text-sm" />
        <button onClick={sendText} aria-label="Enviar texto" className="grid h-10 w-10 place-items-center rounded-lg bg-brand text-white sm:h-9 sm:w-9"><Send className="h-4 w-4" /></button>
      </div>
      <button onClick={pasteClipboard}
        className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-lg bg-surface py-2 text-xs text-fg-2 hover:bg-surface-2"><ClipboardPaste className="h-3.5 w-3.5" />Colar da área de transferência</button>
    </Section>
  );

  const connBlock = (
    <Section title="Conexão">
      <div className="grid grid-cols-2 gap-2 text-xs">
        <Stat label="Codec" value={s.stats.codec} />
        <Stat label="Quadros" value={`${s.stats.fps} fps`} />
        <Stat label="Taxa" value={`${s.stats.kbps} kbps`} />
        <Stat label="Resolução" value={s.stats.res || '—'} />
        <Stat label="Controle" value={s.state.root ? 'root' : s.state.a11y ? 'acessibilidade' : desktop ? 'completo' : 'inativo'} />
        <Stat label="Pessoas" value={String(s.stats.viewers)} />
      </div>
      <button onClick={() => setShowLog(!showLog)} className="mt-2 flex items-center gap-1.5 text-xs text-fg-3 hover:text-fg"><Gauge className="h-3.5 w-3.5" />{showLog ? 'Ocultar' : 'Ver'} registro</button>
      {showLog && <div className="mt-2 max-h-40 overflow-y-auto rounded-lg bg-[#030712] p-2 font-mono text-[10px] leading-relaxed text-fg-3">{s.log.map((l, i) => <div key={i}>{l}</div>)}</div>}
    </Section>
  );

  const qualitySelect = (
    <select value={s.profile} onChange={(e) => s.setProfile(e.target.value as ProfileKey)} title="Qualidade" aria-label="Qualidade da imagem"
      className="h-9 rounded-lg border border-line bg-surface px-2 text-xs text-fg-2 outline-none">
      {Object.entries(PROFILES).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
    </select>
  );

  const endButton = s.phase === 'ended'
    ? <Button size="sm" onClick={s.start} className="ml-1"><RotateCcw className="h-3.5 w-3.5" /><span className="hidden min-[380px]:inline">Reconectar</span></Button>
    : <Button size="sm" variant="danger" onClick={s.stop} className="ml-1" aria-label="Encerrar"><Power className="h-3.5 w-3.5" /><span className="hidden min-[380px]:inline">Encerrar</span></Button>;

  return (
    <div className="touch-ui flex h-screen flex-col bg-[#02050f] [height:100dvh]" style={vvh ? { height: vvh } : undefined}>
      {/* Barra superior */}
      <header className="safe-x flex h-14 shrink-0 items-center gap-2 border-b border-line bg-bg-2 px-2 sm:gap-3 sm:px-3 [@media(max-height:480px)]:h-11">
        <Link href={`/painel/aparelhos/${id}`} className="rounded-lg p-2 text-fg-3 hover:bg-surface-2 hover:text-fg" title="Voltar" aria-label="Voltar"><ChevronLeft className="h-5 w-5" /></Link>
        <span className="hidden md:inline-flex [@media(max-height:500px)]:hidden"><Logo className="text-base" mark /></span>
        <div className="hidden h-6 w-px bg-line md:block [@media(max-height:500px)]:hidden" />
        <div className="min-w-0 flex-1 md:flex-none">
          <div className="flex items-center gap-2">
            <span className={cn('h-2 w-2 shrink-0 rounded-full', live ? 'bg-ok dot-online' : s.phase === 'ended' || s.phase === 'error' || s.phase === 'denied' ? 'bg-err' : 'animate-pulse bg-warn')} />
            <span className="truncate text-sm font-semibold">{device?.name ?? '…'}</span>
          </div>
          <div className="flex items-center gap-2 truncate text-[11px] text-fg-3 [@media(max-height:480px)]:hidden">
            {device && PLATFORM_LABEL[device.platform]} · <Timer since={s.startedAt} />
          </div>
        </div>

        <div className="ml-auto flex items-center gap-1">
          {/* Computador: tudo na barra */}
          <div className="hidden items-center gap-1 md:flex">
            <div className="mr-2 hidden items-center gap-3 rounded-lg bg-surface px-3 py-1.5 font-mono text-[11px] text-fg-2 lg:flex">
              <span>{s.stats.codec}</span><span>{s.stats.fps} fps</span><span>{s.stats.kbps} kbps</span>{s.stats.res && <span>{s.stats.res}</span>}
              {s.stats.viewers > 1 && <span className="flex items-center gap-1 text-cyan"><Users className="h-3 w-3" />{s.stats.viewers}</span>}
            </div>
            {qualitySelect}
            {!touchUi && (
              <IconBtn on={kbd} onClick={(e) => { e.currentTarget.blur(); setKbd(!kbd); toast(desktop ? (kbd ? 'Teclado liberado: as teclas ficam no seu computador.' : 'Teclado capturado: tudo que digitar vai para o PC remoto.') : (kbd ? 'Teclado desligado' : 'Teclado ligado: toque num campo e digite. Esc desliga.')); }}
                title={desktop ? (kbd ? 'Teclado indo para o PC remoto — clique para liberar' : 'Enviar teclado ao PC remoto') : 'Teclado (T)'}><Keyboard className="h-[18px] w-[18px]" /></IconBtn>
            )}
            {desktop && <IconBtn onClick={pickFiles} title="Enviar arquivo ao computador"><FileUp className="h-[18px] w-[18px]" /></IconBtn>}
            <IconBtn onClick={screenshot} title="Captura de tela"><Camera className="h-[18px] w-[18px]" /></IconBtn>
            <IconBtn on={recording} onClick={toggleRecord} title={recording ? 'Parar gravação' : 'Gravar'}>{recording ? <Square className="h-4 w-4 fill-err text-err" /> : <Circle className="h-[18px] w-[18px]" />}</IconBtn>
            {!ios && <IconBtn onClick={toggleFull} title="Tela cheia (F)">{full ? <Minimize className="h-[18px] w-[18px]" /> : <Maximize className="h-[18px] w-[18px]" />}</IconBtn>}
            <IconBtn on={!side} onClick={toggleSide} title="Painel lateral"><PanelRight className="h-[18px] w-[18px]" /></IconBtn>
          </div>
          {/* Celular: o essencial; o resto vai para "Mais" */}
          {recording && <IconBtn on onClick={toggleRecord} title="Parar gravação" className="md:hidden"><Square className="h-4 w-4 fill-err text-err" /></IconBtn>}
          {!ios && <IconBtn onClick={toggleFull} title="Tela cheia" className="md:hidden">{full ? <Minimize className="h-[18px] w-[18px]" /> : <Maximize className="h-[18px] w-[18px]" />}</IconBtn>}
          {endButton}
        </div>
      </header>

      <input ref={fileInput} type="file" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
      {/* Campo invisível do teclado do celular (fonte 16px: o iPhone não dá zoom ao focar) */}
      <input ref={kbInput} type={android ? 'password' : 'text'} defaultValue={SENTINEL} aria-label="Teclado do aparelho remoto"
        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="send"
        onInput={onKbInput} onKeyDown={onKbKeyDown}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={(e) => { composing.current = false; if (e.data) typeText(e.data); resetKb(); }}
        onFocus={() => { setSoftKbd(true); setSheet(null); }} onBlur={() => { setSoftKbd(false); setMods([]); }}
        className="pointer-events-none fixed bottom-0 left-0 h-px w-px opacity-0" style={{ fontSize: 16 }} />

      <div className="flex min-h-0 flex-1" {...dropProps}>
        {/* Tela */}
        <div ref={box} className={cn('safe-x relative flex min-w-0 flex-1 items-center justify-center overflow-hidden', kbd && !touchUi && 'ring-2 ring-inset ring-cyan/40')}>
          <div ref={stage} className="absolute inset-0 origin-top-left will-change-transform" style={{ padding: touchUi ? 0 : 12 }}>
            <canvas ref={canvas} width={1} height={1}
              onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onContextMenu={(e) => e.preventDefault()}
              onPointerEnter={(e) => { if (e.pointerType !== 'touch') hover.current = true; }} onPointerLeave={(e) => { if (e.pointerType !== 'touch') { hover.current = false; paintCursor(); } }}
              className={cn('max-h-full max-w-full touch-none select-none object-contain shadow-[0_0_80px_-20px_rgba(10,92,255,.35)]', touchUi ? '' : 'rounded-lg', live ? (desktop ? 'cursor-default' : 'cursor-pointer') : 'opacity-0')}
              style={{ width: '100%', height: '100%', WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }} />
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={curImg} alt="" draggable={false} className="pointer-events-none absolute left-0 top-0 z-10 select-none" style={{ display: 'none', imageRendering: 'pixelated' }} />

          {zoomed && live && (
            <button onClick={resetZoom} className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full border border-line-2 bg-black/70 px-3 py-1.5 text-xs font-medium text-fg backdrop-blur active:scale-95">
              <ZoomOut className="h-3.5 w-3.5" />Ajustar à tela
            </button>
          )}
          {rotateHint && (
            <button onClick={() => setRotateHint(false)} className="anim-pop absolute inset-x-6 bottom-6 z-20 flex items-center gap-3 rounded-2xl border border-line-2 bg-black/80 p-3 text-left text-xs text-fg-2 backdrop-blur">
              <RotateCcw className="h-5 w-5 shrink-0 text-cyan-300" />
              <span><b className="text-fg">Gire o celular</b> para ver a tela maior. Use a pinça para dar zoom e dois dedos para rolar.</span>
            </button>
          )}
          {rightNext && live && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-warn/40 bg-black/75 px-4 py-1.5 text-xs text-warn backdrop-blur">
              Próximo toque = clique direito
            </div>
          )}

          {s.phase === 'auth' && (
            <div className="absolute inset-0 z-30 grid place-items-center p-4">
              <div className="w-full max-w-sm rounded-2xl border border-line bg-bg-2/95 p-6 text-center backdrop-blur">
                <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand/10">
                  {s.authMode === 'password' ? <Lock className="h-7 w-7 text-brand-400" /> : <Loader2 className="h-7 w-7 animate-spin text-brand-400" />}
                </div>
                <h2 className="font-display text-lg font-semibold">{s.authMode === 'password' ? 'Senha de acesso' : 'Confirme no aparelho'}</h2>
                <p className="mt-1 text-sm text-fg-3">{s.message}</p>
                <form onSubmit={(e) => { e.preventDefault(); if (s.authMode === 'password') s.authorize(authInput); else s.authorize(undefined, authInput); setAuthInput(''); }} className="mt-5">
                  <input autoFocus={!touchUi} value={authInput} onChange={(e) => setAuthInput(e.target.value)}
                    type={s.authMode === 'password' ? 'password' : 'text'}
                    inputMode={s.authMode === 'consent' ? 'numeric' : undefined}
                    autoCapitalize="off" autoCorrect="off"
                    placeholder={s.authMode === 'password' ? 'Digite a senha' : 'Código mostrado na tela (opcional)'}
                    className="h-12 w-full rounded-lg border border-line bg-surface px-3 text-center text-base outline-none focus:border-brand" />
                  <Button type="submit" className="mt-3 w-full justify-center" disabled={s.authMode === 'password' && !authInput}>
                    {s.authMode === 'password' ? 'Acessar' : 'Enviar código'}
                  </Button>
                </form>
                <button onClick={s.stop} className="mt-3 text-xs text-fg-3 hover:text-fg">Cancelar</button>
              </div>
            </div>
          )}

          {showOverlay && s.phase !== 'auth' && (
            <div className="absolute inset-0 z-30 grid place-items-center p-6">
              <div className="max-w-sm text-center">
                <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-brand/10">
                  {s.phase === 'ended' ? <MonitorSmartphone className="h-8 w-8 text-fg-3" />
                    : s.phase === 'error' || s.phase === 'denied' ? <AlertTriangle className="h-8 w-8 text-err" />
                    : <Loader2 className="h-8 w-8 animate-spin text-brand-400" />}
                </div>
                <h2 className="font-display text-lg font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-fg-3">{s.message || desc}</p>
                {(s.phase === 'ended' || s.phase === 'error' || s.phase === 'denied') && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button onClick={s.start}><MonitorPlay className="h-4 w-4" />{s.phase === 'ended' ? 'Iniciar nova sessão' : 'Tentar de novo'}</Button>
                    {['concurrent_limit', 'trial_expired', 'subscription_required'].includes(s.errorCode ?? '') && (
                      <Button variant="outline" href="/painel/plano">Ver planos</Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {dragging && (
            <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-brand-400 bg-brand/10 backdrop-blur-[2px]">
              <div className="text-center">
                <FileUp className="mx-auto h-10 w-10 text-brand-400" />
                <div className="mt-2 font-display text-lg font-semibold">{live ? 'Solte para enviar ao computador' : 'Aguarde a sessão conectar'}</div>
                <div className="text-sm text-fg-3">Os arquivos vão para a pasta escolhida no computador (padrão: Downloads)</div>
              </div>
            </div>
          )}

          {live && !canCtrl && (
            <div className="absolute left-1/2 top-4 z-20 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-full border border-warn/30 bg-black/70 px-4 py-2 text-xs text-warn backdrop-blur">
              <Hand className="h-3.5 w-3.5 shrink-0" />Somente visualização — o controle ainda não foi ativado no aparelho
            </div>
          )}
        </div>

        {/* Painel lateral (computador) */}
        {side && (
          <aside className="hidden w-[300px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-line bg-bg-2 p-4 md:flex [@media(max-height:500px)]:!hidden">
            {!desktop && navPad}
            {desktop && shortcuts}
            {desktop && filesBlock}
            {textBlock}
            {connBlock}
            <div className="mt-auto rounded-xl border border-line p-3 text-[11px] leading-relaxed text-fg-3">
              {touchUi
                ? <><b className="text-fg-2">Toque:</b> tocar = clique · segurar = clique direito · dois dedos = rolar · pinça = zoom.</>
                : desktop
                ? <><b className="text-fg-2">Teclado:</b> tudo que digitar vai para o PC remoto. Em tela cheia também Win, Alt+Tab e Ctrl+W (segure Esc para sair da tela cheia). Use o botão de teclado para liberar. Ctrl+rodinha amplia a imagem.</>
                : <><b className="text-fg-2">Atalhos:</b> setas navegam · Enter = OK · Backspace = voltar · T = teclado · F = tela cheia · botão direito = toque longo</>}
            </div>
          </aside>
        )}
      </div>

      {/* Celular: teclas especiais enquanto o teclado está aberto */}
      {touchUi && softKbd && live && (
        <div className="safe-x no-scrollbar flex shrink-0 gap-1 overflow-x-auto border-t border-line bg-bg-2 px-2 py-1.5" onPointerDown={(e) => e.preventDefault()}>
          {desktop && ['Control', 'Alt', 'Meta'].map((m) => (
            <KeyChip key={m} on={mods.includes(m)} onClick={() => toggleMod(m)}>{m === 'Control' ? 'Ctrl' : m === 'Meta' ? 'Win' : 'Alt'}</KeyChip>
          ))}
          <KeyChip onClick={() => specialKey('Escape', 'Escape')}>Esc</KeyChip>
          {desktop && <KeyChip onClick={() => specialKey('Tab', 'Tab')}>Tab</KeyChip>}
          <KeyChip onClick={() => specialKey('ArrowLeft', 'ArrowLeft')}><ArrowLeft className="h-4 w-4" /></KeyChip>
          <KeyChip onClick={() => specialKey('ArrowUp', 'ArrowUp')}><ArrowUp className="h-4 w-4" /></KeyChip>
          <KeyChip onClick={() => specialKey('ArrowDown', 'ArrowDown')}><ArrowDown className="h-4 w-4" /></KeyChip>
          <KeyChip onClick={() => specialKey('ArrowRight', 'ArrowRight')}><ArrowRight className="h-4 w-4" /></KeyChip>
          {desktop && <KeyChip onClick={() => specialKey('Delete', 'Delete')}>Del</KeyChip>}
          {desktop && <KeyChip onClick={() => specialKey('Home', 'Home')}>Home</KeyChip>}
          {desktop && <KeyChip onClick={() => specialKey('End', 'End')}>End</KeyChip>}
          {desktop && ['F5', 'F11'].map((f) => <KeyChip key={f} onClick={() => specialKey(f, f)}>{f}</KeyChip>)}
        </div>
      )}

      {/* Celular: barra inferior */}
      {touchUi && (
        <nav className="safe-bottom safe-x shrink-0 border-t border-line bg-bg-2">
          <div className="flex h-14 items-stretch justify-around px-1 [@media(max-height:480px)]:h-12">
            <BarBtn icon={Keyboard} label="Teclado" on={softKbd} onPointerDown={(e) => e.preventDefault()} onClick={openSoftKbd} disabled={!live} />
            {desktop ? (
              <>
                <BarBtn icon={MousePointerClick} label="Clique dir." on={rightNext} onClick={() => setRightNext((v) => !v)} disabled={!live} />
                <BarBtn icon={Command} label="Atalhos" on={sheet === 'keys'} onClick={() => setSheet(sheet === 'keys' ? null : 'keys')} />
              </>
            ) : (
              <>
                <BarBtn icon={ChevronLeft} label="Voltar" onClick={() => s.cmd({ a: 'back' })} disabled={!live} />
                <BarBtn icon={Home} label="Início" onClick={() => s.cmd({ a: 'home' })} disabled={!live} />
                <BarBtn icon={Gauge} label="Controles" on={sheet === 'keys'} onClick={() => setSheet(sheet === 'keys' ? null : 'keys')} />
              </>
            )}
            {zoomed ? <BarBtn icon={ZoomOut} label="Ajustar" onClick={resetZoom} /> : null}
            <BarBtn icon={MoreHorizontal} label="Mais" on={sheet === 'more'} onClick={() => setSheet(sheet === 'more' ? null : 'more')} />
          </div>
        </nav>
      )}

      {/* Celular: gavetas */}
      {touchUi && sheet && (
        <div className="fixed inset-0 z-40" onClick={() => setSheet(null)}>
          <div className="anim-fade absolute inset-0 bg-black/40" />
          <div onClick={(e) => e.stopPropagation()}
            className="safe-bottom safe-x absolute inset-x-0 bottom-0 mx-auto max-h-[75dvh] max-w-lg overflow-y-auto rounded-t-3xl border-t border-line-2 bg-bg-2 shadow-[0_-20px_60px_-20px_rgba(0,0,0,.8)]">
            <div className="sticky top-0 z-10 flex items-center justify-between bg-bg-2 px-5 pb-2 pt-3">
              <div className="mx-auto h-1 w-10 rounded-full bg-line-2" />
              <button onClick={() => setSheet(null)} aria-label="Fechar" className="absolute right-3 top-2 rounded-lg p-2 text-fg-3"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-5 px-5 pb-5">
              {sheet === 'keys' && (desktop ? shortcuts : navPad)}
              {sheet === 'more' && (
                <>
                  <Section title="Imagem">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-fg-3">Qualidade</span>
                      <div className="flex-1">{qualitySelect}</div>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <SysBtn icon={Camera} label="Capturar" onClick={() => { screenshot(); setSheet(null); }} />
                      <SysBtn icon={recording ? Square : Circle} label={recording ? 'Parar' : 'Gravar'} onClick={() => { toggleRecord(); setSheet(null); }} />
                      <SysBtn icon={ZoomOut} label="Ajustar" onClick={() => { resetZoom(); setSheet(null); }} />
                    </div>
                  </Section>
                  {desktop && filesBlock}
                  {textBlock}
                  {connBlock}
                  <p className="text-[11px] leading-relaxed text-fg-3">
                    {desktop
                      ? 'Tocar = clique · segurar = clique direito · arrastar = arrastar · dois dedos = rolar · pinça = zoom (com zoom, um dedo move a tela).'
                      : 'Tocar = toque · segurar = toque longo · deslizar = deslizar · pinça = zoom.'}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function fmtBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}
function FileRow({ f, onCancel, onReveal }: { f: FileTransfer; onCancel: () => void; onReveal: () => void }) {
  const pct = f.size ? Math.round((f.sent / f.size) * 100) : f.status === 'done' ? 100 : 0;
  const active = f.status === 'queued' || f.status === 'sending';
  return (
    <div className="rounded-lg bg-surface px-2.5 py-2 text-xs">
      <div className="flex items-center gap-2">
        {f.status === 'done' ? <Check className="h-3.5 w-3.5 shrink-0 text-ok" />
          : f.status === 'error' ? <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-err" />
          : f.status === 'canceled' ? <X className="h-3.5 w-3.5 shrink-0 text-fg-3" />
          : <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-400" />}
        <span className="min-w-0 flex-1 truncate font-medium text-fg" title={f.path ?? f.name}>{f.name}</span>
        {active && <button onClick={onCancel} title="Cancelar" className="text-fg-3 hover:text-err"><X className="h-3.5 w-3.5" /></button>}
        {f.status === 'done' && <button onClick={onReveal} title="Mostrar no computador" className="text-fg-3 hover:text-fg"><FolderOpen className="h-3.5 w-3.5" /></button>}
      </div>
      {active && (
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-2">
          <div className="h-full rounded-full bg-gradient-brand transition-[width]" style={{ width: `${pct}%` }} />
        </div>
      )}
      <div className="mt-1 truncate text-[11px] text-fg-3" title={f.path ?? f.error}>
        {f.status === 'queued' ? `Na fila · ${fmtBytes(f.size)}`
          : f.status === 'sending' ? `${fmtBytes(f.sent)} de ${fmtBytes(f.size)} · ${pct}%`
          : f.status === 'done' ? (f.path ?? fmtBytes(f.size))
          : f.status === 'canceled' ? 'Cancelado'
          : f.error}
      </div>
    </div>
  );
}

function IconBtn({ on, children, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) {
  return <button className={cn('grid h-9 w-9 place-items-center rounded-lg transition', on ? 'bg-brand/20 text-brand-400' : 'text-fg-3 hover:bg-surface-2 hover:text-fg', className)} {...p}>{children}</button>;
}
function BarBtn({ icon: I, label, on, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: React.ElementType; label: string; on?: boolean }) {
  return (
    <button className={cn('flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[10.5px] font-medium transition active:scale-95 disabled:opacity-40',
      on ? 'text-cyan-300' : 'text-fg-3', className)} {...p}>
      <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', on && 'bg-brand/20')}><I className="h-[19px] w-[19px]" /></span>
      <span className="truncate">{label}</span>
    </button>
  );
}
function KeyChip({ on, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) {
  return (
    <button type="button" className={cn('grid h-9 min-w-[44px] shrink-0 place-items-center rounded-lg px-2.5 text-xs font-semibold transition active:scale-95',
      on ? 'bg-brand text-white' : 'bg-surface-2 text-fg-2')} {...p}>{children}</button>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{title}</div>{children}</div>;
}
function Pad({ children, className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button className={cn('grid aspect-square place-items-center rounded-xl bg-surface-2 text-sm font-bold text-fg-2 transition hover:bg-surface-3 hover:text-fg active:scale-95', className)} {...p}>{children}</button>;
}
function SysBtn({ icon: I, label, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: React.ElementType; label?: string }) {
  return (
    <button className="flex h-10 items-center justify-center gap-1.5 rounded-lg bg-surface px-2 text-xs text-fg-2 transition hover:bg-surface-2 hover:text-fg active:scale-95 sm:h-9" {...p}>
      {I && <I className="h-4 w-4" />}{label}
    </button>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg bg-surface px-2.5 py-2"><div className="text-fg-3">{label}</div><div className="mt-0.5 truncate font-medium text-fg">{value}</div></div>;
}
