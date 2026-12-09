import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Hologram from './Hologram';
import Typed from './Typed';
import bustSith from '../../imgs/busto-sith.png';
import bustRebel from '../../imgs/busto-rebel.png';
import { useLang } from '../i18n/LangContext';
import { useSide } from '../context/SideContext';
import { PROFILE } from '../data/profile';
import { getLenis, prefersReducedMotion } from '../lib/scroll';

gsap.registerPlugin(ScrollTrigger);

const LAYERS = 3;

/**
 * Sobre, "holograma de identificação": o busto projetado de um lado e a ficha do outro, em três
 * camadas que o scroll troca: identidade, ofício e registro.
 */
export default function AboutSection() {
  const { t, profile, dossier } = useLang();
  const { config } = useSide();
  const reduced = prefersReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [layer, setLayer] = useState(0);
  const bust = config.id === 'rebel' ? bustRebel : bustSith;
  const names = [t('about.layer1'), t('about.layer2'), t('about.layer3')];

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;
    const st = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        setLayer(Math.min(LAYERS - 1, Math.floor(self.progress * LAYERS)));
        if (barRef.current) barRef.current.style.transform = `scaleY(${self.progress})`;
      },
    });
    return () => st.kill();
  }, [reduced]);

  // O holograma inclina com o ponteiro.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      stage.style.setProperty('--ry', `${((e.clientX / window.innerWidth) * 2 - 1) * 10}deg`);
      stage.style.setProperty('--rx', `${-((e.clientY / window.innerHeight) * 2 - 1) * 6}deg`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [reduced]);

  const goTo = (i: number) => {
    const root = rootRef.current;
    if (!root) return;
    const top = root.getBoundingClientRect().top + window.scrollY;
    const span = root.offsetHeight - window.innerHeight;
    const y = top + ((i + 0.5) / LAYERS) * span;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 1.1 });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  };

  const identity = (
    <>
      <p className="font-display text-3xl font-medium tracking-tight text-sith-ink sm:text-4xl">
        <Typed text={PROFILE.fullName} />
      </p>
      <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.2em] text-sith-crimson">{profile.role}</p>
      <p className="mt-6 font-display text-xl font-light italic leading-snug text-sith-ink/90 sm:text-2xl">“{profile.quote}”</p>
      <p className="mt-5 text-[14px] leading-relaxed text-sith-muted sm:text-[15px]">{profile.bio[0]}</p>
    </>
  );
  const craft = (
    <>
      <p className="font-display text-3xl font-medium tracking-tight text-sith-ink sm:text-4xl">
        <Typed text={t('about.craft')} />
      </p>
      <p className="mt-6 text-[14px] leading-relaxed text-sith-muted sm:text-[15px]">{profile.bio[1]}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {PROFILE.tags.map((tag) => (
          <span key={tag} className="border border-sith-line px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-sith-muted transition-colors hover:border-sith-crimson/50 hover:text-sith-ink">
            {tag}
          </span>
        ))}
      </div>
    </>
  );
  const record = (
    <>
      <p className="font-display text-3xl font-medium tracking-tight text-sith-ink sm:text-4xl">
        <Typed text={t('about.dossier')} />
      </p>
      <dl className="mt-5 divide-y divide-sith-line border-y border-sith-line">
        {dossier.map((row) => (
          <div key={row.k} className="grid grid-cols-[92px_1fr] gap-4 py-2.5 sm:grid-cols-[124px_1fr] sm:py-3">
            <dt className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.2em] text-sith-faint">{row.k}</dt>
            <dd>
              <p className="text-[13px] leading-snug text-sith-ink sm:text-sm">{row.v}</p>
              <p className="mt-0.5 font-mono text-[10px] leading-relaxed tracking-[0.1em] text-sith-crimson/70">{row.s}</p>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sith-muted">
        <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson" />
        {t('about.available')}
      </p>
    </>
  );
  const panels = [identity, craft, record];

  const heading = (
    <>
      <p className="eyebrow">{t('about.eyebrow')}</p>
      <h2 className="mt-3 font-display text-4xl font-light leading-[0.95] tracking-tight text-sith-ink sm:text-5xl lg:text-6xl">
        {t('about.title1')} <span className="italic text-sith-crimson text-glow-crimson">{t('about.title2')}</span>
      </h2>
    </>
  );

  // Movimento reduzido: o busto parado e as três camadas em sequência.
  if (reduced) {
    return (
      <section ref={rootRef} id="sobre" className="relative bg-sith-void py-28 sm:py-36">
        <div className="mx-auto max-w-3xl px-6 sm:px-8">
          {heading}
          <img src={bust} alt={PROFILE.fullName} className="mx-auto mt-10 h-72 object-contain" />
          <div className="mt-10 space-y-12">
            {panels.map((panel, i) => (
              <div key={i}>{panel}</div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section ref={rootRef} id="sobre" className="relative bg-sith-void" style={{ height: `${LAYERS * 85 + 100}vh` }}>
      <div ref={stageRef} className="sticky top-0 flex h-screen flex-col overflow-hidden px-5 pb-6 pt-20 sm:px-8 lg:flex-row lg:items-center lg:gap-[6vw] lg:px-[7vw] lg:pb-0 lg:pt-16">
        <div aria-hidden className="pointer-events-none absolute -left-40 top-1/4 h-[70vh] w-[70vh] rounded-full opacity-40" style={{ background: 'radial-gradient(circle, rgb(var(--c-blood) / 0.35), transparent 65%)' }} />

        {/* Holograma */}
        <div className="relative flex h-[30vh] shrink-0 flex-col items-center lg:h-[72vh] lg:w-[38%]">
          <div className="min-h-0 flex-1">
            <Hologram src={bust} buildKey={layer} alt={PROFILE.fullName} />
          </div>
          <p aria-hidden className="mt-[9%] hidden font-mono text-[9px] uppercase tracking-[0.3em] text-sith-faint lg:block">
            {t('about.scan')} · <span className="text-sith-crimson">{names[layer]}</span>
          </p>
        </div>

        {/* Ficha */}
        <div className="relative mt-8 min-h-0 flex-1 lg:mt-0">
          <div className="hidden lg:block">{heading}</div>
          <div className="mt-0 flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.28em] text-sith-faint lg:mt-8">
            <span>
              {t('about.file')} {String(layer + 1).padStart(2, '0')} / {String(LAYERS).padStart(2, '0')}
            </span>
            <span className="h-px flex-1 bg-sith-line" />
            {names.map((name, i) => (
              <button
                key={name}
                type="button"
                onClick={() => goTo(i)}
                aria-current={i === layer ? 'step' : undefined}
                className={`border px-2 py-1 transition-colors ${i === layer ? 'border-sith-crimson bg-sith-crimson/15 text-sith-ink' : 'border-sith-line hover:border-sith-crimson hover:text-sith-ink'}`}
              >
                {name}
              </button>
            ))}
          </div>
          <div key={layer} className="panel-in mt-5 max-h-[44vh] overflow-y-auto pr-1 lg:max-h-none lg:min-h-[46vh] lg:overflow-visible">
            {panels[layer]}
          </div>
        </div>

        {/* Progresso da leitura */}
        <div aria-hidden className="absolute right-3 top-1/2 hidden h-40 w-px -translate-y-1/2 bg-sith-line lg:block">
          <span ref={barRef} className="block h-full w-full origin-top bg-sith-crimson" style={{ transform: 'scaleY(0)' }} />
        </div>
      </div>

    </section>
  );
}
