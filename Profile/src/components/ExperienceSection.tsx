import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Calendar, MapPin } from 'lucide-react';
import { useLang } from '../i18n/LangContext';
import { useSide } from '../context/SideContext';
import { prefersReducedMotion } from '../lib/scroll';
import type { JourneyState } from './JourneyScene';

gsap.registerPlugin(ScrollTrigger);

const JourneyScene = lazy(() => import('./JourneyScene'));

/**
 * Registro de missões: a carreira contada como uma viagem, da primeira missão até a atual.
 * O caça do lado escolhido (TIE Fighter ou X-wing) fica grudado na tela (sticky) e voa do lado oposto a cada capítulo,
 * reagindo ao scroll e ao mouse, enquanto os capítulos passam por cima em rolagem normal.
 */
export default function ExperienceSection() {
  const { t, experiences, lang } = useLang();
  const { config } = useSide();
  const rootRef = useRef<HTMLElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const state = useRef<JourneyState>({ side: 0, progress: 0, velocity: 0, px: 0, py: 0 });
  const [active, setActive] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024);
  const reduced = prefersReducedMotion();

  // A história é contada na ordem em que aconteceu: da primeira missão até a atual.
  const chapters = useMemo(() => [...experiences].reverse(), [experiences]);

  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth < 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // A cena 3D só renderiza quadros enquanto a seção está perto da tela.
  useEffect(() => {
    const el = rootRef.current!;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { rootMargin: '150px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
    const root = rootRef.current!;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);

      // Progresso e velocidade do scroll alimentam a nave e a linha da rota.
      ScrollTrigger.create({
        trigger: root,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          state.current.progress = self.progress;
          state.current.velocity = reduced ? 0 : gsap.utils.clamp(-1, 1, self.getVelocity() / 2500);
        },
      });
      ScrollTrigger.create({
        trigger: q('[data-chapters]')[0],
        start: 'top 60%',
        end: 'bottom 60%',
        onUpdate: (self) => {
          if (lineRef.current) lineRef.current.style.transform = `scaleY(${self.progress})`;
        },
      });

      // Cada capítulo, ao chegar ao meio da tela, chama a nave para o lado oposto.
      q('[data-chapter]').forEach((el, i) => {
        const side = i % 2 === 0 ? 1 : -1;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 62%',
          end: 'bottom 62%',
          onToggle: (self) => {
            if (!self.isActive) return;
            state.current.side = side;
            setCurrent(i);
          },
        });
      });
      ScrollTrigger.create({
        trigger: q('[data-intro]')[0],
        start: 'top 62%',
        end: 'bottom 62%',
        onToggle: (self) => {
          if (!self.isActive) return;
          state.current.side = compact ? 0 : 1;
          setCurrent(-1);
        },
      });
      ScrollTrigger.create({
        trigger: q('[data-outro]')[0],
        start: 'top 62%',
        end: 'bottom top',
        onToggle: (self) => {
          if (!self.isActive) return;
          state.current.side = compact ? 0 : 1;
          setCurrent(chapters.length);
        },
      });

      if (reduced) return;

      // Abertura: título sobe de dentro da máscara.
      gsap.from(q('[data-intro-line] > span'), {
        yPercent: 110,
        duration: 1.2,
        ease: 'expo.out',
        stagger: 0.12,
        scrollTrigger: { trigger: q('[data-intro]')[0], start: 'top 70%', once: true },
      });
      gsap.from(q('[data-intro-fade]'), {
        y: 24,
        autoAlpha: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.1,
        delay: 0.3,
        scrollTrigger: { trigger: q('[data-intro]')[0], start: 'top 70%', once: true },
      });

      q('[data-chapter]').forEach((el, i) => {
        const dir = i % 2 === 0 ? -1 : 1;
        // Ano gigante atravessa o capítulo em parallax.
        gsap.fromTo(
          el.querySelector('[data-year]'),
          { yPercent: 35, xPercent: dir * 8 },
          { yPercent: -35, xPercent: dir * -8, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 } }
        );
        // Cartão abre como cortina vindo do lado e o conteúdo entra em cascata.
        const tl = gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 72%', once: true } });
        tl.fromTo(
          el.querySelector('[data-card]'),
          { clipPath: dir < 0 ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)', x: dir * 60 },
          { clipPath: 'inset(0% 0% 0% 0%)', x: 0, duration: 1.1, ease: 'power4.out' }
        )
          .from(el.querySelectorAll('[data-in]'), { y: 26, autoAlpha: 0, duration: 0.6, ease: 'power3.out', stagger: 0.06 }, 0.3)
          .from(el.querySelectorAll('[data-tech]'), { y: 12, autoAlpha: 0, scale: 0.85, duration: 0.4, ease: 'back.out(2)', stagger: 0.03 }, 0.7)
          .from(el.querySelector('[data-node]'), { scale: 0, duration: 0.5, ease: 'back.out(3)' }, 0.1);
      });

      gsap.from(q('[data-outro] > *'), {
        y: 40,
        autoAlpha: 0,
        duration: 0.9,
        ease: 'power3.out',
        stagger: 0.12,
        scrollTrigger: { trigger: q('[data-outro]')[0], start: 'top 75%', once: true },
      });
    }, root);
    return () => ctx.revert();
  }, [lang, reduced, compact, chapters.length]);

  const total = chapters.length;

  return (
    <section ref={rootRef} id="campanhas" className="relative bg-sith-void">
      <div className="pointer-events-none absolute inset-x-0 top-0 hairline" />

      {/* Caça: fica grudado na tela enquanto a história rola por cima */}
      <div className="pointer-events-none sticky top-0 z-0 h-screen overflow-hidden">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_55%,rgb(var(--c-crimson)/0.10),transparent_70%)]" />
        <div className="absolute inset-0 opacity-70 lg:opacity-100">
          <Suspense fallback={null}>
            <JourneyScene accent={config.accent} model={config.fighter} state={state} active={active} compact={compact} />
          </Suspense>
        </div>
        {/* Contador da missão em foco */}
        <p className="absolute bottom-6 left-5 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-faint sm:left-8">
          <span className="text-sith-crimson">{String(Math.min(Math.max(current + 1, 0), total)).padStart(2, '0')}</span> / {String(total).padStart(2, '0')} ·{' '}
          {t('exp.eyebrow')}
        </p>
      </div>

      <div className="relative z-10 -mt-[100vh]">
        {/* Abertura */}
        <div data-intro className="mx-auto flex min-h-screen max-w-7xl flex-col justify-end px-5 pb-24 sm:px-8 lg:justify-center lg:pb-0">
          <div className="max-w-2xl">
            <p data-intro-fade className="eyebrow !text-sith-crimson">
              {t('exp.eyebrow')}
            </p>
            <h2 className="mt-4 font-display text-[16vw] font-light leading-[0.9] tracking-tight text-sith-ink sm:text-8xl lg:text-[9rem]">
              <span data-intro-line className="block overflow-hidden pb-[0.12em]">
                <span className="block">
                  {t('exp.title')}
                  <span className="text-sith-crimson text-glow-crimson">.</span>
                </span>
              </span>
            </h2>
            <p data-intro-fade className="mt-6 max-w-md text-sm leading-relaxed text-sith-muted sm:text-base">
              {t('exp.sub')} {t('exp.hint')}
            </p>
            <p data-intro-fade className="mt-8 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-faint">
              {chapters[0]?.year} <span className="inline-block h-px w-16 bg-sith-crimson" /> {chapters[total - 1]?.year} ↓
            </p>
          </div>
        </div>

        {/* Capítulos */}
        <div data-chapters className="relative mx-auto max-w-7xl px-5 sm:px-8">
          {/* Linha da rota */}
          <span aria-hidden className="absolute bottom-0 left-5 top-0 w-px bg-white/10 sm:left-8 lg:left-1/2">
            <span ref={lineRef} className="absolute inset-0 origin-top bg-sith-crimson shadow-glow" style={{ transform: 'scaleY(0)' }} />
          </span>

          {chapters.map((exp, i) => {
            const left = i % 2 === 0;
            const on = current === i;
            return (
              <article
                key={`${exp.company}-${exp.period}`}
                data-chapter
                className={`relative flex min-h-[92vh] items-center py-16 pl-8 lg:pl-0 ${left ? 'lg:justify-start' : 'lg:justify-end'}`}
              >
                {/* Ano gigante ao fundo */}
                <span
                  data-year
                  aria-hidden
                  className={`pointer-events-none absolute top-1/2 -translate-y-1/2 select-none font-display text-[38vw] font-light leading-none text-sith-crimson/[0.07] lg:text-[22vw] ${
                    left ? 'right-0 lg:right-[4%]' : 'left-4 lg:left-[4%]'
                  }`}
                >
                  {exp.year}
                </span>

                {/* Nó na linha da rota */}
                <span
                  data-node
                  aria-hidden
                  className={`absolute left-0 top-1/2 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition-colors duration-500 lg:left-1/2 ${
                    on ? 'border-sith-crimson bg-sith-crimson shadow-glow' : 'border-sith-crimson/60 bg-sith-void'
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-white' : 'bg-sith-crimson'}`} />
                </span>

                <div data-card className={`panel relative w-full p-6 backdrop-blur-md sm:p-8 lg:w-[46%] ${left ? 'lg:mr-auto' : 'lg:ml-auto'}`}>
                  <div
                    aria-hidden
                    className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent transition-all duration-700 ${on ? 'via-sith-crimson' : 'via-sith-crimson/0'}`}
                  />
                  <div data-in className="flex flex-wrap items-center justify-between gap-3 font-mono text-[9px] uppercase tracking-[0.3em]">
                    <span className="text-sith-faint">{t('exp.mission', { n: String(i + 1).padStart(2, '0') })}</span>
                    {exp.current && (
                      <span className="flex items-center gap-1.5 text-sith-crimson">
                        <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson" />
                        {t('exp.current')}
                      </span>
                    )}
                  </div>

                  <p data-in className="mt-4 font-display text-6xl font-light leading-none tracking-tight text-sith-crimson text-glow-crimson sm:text-7xl">
                    {exp.year}
                  </p>
                  <h3 data-in className="mt-4 font-display text-3xl font-medium leading-tight text-sith-ink sm:text-4xl">
                    {exp.company}
                  </h3>
                  <p data-in className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-sith-crimson/80">
                    {exp.role}
                  </p>

                  <div data-in className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.16em] text-sith-faint">
                    <span>{exp.period}</span>
                    <span className="flex items-center gap-1">
                      <MapPin size={11} /> {exp.location}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar size={11} /> {exp.duration}
                    </span>
                    <span>{exp.type}</span>
                  </div>

                  <p data-in className="mt-5 text-[13px] leading-relaxed text-sith-muted sm:text-sm">
                    {exp.summary}
                  </p>

                  {exp.highlights && (
                    <ul className="mt-3 space-y-1.5">
                      {exp.highlights.map((h) => (
                        <li key={h} data-in className="flex gap-2 text-[12px] leading-relaxed text-sith-muted sm:text-[13px]">
                          <span className="mt-[7px] h-1 w-1 shrink-0 bg-sith-crimson" aria-hidden />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-5 flex flex-wrap gap-1.5 border-t border-sith-line pt-4">
                    {exp.technologies.map((tech) => (
                      <span
                        key={tech}
                        data-tech
                        className="border border-sith-line px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] text-sith-muted transition-colors hover:border-sith-crimson/60 hover:text-sith-ink"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Fim da rota: próxima campanha em aberto */}
        <div data-outro className="mx-auto flex min-h-[80vh] max-w-7xl flex-col items-center justify-end px-5 pb-28 text-center sm:px-8">
          <div className="flex h-16 w-16 items-center justify-center border border-sith-crimson/60 font-display text-2xl text-sith-crimson shadow-glow-soft">+</div>
          <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-faint">{t('exp.next')}</p>
          <p className="mt-2 font-display text-5xl font-light italic text-sith-ink sm:text-7xl">{t('exp.open')}</p>
        </div>
      </div>
    </section>
  );
}
