import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useLang } from '../i18n/LangContext';
import { CHAPTERS, SEAMS, STORY, type SeamGlyph } from '../data/story';
import { prefersReducedMotion } from '../lib/scroll';

gsap.registerPlugin(ScrollTrigger);

/** Desenho de cada ponte, traçado pelo scroll: antecipa o que a próxima seção mostra. */
function Glyph({ kind }: { kind: SeamGlyph }) {
  const p = { 'data-draw': '', pathLength: 1, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 120 120" className="h-20 w-20 text-sith-crimson sm:h-28 sm:w-28" style={{ filter: 'drop-shadow(0 0 10px rgb(var(--c-crimson) / 0.6))' }}>
      {kind === 'saber' && (
        <>
          <path {...p} d="M60 112V88M54 88h12M54 96h12" />
          <path {...p} strokeWidth={3} d="M60 86V8" />
        </>
      )}
      {kind === 'grid' &&
        [0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} {...p} x={14 + c * 25} y={14 + r * 25} width="17" height="17" rx="2" />))}
      {kind === 'phone' && (
        <>
          <rect {...p} x="34" y="8" width="52" height="104" rx="12" />
          <path {...p} d="M52 18h16M52 102h16" />
          <path {...p} d="M48 52c8-8 16-8 24 0M52 62c5-5 11-5 16 0" />
        </>
      )}
      {kind === 'jump' && (
        <>
          {[12, 34, 60, 86, 108].map((y) => (
            <path key={y} {...p} d={`M4 ${y}L${y === 60 ? 116 : 84} ${60 + (y - 60) * 0.25}`} />
          ))}
          <circle {...p} cx="100" cy="60" r="6" />
        </>
      )}
      {kind === 'radar' && (
        <>
          {[14, 30, 46].map((r) => (
            <circle key={r} {...p} cx="60" cy="60" r={r} />
          ))}
          <path {...p} d="M60 60L98 28M60 8v104M8 60h104" />
        </>
      )}
      {kind === 'crystal' && (
        <>
          <path {...p} d="M60 6L92 44 60 114 28 44Z" />
          <path {...p} d="M28 44h64M60 6L46 44l14 70M60 6l14 38-14 70" />
        </>
      )}
    </svg>
  );
}

/**
 * Ponte entre duas seções. É uma janela para o céu único do site: um feixe desce pelo
 * centro, o nome do próximo capítulo atravessa a tela em contorno e um desenho se traça,
 * tudo no ritmo do scroll. Nas bordas, um degradê funde a ponte com as seções vizinhas.
 */
export default function SectionSeam({ to }: { to: keyof typeof SEAMS }) {
  const { t, lang } = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const { glyph, dir } = SEAMS[to];
  const copy = STORY[lang];
  const n = String(CHAPTERS.indexOf(to as (typeof CHAPTERS)[number]) + 1).padStart(2, '0');
  const reduced = prefersReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current!;
    if (reduced) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(el);
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 } })
        // Feixe desce e a ponta de luz viaja com ele.
        .fromTo(q('[data-beam]'), { scaleY: 0 }, { scaleY: 1, duration: 0.6 }, 0.1)
        .fromTo(q('[data-spark]'), { top: '0%' }, { top: '100%', duration: 0.6 }, 0.1)
        // Nome do próximo capítulo cruza a tela.
        .fromTo(q('[data-word]'), { xPercent: dir * 35 }, { xPercent: dir * -35, duration: 1 }, 0)
        .fromTo(q('[data-word]'), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 }, 0.1)
        .to(q('[data-word]'), { autoAlpha: 0, duration: 0.2 }, 0.8)
        // Desenho se traça e a legenda sobe.
        .fromTo(q('[data-draw]'), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.4, stagger: 0.015 }, 0.2)
        .fromTo(q('[data-cap]'), { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.25, stagger: 0.05 }, 0.25)
        .to(q('[data-cap], [data-glyph]'), { y: -40, autoAlpha: 0, duration: 0.2 }, 0.78);
    }, el);
    return () => ctx.revert();
  }, [dir, reduced, lang]);

  return (
    <div ref={ref} aria-hidden className="relative z-10 h-[52vh] overflow-hidden md:h-[70vh]">
      {/* Funde com as seções de cima e de baixo */}
      <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-sith-void to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-sith-void to-transparent" />

      {/* Feixe central */}
      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2">
        <span data-beam className="absolute inset-0 origin-top bg-gradient-to-b from-transparent via-sith-crimson to-sith-crimson" style={{ transform: reduced ? undefined : 'scaleY(0)' }} />
        <span data-spark className="absolute left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-glow" style={{ top: reduced ? '100%' : '0%' }} />
      </div>

      {/* Nome do próximo capítulo, em contorno */}
      <p
        data-word
        className="text-stroke-crimson absolute inset-x-0 top-[80%] -translate-y-1/2 select-none md:top-1/2 whitespace-nowrap text-center font-display text-[30vw] font-light italic leading-none md:text-[20vw]"
      >
        {t(`nav.${to}`)}
      </p>

      <div className="relative mx-auto flex h-full max-w-7xl flex-col items-center justify-center gap-5 px-5 pb-[18vh] text-center sm:px-8 md:flex-row md:justify-between md:gap-6 md:pb-0 md:text-left xl:px-24">
        <div className={dir > 0 ? 'md:order-1' : 'md:order-2 md:text-right'}>
          <p data-cap className="font-mono text-[10px] uppercase tracking-[0.3em] text-sith-crimson">
            {copy.next} · {n}
          </p>
          <p data-cap className="mx-auto mt-3 max-w-[16ch] font-display text-3xl font-light italic leading-tight text-sith-ink sm:max-w-[18ch] sm:text-5xl">
            {copy.lines[to]}
          </p>
        </div>
        <div data-glyph className={dir > 0 ? 'order-first md:order-2' : 'order-first md:order-1'}>
          <Glyph kind={glyph} />
        </div>
      </div>
    </div>
  );
}
