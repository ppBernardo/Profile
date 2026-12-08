import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n/LangContext';
import { useHyperspace } from './Hyperspace';
import { CHAPTERS, STORY, type ChapterId } from '../data/story';

/** Topo de uma seção na página; se ela está presa (pin), mede o espaçador que a envolve. */
function topOf(id: string) {
  const el = document.getElementById(id);
  if (!el) return Infinity;
  return ((el.closest('.pin-spacer') as HTMLElement | null) ?? el).getBoundingClientRect().top;
}

/**
 * Trilho da história: barra de progresso no topo e, no desktop, os capítulos na lateral
 * esquerda. Mostra em que ponto da narrativa a pessoa está e deixa pular para qualquer um.
 * Também publica o capítulo atual em <html data-section>, que acende o item do menu.
 */
export default function StoryRail() {
  const { t, lang } = useLang();
  const { jump } = useHyperspace();
  const [active, setActive] = useState<ChapterId>('inicio');
  const bar = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const mid = window.innerHeight * 0.5;
      let current: ChapterId = 'inicio';
      for (const id of CHAPTERS) if (topOf(id) <= mid) current = id;
      setActive(current);
      document.documentElement.dataset.section = current;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = Math.min(1, window.scrollY / max);
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;
      if (fill.current) fill.current.style.transform = `scaleY(${p})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
      delete document.documentElement.dataset.section;
    };
  }, []);

  const label = (id: ChapterId) => (id === 'inicio' ? STORY[lang].home : t(`nav.${id}`));
  const index = CHAPTERS.indexOf(active);

  return (
    <>
      {/* Progresso da página inteira */}
      <span aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px]">
        <span ref={bar} className="block h-full origin-left bg-sith-crimson shadow-glow" style={{ transform: 'scaleX(0)' }} />
      </span>

      {/* Capítulos (desktop) */}
      <nav aria-label={t('nav.sections')} className="fixed left-3 top-1/2 z-30 hidden -translate-y-1/2 xl:block">
        <span aria-hidden className="absolute bottom-2 left-[5px] top-2 w-px bg-white/10">
          <span ref={fill} className="absolute inset-0 origin-top bg-sith-crimson/70" style={{ transform: 'scaleY(0)' }} />
        </span>
        <ol className="relative flex flex-col gap-4">
          {CHAPTERS.map((id, i) => {
            const on = id === active;
            return (
              <li key={id}>
                <button type="button" onClick={() => jump(id)} aria-current={on ? 'step' : undefined} className="group flex items-center gap-3 py-0.5 outline-none">
                  <span
                    className={`block h-[11px] w-[11px] rounded-full border transition-all duration-500 ${
                      on ? 'scale-125 border-sith-crimson bg-sith-crimson shadow-glow' : i < index ? 'border-sith-crimson/70 bg-sith-crimson/40' : 'border-white/25 bg-sith-void group-hover:border-sith-crimson'
                    }`}
                  />
                  <span
                    className={`font-mono text-[9px] uppercase tracking-[0.24em] transition-all duration-500 ${
                      on ? 'translate-x-0 text-sith-ink opacity-100' : '-translate-x-2 text-sith-muted opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                    <span className={on ? 'hidden group-hover:inline group-focus-visible:inline' : ''}> · {label(id)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
