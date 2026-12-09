import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Copy } from 'lucide-react';
import Hologram from './Hologram';
import Typed from './Typed';
import bustSith from '../../imgs/busto-sith.png';
import bustRebel from '../../imgs/busto-rebel.png';
import { TATOOINE_GROUND } from './TatooineEntry';
import { useSide } from '../context/SideContext';
import { useLang } from '../i18n/LangContext';
import { CONTACTS, PROFILE } from '../data/profile';
import { prefersReducedMotion } from '../lib/scroll';

/** Frequência de cada canal no painel (só ambientação). */
const FREQ: Record<string, string> = { email: '104.7', linkedin: '221.3', github: '337.9', instagram: '452.1' };

/**
 * Contato, "transmissão holográfica": pousados em Tatooine, uma mesa de comunicações projeta o
 * Bernardo em holograma. A mensagem é digitada como legenda da chamada e cada canal de contato é
 * uma frequência: passar o ponteiro sintoniza (o holograma fica nítido) e clicar abre o canal.
 */
export default function ContactSection() {
  const { config } = useSide();
  const { t } = useLang();
  const reduced = prefersReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const [live, setLive] = useState(reduced);
  const [tuned, setTuned] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Em tela de toque não há ponteiro para sintonizar: o sinal já chega firme.
  const [canHover] = useState(() => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  const bust = config.id === 'rebel' ? bustRebel : bustSith;
  const tunedChannel = CONTACTS.find((c) => c.id === tuned);

  // A transmissão começa quando a mesa entra na tela.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        setLive(true);
        io.disconnect();
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);

  // O holograma inclina com o ponteiro.
  useEffect(() => {
    const el = rootRef.current;
    if (!el || reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      el.style.setProperty('--ry', `${((e.clientX / window.innerWidth) * 2 - 1) * 9}deg`);
      el.style.setProperty('--rx', `${-((e.clientY / window.innerHeight) * 2 - 1) * 5}deg`);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [reduced]);

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section
      ref={rootRef}
      id="contato"
      className="relative overflow-hidden pb-20 pt-[26vh] sm:pb-28"
      // Abre na cor do chão onde o pouso termina e escurece até a noite do deserto.
      style={{ background: `linear-gradient(180deg, ${TATOOINE_GROUND} 0%, #8a5a30 9%, #3a2114 22%, #120b09 40%, var(--void) 100%)` }}
    >
      {/* Dunas ao fundo e o brilho do projetor no chão */}
      <svg aria-hidden viewBox="0 0 1440 400" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-[14vh] h-[36vh] w-full opacity-70">
        <path d="M0,150 C220,110 420,170 680,130 C900,96 1140,160 1440,118 L1440,400 L0,400Z" fill="#1d120d" />
        <path d="M0,210 C260,170 520,236 820,196 C1060,164 1260,220 1440,190 L1440,400 L0,400Z" fill="#0f0908" />
      </svg>
      <div aria-hidden className="pointer-events-none absolute left-[18%] top-[62%] hidden h-[40vh] w-[40vh] -translate-x-1/2 rounded-full opacity-50 lg:block" style={{ background: 'radial-gradient(circle, rgb(var(--c-crimson) / 0.35), transparent 65%)' }} />

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        {/* Mesa de comunicações com o holograma */}
        <div className="flex min-w-0 flex-col items-center">
          <div className="h-[34vh] min-h-[240px] lg:h-[52vh]">{live && <Hologram src={bust} alt={PROFILE.fullName} signal={tuned || !canHover ? 1 : 0.35} />}</div>
          <div aria-hidden className="mt-[7%] w-[min(70%,300px)]">
            <div className="h-3 rounded-t-sm border border-b-0 border-sith-line bg-[#191316]" />
            <div className="flex h-10 items-center justify-between border border-sith-line bg-[#0f0b0d] px-3">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="blink-dot h-1.5 w-1.5 rounded-full bg-sith-crimson" style={{ animationDelay: `${i * 0.3}s` }} />
                ))}
              </span>
              <span className="font-mono text-[8px] uppercase tracking-[0.24em] text-sith-faint">comm · 01</span>
            </div>
          </div>
          <p aria-live="polite" className="mt-4 min-h-4 max-w-full text-center font-mono text-[9px] uppercase tracking-[0.28em] text-sith-faint">
            {tunedChannel ? (
              <>
                {t('contact.tuned')} · <span className="text-sith-crimson">{tunedChannel.label}</span> · {FREQ[tunedChannel.id]} mhz
              </>
            ) : (
              canHover && t('contact.tune')
            )}
          </p>
        </div>

        {/* A transmissão: legenda digitada e as frequências */}
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-sith-crimson">
            <span className="blink-dot inline-block h-2 w-2 rounded-full bg-sith-crimson shadow-glow" />
            {t('contact.channelOpen')}
            <span className="text-sith-faint">· {t('contact.eyebrow')}</span>
          </p>
          <h2 className="mt-4 min-h-[2.1em] font-display text-[clamp(34px,5.4vw,76px)] font-light leading-[1.02] tracking-tight text-sith-ink">
            {live ? <Typed text={`${t('contact.headline')}.`} speed={34} /> : null}
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-sith-muted sm:text-base">{t('contact.sub')}</p>

          <p className="mt-9 font-mono text-[9px] uppercase tracking-[0.3em] text-sith-faint">{t('contact.freq')}</p>
          <ul className="mt-2 border-t border-sith-line">
            {CONTACTS.map((c) => {
              const on = tuned === c.id;
              const external = c.id !== 'email';
              return (
                <li key={c.id} className="relative border-b border-sith-line" onMouseEnter={() => setTuned(c.id)} onMouseLeave={() => setTuned(null)}>
                  <a
                    href={c.href}
                    target={external ? '_blank' : undefined}
                    rel={external ? 'noreferrer' : undefined}
                    onFocus={() => setTuned(c.id)}
                    onBlur={() => setTuned(null)}
                    className={`group flex items-center gap-4 py-3.5 pr-12 transition-colors sm:py-4 ${on ? 'bg-sith-crimson/10' : ''}`}
                  >
                    <span className="w-[62px] shrink-0 pl-2 font-mono text-[11px] tracking-[0.1em] text-sith-crimson sm:w-[78px]">{FREQ[c.id]}</span>
                    {/* Barras de sinal: enchem ao sintonizar */}
                    <span aria-hidden className="hidden items-end gap-[3px] sm:flex">
                      {[6, 10, 14, 18].map((h, i) => (
                        <span key={h} className="w-[3px] transition-colors duration-200" style={{ height: h, background: on ? 'rgb(var(--c-crimson))' : 'rgb(255 255 255 / 0.14)', transitionDelay: `${on ? i * 50 : 0}ms` }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-[9px] uppercase tracking-[0.28em] text-sith-faint">{c.label}</span>
                      <span className={`mt-0.5 block truncate font-display text-xl transition-colors sm:text-2xl ${on ? 'text-sith-crimson' : 'text-sith-ink'}`}>{c.value}</span>
                    </span>
                    <ArrowUpRight size={18} className={`shrink-0 transition-all ${on ? '-translate-y-0.5 translate-x-0.5 text-sith-crimson' : 'text-sith-muted'}`} />
                  </a>
                  {c.copy && (
                    <button
                      type="button"
                      onClick={() => copy(c.value)}
                      aria-label={t('contact.copy')}
                      title={copied ? t('contact.copied') : t('contact.copy')}
                      className="absolute right-0 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center border border-sith-line text-sith-muted transition-colors hover:border-sith-crimson hover:text-sith-ink"
                    >
                      {copied ? <Check size={14} className="text-sith-crimson" /> : <Copy size={14} />}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
