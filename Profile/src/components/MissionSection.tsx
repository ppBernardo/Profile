import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Bell, Check, CreditCard, Fingerprint, Nfc, Percent, Plus, QrCode, ShieldCheck, Wallet, WifiOff } from 'lucide-react';
import { useLang } from '../i18n/LangContext';
import { useHyperspace } from './Hyperspace';
import { MISSION, MISSION_STACK, type MissionCopy } from '../data/mission';
import { PROFILE } from '../data/profile';
import { prefersReducedMotion } from '../lib/scroll';

gsap.registerPlugin(ScrollTrigger);

const STEPS = 6;

/** Camada da tela do celular: aparece quando a cena está ativa; o conteúdo remonta para reiniciar as animações. */
function Screen({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div className={`absolute inset-0 flex flex-col px-5 pb-6 pt-12 transition-all duration-500 ${on ? 'opacity-100' : 'pointer-events-none scale-95 opacity-0'}`}>
      {on && children}
    </div>
  );
}

function Label({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-[9px] uppercase tracking-[0.22em] ${className}`}>{children}</p>;
}

/** As seis telas do app, uma por cena. */
function PhoneScreens({ step, ui }: { step: number; ui: MissionCopy['ui'] }) {
  const actions = [QrCode, Wallet, CreditCard, Percent];
  return (
    <>
      {/* 0 · início */}
      <Screen on={step === 0}>
        <p className="pop-in flex items-center gap-2.5 font-display text-3xl font-medium text-sith-ink">
          <img src="/projects/ether-icon.png" alt="" width={30} height={30} className="h-[30px] w-[30px]" />
          Ether
        </p>
        <div className="push-drop mt-5 rounded-2xl bg-gradient-to-br from-sith-crimson to-sith-blood p-4 shadow-glow" style={{ animationDelay: '0.15s' }}>
          <Label className="text-white/80">{ui.account}</Label>
          <p className="mt-3 font-mono text-2xl tracking-[0.2em] text-white">•••• ••••</p>
          <Label className="mt-2 text-white/60">{ui.hidden}</Label>
        </div>
        <div className="mt-5 grid grid-cols-4 gap-2">
          {actions.map((Icon, i) => (
            <div key={i} className="pop-in flex flex-col items-center gap-1.5" style={{ animationDelay: `${0.35 + i * 0.08}s` }}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-sith-ink">
                <Icon size={18} />
              </span>
              <Label className="text-sith-muted">{ui.actions[i]}</Label>
            </div>
          ))}
        </div>
        <div className="mt-auto space-y-2">
          {[70, 45, 60].map((w, i) => (
            <div key={i} className="pop-in flex items-center gap-3 rounded-xl bg-white/5 p-3" style={{ animationDelay: `${0.7 + i * 0.08}s` }}>
              <span className="h-7 w-7 rounded-full bg-sith-crimson/30" />
              <span className="h-2 rounded bg-white/15" style={{ width: `${w}%` }} />
            </div>
          ))}
        </div>
      </Screen>

      {/* 1 · biometria */}
      <Screen on={step === 1}>
        <div className="relative m-auto flex flex-col items-center">
          <div className="fade-out-late relative flex h-36 w-36 items-center justify-center text-sith-crimson">
            <span className="nfc-ring absolute inset-4 rounded-full border border-sith-crimson" />
            <Fingerprint size={96} strokeWidth={1.2} />
            <span className="scan-line absolute inset-x-2 h-0.5 bg-white shadow-[0_0_14px_3px_rgb(var(--c-crimson))]" />
          </div>
          <div className="pop-in absolute top-0 flex h-36 w-36 items-center justify-center" style={{ animationDelay: '2.3s' }}>
            <span className="flex h-24 w-24 items-center justify-center rounded-full bg-sith-crimson text-white shadow-glow">
              <Check size={52} strokeWidth={2.5} />
            </span>
          </div>
          <Label className="fade-out-late mt-6 text-sith-muted">{ui.touch}</Label>
          <Label className="pop-in -mt-3 text-sith-crimson" >
            <span className="pop-in inline-block" style={{ animationDelay: '2.4s' }}>
              {ui.unlocked}
            </span>
          </Label>
          <div className="mt-6 flex gap-2.5">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="pop-in h-2.5 w-2.5 rounded-full bg-sith-ink" style={{ animationDelay: `${0.3 + i * 0.35}s` }} />
            ))}
          </div>
        </div>
      </Screen>

      {/* 2 · push */}
      <Screen on={step === 2}>
        <p className="text-center font-display text-6xl font-light text-sith-ink">09:41</p>
        <div className="mt-6 space-y-2.5">
          {[ui.pushA, ui.pushB, ui.pushC].map(([t, d], i) => (
            <div key={t} className="push-drop flex items-start gap-3 rounded-2xl border border-white/10 bg-white/10 p-3 backdrop-blur" style={{ animationDelay: `${0.25 + i * 0.5}s` }}>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sith-crimson text-white">
                {i === 2 ? <ShieldCheck size={16} /> : <Bell size={16} />}
              </span>
              <span>
                <span className="block text-[12px] font-semibold text-sith-ink">{t}</span>
                <span className="block text-[11px] leading-snug text-sith-muted">{d}</span>
              </span>
            </div>
          ))}
        </div>
        <span className="pop-in absolute right-5 top-11 flex h-6 w-6 items-center justify-center rounded-full bg-sith-crimson font-mono text-[11px] text-white shadow-glow" style={{ animationDelay: '1.7s' }}>
          3
        </span>
      </Screen>

      {/* 3 · NFC */}
      <Screen on={step === 3}>
        <div className="relative m-auto flex flex-col items-center">
          <div className="relative flex h-36 w-36 items-center justify-center text-sith-crimson">
            <span className="nfc-ring absolute inset-6 rounded-full border-2 border-sith-crimson" />
            <span className="nfc-ring absolute inset-6 rounded-full border-2 border-sith-crimson" style={{ animationDelay: '0.6s' }} />
            <span className="nfc-ring absolute inset-6 rounded-full border-2 border-sith-crimson" style={{ animationDelay: '1.2s' }} />
            <Nfc className="fade-out-late" size={72} strokeWidth={1.4} />
            <span className="pop-in absolute flex h-24 w-24 items-center justify-center rounded-full bg-sith-crimson text-white shadow-glow" style={{ animationDelay: '2.3s' }}>
              <Check size={52} strokeWidth={2.5} />
            </span>
          </div>
          <Label className="fade-out-late mt-6 text-sith-muted">{ui.nfcHold}</Label>
          <Label className="-mt-3 text-sith-crimson">
            <span className="pop-in inline-block" style={{ animationDelay: '2.4s' }}>
              {ui.nfcOk}
            </span>
          </Label>
        </div>
      </Screen>

      {/* 4 · offline */}
      <Screen on={step === 4}>
        <div className="pop-in mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full border border-white/15 bg-white/5 text-sith-ink">
          <WifiOff size={36} strokeWidth={1.5} />
        </div>
        <Label className="mt-3 text-center text-sith-muted">{ui.offline}</Label>
        <div className="mt-6 space-y-2.5">
          {ui.offlineItems.map((t, i) => (
            <div key={t} className="push-drop flex items-center justify-between rounded-xl bg-white/5 p-3" style={{ animationDelay: `${0.4 + i * 0.3}s` }}>
              <span className="text-[12px] text-sith-ink">{t}</span>
              <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-sith-crimson">
                <Check size={12} strokeWidth={3} /> {ui.saved}
              </span>
            </div>
          ))}
        </div>
        <p className="pop-in mx-auto mt-auto border border-sith-crimson/60 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.2em] text-sith-crimson" style={{ animationDelay: '1.4s' }}>
          service worker
        </p>
      </Screen>

      {/* 5 · vagas livres */}
      <Screen on={step === 5}>
        <div className="m-auto grid grid-cols-2 gap-x-6 gap-y-7">
          <div className="pop-in flex flex-col items-center gap-2">
            <span className="flex h-[68px] w-[68px] items-center justify-center rounded-[20px] bg-white shadow-[0_0_22px_rgb(255_255_255/0.35)]">
              <img src="/projects/ether-icon.png" alt="" width={46} height={46} className="h-[46px] w-[46px]" />
            </span>
            <Label className="text-sith-ink">Ether</Label>
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="pop-in flex flex-col items-center gap-2" style={{ animationDelay: `${0.2 + i * 0.15}s` }}>
              <span className="slot-pulse flex h-[68px] w-[68px] items-center justify-center rounded-[20px] border-2 border-dashed text-sith-ink/70" style={{ animationDelay: `${i * 0.4}s` }}>
                <Plus size={26} />
              </span>
              <Label className="text-sith-muted">{i === 0 ? ui.yours : ui.free}</Label>
            </div>
          ))}
        </div>
      </Screen>
    </>
  );
}

/** Camadas empilhadas no eixo Z: dão espessura e borda arredondada ao aparelho. */
const DEPTH = 9;
const EDGE = Array.from({ length: DEPTH * 2 + 1 }, (_, i) => i - DEPTH);

/** Celular com volume: frente, lateral metálica (camadas) e traseira com câmera. */
function Phone({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return (
    <div className={`relative h-[560px] w-[274px] [transform-style:preserve-3d] ${className}`}>
      {EDGE.map((z) => (
        <span
          key={z}
          aria-hidden
          className="absolute inset-0 rounded-[46px]"
          style={{
            transform: `translateZ(${z}px)`,
            background: Math.abs(z) > DEPTH - 3 ? '#3a3236' : z % 3 === 0 ? '#1d181b' : '#120f11',
          }}
        />
      ))}
      {/* Botões laterais */}
      <span aria-hidden className="absolute -left-[3px] top-[120px] h-9 w-[4px] rounded bg-[#4a4045]" />
      <span aria-hidden className="absolute -left-[3px] top-[170px] h-14 w-[4px] rounded bg-[#4a4045]" />
      <span aria-hidden className="absolute -right-[3px] top-[150px] h-20 w-[4px] rounded bg-[#4a4045]" />

      {/* Traseira */}
      <div
        aria-hidden
        className="absolute inset-0 overflow-hidden rounded-[46px] bg-gradient-to-br from-[#2b2327] via-[#141012] to-[#231c20] [backface-visibility:hidden]"
        style={{ transform: `rotateY(180deg) translateZ(${DEPTH + 1}px)`, boxShadow: 'inset 0 0 0 2px rgb(255 255 255 / 0.06)' }}
      >
        <div className="absolute left-5 top-5 grid h-[108px] w-[108px] grid-cols-2 gap-2 rounded-[30px] bg-black/55 p-3 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]">
          {[0, 1, 2].map((i) => (
            <span key={i} className="rounded-full bg-[radial-gradient(circle_at_35%_35%,#4b5563,#020202_65%)] shadow-[inset_0_0_0_2px_#2a2a2e]" />
          ))}
          <span className="m-auto h-3 w-3 rounded-full bg-sith-crimson shadow-glow" />
        </div>
        <div className="absolute inset-0 bg-[linear-gradient(115deg,transparent_30%,rgb(255_255_255/0.07)_45%,transparent_60%)]" />
      </div>

      {/* Frente */}
      <div className="phone-body absolute inset-0 rounded-[46px] p-[10px] [backface-visibility:hidden]" style={{ transform: `translateZ(${DEPTH + 1}px)` }}>
        <div className="relative h-full w-full overflow-hidden rounded-[37px] bg-[#0c0a0c]">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(120%_60%_at_50%_0%,rgb(var(--c-crimson)/0.22),transparent_70%)]" />
          <span aria-hidden className="absolute left-1/2 top-3 z-10 h-[22px] w-[84px] -translate-x-1/2 rounded-full bg-black" />
          {children}
          <span aria-hidden className="absolute bottom-2 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-white/30" />
          {/* Reflexo do vidro */}
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.10)_0%,transparent_28%,transparent_70%,rgb(255_255_255/0.05)_100%)]" />
        </div>
      </div>
    </div>
  );
}

/** Ícones flutuando em profundidades diferentes ao redor do aparelho; acendem na cena correspondente. */
const FLOATERS = [
  { Icon: Fingerprint, step: 1, x: -150, y: 70, z: 150 },
  { Icon: Bell, step: 2, x: 270, y: -50, z: 110 },
  { Icon: Nfc, step: 3, x: -180, y: 235, z: 90 },
  { Icon: WifiOff, step: 4, x: -140, y: 400, z: -130 },
];

function Floaters({ step }: { step: number }) {
  return (
    <>
      {FLOATERS.map(({ Icon, step: s, x, y, z }) => (
        <span key={s} aria-hidden className="absolute left-0 top-0" style={{ transform: `translate3d(${x}px, ${y}px, ${z}px)` }}>
          <span
            className={`flex h-16 w-16 items-center justify-center rounded-2xl border backdrop-blur transition-all duration-500 ${
              step === s ? 'scale-125 border-sith-crimson bg-sith-crimson text-white shadow-glow' : 'border-white/15 bg-white/5 text-sith-ink/60'
            }`}
          >
            <Icon size={28} strokeWidth={1.5} />
          </span>
        </span>
      ))}
    </>
  );
}

/**
 * Missão ativa: o app mobile da Ether Global dentro de um celular 3D. A seção é alta e o
 * conteúdo fica grudado na tela (position: sticky); o scroll gira o aparelho e troca as
 * telas — biometria, push, NFC, offline — até a última cena, com as vagas para novos contratos.
 */
export default function MissionSection() {
  const { lang } = useLang();
  const { jump } = useHyperspace();
  const m = MISSION[lang];
  const reduced = prefersReducedMotion();
  const wrapRef = useRef<HTMLElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);
  const mail = `mailto:${PROFILE.email}?subject=${encodeURIComponent(m.mailSubject)}`;

  useLayoutEffect(() => {
    const wrap = wrapRef.current!;
    if (reduced) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(wrap);
      const phone = q('[data-phone]')[0];
      const second = q('[data-phone-2]')[0];

      // O celular entra girando e segue rodando devagar conforme a página rola.
      gsap
        .timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: wrap,
            start: 'top top',
            end: 'bottom bottom',
            scrub: 0.8,
            onUpdate: (self) => {
              setStep(Math.min(STEPS - 1, Math.floor(self.progress * STEPS)));
              if (fillRef.current) fillRef.current.style.transform = `scaleY(${self.progress})`;
            },
          },
        })
        .fromTo(phone, { rotationY: -16, rotationX: 6, rotationZ: -2 }, { rotationY: 18, rotationX: -3, rotationZ: 2, duration: 4.6 }, 0)
        .to(phone, { rotationY: 360, rotationX: 0, rotationZ: 0, duration: 0.8, ease: 'power2.inOut' }, 4.6)
        .to(phone, { rotationY: 372, rotationX: 6, duration: 0.6 }, 5.4)
        // Segundo aparelho encosta na cena do NFC e vai embora.
        // Vem de longe girando (mostra a traseira), encosta no primeiro, dá o "toque" e sai girando.
        .fromTo(
          second,
          { xPercent: 330, yPercent: -40, z: -700, rotationY: -250, rotationX: 24, rotationZ: 18 },
          { xPercent: 84, yPercent: 4, z: 90, rotationY: -52, rotationX: 6, rotationZ: 5, duration: 0.55, ease: 'power2.out' },
          2.9
        )
        .to(second, { xPercent: 64, z: 130, rotationY: -40, duration: 0.12, ease: 'power2.in' }, 3.45)
        .to(second, { xPercent: 82, z: 90, rotationY: -50, duration: 0.2, ease: 'power2.out' }, 3.57)
        .to(second, { xPercent: 330, yPercent: 40, z: -700, rotationY: 120, rotationZ: -16, duration: 0.45, ease: 'power2.in' }, 3.95)
        // Sem opacidade: um elemento translúcido perde o 3D. Só liga e desliga a visibilidade.
        .set(second, { visibility: 'visible' }, 2.9)
        .set(second, { visibility: 'hidden' }, 4.4);

      // Entrada: o aparelho sobe girando quando a seção aparece.
      gsap.from(q('[data-phone-enter]'), {
        y: 320,
        rotationY: 300,
        scale: 0.5,
        duration: 1.6,
        ease: 'expo.out',
        scrollTrigger: { trigger: wrap, start: 'top 55%', once: true },
      });

      // Mouse: inclinação extra no aparelho.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const tilt = q('[data-phone-mouse]')[0];
        const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.8, ease: 'power3' });
        const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.8, ease: 'power3' });
        const move = (e: PointerEvent) => {
          ry((e.clientX / window.innerWidth - 0.5) * 9);
          rx(-(e.clientY / window.innerHeight - 0.5) * 7);
        };
        window.addEventListener('pointermove', move, { passive: true });
        return () => window.removeEventListener('pointermove', move);
      }
    }, wrap);
    return () => ctx.revert();
  }, [reduced]);

  const last = step === STEPS - 1;

  return (
    <section id="agora" ref={wrapRef} aria-label={m.eyebrow} className={`relative bg-sith-void ${reduced ? '' : 'h-[390vh] lg:h-[560vh]'}`}>
      <div className={`${reduced ? 'relative py-24' : 'sticky top-0 h-[100svh]'} overflow-hidden`}>
        <div className="pointer-events-none absolute inset-x-0 top-0 hairline" />

        {/* Número gigante da cena, ao fundo */}
        <span
          aria-hidden
          key={step}
          className="pop-in text-stroke-crimson pointer-events-none absolute -right-[2vw] bottom-[-6vw] select-none font-display text-[42vw] font-light leading-none opacity-40 lg:left-[36vw] lg:right-auto lg:text-[30vw]"
        >
          0{step + 1}
        </span>

        <div className="relative mx-auto grid h-full max-w-7xl grid-rows-[auto_1fr] gap-4 px-5 pb-6 pt-20 sm:px-8 lg:grid-cols-[1fr_1fr] lg:grid-rows-1 lg:items-center lg:gap-10 lg:pb-0 lg:pt-0">
          {/* Texto das cenas */}
          <div className="relative z-10 min-h-[38svh] lg:min-h-[460px]">
            <p className="eyebrow !text-sith-crimson">{m.eyebrow}</p>
            <p className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-sith-muted">
              <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson shadow-glow" />
              {m.contract}
            </p>
            <p className="mt-3 inline-flex items-center gap-2 border border-sith-crimson bg-sith-crimson/10 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-sith-crimson shadow-glow-soft">
              <span className="blink-dot inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson" />
              {m.open}
            </p>
            <div className="relative mt-5 lg:mt-8">
              {m.steps.map((s, i) => {
                const on = reduced ? i === 0 || i === STEPS - 1 : step === i;
                return (
                  <div
                    key={s.title}
                    aria-hidden={!on}
                    className={`${reduced ? (on ? 'mb-8' : 'hidden') : 'absolute inset-x-0 top-0'} transition-all duration-700 ease-out ${
                      on ? 'translate-y-0 opacity-100 lg:blur-0' : `pointer-events-none opacity-0 lg:blur-md ${step > i ? '-translate-y-10' : 'translate-y-10'}`
                    }`}
                  >
                    <h2 className="font-display text-[2.15rem] font-light leading-[0.98] tracking-tight text-sith-ink sm:text-6xl lg:text-7xl">
                      {s.title.replace(/\.$/, '')}
                      <span className="text-sith-crimson text-glow-crimson">.</span>
                    </h2>
                    <p className="mt-3 max-w-md text-[13px] leading-relaxed text-sith-muted sm:text-base lg:mt-6">{s.desc}</p>

                    {i === 0 && (
                      <ul className="mt-5 hidden flex-wrap gap-2 lg:flex">
                        {MISSION_STACK.map((t) => (
                          <li key={t} className="border border-sith-line px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-sith-ink/80">
                            {t}
                          </li>
                        ))}
                      </ul>
                    )}
                    {i === STEPS - 1 && (
                      <>
                        <ul className="mt-4 flex flex-wrap gap-2">
                          {m.areas.map((f) => (
                            <li key={f} className="bg-sith-crimson px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-white">
                              {f}
                            </li>
                          ))}
                        </ul>
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {m.formats.map((f) => (
                            <li key={f} className="border border-sith-crimson/50 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-sith-crimson">
                              {f}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-5 flex flex-wrap gap-3">
                          <a href={mail} tabIndex={on ? 0 : -1} className="pixel-btn is-primary">
                            {m.cta} →
                          </a>
                          <button type="button" tabIndex={on ? 0 : -1} onClick={() => jump('contato')} className="pixel-btn">
                            {m.ctaAlt}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            {!reduced && (
              <p className={`eyebrow absolute bottom-0 left-0 hidden items-center gap-3 transition-opacity duration-500 lg:flex ${step === 0 ? 'opacity-100' : 'opacity-0'}`}>
                {m.scroll} <span className="inline-block h-px w-16 bg-sith-crimson" /> ↓
              </p>
            )}
          </div>

          {/* Palco do celular */}
          {/* No celular o aparelho sai na última cena: o espaço fica para a chamada e os botões. */}
          <div className={`relative flex min-h-0 items-center justify-center [perspective:1400px] ${last ? 'max-lg:invisible' : ''}`}>
            <div aria-hidden className="phone-halo absolute h-[70%] w-[70%] rounded-full bg-sith-crimson/25 blur-[90px]" />
            <div aria-hidden className="absolute bottom-[6%] h-10 w-[46%] rounded-[100%] bg-black/80 blur-2xl lg:bottom-[9%]" />
            <div className="origin-center scale-[0.56] [transform-style:preserve-3d] sm:scale-[0.62] lg:scale-100">
              <div data-phone-enter className="[transform-style:preserve-3d]">
                <div data-phone-mouse className="[transform-style:preserve-3d]">
                  <div className="phone-float [transform-style:preserve-3d]">
                    <div data-phone className="relative [transform-style:preserve-3d]">
                      <Phone>
                        <PhoneScreens step={reduced ? 0 : step} ui={m.ui} />
                      </Phone>
                      <Floaters step={step} />
                    </div>
                    {/* Segundo aparelho (NFC) */}
                    <div data-phone-2 aria-hidden className="invisible absolute inset-0 [transform-style:preserve-3d]">
                      <Phone>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-sith-crimson">
                          <div className="relative flex h-36 w-36 items-center justify-center">
                            <span className="nfc-ring absolute inset-6 rounded-full border-2 border-sith-crimson" />
                            <span className="nfc-ring absolute inset-6 rounded-full border-2 border-sith-crimson" style={{ animationDelay: '0.6s' }} />
                            <span className="nfc-ring absolute inset-6 rounded-full border-2 border-sith-crimson" style={{ animationDelay: '1.2s' }} />
                            <Nfc size={72} strokeWidth={1.4} />
                          </div>
                          <div className="mt-6 w-40 space-y-2">
                            <span className="block h-2 rounded bg-white/20" />
                            <span className="mx-auto block h-2 w-2/3 rounded bg-white/10" />
                          </div>
                        </div>
                      </Phone>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Faixa que corre no rodapé: disponibilidade para contratos */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden border-t border-sith-crimson/30 bg-sith-void/70 py-2 backdrop-blur-sm">
          <div className="ticker-run flex w-max gap-8 whitespace-nowrap font-display text-2xl font-light italic text-sith-ink sm:text-3xl">
            {[0, 1, 2, 3].flatMap((r) =>
              m.ticker.map((w, i) => (
                <span key={`${r}-${i}`} className={i % 2 ? 'text-sith-crimson' : ''}>
                  {w} <span className="not-italic text-sith-crimson">✦</span>
                </span>
              ))
            )}
          </div>
        </div>

        {/* Trilho de progresso */}
        {!reduced && (
          <div aria-hidden className="pointer-events-none absolute right-4 top-1/2 flex -translate-y-1/2 flex-col items-center gap-3 sm:right-8">
            <span className="font-mono text-[10px] text-sith-crimson">0{step + 1}</span>
            <span className="relative block h-32 w-px bg-white/10">
              <span ref={fillRef} className="absolute inset-0 origin-top bg-sith-crimson shadow-glow" style={{ transform: 'scaleY(0)' }} />
            </span>
            <span className={`font-mono text-[10px] transition-colors ${last ? 'text-sith-crimson' : 'text-sith-faint'}`}>0{STEPS}</span>
          </div>
        )}
      </div>
    </section>
  );
}
