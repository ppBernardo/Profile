import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useLang } from '../i18n/LangContext';
import { useSide } from '../context/SideContext';
import { PROFILE } from '../data/profile';
import { prefersReducedMotion } from '../lib/scroll';
import { FLY_FROM, FLY_TO, GRID_FROM } from '../lib/hyper';

gsap.registerPlugin(ScrollTrigger);

const HyperScene = lazy(() => import('./HyperScene'));

const YEAR = new Date().getFullYear();
const WEEKS = 53;

interface Day {
  date: string;
  count: number;
  level: number;
}

interface ApiResponse {
  total: Record<string, number>;
  contributions: Day[];
}

/** Padrão determinístico usado quando a API do GitHub não responde. */
function fallbackDays(): { days: Day[]; total: number } {
  let s = 2026;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const start = new Date(YEAR, 0, 1);
  const days: Day[] = [];
  let total = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const weekend = d.getDay() === 0 || d.getDay() === 6;
    const r = rnd() * (weekend ? 0.55 : 1);
    const level = r < 0.42 ? 0 : r < 0.64 ? 1 : r < 0.82 ? 2 : r < 0.94 ? 3 : 4;
    const count = level === 0 ? 0 : level * 3 + Math.floor(rnd() * 5);
    total += count;
    days.push({ date: d.toISOString().slice(0, 10), count, level });
  }
  return { days, total };
}

function toGrid(days: Day[]): (Day | null)[] {
  const offset = new Date(`${YEAR}-01-01T00:00:00`).getDay();
  const cells: (Day | null)[] = Array.from({ length: WEEKS * 7 }, () => null);
  days.forEach((d, i) => {
    const idx = offset + i;
    if (idx < cells.length) cells[idx] = d;
  });
  return cells;
}

type Phase = 'intro' | 'fly' | 'grid';

/**
 * Commits, "hiperespaço": cada dia do ano é uma estrela. O scroll é o salto: a câmera atravessa
 * o ano de janeiro a dezembro, os meses passam como marcos com o total acumulado, e no fim as
 * estrelas se organizam na grade de contribuições do GitHub.
 */
export default function CommitsSection() {
  const { t, locale } = useLang();
  const { config } = useSide();
  const fmt = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const [days, setDays] = useState<Day[] | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [offline, setOffline] = useState(false);
  const [phase, setPhase] = useState<Phase>('intro');
  const [inView, setInView] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const reduced = prefersReducedMotion();

  const rootRef = useRef<HTMLElement>(null);
  const progress = useRef({ v: 0 });
  const monthRef = useRef<HTMLSpanElement>(null);
  const sofarRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const timeout = window.setTimeout(() => ctrl.abort(), 6000);
    fetch(`https://github-contributions-api.jogruber.de/v4/${PROFILE.githubUser}?y=${YEAR}`, {
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<ApiResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((json) => {
        const list = (json.contributions ?? []).filter((d) => d.date.startsWith(String(YEAR)));
        if (!list.length) throw new Error('vazio');
        setDays(list);
        setTotal(json.total?.[String(YEAR)] ?? list.reduce((a, d) => a + d.count, 0));
        setOffline(false);
      })
      .catch((err: unknown) => {
        // Abort do cleanup (StrictMode remonta o efeito) não é falha de rede.
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const fb = fallbackDays();
        setDays(fb.days);
        setTotal(fb.total);
        setOffline(true);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      window.clearTimeout(timeout);
      ctrl.abort();
    };
  }, []);

  // Total acumulado até cada dia, e o nome de cada mês no idioma atual.
  const running = useMemo(() => {
    let sum = 0;
    return (days ?? []).map((d) => (sum += d.count));
  }, [days]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, m) => new Date(YEAR, m, 1).toLocaleDateString(locale, { month: 'long' })), [locale]);
  const offset = useMemo(() => new Date(`${YEAR}-01-01T00:00:00`).getDay(), []);

  // A cena só anima enquanto a seção está na tela.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '100px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  // O scroll é o salto: escreve o progresso para a cena e atualiza o marco do mês.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduced || !days) return;
    const n = days.length;
    const st = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const p = self.progress;
        progress.current.v = p;
        setPhase(p < FLY_FROM ? 'intro' : p < GRID_FROM ? 'fly' : 'grid');
        const fly = Math.min(1, Math.max(0, (p - FLY_FROM) / (FLY_TO - FLY_FROM)));
        const day = Math.min(n - 1, Math.floor(fly * n));
        if (monthRef.current) monthRef.current.textContent = months[Number(days[day].date.slice(5, 7)) - 1];
        if (sofarRef.current) sofarRef.current.textContent = fmt.format(running[day] ?? 0);
        if (barRef.current) barRef.current.style.transform = `scaleX(${fly})`;
      },
    });
    return () => st.kill();
  }, [days, reduced, months, running, fmt]);

  const cells = useMemo(() => (days ? toGrid(days) : []), [days]);
  const tip = hovered !== null && days ? days[hovered] : null;

  // Movimento reduzido: a grade clássica, parada.
  if (reduced) {
    return (
      <section ref={rootRef} id="commits" className="relative bg-sith-void py-28 sm:py-36">
        <div className="mx-auto max-w-6xl px-5 text-center sm:px-8">
          <p className="eyebrow">{t('commits.eyebrow', { year: YEAR })}</p>
          <h2 className="mt-4 font-display text-5xl font-light tracking-tight text-sith-ink sm:text-6xl">
            {t('commits.title')}
            <span className="text-sith-crimson">.</span>
          </h2>
          <div className="mt-12 grid gap-[2px] sm:gap-[3px]" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))`, gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridAutoFlow: 'column' }}>
            {cells.map((d, i) => (
              <div key={i} className="cell" data-level={d ? d.level : 0} style={d ? undefined : { opacity: 0.25 }} title={d ? t('commits.day', { date: d.date, n: d.count }) : undefined} />
            ))}
          </div>
          <p className="mt-12 font-display text-8xl font-light leading-none text-sith-ink">{total !== null ? fmt.format(total) : '—'}</p>
          <p className="eyebrow mt-2">
            {t('commits.contribs', { year: YEAR })}
            {offline && t('commits.offline')}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section ref={rootRef} id="commits" className="relative bg-sith-void" style={{ height: '340vh' }}>
      <div className="sticky top-0 h-screen overflow-hidden">
        <div
          className="absolute inset-0"
          onPointerMove={(e) => {
            if (tipRef.current) tipRef.current.style.transform = `translate(${e.clientX + 14}px, ${e.clientY - 38}px)`;
          }}
        >
          {days && (
            <Suspense fallback={null}>
              <HyperScene days={days} offset={offset} accent={config.accent} progress={progress} active={inView} onHover={setHovered} />
            </Suspense>
          )}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgb(5_4_5/0.75)_100%)]" />

        {/* Abertura */}
        <div className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center transition-all duration-700 ${phase === 'intro' ? 'opacity-100' : 'scale-110 opacity-0'}`}>
          <p className="eyebrow !text-sith-crimson">{t('commits.eyebrow', { year: YEAR })}</p>
          <h2 className="mt-4 font-display text-5xl font-light tracking-tight text-sith-ink sm:text-7xl lg:text-8xl">
            {t('commits.title')}
            <span className="text-sith-crimson text-glow-crimson">.</span>
          </h2>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-sith-muted sm:text-base">{days ? t('commits.sub', { year: YEAR }) : t('commits.syncing')}</p>
          <p className="mt-8 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-faint">{t('commits.hint')} ↓</p>
        </div>

        {/* Salto: o mês que está passando e o total acumulado */}
        <div aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-[14vh] px-5 text-center transition-opacity duration-500 ${phase === 'fly' ? 'opacity-100' : 'opacity-0'}`}>
          <p className="font-display text-[15vw] font-light capitalize leading-none tracking-tight text-sith-ink/90 sm:text-[9vw]">
            <span ref={monthRef} />
          </p>
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.3em] text-sith-muted">
            <span ref={sofarRef} className="text-sith-crimson">0</span> {t('commits.sofar')}
          </p>
          <div className="mx-auto mt-5 h-px w-[min(60vw,420px)] bg-white/10">
            <span ref={barRef} className="block h-full origin-left bg-sith-crimson shadow-glow" style={{ transform: 'scaleX(0)' }} />
          </div>
          <p className="mt-2 flex justify-between font-mono text-[9px] uppercase tracking-[0.26em] text-sith-faint" style={{ width: 'min(60vw,420px)', marginInline: 'auto' }}>
            <span>{months[0].slice(0, 3)}</span>
            <span>{months[11].slice(0, 3)}</span>
          </p>
        </div>

        {/* Chegada: a grade montada e o total do ano */}
        <div className={`pointer-events-none absolute inset-x-0 top-24 px-5 text-center transition-all duration-700 sm:top-28 ${phase === 'grid' ? 'opacity-100' : '-translate-y-4 opacity-0'}`}>
          <p className="eyebrow !text-sith-crimson">{t('commits.eyebrow', { year: YEAR })}</p>
        </div>
        <div className={`pointer-events-none absolute inset-x-0 bottom-[7vh] px-5 text-center transition-all delay-300 duration-700 ${phase === 'grid' ? 'opacity-100' : 'translate-y-6 opacity-0 !delay-0'}`}>
          <p className="font-display text-[clamp(56px,10vw,120px)] font-light leading-none tracking-tight text-sith-ink">{total !== null ? fmt.format(total) : '—'}</p>
          <p className="eyebrow mt-2">
            {t('commits.contribs', { year: YEAR })}
            {offline && t('commits.offline')}
          </p>
        </div>

        {/* Leitura da estrela sob o ponteiro, com a grade montada */}
        <div
          ref={tipRef}
          className={`pointer-events-none fixed left-0 top-0 z-10 whitespace-nowrap border border-sith-crimson bg-sith-void/90 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-sith-ink transition-opacity duration-150 ${
            tip && phase === 'grid' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {tip ? t('commits.day', { date: new Date(`${tip.date}T00:00:00`).toLocaleDateString(locale, { day: '2-digit', month: 'short' }), n: tip.count }) : ''}
        </div>
      </div>
    </section>
  );
}
