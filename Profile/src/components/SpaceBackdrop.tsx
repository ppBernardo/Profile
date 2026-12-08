import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../lib/scroll';

/** Gerador determinístico: o mesmo céu em toda visita. */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Azulejo de estrelas em SVG, repetido como fundo. */
function tile(size: number, count: number, seed: number, max: number) {
  const r = rng(seed);
  let dots = '';
  for (let i = 0; i < count; i++) {
    const rad = (0.4 + r() * max).toFixed(2);
    const op = (0.25 + r() * 0.75).toFixed(2);
    dots += `<circle cx='${(r() * size).toFixed(1)}' cy='${(r() * size).toFixed(1)}' r='${rad}' fill='white' opacity='${op}'/>`;
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${dots}</svg>`)}")`;
}

const LAYERS = [
  { size: 520, image: tile(520, 70, 11, 0.5), speed: 0.04, opacity: 0.5 },
  { size: 760, image: tile(760, 46, 23, 0.8), speed: 0.09, opacity: 0.7 },
  { size: 980, image: tile(980, 22, 37, 1.2), speed: 0.16, opacity: 0.9 },
];

/**
 * Céu único atrás do site inteiro. As seções são opacas; ele aparece nas pontes entre elas,
 * sempre o mesmo espaço, com três camadas de estrelas em parallax e uma nebulosa na cor do
 * lado que atravessa a tela conforme a página avança. É isso que costura um capítulo no outro.
 */
export default function SpaceBackdrop() {
  const layers = useRef<(HTMLDivElement | null)[]>([]);
  const nebula = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const y = window.scrollY;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const p = y / max;
      LAYERS.forEach((l, i) => {
        const el = layers.current[i];
        if (el) el.style.transform = `translate3d(0, ${-((y * l.speed) % l.size)}px, 0)`;
      });
      if (nebula.current) {
        const x = Math.sin(p * Math.PI * 5) * 32;
        const ny = Math.cos(p * Math.PI * 3) * 18;
        nebula.current.style.transform = `translate3d(${x}vw, ${ny}vh, 0) scale(${1 + Math.sin(p * Math.PI * 4) * 0.2})`;
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-sith-void">
      {LAYERS.map((l, i) => (
        <div
          key={l.size}
          ref={(el) => {
            layers.current[i] = el;
          }}
          className="absolute inset-x-0 top-0 will-change-transform"
          style={{ height: `calc(100vh + ${l.size}px)`, backgroundImage: l.image, backgroundSize: `${l.size}px ${l.size}px`, opacity: l.opacity }}
        />
      ))}
      <div
        ref={nebula}
        className="absolute left-1/2 top-1/2 -ml-[35vmax] -mt-[35vmax] h-[70vmax] w-[70vmax] rounded-full will-change-transform"
        style={{ background: 'radial-gradient(circle, rgb(var(--c-crimson) / 0.16), rgb(var(--c-blood) / 0.08) 40%, transparent 68%)' }}
      />
    </div>
  );
}
