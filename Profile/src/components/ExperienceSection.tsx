import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowLeft, ArrowRight, Calendar, MapPin } from 'lucide-react';
import { useLang } from '../i18n/LangContext';
import { useSide } from '../context/SideContext';
import { SIDES } from '../data/sides';
import { getLenis, prefersReducedMotion } from '../lib/scroll';
import { CROSS, STOP, type TrenchState } from '../lib/trench';
import type { Experience } from '../data/profile';

gsap.registerPlugin(ScrollTrigger);

const TrenchScene = lazy(() => import('./TrenchScene'));

/** Quanto de scroll cada missão ocupa, em % da altura da tela (menos = troca mais rápida). */
const STEP = 50;

/** Curva das viagens automáticas (clique num ano, setas, ímã): sai e chega devagar. */
const glide = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type T = (k: string, v?: Record<string, string | number>) => string;

function MissionCard({ exp, i, total, t }: { exp: Experience; i: number; total: number; t: T }) {
  return (
    <>
      <div data-in className="flex flex-wrap items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-[0.3em]">
        <span className="text-sith-faint">
          {t('exp.mission', { n: String(i + 1).padStart(2, '0') })} / {String(total).padStart(2, '0')}
        </span>
        {exp.current && (
          <span className="flex items-center gap-1.5 text-sith-crimson">
            <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson" />
            {t('exp.current')}
          </span>
        )}
      </div>
      <p data-in className="mt-3 font-display text-5xl font-light leading-none tracking-tight text-sith-crimson text-glow-crimson sm:text-6xl">
        {exp.year}
      </p>
      <h3 data-in className="mt-3 font-display text-3xl font-medium leading-tight text-sith-ink sm:text-[34px]">
        {exp.company}
      </h3>
      <p data-in className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sith-crimson/80">
        {exp.role}
      </p>
      <div data-in className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.16em] text-sith-faint">
        <span>{exp.period}</span>
        <span className="flex items-center gap-1">
          <MapPin size={11} /> {exp.location}
        </span>
        <span className="flex items-center gap-1">
          <Calendar size={11} /> {exp.duration}
        </span>
      </div>
      <p data-in className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-sith-muted lg:mt-4 lg:line-clamp-none">
        {exp.summary}
      </p>
      {exp.highlights && (
        <ul data-in className="mt-3 space-y-1.5">
          {exp.highlights.map((h, hi) => (
            // No celular cabem dois destaques, sem rolagem interna (ela prendia o dedo no painel).
            <li key={h} className={`gap-2 text-[12px] leading-relaxed text-sith-muted ${hi > 1 ? 'hidden lg:flex' : 'flex'}`}>
              <span className="mt-[7px] h-1 w-1 shrink-0 bg-sith-crimson" aria-hidden />
              <span>{h}</span>
            </li>
          ))}
        </ul>
      )}
      <div data-in className="mt-4 flex flex-wrap gap-1.5 border-t border-sith-line pt-3">
        {exp.technologies.map((tech) => (
          <span key={tech} className="border border-sith-line px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] text-sith-muted">
            {tech}
          </span>
        ))}
      </div>
    </>
  );
}

/**
 * Campanhas, "corrida na trincheira": a carreira é o ataque à Estrela da Morte. A nave mergulha
 * na estação, voa pela trincheira e cada missão é um portal luminoso; ao cruzá-lo o tempo
 * desacelera e o painel abre como computador de mira. No fim, o torpedo entra no duto e a
 * estação explode em partículas que formam o texto de encerramento.
 */
export default function ExperienceSection() {
  const { t, experiences, lang } = useLang();
  const { config } = useSide();
  // Resistência ataca a estação; o Império a defende.
  const attack = config.id === 'rebel';
  const rootRef = useRef<HTMLElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLSpanElement>(null);
  const state = useRef<TrenchState>({ u: 0, px: 0, py: 0 });
  const [active, setActive] = useState(-1);
  const [locked, setLocked] = useState(false);
  // Último painel aberto: continua na tela, apagando, enquanto a nave voa para o próximo.
  const [card, setCard] = useState(-1);
  // Até quando uma viagem automática está em curso: o ímã não interfere nesse intervalo.
  const travelUntil = useRef(0);
  const [inView, setInView] = useState(false);
  const [near, setNear] = useState(false);
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024);
  const reduced = prefersReducedMotion();

  // A história em ordem cronológica: da primeira missão até a atual.
  const chapters = useMemo(() => [...experiences].reverse(), [experiences]);
  const n = chapters.length;
  const lines = useMemo(() => [t('exp.nextA'), t('exp.nextB')], [t]);

  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // O modelo é pesado: só começa a baixar quando a seção se aproxima; só anima quando está na tela.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced) return;
    const view = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '100px 0px' });
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '150% 0px' });
    view.observe(el);
    load.observe(el);
    return () => {
      view.disconnect();
      load.disconnect();
    };
  }, [reduced]);

  useEffect(() => {
    if (reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      state.current.px = (e.clientX / window.innerWidth) * 2 - 1;
      state.current.py = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [reduced]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;
    const st = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const u = Math.min(n + 1.999, self.progress * (n + 2));
        state.current.u = u;
        // -1 mergulho · 0…n-1 missões · n torpedo e explosão.
        const idx = Math.floor(u) - 1;
        setActive(idx);
        // Painel abre quando a nave cruza o portal e o tempo desacelera.
        setLocked(idx >= 0 && idx < n && u - Math.floor(u) >= CROSS * 0.92);
        if (rangeRef.current) rangeRef.current.textContent = String(Math.max(0, Math.round((n + 1.1 - u) * 1450))).padStart(5, '0');
      },
    });
    return () => st.kill();
  }, [n, reduced, lang]);

  useEffect(() => {
    if (locked && active >= 0 && active < n) setCard(active);
  }, [locked, active, n]);

  /** Pontos de parada: cada missão com o painel aberto e, por último, o encerramento. */
  const stopOf = useCallback((i: number) => (i >= n ? n + 1.96 : i + 1 + STOP), [n]);

  const scrollToU = useCallback(
    (u: number, duration = 1.1) => {
      const root = rootRef.current;
      if (!root) return;
      const top = root.getBoundingClientRect().top + window.scrollY;
      const span = root.offsetHeight - window.innerHeight;
      const y = top + (u / (n + 2)) * span;
      travelUntil.current = performance.now() + duration * 1000 + 80;
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(y, { duration, easing: glide });
      else window.scrollTo({ top: y, behavior: 'smooth' });
    },
    [n]
  );

  /** Pula para a missão i (i = n é o encerramento). */
  const goTo = useCallback((i: number) => scrollToU(stopOf(Math.max(0, Math.min(n, i))), i >= n ? 2.4 : 1.5), [n, scrollToU, stopOf]);

  // Ímã: quando o scroll para no meio de um trecho, desliza sozinho até a parada mais próxima.
  useEffect(() => {
    if (reduced) return;
    let timer: number | undefined;
    // No toque o scroll tem inércia própria: puxar a página nesse momento briga com o dedo.
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const settle = () => {
      // A curva suave começa devagar: sem esta espera o ímã acharia que o scroll parou e puxaria de volta.
      const wait = travelUntil.current - performance.now();
      if (wait > 0) {
        timer = window.setTimeout(settle, wait + 20);
        return;
      }
      const u = state.current.u;
      // No mergulho não puxa: deixa entrar e sair da seção livremente.
      if (u < 0.55) return;
      let best = 0;
      for (let i = 1; i <= n; i++) if (Math.abs(stopOf(i) - u) < Math.abs(stopOf(best) - u)) best = i;
      const dist = Math.abs(stopOf(best) - u);
      // Quanto mais longe da parada, mais tempo para chegar: nunca dá um puxão.
      if (dist > 0.04 && dist < 0.6) scrollToU(stopOf(best), 0.7 + dist * 1.1);
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(settle, 130);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, [n, reduced, scrollToU, stopOf]);

  // Setas do teclado trocam de missão enquanto a seção está na tela.
  useEffect(() => {
    if (reduced || !inView) return;
    const onKey = (e: KeyboardEvent) => {
      const u = state.current.u;
      if (u <= 0 || u >= n + 1.999) return;
      const idx = Math.min(n, Math.floor(u) - 1);
      if (e.key === 'ArrowRight') goTo(idx + 1);
      else if (e.key === 'ArrowLeft') goTo(idx - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo, inView, n, reduced]);

  // Movimento reduzido: a mesma história, como lista estática.
  if (reduced) {
    return (
      <section ref={rootRef} id="campanhas" className="relative bg-sith-void py-28">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <p className="eyebrow !text-sith-crimson">{t('exp.eyebrow')}</p>
          <h2 className="mt-4 font-display text-6xl font-light text-sith-ink">
            {t('exp.title')}
            <span className="text-sith-crimson">.</span>
          </h2>
          <p className="mt-4 text-sm text-sith-muted">{t('exp.sub')}</p>
          <div className="mt-12 space-y-6">
            {chapters.map((exp, i) => (
              <article key={`${exp.company}-${exp.period}`} className="panel relative p-6">
                <MissionCard exp={exp} i={i} total={n} t={t} />
              </article>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const exp = active >= 0 && active < n && locked ? chapters[active] : null;
  const intro = active < 0;
  const outro = active >= n;

  return (
    <section ref={rootRef} id="campanhas" className="relative bg-sith-void" style={{ height: `${(n + 2) * (compact ? 36 : STEP) + 100}vh` }}>
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="absolute inset-0">
          {near && (
            <Suspense fallback={null}>
              <TrenchScene accent={config.accent} model={config.fighter} enemy={SIDES[attack ? 'sith' : 'rebel'].fighter} attack={attack} count={n} lines={lines} state={state} fade={fadeRef} flash={flashRef} compact={compact} active={inView} />
            </Suspense>
          )}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_50%,transparent_40%,rgb(5_4_5/0.8)_100%)]" />

        {/* Cortes: escuro ao entrar na trincheira, branco na explosão (opacidade escrita pela cena) */}
        <div ref={fadeRef} aria-hidden className="pointer-events-none absolute inset-0 bg-sith-void opacity-0" />
        <div ref={flashRef} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />

        {/* Abertura */}
        <div
          className={`pointer-events-none absolute inset-0 flex items-end px-5 pb-28 transition-all duration-700 sm:px-8 lg:items-center lg:px-[7vw] lg:pb-0 ${
            intro ? 'opacity-100' : '-translate-y-6 opacity-0'
          }`}
        >
          <div className="max-w-xl">
            <p className="eyebrow !text-sith-crimson">{t('exp.eyebrow')}</p>
            <h2 className="mt-4 font-display text-[18vw] font-light leading-[0.9] tracking-tight text-sith-ink sm:text-8xl lg:text-[8.5rem]">
              {t('exp.title')}
              <span className="text-sith-crimson text-glow-crimson">.</span>
            </h2>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-sith-muted sm:text-base">
              {t('exp.sub')} {t('exp.hint')}
            </p>
            <p className="mt-6 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-faint">
              {chapters[0]?.year} <span className="inline-block h-px w-16 bg-sith-crimson" /> {chapters[n - 1]?.year} ↓
            </p>
          </div>
        </div>

        {/* Painel da missão, quando a nave chega */}
        {card >= 0 && card < n && (
          <div className={`pointer-events-none absolute inset-x-0 bottom-0 transition-[opacity,transform] duration-500 ease-out ${exp ? 'opacity-100' : '-translate-x-4 opacity-0'} px-4 pb-[76px] sm:px-8 sm:pb-24 lg:inset-y-0 lg:left-[5vw] lg:right-auto lg:flex lg:w-[min(36vw,520px)] lg:items-center lg:px-0 lg:pb-0`}>
            <article key={card} className={`panel-in panel relative ${exp ? 'pointer-events-auto' : ''} max-h-[54svh] overflow-hidden p-4 backdrop-blur-md sm:p-7 lg:max-h-[78vh] lg:overflow-y-auto`}>
              <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sith-crimson to-transparent" />
              <MissionCard exp={chapters[card]} i={card} total={n} t={t} />
            </article>
          </div>
        )}

        {/* Computador de mira, no alto: estado do alvo e distância até o duto */}
        <div aria-hidden className={`pointer-events-none absolute left-1/2 top-24 -translate-x-1/2 text-center font-mono uppercase transition-opacity duration-300 ${intro || outro ? 'opacity-0' : 'opacity-100'}`}>
          <p className={`whitespace-nowrap text-[10px] tracking-[0.4em] ${locked ? 'text-sith-crimson text-glow-crimson' : 'text-sith-ink/70'}`}>{attack ? (locked ? t('exp.inSight') : t('exp.approach')) : locked ? t('exp.secured', { n: String(active + 1).padStart(2, '0') }) : t('exp.chase')}</p>
          <p className="mt-2 whitespace-nowrap text-[9px] tracking-[0.3em] text-sith-faint">
            {attack ? (
              <>
                {t('exp.range')} <span ref={rangeRef} className="text-sith-ink">00000</span> m
              </>
            ) : (
              <>
                {t('exp.kills')}{' '}
                <span className="text-sith-ink">
                  {String(Math.max(0, active + (locked ? 1 : 0))).padStart(2, '0')} / {String(n).padStart(2, '0')}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Encerramento: o texto é desenhado pelas partículas; aqui fica a versão acessível e o apoio */}
        <div className={`pointer-events-none absolute inset-x-0 bottom-24 px-5 text-center transition-all delay-500 duration-700 sm:bottom-28 ${outro ? 'opacity-100' : 'translate-y-6 opacity-0 !delay-0'}`}>
          <p className="sr-only">
            {t('exp.nextA')} {t('exp.nextB')}
          </p>
          <p className="eyebrow !text-sith-crimson">{t(attack ? 'exp.outroEyebrow' : 'exp.outroEyebrowSith', { count: String(n) })}</p>
          <p className="mx-auto mt-3 max-w-md text-sm text-sith-muted">{t('exp.outroSub')}</p>
        </div>

        {/* Navegação entre missões: setas, anos clicáveis e teclado (← →) */}
        <nav aria-label={t('exp.map')} className='absolute inset-x-0 bottom-4 flex justify-center px-3 sm:bottom-6'>
          <div className='flex items-center gap-1.5 border border-sith-line bg-sith-void/80 p-1.5 backdrop-blur-md sm:gap-2 sm:p-2'>
            <button
              type='button'
              onClick={() => goTo(active - 1)}
              disabled={active <= 0}
              aria-label={t('exp.prevMission')}
              className='flex h-9 w-9 items-center justify-center border border-sith-line text-sith-ink transition-colors hover:border-sith-crimson hover:text-sith-crimson disabled:opacity-30 sm:h-10 sm:w-10'
            >
              <ArrowLeft size={16} />
            </button>
            {chapters.map((c, i) => (
              <button
                key={`${c.company}-${c.period}`}
                type='button'
                onClick={() => goTo(i)}
                aria-label={t('exp.jump', { company: c.company })}
                aria-current={i === active ? 'step' : undefined}
                title={`${c.year} · ${c.company}`}
                className={`flex h-9 min-w-9 items-center justify-center border px-1.5 font-mono text-[10px] tracking-[0.08em] transition-all duration-300 sm:h-10 sm:min-w-12 sm:text-[11px] ${
                  i === active
                    ? 'border-sith-crimson bg-sith-crimson text-white shadow-glow'
                    : i < active
                      ? 'border-sith-crimson/60 text-sith-crimson hover:bg-sith-crimson/15'
                      : 'border-sith-line text-sith-muted hover:border-sith-crimson hover:text-sith-ink'
                }`}
              >
                <span className='sm:hidden'>{c.year.slice(2)}</span>
                <span className='hidden sm:inline'>{c.year}</span>
              </button>
            ))}
            <button
              type='button'
              onClick={() => goTo(active + 1)}
              disabled={active >= n}
              aria-label={t('exp.nextMission')}
              className='flex h-9 w-9 items-center justify-center border border-sith-crimson bg-sith-crimson/15 text-sith-ink transition-colors hover:bg-sith-crimson hover:text-white disabled:opacity-30 sm:h-10 sm:w-10'
            >
              <ArrowRight size={16} />
            </button>
          </div>
        </nav>
      </div>
    </section>
  );
}
