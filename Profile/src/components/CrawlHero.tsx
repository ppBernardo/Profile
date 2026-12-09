import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Center, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PROFILE } from '../data/profile';
import type { FighterModel } from '../data/sides';
import { useSide } from '../context/SideContext';
import { useLang } from '../i18n/LangContext';
import { prefersReducedMotion, scrollToId } from '../lib/scroll';
import { DEATH_STAR_URL } from '../lib/trench';

gsap.registerPlugin(ScrollTrigger);

const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;
const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/** O que a seção escreve e a cena lê a cada quadro. */
interface Stage {
  /** 0 → 1: a nave chega por cima da câmera e estaciona (linha do tempo da abertura). */
  arrive: number;
  /** 0 → 1: scroll. A nave vira, acelera e some à frente. */
  p: number;
  px: number;
  py: number;
}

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

const STARS = 800;
const DEPTH = 220;

/** Estrelas: paradas durante o letreiro, viram riscos quando a nave acelera no scroll. */
function Starfield({ stage, accent }: { stage: MutableRefObject<Stage>; accent: string }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const flight = useRef({ p: 0, travel: 0 });
  const seeds = useMemo(() => {
    const r = rng(3);
    return Array.from({ length: STARS }, () => ({ a: r() * Math.PI * 2, rad: 5 + r() * 70, z: r() * DEPTH, size: 0.05 + r() * 0.1, warm: r() < 0.1 }));
  }, []);

  useEffect(() => {
    const c = new THREE.Color();
    const tint = new THREE.Color(accent);
    seeds.forEach((s, i) => {
      c.set('#dfe4ee');
      if (s.warm) c.lerp(tint, 0.7);
      mesh.current?.setColorAt(i, c);
    });
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [seeds, accent]);

  useFrame((s, dt) => {
    const d = THREE.MathUtils.clamp(dt, 1 / 240, 0.05);
    const f = flight.current;
    f.p = damp(f.p, stage.current.p, 4, d);
    f.travel += d * (1.5 + f.p * f.p * 300);
    const streak = f.p * f.p * 24;
    for (let i = 0; i < STARS; i++) {
      const st = seeds[i];
      const z = -((((st.z - f.travel) % DEPTH) + DEPTH) % DEPTH);
      const near = clamp01((-z - 1) / 6);
      dummy.position.set(Math.cos(st.a) * st.rad, Math.sin(st.a) * st.rad, z - streak / 2);
      dummy.scale.set(st.size * near, st.size * near, (st.size + streak) * near);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(i, dummy.matrix);
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;

    // Depois do letreiro a câmera desce, como na abertura de um filme; depois acompanha o ponteiro.
    const cam = s.camera as THREE.PerspectiveCamera;
    const pan = smooth(clamp01(stage.current.arrive / 0.4));
    cam.rotation.x = damp(cam.rotation.x, (1 - pan) * 0.42 + stage.current.py * 0.03 * pan, 4, d);
    cam.rotation.y = damp(cam.rotation.y, -stage.current.px * 0.04 * pan, 4, d);
    const fov = 55 + f.p * f.p * 24;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, STARS]} frustumCulled={false}>
      <boxGeometry />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** O modelo detalhado da Estrela da Morte, normalizado para o raio pedido. */
function StationModel({ radius }: { radius: number }) {
  const { scene } = useGLTF(DEATH_STAR_URL);
  // Clone: o mesmo modelo aparece em outras seções, e um objeto 3D só pode estar num lugar.
  const model = useMemo(() => scene.clone(true), [scene]);
  const scale = useMemo(() => {
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    return (radius * 2) / (Math.max(size.x, size.y, size.z) || 1);
  }, [model, radius]);
  return (
    <group scale={scale}>
      <Center>
        <primitive object={model} />
      </Center>
    </group>
  );
}

/**
 * A Estrela da Morte ao longe: aparece quando a câmera desce. O modelo é pesado, então a página
 * abre com uma esfera lisa no lugar e troca pelo modelo detalhado assim que ele termina de baixar.
 */
function Station() {
  const g = useRef<THREE.Group>(null);
  const wide = useThree((s) => s.viewport.aspect > 1);
  useFrame((s) => {
    // Balança de leve em vez de girar: o prato do superlaser fica sempre à vista.
    if (g.current) g.current.rotation.y = -0.35 + Math.sin(s.clock.elapsedTime * 0.08) * 0.18;
  });
  // Em tela alta não há canto livre: o nome e a nave ocupam o quadro.
  if (!wide) return null;
  return (
    <group ref={g} position={[70, -62, -170]} rotation={[0.1, 0, 0.08]}>
      <Suspense
        fallback={
          <mesh>
            <sphereGeometry args={[26, 64, 48]} />
            <meshStandardMaterial color="#6f7178" roughness={0.85} metalness={0.2} />
          </mesh>
        }
      >
        <StationModel radius={26} />
      </Suspense>
    </group>
  );
}

/**
 * A nave do lado escolhido: entra por cima da câmera, vinda de trás, voa para o fundo, vira e
 * estaciona de lado. No scroll, aponta de novo para a frente e dispara.
 */
function Ship({ model, stage }: { model: FighterModel; stage: MutableRefObject<Stage> }) {
  const { scene } = useGLTF(model.url);
  const ship = useMemo(() => scene.clone(true), [scene]);
  const unit = useMemo(() => {
    const probe = scene.clone(true);
    probe.position.set(0, 0, 0);
    probe.rotation.set(0, 0, 0);
    probe.scale.set(1, 1, 1);
    probe.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(probe).getSize(new THREE.Vector3());
    return 1 / (Math.max(size.x, size.y, size.z) || 1);
  }, [scene]);
  const wide = useThree((s) => s.viewport.aspect > 1);
  const g = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const go = useRef(0);

  useFrame((s, dt) => {
    if (!g.current) return;
    const d = Math.min(dt, 0.05);
    const t = s.clock.elapsedTime;
    const a = stage.current.arrive;
    go.current = damp(go.current, stage.current.p, 4, d);
    const p = go.current;
    const home = wide ? { x: 3.1, y: -0.2, z: -8 } : { x: 0, y: 1.9, z: -9 };
    const size = wide ? 3.3 : 2.3;

    // Chegada: de trás e de cima da câmera até o ponto de parada.
    const e = expoOut(a);
    const turn = smooth(clamp01((a - 0.45) / 0.55));
    // Partida (scroll): desfaz a curva e some à frente.
    const leave = smooth(clamp01(p / 0.3));
    const away = Math.pow(clamp01((p - 0.12) / 0.7), 2);

    g.current.visible = a > 0.001 && away < 0.99;
    g.current.position.set(
      lerp(-1.2, home.x, e) + Math.sin(t * 0.6) * 0.08 * turn - away * home.x,
      lerp(5.5, home.y, e) + Math.sin(t * 0.9) * 0.12 * turn + stage.current.py * 0.15 * turn,
      lerp(7, home.z, e) - away * 420
    );
    const side = turn * (1 - leave);
    g.current.rotation.set(side * 0.12 + (1 - e) * -0.2, side * -1.15, Math.sin(turn * Math.PI) * -0.7 * (1 - leave) + side * 0.12 + Math.sin(t * 0.7) * 0.04);
    g.current.scale.set(size, size, size * (1 + away * 26));
    if (glow.current) glow.current.intensity = 6 + (1 - e) * 30 + leave * 40;
  });

  return (
    <group ref={g} visible={false}>
      <group rotation={[0, Math.PI, 0]}>
        <group rotation={model.fix} scale={unit}>
          <Center>
            <primitive object={ship} />
          </Center>
        </group>
      </group>
      <pointLight ref={glow} position={[0, 0, 0.45]} intensity={6} distance={3} color={model.engine} />
    </group>
  );
}

interface Props {
  ready: boolean;
}

/**
 * Início, "abertura": um letreiro curto sobe em perspectiva dizendo quem é o Bernardo; a câmera
 * desce, a nave do lado escolhido passa por cima e estaciona, e o nome fica em primeiro plano.
 * No scroll a nave dispara e leva o visitante para o resto do site.
 */
export default function CrawlHero({ ready }: Props) {
  const { config } = useSide();
  const { t, profile } = useLang();
  const reduced = prefersReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const crawlRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const blackRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const stage = useRef<Stage>({ arrive: reduced ? 1 : 0, p: 0, px: 0, py: 0 });
  const [inView, setInView] = useState(true);
  const [crawling, setCrawling] = useState(!reduced);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '80px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduced || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      stage.current.px = (e.clientX / window.innerWidth) * 2 - 1;
      stage.current.py = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, [reduced]);

  const skip = useCallback(() => {
    tlRef.current?.progress(1);
  }, []);

  // A abertura: letreiro → chegada da nave → nome e botões.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const plane = planeRef.current;
    const text = textRef.current;
    if (!root || !plane || !text) return;
    const lines = titleRef.current?.querySelectorAll('[data-line]') ?? [];
    if (reduced) {
      gsap.set(crawlRef.current, { autoAlpha: 0 });
      gsap.set(lines, { autoAlpha: 1 });
      return;
    }
    const ctx = gsap.context(() => {
      gsap.set(lines, { autoAlpha: 0, y: 24 });
      gsap.set(text, { y: 0 });
      if (!ready) return;
      const tl = gsap.timeline({ onComplete: () => setCrawling(false) });
      tl.to(text, { y: () => -(text.offsetHeight + plane.offsetHeight * 0.82), duration: 10, ease: 'none' })
        .to(crawlRef.current, { autoAlpha: 0, duration: 1.2, ease: 'power1.in' }, '-=1.4')
        .to(stage.current, { arrive: 1, duration: 2.8, ease: 'power1.inOut' }, '-=0.9')
        .to(lines, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.1 }, '-=1.5');
      tlRef.current = tl;
    }, root);
    return () => {
      tlRef.current = null;
      ctx.revert();
    };
  }, [ready, reduced]);

  // Scroll: a nave dispara, o nome sobe e some, e a tela escurece para a próxima seção.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;
    const st = ScrollTrigger.create({
      trigger: root,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        const p = self.progress;
        stage.current.p = p;
        // Quem rola não quer esperar o letreiro.
        if (p > 0.03 && tlRef.current && tlRef.current.progress() < 1) tlRef.current.progress(1);
        if (titleRef.current) {
          titleRef.current.style.opacity = String(clamp01(1 - p * 2.2));
          titleRef.current.style.transform = `translateY(${-p * 90}px)`;
        }
        if (blackRef.current) blackRef.current.style.opacity = String(clamp01((p - 0.8) / 0.2));
      },
    });
    return () => st.kill();
  }, [reduced]);

  return (
    <section ref={rootRef} id="inicio" className="relative bg-sith-void" style={{ height: reduced ? undefined : '180vh' }}>
      <h1 className="sr-only">
        {PROFILE.name} — {profile.role}
      </h1>
      <div className="sticky top-0 h-[100svh] min-h-[600px] overflow-hidden">
        <div className="absolute inset-0">
          <Canvas
            frameloop={inView ? 'always' : 'never'}
            dpr={[1, 1.5]}
            camera={{ position: [0, 0, 0], fov: 55, near: 0.1, far: 500 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            aria-hidden
          >
            <ambientLight intensity={0.4} />
            <directionalLight position={[-30, 20, 10]} intensity={3} />
            <directionalLight position={[20, -5, -20]} intensity={1.4} color={config.accent} />
            <Starfield stage={stage} accent={config.accent} />
            <Station />
            <Suspense fallback={null}>
              <Ship model={config.fighter} stage={stage} />
            </Suspense>
          </Canvas>
        </div>

        {/* Letreiro em perspectiva */}
        <div
          ref={crawlRef}
          aria-hidden={!crawling}
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ perspective: '340px', perspectiveOrigin: '50% 36%', maskImage: 'linear-gradient(to bottom, transparent 8%, black 46%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 8%, black 46%)' }}
        >
          <div ref={planeRef} className="absolute bottom-0 left-1/2 h-[150vh] w-[min(96vw,780px)] [--tilt:26deg] sm:[--tilt:36deg]" style={{ transform: 'translateX(-50%) rotateX(var(--tilt))', transformOrigin: '50% 100%' }}>
            <div ref={textRef} className="absolute left-0 top-full w-full text-center will-change-transform">
              <p className="font-mono text-[clamp(11px,1.5vw,16px)] uppercase tracking-[0.5em] text-sith-crimson">{t('hero.crawlKicker', { year: new Date().getFullYear() })}</p>
              <p className="mt-6 font-display text-[clamp(44px,9vw,104px)] font-medium uppercase leading-[0.95] tracking-tight text-sith-ink">{PROFILE.name}</p>
              {(['hero.crawl1', 'hero.crawl2', 'hero.crawl3'] as const).map((k) => (
                <p key={k} className="mt-10 text-justify font-display text-[clamp(27px,3.6vw,42px)] font-medium leading-[1.35] text-sith-ink" style={{ textAlignLast: 'center' }}>
                  {t(k)}
                </p>
              ))}
            </div>
          </div>
        </div>

        {/* Tela final: o nome em primeiro plano */}
        <div ref={titleRef} className="pointer-events-none absolute inset-0 flex items-end px-6 pb-[13vh] sm:px-10 md:items-center md:px-[7vw] md:pb-0 lg:px-[9vw]">
          <div className="max-w-2xl">
            <p data-line className="font-display text-[clamp(20px,2.6vw,34px)] font-light italic leading-tight text-sith-muted">
              {config.copy.tagline.join(' ')}
            </p>
            <p data-line className="mt-3 font-display text-[clamp(72px,13.5vw,200px)] font-light leading-[0.86] tracking-tight text-sith-ink">
              {PROFILE.name.split(' ')[0]}
              <span className="text-sith-crimson text-glow-crimson">.</span>
            </p>
            <p data-line className="mt-5 font-mono text-[10px] uppercase tracking-[0.28em] text-sith-muted sm:text-[11px]">
              {PROFILE.name} — {profile.role}
            </p>
            <p data-line className="mt-3 font-mono text-[10px] uppercase tracking-[0.24em] text-sith-crimson">
              <span className="blink-dot mr-2 inline-block h-1.5 w-1.5 rounded-full bg-sith-crimson align-middle" />
              {t('hero.available')}
            </p>
            <div data-line className="pointer-events-auto mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={() => scrollToId('contato')} className="pixel-btn">
                {t('hero.contact')}
              </button>
              <button type="button" onClick={() => scrollToId('campanhas')} className="border border-sith-line px-5 py-3 font-mono text-[11px] uppercase tracking-[0.2em] text-sith-ink transition-colors hover:border-sith-crimson hover:text-sith-crimson">
                {t('hero.work')}
              </button>
            </div>
          </div>
        </div>

        {crawling && (
          <button type="button" onClick={skip} className="absolute bottom-6 right-5 z-[4] font-mono text-[10px] uppercase tracking-[0.28em] text-sith-faint transition-colors hover:text-sith-ink sm:right-8">
            {t('hero.skip')}
          </button>
        )}
        <div ref={blackRef} aria-hidden className="pointer-events-none absolute inset-0 bg-sith-void opacity-0" />
      </div>
    </section>
  );
}
