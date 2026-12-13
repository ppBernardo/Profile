import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGLTF, useProgress } from '@react-three/drei';
import LangSwitch from './LangSwitch';
import bustSith from '../../imgs/busto-sith.png';
import bustRebel from '../../imgs/busto-rebel.png';
import { prefersReducedMotion } from '../lib/scroll';
import { consumeAutoSide, useSide } from '../context/SideContext';
import { useLang } from '../i18n/LangContext';
import { sideCopy } from '../i18n/sideCopy';
import { SIDES, type SideId } from '../data/sides';
import { music } from '../lib/music';

interface Props {
  onComplete: () => void;
}

type Phase = 'boot' | 'choose' | 'tracking';

function preloadImage(src: string) {
  return new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

async function preloadFonts() {
  if (!('fonts' in document)) return;
  const loads = [
    '300 40px "Cormorant Garamond"',
    'italic 300 40px "Cormorant Garamond"',
    '500 20px "Cormorant Garamond"',
    '20px VT323',
    '400 12px "JetBrains Mono"',
    '400 14px Inter',
  ].map((f) => document.fonts.load(f).catch(() => undefined));
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 3500))]);
}

/** Baixa o caça do lado escolhido e resolve quando o loader do three.js terminar (ou após o limite). */
function preloadModel(url: string, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      unsub();
      resolve();
    };
    const unsub = useProgress.subscribe((s) => {
      if (s.total > 0) onProgress(s.progress);
      if (!s.active && s.total > 0 && s.loaded >= s.total) finish();
    });
    useGLTF.preload(url);
    // Já estava em cache: o loader nunca fica "active".
    window.setTimeout(() => {
      const s = useProgress.getState();
      if (!s.active && (s.total === 0 || s.loaded >= s.total)) finish();
    }, 1200);
    window.setTimeout(finish, 12000);
  });
}

const ORDER: SideId[] = ['sith', 'rebel'];

/** O punho do sabre de cada lado, desenhado em vetor: escuro e anguloso no Sith, prateado na Resistência. */
function Hilt({ id }: { id: SideId }) {
  if (id === 'sith') {
    return (
      <svg viewBox="0 0 40 150" className="h-full w-full" aria-hidden>
        <path d="M11,0 H29 L32,14 H8Z" fill="#2a2a31" />
        <rect x="8" y="14" width="24" height="6" fill="#0f0f13" />
        <rect x="10" y="20" width="20" height="96" fill="#1c1c22" />
        {[30, 40, 50, 60, 70, 80].map((y) => (
          <rect key={y} x="10" y={y} width="20" height="4" fill="#0d0d11" />
        ))}
        <rect x="10" y="94" width="20" height="3" fill="#b3122a" />
        <rect x="27" y="24" width="6" height="12" rx="1" fill="#e11d3f" />
        <path d="M8,116 H32 L29,138 H11Z" fill="#2a2a31" />
        <rect x="13" y="138" width="14" height="12" fill="#101014" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 150" className="h-full w-full" aria-hidden>
      <rect x="9" y="0" width="22" height="12" rx="2" fill="#d9dce3" />
      <rect x="12" y="12" width="16" height="10" fill="#7d8088" />
      <rect x="9" y="22" width="22" height="20" rx="2" fill="#c3c6cd" />
      <rect x="28" y="26" width="6" height="10" rx="1" fill="#3b82f6" />
      <rect x="10" y="42" width="20" height="70" fill="#b5b8c0" />
      {[48, 58, 68, 78, 88, 98].map((y) => (
        <rect key={y} x="8" y={y} width="24" height="6" rx="1" fill="#17181c" />
      ))}
      <rect x="9" y="112" width="22" height="16" rx="2" fill="#d9dce3" />
      <rect x="13" y="128" width="14" height="22" rx="3" fill="#8d9098" />
    </svg>
  );
}
const PORTRAIT: Record<SideId, string> = { sith: bustSith, rebel: bustRebel };

/**
 * Tela de carregamento, "dois sabres": prepara as fontes e mostra um sabre de cada lado.
 * Acender um é escolher o lado; a lâmina do escolhido vira a barra de progresso enquanto o
 * caça daquele lado carrega, e no fim um corte na diagonal abre a tela para o site.
 */
export default function LoadingScreen({ onComplete }: Props) {
  const { choose, remembered, nameOf } = useSide();
  const { t, lang } = useLang();
  const rootRef = useRef<HTMLDivElement>(null);
  const bladeRefs = useRef<Record<SideId, HTMLDivElement | null>>({ sith: null, rebel: null });
  const saberRefs = useRef<Record<SideId, HTMLButtonElement | null>>({ sith: null, rebel: null });
  const slashRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const halfA = useRef<HTMLDivElement>(null);
  const halfB = useRef<HTMLDivElement>(null);
  const pickedRef = useRef<SideId | null>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const done = useRef(false);
  const prog = useRef({ v: 0 });
  const [phase, setPhase] = useState<Phase>('boot');
  const [picked, setPicked] = useState<SideId | null>(null);
  const [hover, setHover] = useState<SideId | null>(null);

  const render = useCallback(() => {
    // A lâmina do sabre escolhido é a barra de progresso.
    const blade = pickedRef.current ? bladeRefs.current[pickedRef.current] : null;
    if (blade) blade.style.transform = `scaleY(${prog.current.v / 100})`;
    if (pctRef.current) pctRef.current.textContent = String(Math.round(prog.current.v));
  }, []);

  const pick = useCallback(
    (s: SideId) => {
      if (done.current) return;
      const cfg = SIDES[s];
      choose(s);
      music.setSide(s);
      pickedRef.current = s;
      setPicked(s);
      // O sabre escolhido vai para o centro; o outro apaga.
      const el = saberRefs.current[s];
      if (el) {
        const box = el.getBoundingClientRect();
        gsap.to(el, { x: window.innerWidth / 2 - (box.left + box.width / 2), duration: prefersReducedMotion() ? 0.01 : 0.7, ease: 'power3.inOut' });
      }
      setPhase('tracking');
      Promise.all([
        preloadImage(PORTRAIT[s]),
        preloadModel(cfg.fighter.url, (p) => {
          const target = 42 + p * 0.5;
          if (target > prog.current.v) {
            gsap.to(prog.current, { v: target, duration: 0.35, ease: 'power1.out', onUpdate: render, overwrite: true });
          }
        }),
      ]).then(() => {
        if (done.current) return;
        done.current = true;
        const quick = prefersReducedMotion();
        // O corte: uma linha na diagonal da tela, e as duas metades se afastam.
        const angle = (-Math.atan2(window.innerHeight, window.innerWidth) * 180) / Math.PI;
        gsap.set(slashRef.current, { rotate: angle, scaleX: 0, autoAlpha: 1 });
        gsap
          .timeline({ onComplete })
          .to(prog.current, { v: 100, duration: 0.45, ease: 'power1.out', onUpdate: render, overwrite: true })
          .to(slashRef.current, { scaleX: 1, duration: quick ? 0.01 : 0.24, ease: 'power4.in' }, '+=0.15')
          .to(contentRef.current, { autoAlpha: 0, duration: quick ? 0.01 : 0.2 }, '<0.1')
          .to(slashRef.current, { autoAlpha: 0, duration: quick ? 0.01 : 0.35 }, '>')
          .to(halfA.current, { xPercent: -70, yPercent: -70, duration: quick ? 0.01 : 0.8, ease: 'power3.in' }, '<')
          .to(halfB.current, { xPercent: 70, yPercent: 70, duration: quick ? 0.01 : 0.8, ease: 'power3.in' }, '<');
      });
    },
    [choose, onComplete, render]
  );

  // Fase 1: fontes; depois a escolha (ou o lado já decidido ao "trocar de lado"). O retrato vem com o lado.
  useEffect(() => {
    let cancelled = false;
    const creep = gsap.to(prog.current, { v: 42, duration: 1.4, ease: 'power2.out', onUpdate: render });
    const minWait = new Promise((r) => setTimeout(r, prefersReducedMotion() ? 200 : 1200));
    Promise.all([preloadFonts(), minWait]).then(() => {
      if (cancelled) return;
      creep.kill();
      const auto = consumeAutoSide();
      if (auto) pick(auto);
      else setPhase('choose');
    });
    return () => {
      cancelled = true;
      creep.kill();
    };
  }, [pick, render]);

  // Barra volta a existir na fase de rastreio: repinta o valor atual.
  useEffect(() => {
    render();
  }, [phase, render]);

  const label = picked ? sideCopy(picked, lang).tracking : t('loading.preparing');

  return (
    <div ref={rootRef} className="fixed inset-0 z-[100] overflow-clip" aria-label={t('loading.aria')}>
      {/* Duas metades escuras: no fim, o corte as separa e revela o site */}
      <div ref={halfA} aria-hidden className="absolute inset-0 bg-sith-void" style={{ clipPath: 'polygon(0 0, 100.3% 0, 0 100.3%)' }} />
      <div ref={halfB} aria-hidden className="absolute inset-0 bg-sith-void" style={{ clipPath: 'polygon(100% -0.3%, 100% 100%, -0.3% 100%)' }} />

      <div ref={contentRef} className="absolute inset-0 flex flex-col items-center justify-center px-4">
        {/* A cor do sabre aceso tinge o lado dele da tela */}
        {ORDER.map((id) => (
          <div
            key={id}
            aria-hidden
            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
            style={{
              opacity: (picked ?? hover) === id ? 1 : 0,
              background: `radial-gradient(ellipse at ${picked === id ? '50%' : id === 'sith' ? '12%' : '88%'} 55%, ${SIDES[id].accent}40, transparent 62%)`,
            }}
          />
        ))}

        <div className="absolute top-6 flex justify-center">{phase === 'choose' && <LangSwitch size="md" />}</div>

        <div className="relative flex w-full max-w-4xl items-end justify-between gap-2 sm:gap-6">
          {ORDER.map((id, i) => {
            const s = SIDES[id];
            const name = nameOf(id);
            const mine = picked === id;
            const gone = picked !== null && !mine;
            // Lâmina: apagada até passar o mouse; depois do clique, ela é o progresso.
            const scale = mine ? prog.current.v / 100 : !gone && hover === id ? 1 : 0;
            return (
              <button
                key={id}
                ref={(el) => (saberRefs.current[id] = el)}
                type="button"
                disabled={phase !== 'choose'}
                className={`group relative flex w-[72px] shrink-0 flex-col items-center outline-none transition-opacity duration-500 sm:w-[170px] ${i === 0 ? 'order-1' : 'order-3'} ${gone ? 'opacity-0' : 'opacity-100'}`}
                onMouseEnter={() => setHover(id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(id)}
                onBlur={() => setHover(null)}
                onClick={() => pick(id)}
                aria-label={t('loading.enter', { side: name })}
              >
                <div className="relative h-[40vh] w-3 sm:h-[44vh] sm:w-[14px]">
                  <div
                    ref={(el) => (bladeRefs.current[id] = el)}
                    className="saber-blade absolute inset-x-0 bottom-0 h-full origin-bottom rounded-t-full"
                    style={{
                      transform: `scaleY(${scale})`,
                      transition: mine ? 'none' : 'transform 0.45s cubic-bezier(0.2, 0.9, 0.3, 1)',
                      background: `linear-gradient(90deg, ${s.accent}, #fff 32%, #fff 68%, ${s.accent})`,
                      boxShadow: `0 0 10px 2px ${s.accent}, 0 0 38px 10px ${s.accent}88, 0 0 90px 24px ${s.accent}44`,
                    }}
                  />
                </div>
                <div className="h-[110px] w-[30px] transition-transform duration-300 group-hover:-translate-y-1 group-focus-visible:-translate-y-1 sm:h-[172px] sm:w-[46px]">
                  <Hilt id={id} />
                </div>
                <div className={`mt-4 h-[88px] text-center transition-opacity duration-300 sm:h-[104px] ${picked ? 'opacity-0' : 'opacity-100'}`}>
                  <p className="font-mono text-[8px] uppercase tracking-[0.24em] sm:text-[9px] sm:tracking-[0.3em]" style={{ color: s.accent }}>
                    {t(id === 'sith' ? 'loading.kickerSith' : 'loading.kickerRebel')}
                  </p>
                  <p className="mt-1.5 font-display text-xl font-medium leading-tight tracking-tight text-sith-ink sm:text-3xl">{name}</p>
                  <p className="mt-1 h-3 font-mono text-[8px] uppercase tracking-[0.22em] text-sith-faint sm:text-[9px]">{remembered === id ? t('loading.last') : ''}</p>
                </div>
              </button>
            );
          })}

          {/* Centro: a pergunta e, depois da escolha, o progresso */}
          <div className="order-2 min-w-0 flex-1 self-center pb-24 text-center">
            {phase === 'choose' ? (
              <>
                <p className="eyebrow">{t('loading.before')}</p>
                <h2 className="mt-3 font-display text-3xl font-light leading-tight tracking-tight text-sith-ink sm:text-5xl">
                  {t('loading.choose')}
                  <span className="text-sith-crimson">.</span>
                </h2>
                <p className="mx-auto mt-3 hidden max-w-xs text-sm text-sith-muted sm:block">{t('loading.sub')}</p>
              </>
            ) : (
              <p className="absolute inset-x-0 -bottom-12 text-center font-pixel text-lg text-sith-muted sm:text-xl">
                {label}{' '}
                <span className="text-sith-ink">
                  <span ref={pctRef}>0</span>%
                </span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* A linha do corte */}
      <div ref={slashRef} aria-hidden className="pointer-events-none invisible absolute left-1/2 top-1/2 h-[3px] w-[160vmax] -translate-x-1/2 -translate-y-1/2 bg-white" style={{ boxShadow: `0 0 18px 4px ${picked ? SIDES[picked].accent : '#fff'}` }} />
    </div>
  );
}
