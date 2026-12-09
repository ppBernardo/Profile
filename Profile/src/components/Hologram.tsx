interface Props {
  src: string;
  alt: string;
  /** Muda a cada "nova projeção": a montagem de cima para baixo recomeça. */
  buildKey?: string | number;
  /** 0 = sinal fraco (tremido, apagado, com chuvisco) … 1 = nítido. */
  signal?: number;
}

/**
 * Um busto projetado em holograma: a imagem em tons de cinza, tingida com a cor do lado, com
 * linhas de varredura, tremor e um projetor na base. Monta de cima para baixo e estabiliza
 * quando o ponteiro passa por cima. A inclinação vem das variáveis --rx/--ry de um ancestral.
 */
export default function Hologram({ src, alt, buildKey = 0, signal = 1 }: Props) {
  const mask = { maskImage: `url(${src})`, WebkitMaskImage: `url(${src})`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%' } as const;
  const weak = 1 - Math.min(1, Math.max(0, signal));
  return (
    <div className="holo-id group relative mx-auto aspect-[300/413] h-full max-h-full">
      <div className={`holo-tilt absolute inset-0 ${weak < 0.05 ? '' : 'is-weak'}`} style={{ opacity: 1 - weak * 0.45, filter: `blur(${weak * 1.4}px)`, transition: 'opacity 0.4s, filter 0.4s, transform 0.35s ease-out' }}>
        <div key={buildKey} className="holo-build absolute inset-0" style={{ isolation: 'isolate' }}>
          <img src={src} alt={alt} draggable={false} className="h-full w-full select-none object-contain" style={{ filter: 'grayscale(1) brightness(1.35) contrast(1.08)' }} />
          <div aria-hidden className="absolute inset-0" style={{ ...mask, background: 'rgb(var(--c-crimson))', mixBlendMode: 'multiply' }} />
          <div aria-hidden className="absolute inset-0 opacity-70" style={{ ...mask, background: 'linear-gradient(180deg, rgb(255 255 255 / 0.22), transparent 55%)', mixBlendMode: 'screen' }} />
          <div aria-hidden className="absolute inset-0" style={{ ...mask, background: 'repeating-linear-gradient(0deg, rgb(0 0 0 / 0.42) 0 1px, transparent 1px 4px)' }} />
          <div aria-hidden className="holo-band absolute inset-x-0 h-[14%]" style={{ ...mask, maskSize: '100% 714%', WebkitMaskSize: '100% 714%', background: 'linear-gradient(180deg, transparent, rgb(255 255 255 / 0.3), transparent)', mixBlendMode: 'screen' }} />
          {/* Chuvisco de sinal fraco */}
          <div aria-hidden className="holo-noise absolute inset-0" style={{ ...mask, opacity: weak * 0.75, transition: 'opacity 0.4s' }} />
        </div>
        <div key={`l${buildKey}`} aria-hidden className="holo-line absolute inset-x-[4%] h-px bg-white shadow-[0_0_14px_3px_rgb(var(--c-crimson))]" />
      </div>
      {/* Projetor: o cone de luz e o disco na base */}
      <div aria-hidden className="absolute inset-x-[8%] top-[86%] h-[22%]" style={{ background: 'linear-gradient(0deg, rgb(var(--c-crimson) / 0.34), transparent)', clipPath: 'polygon(30% 100%, 70% 100%, 100% 0, 0 0)' }} />
      <div aria-hidden className="holo-pulse absolute left-1/2 top-[104%] h-3 w-[46%] -translate-x-1/2 rounded-[50%] bg-sith-crimson blur-[6px]" />
      <div aria-hidden className="absolute left-1/2 top-[105%] h-1.5 w-[30%] -translate-x-1/2 rounded-[50%] bg-white/80" />

      <style>{`
        .holo-id { perspective: 900px; filter: drop-shadow(0 0 22px rgb(var(--c-crimson) / 0.55)); }
        .holo-tilt { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)); animation: holo-flicker 4.2s steps(1) infinite; }
        .holo-tilt.is-weak { animation-duration: 1.3s; }
        .holo-id:hover .holo-tilt { animation: none; }
        .holo-build { animation: holo-build 1.5s steps(34) both; }
        .holo-line { top: 0; animation: holo-line 1.5s linear both; }
        .holo-band { top: -14%; animation: holo-band 3.6s linear 1.5s infinite; }
        .holo-noise { background: repeating-linear-gradient(0deg, rgb(255 255 255 / 0.5) 0 2px, transparent 2px 7px, rgb(0 0 0 / 0.6) 7px 9px, transparent 9px 16px); background-size: 100% 16px; animation: holo-noise 0.22s steps(4) infinite; mix-blend-mode: overlay; }
        @keyframes holo-noise { to { background-position: 0 16px; } }
        @keyframes holo-build { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }
        @keyframes holo-line { 0% { top: 0; opacity: 1; } 96% { top: 100%; opacity: 1; } 100% { top: 100%; opacity: 0; } }
        @keyframes holo-band { from { top: -14%; mask-position: 0 0; -webkit-mask-position: 0 0; } to { top: 100%; mask-position: 0 100%; -webkit-mask-position: 0 100%; } }
        @keyframes holo-flicker {
          0%, 100% { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)); }
          68% { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)) translateX(3px) skewX(1.5deg); }
          69% { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)); }
          90% { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)) translateX(-2px); }
          91% { transform: rotateY(var(--ry, 0deg)) rotateX(var(--rx, 0deg)); }
        }
      `}</style>
    </div>
  );
}
