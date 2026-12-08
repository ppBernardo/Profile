import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, Check, Lock, Plus } from 'lucide-react';
import Holocron from './Holocron';
import InventoryModal from './InventoryModal';
import { useSkin } from '../context/SkinContext';
import { useSide } from '../context/SideContext';
import { useLang } from '../i18n/LangContext';
import { CRYSTALS_PER_PROJECT } from '../data/profile';
import { prefersReducedMotion } from '../lib/scroll';

gsap.registerPlugin(ScrollTrigger);

/** Cristal kyber: vermelho sangrado (Sith) ou azul (Jedi). */
const CRYSTAL = {
  crimson: { main: '#ff2a2a', light: '#ffb3b3', dark: '#9a1016' },
  azure: { main: '#4aa8ff', light: '#cfe6ff', dark: '#1b4f8a' },
};
type Hue = keyof typeof CRYSTAL;

function crystalSvg(hue: Hue, size: number) {
  const c = CRYSTAL[hue];
  return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" style="filter:drop-shadow(0 0 5px ${c.main})"><polygon points="8,0 16,8 8,16 0,8" fill="${c.main}"/><polygon points="8,2 13,8 8,8" fill="${c.light}"/><polygon points="8,8 8,14 3,8" fill="${c.dark}"/></svg>`;
}

function CrystalIcon({ size = 14, hue }: { size?: number; hue: Hue }) {
  return <span aria-hidden className="inline-flex" dangerouslySetInnerHTML={{ __html: crystalSvg(hue, size) }} />;
}

/** Cantoneiras de mira nos quatro cantos do holograma. */
function Brackets() {
  const c = 'absolute h-5 w-5 border-sith-crimson';
  return (
    <span aria-hidden>
      <span className={`${c} -left-1 -top-1 border-l-2 border-t-2`} />
      <span className={`${c} -right-1 -top-1 border-r-2 border-t-2`} />
      <span className={`${c} -bottom-1 -left-1 border-b-2 border-l-2`} />
      <span className={`${c} -bottom-1 -right-1 border-b-2 border-r-2`} />
    </span>
  );
}

/**
 * Holocrons (projetos). O projeto principal abre a seção numa transmissão holográfica:
 * um holocron projeta o vídeo num painel que se ergue com o scroll. Abaixo, o arquivo com
 * os demais projetos, cada um num holocron que abre ao toque. Abrir um holocron rende
 * cristais, que voam até o contador e liberam patentes no inventário.
 */
export default function HolocronSection() {
  const { collected, collect, crystals, totalCrystals, isUnlocked, unlockables } = useSkin();
  const { config } = useSide();
  const { t, projects, lang } = useLang();
  const hue: Hue = config.id === 'rebel' ? 'azure' : 'crimson';
  const reduced = prefersReducedMotion();

  const rootRef = useRef<HTMLElement>(null);
  const counterRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [inventory, setInventory] = useState(false);
  const [say, setSay] = useState<string | null>(null);
  const unlockedBefore = useRef<Set<string>>(new Set(unlockables.filter((u) => isUnlocked(u.id)).map((u) => u.id)));

  const featured = projects.find((p) => p.featured) ?? projects[0];
  const archive = projects.filter((p) => p.id !== featured.id);

  // Avisa quando uma patente nova ficou disponível.
  useEffect(() => {
    for (const u of unlockables) {
      if (isUnlocked(u.id) && !unlockedBefore.current.has(u.id)) {
        unlockedBefore.current.add(u.id);
        if (u.threshold > 0) {
          const text = t('holo.unlocked', { name: t(`skin.${u.id}`).toLowerCase() });
          setSay(text);
          window.setTimeout(() => setSay((s) => (s === text ? null : s)), 3800);
        }
      }
    }
  }, [crystals, isUnlocked, unlockables, t]);

  /** Cristais saem do elemento e voam em arco até o contador. */
  const spawnCrystals = useCallback(
    (projectId: string, from: HTMLElement | null) => {
      const fx = fxRef.current;
      const to = counterRef.current;
      if (!fx || !from || !to || collected.has(projectId)) {
        collect(projectId);
        return;
      }
      const fr = from.getBoundingClientRect();
      const tr = to.getBoundingClientRect();
      const sx = fr.left + fr.width / 2;
      const sy = fr.top + fr.height / 2;
      const ex = tr.left + tr.width * 0.2;
      const ey = tr.top + tr.height / 2;
      let landed = 0;
      for (let i = 0; i < CRYSTALS_PER_PROJECT; i++) {
        const el = document.createElement('div');
        el.className = 'absolute';
        el.style.left = `${sx}px`;
        el.style.top = `${sy}px`;
        el.innerHTML = `<div>${crystalSvg(hue, 18)}</div>`;
        fx.appendChild(el);
        const inner = el.firstElementChild as HTMLElement;
        gsap
          .timeline({
            delay: reduced ? 0 : i * 0.13,
            onComplete: () => {
              el.remove();
              landed += 1;
              if (landed === CRYSTALS_PER_PROJECT) {
                collect(projectId);
                gsap.fromTo(to, { scale: 1.35 }, { scale: 1, duration: 0.5, ease: 'back.out(3)' });
              }
            },
          })
          .fromTo(el, { x: 0, y: 0, scale: 0.4, opacity: 0 }, { x: (i - 1) * 36, y: -40, scale: 1, opacity: 1, duration: reduced ? 0.01 : 0.32, ease: 'back.out(2)' })
          .to(el, { x: ex - sx, y: ey - sy, duration: reduced ? 0.01 : 0.95, ease: 'power2.inOut' })
          .fromTo(inner, { y: 0 }, { y: -70, duration: 0.47, yoyo: true, repeat: 1, ease: 'power1.out' }, '<');
      }
    },
    [collect, collected, hue, reduced]
  );

  const toggle = (id: string, el: HTMLElement) => {
    const opening = openId !== id;
    setOpenId(opening ? id : null);
    if (opening && !collected.has(id)) window.setTimeout(() => spawnCrystals(id, el.querySelector('[data-holo-icon]')), 350);
  };

  // O vídeo só toca enquanto o holograma está na tela.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !reduced) void v.play().catch(() => undefined);
        else v.pause();
      },
      { threshold: 0.35 }
    );
    io.observe(v);
    return () => io.disconnect();
  }, [reduced]);

  useLayoutEffect(() => {
    const root = rootRef.current!;
    if (reduced) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);

      gsap.from(q('[data-head]'), {
        y: 28,
        autoAlpha: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.08,
        scrollTrigger: { trigger: q('[data-head]')[0], start: 'top 85%', once: true },
      });

      // Nome do projeto principal atravessa o fundo em contorno.
      gsap.fromTo(q('[data-ghost]'), { xPercent: 18 }, { xPercent: -18, ease: 'none', scrollTrigger: { trigger: q('[data-flag]')[0], start: 'top bottom', end: 'bottom top', scrub: 0.6 } });

      // O painel holográfico se ergue: deitado e apagado → de pé e aceso, no ritmo do scroll.
      gsap
        .timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: q('[data-stage]')[0], start: 'top 92%', end: 'top 28%', scrub: 0.7 } })
        .fromTo(q('[data-screen]'), { rotationX: 62, scale: 0.72, yPercent: 26, autoAlpha: 0.15 }, { rotationX: 0, scale: 1, yPercent: 0, autoAlpha: 1 }, 0)
        .fromTo(q('[data-cone]'), { scaleY: 0, autoAlpha: 0 }, { scaleY: 1, autoAlpha: 1 }, 0)
        .fromTo(q('[data-projector]'), { y: 40, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.4 }, 0);

      // Texto do projeto principal sobe de dentro da máscara.
      gsap
        .timeline({ scrollTrigger: { trigger: q('[data-flag]')[0], start: 'top 68%', once: true } })
        .from(q('[data-flag-title] > span'), { yPercent: 112, duration: 1.1, ease: 'expo.out' })
        .from(q('[data-flag-in]'), { y: 26, autoAlpha: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07 }, 0.25)
        .from(q('[data-flag-chip]'), { y: 12, autoAlpha: 0, scale: 0.85, duration: 0.4, ease: 'back.out(2)', stagger: 0.04 }, 0.6);

      // Arquivo: linhas entram em cascata e o fio de cada uma se desenha.
      gsap.from(q('[data-row]'), {
        x: -50,
        autoAlpha: 0,
        duration: 0.8,
        ease: 'power3.out',
        stagger: 0.09,
        scrollTrigger: { trigger: q('[data-archive]')[0], start: 'top 82%', once: true },
      });
      gsap.from(q('[data-row-line]'), {
        scaleX: 0,
        transformOrigin: 'left',
        duration: 1.1,
        ease: 'power3.inOut',
        stagger: 0.09,
        scrollTrigger: { trigger: q('[data-archive]')[0], start: 'top 82%', once: true },
      });

      // Mouse: o holograma inclina de leve.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const stage = q('[data-stage]')[0] as HTMLElement;
        const tilt = q('[data-tilt]')[0];
        const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.7, ease: 'power3' });
        const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.7, ease: 'power3' });
        const move = (e: PointerEvent) => {
          const r = stage.getBoundingClientRect();
          ry(((e.clientX - r.left) / r.width - 0.5) * 12);
          rx(-((e.clientY - r.top) / r.height - 0.5) * 8);
        };
        const leave = () => {
          rx(0);
          ry(0);
        };
        stage.addEventListener('pointermove', move);
        stage.addEventListener('pointerleave', leave);
        return () => {
          stage.removeEventListener('pointermove', move);
          stage.removeEventListener('pointerleave', leave);
        };
      }
    }, root);
    return () => ctx.revert();
  }, [lang, reduced]);

  const featuredDone = collected.has(featured.id);

  return (
    <section ref={rootRef} id="holocrons" className="relative bg-sith-void py-28 sm:py-36">
      <div className="pointer-events-none absolute inset-x-0 top-0 hairline" />

      <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
        {/* Cabeçalho */}
        <div className="max-w-2xl">
          <p data-head className="eyebrow">
            {t('holo.eyebrow')}
          </p>
          <h2 data-head className="mt-4 font-display text-5xl font-light tracking-tight text-sith-ink sm:text-6xl lg:text-7xl">
            {t('holo.title')}
            <span className="text-sith-crimson">.</span>
          </h2>
          <p data-head className="mt-4 max-w-md text-sm text-sith-muted sm:text-base">
            {t('holo.sub')}
          </p>
        </div>

        {/* Contador de cristais: acompanha a seção inteira */}
        <div className="pointer-events-none sticky top-20 z-30 mt-6 flex justify-end">
          <div className="pointer-events-auto relative flex items-center gap-3">
            <div ref={counterRef} className="pixel-chip flex items-center gap-2">
              <CrystalIcon hue={hue} />
              <span>
                {crystals}/{totalCrystals}
              </span>
            </div>
            <button type="button" className="pixel-btn is-gold" onClick={() => setInventory(true)}>
              {t('holo.inventory')}
            </button>
            {say && (
              <p role="status" className="pixel-bubble absolute right-0 top-[calc(100%+12px)] !whitespace-normal text-right">
                {say}
              </p>
            )}
          </div>
        </div>

        {/* ── Projeto principal: transmissão holográfica ───── */}
        <div data-flag className="relative mt-10 sm:mt-14">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[8%] overflow-hidden">
            <p data-ghost className="text-stroke-crimson select-none whitespace-nowrap text-center font-display text-[34vw] font-light italic leading-none opacity-40 lg:text-[24vw]">
              {featured.title}
            </p>
          </div>

          <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-14">
            <div>
              <p data-flag-in className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-crimson">
                <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson shadow-glow" />
                {t('holo.featured')} · {t('holo.holocron', { n: featured.numeral })}
              </p>
              <h3 data-flag-title className="mt-4 overflow-hidden pb-[0.1em] font-display text-[22vw] font-light leading-[0.9] tracking-tight text-sith-ink sm:text-8xl lg:text-[8.5rem]">
                <span className="block">
                  {featured.title}
                  <span className="text-sith-crimson text-glow-crimson">.</span>
                </span>
              </h3>
              <p data-flag-in className="mt-5 font-display text-2xl font-light italic leading-tight text-sith-ink sm:text-3xl">
                {featured.headline}
              </p>
              <p data-flag-in className="mt-4 max-w-lg text-sm leading-relaxed text-sith-muted sm:text-[15px]">
                {featured.description}
              </p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {featured.stack.map((s) => (
                  <li key={s} data-flag-chip className="border border-sith-line px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-sith-ink/80 transition-colors hover:border-sith-crimson hover:text-sith-crimson">
                    {s}
                  </li>
                ))}
              </ul>
              <div data-flag-in className="mt-7 flex flex-wrap items-center gap-3">
                <a href={featured.link} target="_blank" rel="noopener noreferrer" className="pixel-btn is-primary inline-flex items-center gap-1.5">
                  {t('holo.open')} <ArrowUpRight size={15} />
                </a>
                <button
                  type="button"
                  disabled={featuredDone}
                  onClick={(e) => spawnCrystals(featured.id, e.currentTarget)}
                  className="pixel-btn inline-flex items-center gap-2 disabled:cursor-default disabled:opacity-60"
                >
                  {featuredDone ? <Check size={14} /> : <CrystalIcon hue={hue} />}
                  {featuredDone ? t('holo.collected') : t('holo.collect')}
                </button>
              </div>
              <p data-flag-in className="mt-4 font-mono text-[9px] uppercase tracking-[0.26em] text-sith-faint">
                {featured.kind}
              </p>
            </div>

            {/* Palco: holocron projeta o vídeo */}
            <div data-stage className="relative [perspective:1300px]">
              <div data-tilt className="[transform-style:preserve-3d]">
                <div data-screen className="relative origin-bottom [transform-style:preserve-3d]">
                  <Brackets />
                  <div className="relative overflow-hidden border border-sith-crimson/40 bg-black shadow-[0_0_80px_rgb(var(--c-crimson)/0.35)]">
                    <video
                      ref={videoRef}
                      src={featured.video}
                      poster={featured.poster}
                      muted
                      loop
                      playsInline
                      preload="none"
                      controls={reduced}
                      aria-label={`${featured.title}: ${featured.headline}`}
                      className="block aspect-video w-full object-cover"
                    />
                    <div aria-hidden className="holo-scan pointer-events-none absolute inset-0" />
                    <div aria-hidden className="holo-sweep pointer-events-none absolute inset-x-0 top-0 h-[16%]" />
                    <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.08),transparent_30%)]" />
                  </div>
                  <p aria-hidden className="mt-2 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.26em] text-sith-faint">
                    <span>{t('holo.transmission')}</span>
                    <span className="text-sith-crimson">● rec</span>
                  </p>
                </div>
              </div>
              {/* Cone de luz e o holocron que projeta */}
              <div aria-hidden className="pointer-events-none relative mx-auto -mt-1 h-20 w-[70%] sm:h-28">
                <div data-cone className="holo-cone absolute inset-0 origin-bottom" />
              </div>
              <div data-projector aria-hidden className="relative -mt-6 flex justify-center">
                <Holocron open size={92} numeral={featured.numeral} hue={hue} />
              </div>
            </div>
          </div>
        </div>

        {/* ── Arquivo: os outros holocrons ─────────────────── */}
        <div data-archive className="mt-24 sm:mt-32">
          <p className="eyebrow">{t('holo.archive')}</p>
          <ul className="mt-3">
            {archive.map((p) => {
              const open = openId === p.id;
              const done = collected.has(p.id);
              return (
                <li key={p.id} data-row className="group relative">
                  <span data-row-line aria-hidden className="absolute inset-x-0 top-0 h-px bg-sith-line" />
                  <span
                    aria-hidden
                    className={`absolute inset-x-0 top-0 h-px origin-left bg-sith-crimson transition-transform duration-700 ease-out ${open ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`}
                  />
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={t('holo.openAria', { n: p.numeral, title: p.title })}
                    onClick={(e) => toggle(p.id, e.currentTarget)}
                    className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-4 py-5 text-left outline-none sm:gap-8 sm:py-7"
                  >
                    <span data-holo-icon className="block shrink-0 transition-transform duration-500 group-hover:-translate-y-1 group-hover:scale-110">
                      <Holocron open={open} size={58} numeral={p.numeral} dim={!open && !done} hue={hue} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-display text-4xl font-light leading-none tracking-tight text-sith-ink transition-all duration-500 group-hover:translate-x-2 group-hover:text-sith-crimson sm:text-6xl">
                        {p.title}
                      </span>
                      <span className="mt-2 block truncate font-mono text-[10px] uppercase tracking-[0.2em] text-sith-faint sm:tracking-[0.26em]">{p.kind}</span>
                    </span>
                    <span className="flex items-center gap-4">
                      <span className="hidden max-w-[26ch] text-right text-sm leading-snug text-sith-muted lg:block">{p.headline}</span>
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center border transition-all duration-500 ${
                          open ? 'rotate-45 border-sith-crimson bg-sith-crimson text-white' : 'border-sith-line text-sith-muted group-hover:border-sith-crimson group-hover:text-sith-crimson'
                        }`}
                      >
                        <Plus size={18} />
                      </span>
                    </span>
                  </button>

                  {/* Conteúdo do holocron: abre em altura com transição de grade */}
                  <div className={`grid transition-[grid-template-rows,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                    <div className="overflow-hidden">
                      <div className="grid gap-6 pb-8 pl-[74px] sm:pl-[90px] lg:grid-cols-[1.4fr_1fr]">
                        <div>
                          <p className="font-display text-2xl font-light italic leading-tight text-sith-ink sm:text-3xl">{p.headline}</p>
                          <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-sith-muted sm:text-sm">{p.description}</p>
                        </div>
                        <div>
                          <ul className="flex flex-wrap gap-1.5">
                            {p.stack.map((s) => (
                              <li key={s} className="border border-sith-line px-2 py-0.5 font-mono text-[10px] tracking-[0.1em] text-sith-muted">
                                {s}
                              </li>
                            ))}
                          </ul>
                          <div className="mt-5 flex flex-wrap items-center gap-3">
                            {p.privateRepo ? (
                              <span className="inline-flex items-center gap-1.5 border border-sith-crimson/40 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-sith-crimson">
                                <Lock size={11} /> {t('holo.private')}
                              </span>
                            ) : (
                              <a href={p.link} target="_blank" rel="noopener noreferrer" tabIndex={open ? 0 : -1} className="pixel-btn is-primary inline-flex items-center gap-1.5 !py-2">
                                {t('holo.open')} <ArrowUpRight size={14} />
                              </a>
                            )}
                            {done && (
                              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.22em] text-sith-faint">
                                <Check size={12} /> {t('holo.collected')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
            <li aria-hidden className="h-px bg-sith-line" />
          </ul>
        </div>
      </div>

      <div ref={fxRef} className="pointer-events-none fixed inset-0 z-[65]" aria-hidden />
      <InventoryModal open={inventory} onClose={() => setInventory(false)} />
    </section>
  );
}
