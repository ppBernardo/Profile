import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Center, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { FighterModel } from '../data/sides';
import { useSide } from '../context/SideContext';
import { useLang } from '../i18n/LangContext';
import { prefersReducedMotion } from '../lib/scroll';

gsap.registerPlugin(ScrollTrigger);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, t: number) => {
  const u = clamp01((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const damp = THREE.MathUtils.damp;

/** Cor do chão no fim do pouso — a seção de contato começa exatamente com ela. */
export const TATOOINE_GROUND = '#c9a260';

/** Os quatro atos da descida, em frações do progresso (0–1). */
const REENTRY = 0.24;
const CRUISE = 0.5;
const LAND = 0.8;
/** O relevo das dunas se repete a cada PERIOD em z: o chão desliza sem emenda. */
const PERIOD = 90;
const SHIP_Z = -6;
/** Piloto automático: quanto tempo o voo leva sozinho, da órbita ao pouso, sem scroll. */
const FLIGHT_SECONDS = 22;
/** Até onde ele vai sozinho no desktop: nave pousada. O trecho final (câmera baixando até a areia) é do scroll. */
const AUTO_CAP = 0.925;

interface Descent {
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

/** Altura das dunas num ponto. Periódica em z, e plana na faixa central onde a nave pousa. */
function duneHeight(x: number, z: number) {
  const k = (Math.PI * 2) / PERIOD;
  const lane = clamp01((Math.abs(x) - 5) / 16);
  return (Math.sin(z * k * 2 + x * 0.07) * 1.5 + Math.sin(z * k * 3 - x * 0.11 + 1.3) * 0.9 + Math.sin(x * 0.045 + 0.6) * 2.4) * lane + lane * 1.2;
}

/** Textura do planeta visto da órbita: faixas de areia e manchas, desenhadas uma vez. */
function planetTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = rng(8);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#b98a52');
    g.addColorStop(0.5, '#d8b070');
    g.addColorStop(1, '#a9763f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(${r() < 0.5 ? '120,80,40' : '240,210,150'},${0.05 + r() * 0.12})`;
      ctx.beginPath();
      ctx.ellipse(r() * 512, r() * 256, 12 + r() * 70, 3 + r() * 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tudo que fica fora da nave: estrelas, planeta, calor da reentrada, dunas, sóis, sombra e poeira. */
function World({ state, accent }: { state: MutableRefObject<Descent>; accent: string }) {
  const stars = useRef<THREE.Points>(null);
  const planet = useRef<THREE.Group>(null);
  const sparks = useRef<THREE.InstancedMesh>(null);
  const glow = useRef<THREE.Mesh>(null);
  const ground = useRef<THREE.Group>(null);
  const suns = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const dust = useRef<THREE.Points>(null);
  const fog = useRef<THREE.Fog>(null);
  const flight = useRef({ p: 0, travel: 0, t: 0, cx: 0 });
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tex = useMemo(() => planetTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);

  const starGeo = useMemo(() => {
    const r = rng(2);
    const pos = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const th = r() * Math.PI * 2;
      const ph = Math.acos(2 * r() - 1);
      pos.set([400 * Math.sin(ph) * Math.cos(th), 400 * Math.cos(ph), -Math.abs(400 * Math.sin(ph) * Math.sin(th))], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  const duneGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(260, PERIOD * 4, 120, 160);
    g.rotateX(-Math.PI / 2);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, duneHeight(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, []);

  const sparkSeeds = useMemo(() => {
    const r = rng(4);
    return Array.from({ length: 130 }, () => ({ a: r() * Math.PI * 2, rad: 0.9 + r() * 6, z: r() * 60, len: 0.6 + r() * 2.2 }));
  }, []);
  const cold = useMemo(() => new THREE.Color('#dfe6f2'), []);
  const hot = useMemo(() => new THREE.Color('#ffb060'), []);
  // Poeira como névoa: pontos grandes com uma textura esfumada, sem contorno.
  const dustTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new THREE.CanvasTexture(c);
  }, []);
  const dustGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3));
    return g;
  }, []);
  useEffect(
    () => () => {
      dustTex.dispose();
      dustGeo.dispose();
    },
    [dustTex, dustGeo]
  );
  const dustSeeds = useMemo(() => {
    const r = rng(6);
    return Array.from({ length: 90 }, () => ({ a: r() * Math.PI * 2, speed: 0.3 + r() * 1.2, rise: 0.1 + r() * 0.6 }));
  }, []);

  useFrame((s, dt) => {
    const d = THREE.MathUtils.clamp(dt, 1 / 240, 0.05);
    const f = flight.current;
    f.p = damp(f.p, state.current.p, 4, d);
    f.t += d;
    const p = f.p;
    const heat = Math.sin(Math.PI * clamp01((p - REENTRY) / (CRUISE + 0.04 - REENTRY)));
    const air = smooth(CRUISE - 0.08, CRUISE + 0.04, p);
    const land = smooth(LAND, 0.93, p);

    // Estrelas e planeta: a órbita.
    if (stars.current) {
      // O céu inteiro gira devagar: mesmo em órbita, a nave está sempre em curva.
      stars.current.rotation.z = f.t * 0.008;
      stars.current.rotation.x = Math.sin(f.t * 0.05) * 0.04;
      (stars.current.material as THREE.PointsMaterial).opacity = 1 - smooth(REENTRY, REENTRY + 0.12, p);
      stars.current.visible = p < REENTRY + 0.13;
    }
    if (planet.current) {
      const k = smooth(0, REENTRY + 0.1, p);
      planet.current.visible = p < REENTRY + 0.12;
      planet.current.position.set(lerp(9, 0, k), lerp(-13, -33, k), lerp(-150, -46, k * k));
      planet.current.rotation.y = f.t * 0.02 + 0.4;
    }

    // Reentrada: um escudo de calor na frente da nave e faíscas passando.
    if (glow.current) {
      glow.current.visible = heat > 0.02;
      glow.current.scale.set(1.15 + Math.sin(f.t * 40) * 0.06, 1.15 + Math.cos(f.t * 37) * 0.06, 0.5);
      // Some quando o céu do deserto aparece: contra o céu claro o brilho virava um disco.
      (glow.current.material as THREE.MeshBasicMaterial).opacity = heat * 0.34 * (1 - air);
    }
    // Riscos de velocidade o tempo todo: poeira de estrelas na órbita, faíscas na reentrada,
    // areia no vento sobre as dunas. É o que mantém a sensação de voo mesmo sem scroll.
    if (sparks.current) {
      const wind = Math.max(heat, 0.34 * (1 - land));
      sparks.current.visible = wind > 0.02;
      (sparks.current.material as THREE.MeshBasicMaterial).color.lerpColors(cold, hot, Math.max(heat, air * 0.6));
      const rate = 46 + heat * 60;
      sparkSeeds.forEach((sp, i) => {
        const z = -55 + ((f.t * rate + sp.z) % 60);
        const y = Math.sin(sp.a) * sp.rad - 0.5;
        // Sobre as dunas, nada passa por baixo do chão.
        dummy.position.set(Math.cos(sp.a) * sp.rad, air > 0.5 ? Math.abs(y) * 0.8 - 0.6 : y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0.03 * wind, 0.03 * wind, sp.len * (0.5 + heat) * wind * 1.4);
        dummy.updateMatrix();
        sparks.current!.setMatrixAt(i, dummy.matrix);
      });
      sparks.current.instanceMatrix.needsUpdate = true;
    }

    // Voo rasante: o chão corre sozinho e freia no pouso; a nave desce até ele.
    f.travel += d * lerp(46, 0, land) * air;
    const gy = lerp(-9, -1.95, smooth(CRUISE, 0.92, p));
    if (ground.current) {
      ground.current.visible = air > 0.01;
      ground.current.position.set(0, gy, -PERIOD * 1.4 + (f.travel % PERIOD));
    }
    if (suns.current) {
      suns.current.visible = air > 0.01;
      suns.current.position.y = lerp(26, 9, smooth(CRUISE, 1, p));
    }
    if (fog.current) {
      fog.current.near = lerp(600, 26, air);
      fog.current.far = lerp(2400, 230, air);
    }
    if (shadow.current) {
      const close = smooth(CRUISE, 0.92, p);
      shadow.current.visible = air > 0.2;
      shadow.current.position.set(f.cx * 3.2, gy + 0.06, SHIP_Z + 0.2);
      shadow.current.scale.setScalar(lerp(2.6, 0.95, close));
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = lerp(0.08, 0.42, close);
    }

    // Poeira: uma névoa baixa que se espalha em anel quando a nave toca o chão.
    if (dust.current) {
      const k = clamp01((p - 0.87) / 0.12);
      dust.current.visible = k > 0 && k < 1;
      const pos = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      dustSeeds.forEach((ds, i) => {
        const r = 0.5 + k * 5.5 * ds.speed;
        pos.setXYZ(i, Math.cos(ds.a) * r, gy + 0.15 + Math.sin(k * Math.PI) * ds.rise, SHIP_Z + Math.sin(ds.a) * r * 0.7);
      });
      pos.needsUpdate = true;
      const mat = dust.current.material as THREE.PointsMaterial;
      mat.opacity = Math.sin(k * Math.PI) * 0.16;
      mat.size = 1.2 + k * 2.2;
    }

    // Câmera: treme na reentrada; no pouso sai de trás da nave, dá a volta e baixa o olhar até a areia.
    const cam = s.camera as THREE.PerspectiveCamera;
    const orbit = smooth(0.86, 0.97, p);
    const drop = smooth(0.94, 1, p);
    const shake = heat * 0.035;
    f.cx = damp(f.cx, state.current.px * 0.35 * (1 - land), 2, d);
    cam.position.set(lerp(f.cx, 6.5, orbit) + Math.sin(f.t * 21) * shake, lerp(0.7, gy + 1.4, orbit) + Math.cos(f.t * 17) * shake, lerp(0.6, SHIP_Z + 2.5, orbit));
    cam.lookAt(lerp(f.cx * 1.6, 0, orbit), lerp(-0.6, gy + 0.6 - drop * 3, orbit), lerp(-30, SHIP_Z, orbit));
    cam.rotation.z += -f.cx * 0.12 * (1 - orbit);
    const fov = 52 + heat * 14;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  });

  return (
    <>
      <fog ref={fog} attach="fog" args={['#d99a5c', 600, 2400]} />
      <points ref={stars} geometry={starGeo}>
        <pointsMaterial color="#ffffff" size={1.4} sizeAttenuation transparent depthWrite={false} fog={false} />
      </points>

      <group ref={planet}>
        <mesh>
          <sphereGeometry args={[30, 64, 48]} />
          <meshStandardMaterial map={tex} roughness={0.95} metalness={0} fog={false} />
        </mesh>
        <mesh scale={1.035}>
          <sphereGeometry args={[30, 48, 32]} />
          <meshBasicMaterial color="#ffb070" transparent opacity={0.16} side={THREE.BackSide} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
      </group>

      <mesh ref={glow} position={[0, -0.5, SHIP_Z - 0.9]} visible={false}>
        <sphereGeometry args={[1, 24, 16]} />
        <meshBasicMaterial color="#ff7a2e" transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
      </mesh>
      <instancedMesh ref={sparks} args={[undefined, undefined, sparkSeeds.length]} frustumCulled={false} visible={false}>
        <boxGeometry />
        <meshBasicMaterial color="#ffb060" toneMapped={false} fog={false} />
      </instancedMesh>

      <group ref={ground} visible={false}>
        <mesh geometry={duneGeo}>
          <meshStandardMaterial color="#c9955a" roughness={1} metalness={0} />
        </mesh>
      </group>
      <group ref={suns} position={[0, 26, -330]} visible={false}>
        <mesh position={[46, 4, 0]}>
          <circleGeometry args={[17, 48]} />
          <meshBasicMaterial color="#fff3cf" toneMapped={false} fog={false} />
        </mesh>
        <mesh position={[46, 4, -1]}>
          <circleGeometry args={[46, 48]} />
          <meshBasicMaterial color="#ffb86a" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
        <mesh position={[-6, -8, 0]}>
          <circleGeometry args={[11, 48]} />
          <meshBasicMaterial color="#ffc59a" toneMapped={false} fog={false} />
        </mesh>
        <mesh position={[-6, -8, -1]}>
          <circleGeometry args={[30, 48]} />
          <meshBasicMaterial color="#ff8a4a" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </mesh>
      </group>

      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <circleGeometry args={[1, 32]} />
        <meshBasicMaterial color="#2a1608" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <points ref={dust} geometry={dustGeo} frustumCulled={false} visible={false}>
        <pointsMaterial map={dustTex} color="#e8c896" size={1.4} sizeAttenuation transparent opacity={0} depthWrite={false} fog={false} />
      </points>

      <ambientLight intensity={0.55} />
      <directionalLight position={[30, 14, -40]} intensity={3.2} color="#ffd9a8" />
      <directionalLight position={[-20, 10, 20]} intensity={0.9} color={accent} />
    </>
  );
}

/**
 * A nave do lado escolhido. Passa por cima da câmera e alinha com o planeta, mergulha em curvas
 * largas na reentrada, nivela sobre as dunas e pousa: o TIE assenta sobre as próprias asas; o
 * X-wing baixa o trem de pouso.
 */
function Lander({ model, state, gear: hasGear }: { model: FighterModel; state: MutableRefObject<Descent>; gear: boolean }) {
  const { scene } = useGLTF(model.url);
  const ship = useMemo(() => scene.clone(true), [scene]);
  // Proporções do modelo já na orientação de voo: a altura diz onde ele toca o chão.
  const { unit, half } = useMemo(() => {
    const probe = new THREE.Group();
    const inner = scene.clone(true);
    probe.add(inner);
    probe.rotation.set(...model.fix);
    probe.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(probe).getSize(new THREE.Vector3());
    const max = Math.max(size.x, size.y, size.z) || 1;
    return { unit: 1 / max, half: size.y / max / 2 };
  }, [scene, model.fix]);
  const SIZE = 1.5;
  const g = useRef<THREE.Group>(null);
  const gear = useRef<THREE.Group>(null);
  const engine = useRef<THREE.PointLight>(null);
  const sm = useRef({ p: 0, x: 0, y: 0, vx: 0, vy: 0, first: true });

  useFrame((s, dt) => {
    if (!g.current) return;
    const d = THREE.MathUtils.clamp(dt, 1 / 240, 0.05);
    const t = s.clock.elapsedTime;
    const m = sm.current;
    m.p = m.first ? state.current.p : damp(m.p, state.current.p, 4, d);
    const p = m.p;
    const enter = smooth(0, 0.2, p);
    const heat = Math.sin(Math.PI * clamp01((p - REENTRY) / (CRUISE + 0.04 - REENTRY)));
    const cruise = smooth(CRUISE - 0.05, CRUISE + 0.05, p) * (1 - smooth(LAND - 0.04, LAND + 0.04, p));
    const land = smooth(LAND, 0.93, p);
    const settle = smooth(0.9, 0.96, p);
    const gy = lerp(-9, -1.95, smooth(CRUISE, 0.92, p));
    // Onde o casco para: sobre as asas (TIE) ou sobre as pernas (X-wing).
    const rest = gy + (hasGear ? half * SIZE + 0.34 : half * SIZE);

    // Trajetória: curvas em S na reentrada, serpenteio leve no rasante, e o ponteiro por cima.
    const free = 1 - land;
    const orbiting = 1 - smooth(REENTRY - 0.04, REENTRY + 0.04, p);
    const tx = (Math.sin(t * 0.33) * 0.5 * orbiting + Math.sin(t * 0.62) * 1.15 * heat + Math.sin(t * 0.42) * 0.6 * cruise + state.current.px * 1.3 * (0.4 + cruise * 0.6)) * free;
    const flyY = -0.55 + Math.sin(t * 0.8) * 0.12 * free + Math.sin(t * 0.47 + 1) * 0.18 * orbiting + state.current.py * 0.3 * cruise + heat * -0.25;
    const ty = lerp(lerp(4.2, flyY, enter), rest, land);
    const nx = m.first ? tx : damp(m.x, tx, 2.6, d);
    const ny = m.first ? ty : damp(m.y, ty, 3.2, d);
    m.vx = damp(m.vx, (nx - m.x) / d, 4, d);
    m.vy = damp(m.vy, (ny - m.y) / d, 4, d);
    m.x = nx;
    m.y = ny;
    m.first = false;

    // Entra por cima da câmera, vindo de trás; no fim, um leve quique ao tocar o chão.
    const bounce = Math.sin(settle * Math.PI) * 0.05 * (1 - settle);
    g.current.position.set(m.x, m.y - bounce, lerp(5.5, SHIP_Z, enter));
    // Inclinação tirada do movimento real: rola nas curvas, baixa o nariz no mergulho e levanta
    // antes do toque. Pousado, fica reto.
    const roll = THREE.MathUtils.clamp(-m.vx * 0.55, -0.85, 0.85) * free;
    const pitch = heat * 0.26 + THREE.MathUtils.clamp(-m.vy * 0.12, -0.25, 0.25) * free - Math.sin(land * Math.PI) * 0.14;
    g.current.rotation.set(pitch + Math.sin(t * 23) * heat * 0.012, THREE.MathUtils.clamp(-m.vx * 0.12, -0.25, 0.25) * free, roll + Math.sin(t * 19) * heat * 0.015);
    if (gear.current) gear.current.scale.y = Math.max(0.001, smooth(LAND - 0.02, LAND + 0.08, p));
    if (engine.current) engine.current.intensity = (5 + heat * 14 + cruise * 4) * (1 - settle * 0.85);
  });

  return (
    <group ref={g}>
      <group rotation={[0, Math.PI, 0]} scale={SIZE}>
        <group rotation={model.fix} scale={unit}>
          <Center>
            <primitive object={ship} />
          </Center>
        </group>
      </group>
      {hasGear && (
        <group ref={gear} position={[0, -half * SIZE + 0.04, 0]}>
          {[
            [-0.3, 0.3],
            [0.3, 0.3],
            [0, -0.5],
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, -0.17, z]}>
              <cylinderGeometry args={[0.018, 0.028, 0.34, 8]} />
              <meshStandardMaterial color="#3a3c42" roughness={0.6} metalness={0.6} />
            </mesh>
          ))}
        </group>
      )}
      <pointLight ref={engine} position={[0, 0, 0.7]} intensity={5} distance={4} color={model.engine} />
    </group>
  );
}

/**
 * Transição Projetos → Contato, "pouso da nave": o caça do lado escolhido entra em quadro com
 * Tatooine ao fundo, atravessa a reentrada com o casco em brasa, nivela sobre as dunas ao
 * entardecer e pousa. A câmera dá a volta e baixa até a areia, onde o contato começa.
 */
export default function TatooineEntry() {
  const { t } = useLang();
  const { config } = useSide();
  const tRef = useRef(t);
  tRef.current = t;
  const sectionRef = useRef<HTMLElement>(null);
  const hazeRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const sandRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const altRef = useRef<HTMLSpanElement>(null);
  const velRef = useRef<HTMLSpanElement>(null);
  const tempRef = useRef<HTMLSpanElement>(null);
  const phaseRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const state = useRef<Descent>({ p: 0, px: 0, py: 0 });
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);

  // A cena só existe quando a seção se aproxima e só anima enquanto está na tela.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const load = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '150% 0px' });
    const view = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '100px 0px' });
    load.observe(el);
    view.observe(el);
    return () => {
      load.disconnect();
      view.disconnect();
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const move = (e: PointerEvent) => {
      state.current.px = (e.clientX / window.innerWidth) * 2 - 1;
      state.current.py = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const reduced = prefersReducedMotion();

    const apply = (p: number) => {
      state.current.p = p;
      const heat = Math.sin(Math.PI * clamp01((p - REENTRY) / (CRUISE + 0.04 - REENTRY)));
      // Céu atrás da cena: laranja de plasma na reentrada, depois o entardecer do deserto.
      if (hazeRef.current) hazeRef.current.style.opacity = String(heat);
      if (skyRef.current) skyRef.current.style.opacity = String(smooth(CRUISE - 0.1, CRUISE + 0.03, p));
      // No fim a câmera baixa até a areia: a tela fica da cor exata do chão do contato.
      if (sandRef.current) sandRef.current.style.opacity = String(smooth(0.93, 1, p));

      if (altRef.current) altRef.current.textContent = `${Math.round(lerp(420, 0, smooth(0.04, 0.92, p)))} km`;
      if (velRef.current) velRef.current.textContent = `${lerp(7.8, 0, smooth(REENTRY, 0.92, p)).toFixed(1)} km/s`;
      if (tempRef.current) tempRef.current.textContent = `${Math.round(40 + heat * 1610)} °C`;
      if (phaseRef.current) phaseRef.current.textContent = tRef.current(p < REENTRY ? 'tat.phase1' : p < CRUISE ? 'tat.phase2' : p < LAND ? 'tat.phase4' : 'tat.phase3');
      if (barRef.current) barRef.current.style.transform = `scaleX(${p})`;
      if (hudRef.current) hudRef.current.style.opacity = String(1 - smooth(0.84, 0.92, p));
      if (titleRef.current) {
        const k = smooth(0.84, 0.92, p) * (1 - smooth(0.95, 1, p));
        titleRef.current.style.opacity = String(k);
        titleRef.current.style.transform = `translateY(${lerp(24, 0, k)}px)`;
      }
    };

    // O voo nunca para: enquanto a seção está na tela, a nave avança sozinha até pousar.
    // O scroll adianta a viagem; rolar para trás volta o voo para aquele ponto.
    const run = { scroll: 0, auto: 0, on: false, cap: AUTO_CAP };
    const tick = (_time: number, deltaMs: number) => {
      if (!run.on) return;
      const now = Math.max(run.scroll, run.auto);
      // Tempo real: em aparelho lento o voo dura os mesmos segundos, só com menos quadros.
      // (O teto evita um salto grande depois de a aba ficar em segundo plano.)
      run.auto = Math.min(run.cap, now + Math.min(deltaMs, 400) / 1000 / FLIGHT_SECONDS);
      apply(Math.max(run.scroll, run.auto));
    };

    // Decola quando a seção entra na tela, e reinicia se o visitante voltar para cima dela.
    // (Observador de interseção: funciona igual com a seção presa, no desktop, e solta, no celular.)
    const takeoff = new IntersectionObserver(
      ([e]) => {
        if (reduced) return;
        if (e.isIntersecting) run.on = true;
        else if (e.boundingClientRect.top > 0) {
          run.on = false;
          run.auto = 0;
          run.scroll = 0;
          apply(0);
        }
      },
      { threshold: 0.3 }
    );
    takeoff.observe(section);

    const mm = gsap.matchMedia();
    const ctx = gsap.context(() => {
      if (reduced) {
        apply(1);
        return;
      }
      apply(0);
      gsap.ticker.add(tick);
      // Desktop: a seção fica fixa e o scroll adianta o voo.
      mm.add('(min-width: 768px)', () => {
        run.cap = AUTO_CAP;
        ScrollTrigger.create({
          trigger: section,
          start: 'top top',
          end: '+=260%',
          pin: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            run.scroll = self.progress;
            if (self.direction < 0) run.auto = self.progress;
            run.on = true;
          },
        });
      });
      // Celular: sem pin — o voo inteiro toca sozinho, até a areia.
      mm.add('(max-width: 767px)', () => {
        run.cap = 1;
      });
    }, section);
    return () => {
      takeoff.disconnect();
      gsap.ticker.remove(tick);
      mm.revert();
      ctx.revert();
    };
  }, []);

  return (
    <section ref={sectionRef} className="relative h-[100svh] overflow-hidden bg-sith-void" aria-label={t('tat.aria')}>
      {/* O céu, atrás da cena 3D */}
      <div ref={hazeRef} aria-hidden className="absolute inset-0 opacity-0" style={{ background: 'radial-gradient(ellipse at 50% 60%, #ffb35a 0%, #e0621f 42%, #5a1c0a 100%)' }} />
      <div ref={skyRef} aria-hidden className="absolute inset-0 opacity-0" style={{ background: 'linear-gradient(180deg, #2a2148 0%, #8a4a5e 30%, #e98b4a 52%, #f2b66c 62%, #d99a5c 100%)' }} />

      <div className="absolute inset-0">
        {near && (
          <Canvas frameloop={inView ? 'always' : 'never'} dpr={[1, 1.5]} camera={{ position: [0, 0.5, 0], fov: 52, near: 0.1, far: 900 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }} aria-hidden>
            <World state={state} accent={config.accent} />
            <Suspense fallback={null}>
              <Lander model={config.fighter} state={state} gear={config.id === 'rebel'} />
            </Suspense>
          </Canvas>
        )}
      </div>

      {/* A areia toma a tela no fim */}
      <div ref={sandRef} aria-hidden className="pointer-events-none absolute inset-0 opacity-0" style={{ background: TATOOINE_GROUND }} />

      {/* Leituras de voo */}
      <div ref={hudRef} className="pointer-events-none absolute inset-0 z-10" aria-hidden>
        {['left-5 top-24 border-l border-t', 'right-5 top-24 border-r border-t', 'bottom-8 left-5 border-b border-l', 'bottom-8 right-5 border-b border-r'].map((c) => (
          <span key={c} className={`absolute h-6 w-6 border-sith-crimson/70 ${c}`} />
        ))}
        <div className="absolute left-8 top-28 font-mono text-[10px] uppercase tracking-[0.28em] text-sith-ink/80 sm:left-10" style={{ textShadow: '0 1px 6px rgb(0 0 0 / 0.6)' }}>
          <p className="text-sith-crimson">
            {'>'} <span ref={phaseRef}>{t('tat.phase1')}</span>
          </p>
          <p className="mt-3">
            {t('tat.alt')} <span ref={altRef} className="text-sith-ink">420 km</span>
          </p>
          <p className="mt-1">
            {t('tat.vel')} <span ref={velRef} className="text-sith-ink">7.8 km/s</span>
          </p>
          <p className="mt-1">
            {t('tat.hull')} <span ref={tempRef} className="text-sith-ink">40 °C</span>
          </p>
        </div>
        <div className="absolute bottom-12 left-8 right-8 sm:left-10 sm:right-10">
          <p className="mb-2 font-mono text-[9px] uppercase tracking-[0.3em] text-sith-ink/70" style={{ textShadow: '0 1px 6px rgb(0 0 0 / 0.6)' }}>
            {t('tat.trajectory')}
          </p>
          <div className="h-px w-full bg-sith-ink/20">
            <div ref={barRef} className="h-full origin-left bg-sith-crimson" style={{ transform: 'scaleX(0)' }} />
          </div>
        </div>
      </div>

      {/* Chegada */}
      <div ref={titleRef} className="pointer-events-none absolute bottom-[12%] left-6 z-10 opacity-0 sm:left-10 md:left-[7vw] lg:left-[9vw]" style={{ textShadow: '0 2px 18px rgb(0 0 0 / 0.55)' }}>
        <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-sith-ink/80">{t('tat.landed')}</p>
        <h2 className="mt-3 font-display text-[clamp(40px,8vw,56px)] font-light leading-[0.95] tracking-tight text-sith-ink md:text-[clamp(48px,5vw,80px)]">
          Tatooine<span className="text-sith-crimson">.</span>
        </h2>
        <p className="mt-3 max-w-xs text-sm text-sith-ink/85">{t('tat.sub')}</p>
      </div>
    </section>
  );
}
