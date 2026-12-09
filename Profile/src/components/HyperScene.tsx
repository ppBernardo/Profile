import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { FLY_FROM, FLY_TO, GRID_FROM, GRID_TO } from '../lib/hyper';

export interface StarDay {
  date: string;
  count: number;
  level: number;
}

const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;
const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** Distância entre um dia e o seguinte ao longo do túnel. */
const DZ = 1.15;
const LEAD = 10;
/** A grade final fica a esta distância da câmera. */
const GRID_Z = -30;
const FILLER = 700;
const TUNNEL = 170;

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

interface FieldProps {
  days: StarDay[];
  /** Em que coluna da semana cai o dia 1º de janeiro (0 = domingo). */
  offset: number;
  accent: string;
  progress: MutableRefObject<{ v: number }>;
  hover: MutableRefObject<number | null>;
  onHover: (i: number | null) => void;
}

/**
 * Cada dia do ano é uma estrela num túnel: a câmera o atravessa de janeiro a dezembro e as
 * estrelas esticam em riscos conforme a velocidade do scroll. No fim, as estrelas saem do túnel
 * e se organizam na grade de contribuições do GitHub.
 */
function Field({ days, offset, accent, progress, hover, onHover }: FieldProps) {
  const stars = useRef<THREE.InstancedMesh>(null);
  const filler = useRef<THREE.InstancedMesh>(null);
  const aspect = useThree((s) => s.viewport.aspect);
  const n = days.length;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const flight = useRef({ p: 0, travel: 0, speed: 0, first: true });
  const lift = useMemo(() => new Float32Array(n), [n]);

  // Lugar de cada estrela no túnel e de onde ela vem ao montar a grade.
  const seeds = useMemo(() => {
    const r = rng(11);
    return days.map(() => ({ a: r() * Math.PI * 2, rad: 2.2 + r() * 7.5, far: 6 + r() * 40, jitter: r() }));
  }, [days]);
  const dust = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: FILLER }, () => ({ a: r() * Math.PI * 2, rad: 3 + r() * 14, z: r() * TUNNEL, size: 0.035 + r() * 0.06 }));
  }, []);

  // A grade: semanas na horizontal em tela larga; em tela alta ela gira e as semanas descem.
  const grid = useMemo(() => {
    const tall = aspect < 1;
    const weeks = Math.ceil((offset + n) / 7);
    const visH = 2 * Math.abs(GRID_Z) * Math.tan(THREE.MathUtils.degToRad(25));
    const visW = visH * aspect;
    const cell = tall ? Math.min((visH * 0.62) / weeks, (visW * 0.8) / 7) : Math.min((visW * 0.84) / weeks, (visH * 0.4) / 7);
    const pos = days.map((_, i) => {
      const k = offset + i;
      const week = Math.floor(k / 7) - (weeks - 1) / 2;
      const dow = (k % 7) - 3;
      return tall ? new THREE.Vector3(dow * cell, -week * cell + visH * 0.06, GRID_Z) : new THREE.Vector3(week * cell, -dow * cell + visH * 0.05, GRID_Z);
    });
    return { pos, cell };
  }, [aspect, days, n, offset]);

  useEffect(() => {
    const c = new THREE.Color();
    const base = new THREE.Color(accent);
    const white = new THREE.Color('#ffffff');
    days.forEach((day, i) => {
      if (day.level === 0) c.setScalar(0.07);
      else c.copy(base).multiplyScalar([0, 0.45, 0.7, 1, 1][day.level]).lerp(white, [0, 0.05, 0.1, 0.2, 0.55][day.level]);
      stars.current?.setColorAt(i, c);
    });
    if (stars.current?.instanceColor) stars.current.instanceColor.needsUpdate = true;
  }, [days, accent]);

  useFrame((s, dt) => {
    const d = THREE.MathUtils.clamp(dt, 1 / 240, 0.05);
    const f = flight.current;
    f.p = f.first ? progress.current.v : damp(f.p, progress.current.v, 4.5, d);
    f.first = false;
    const fly = clamp01((f.p - FLY_FROM) / (FLY_TO - FLY_FROM));
    const travel = fly * (n + LEAD + 4) * DZ;
    f.speed = damp(f.speed, clamp01(Math.abs(travel - f.travel) / d / 70), 6, d);
    f.travel = travel;
    const build = clamp01((f.p - GRID_FROM) / (GRID_TO - GRID_FROM));
    const building = f.p > FLY_TO;

    // Câmera: abre o campo de visão no salto e balança de leve com o ponteiro.
    const cam = s.camera as THREE.PerspectiveCamera;
    const fov = 50 + (building ? 0 : f.speed * 16);
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = damp(cam.fov, fov, 5, d);
      cam.updateProjectionMatrix();
    }
    cam.rotation.set(s.pointer.y * 0.02 * (1 - build), -s.pointer.x * 0.03 * (1 - build), Math.sin(s.clock.elapsedTime * 0.2) * 0.02 * (1 - build));

    const streak = f.speed * 14;
    for (let i = 0; i < n; i++) {
      const day = days[i];
      const seed = seeds[i];
      const size = 0.07 + day.level * 0.075;
      if (!building) {
        // No túnel: some ao passar pela câmera.
        const z = -(i + LEAD) * DZ + travel;
        const near = clamp01((-z - 0.5) / 3);
        dummy.position.set(Math.cos(seed.a) * seed.rad, Math.sin(seed.a) * seed.rad, z - streak / 2);
        dummy.scale.set(size * near, size * near, (size + streak) * near);
      } else {
        // Montagem: cada estrela vem de fora do quadro até o lugar dela, janeiro primeiro.
        const k = smooth(clamp01((build - (i / n) * 0.55) / 0.45));
        const to = grid.pos[i];
        lift[i] = damp(lift[i], hover.current === i ? 1 : 0, 12, d);
        const cell = grid.cell * (0.78 + lift[i] * 0.5);
        dummy.position.set(lerp(to.x * 3.2 + Math.cos(seed.a) * 14, to.x, k), lerp(to.y * 3.2 + Math.sin(seed.a) * 14, to.y, k), lerp(GRID_Z + seed.far, to.z + lift[i] * 1.5, k));
        const tail = (1 - k) * 2.5;
        dummy.scale.set(lerp(size, cell, k) * clamp01(k * 4), lerp(size, cell, k) * clamp01(k * 4), lerp(size + tail, 0.05, k) * clamp01(k * 4));
      }
      dummy.updateMatrix();
      stars.current?.setMatrixAt(i, dummy.matrix);
    }
    if (stars.current) stars.current.instanceMatrix.needsUpdate = true;

    // Poeira de fundo: dá densidade ao salto e apaga quando a grade monta.
    const fade = 1 - build;
    for (let i = 0; i < FILLER; i++) {
      const p = dust[i];
      const z = -((((p.z - travel) % TUNNEL) + TUNNEL) % TUNNEL);
      const near = clamp01((-z - 0.5) / 3) * fade;
      dummy.position.set(Math.cos(p.a) * p.rad, Math.sin(p.a) * p.rad, z - streak / 2);
      dummy.scale.set(p.size * near, p.size * near, (p.size + streak) * near);
      dummy.updateMatrix();
      filler.current?.setMatrixAt(i, dummy.matrix);
    }
    if (filler.current) filler.current.instanceMatrix.needsUpdate = true;
  });

  const move = (e: ThreeEvent<PointerEvent>) => {
    const id = flight.current.p > GRID_TO - 0.02 ? (e.instanceId ?? null) : null;
    if (id !== hover.current) {
      hover.current = id;
      onHover(id);
    }
  };
  const out = () => {
    if (hover.current !== null) {
      hover.current = null;
      onHover(null);
    }
  };

  return (
    <>
      <instancedMesh ref={stars} args={[undefined, undefined, n]} frustumCulled={false} onPointerMove={move} onPointerOut={out}>
        <boxGeometry />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={filler} args={[undefined, undefined, FILLER]} frustumCulled={false} raycast={() => null}>
        <boxGeometry />
        <meshBasicMaterial color="#b9c0cc" toneMapped={false} />
      </instancedMesh>
    </>
  );
}

interface Props {
  days: StarDay[];
  offset: number;
  accent: string;
  progress: MutableRefObject<{ v: number }>;
  active: boolean;
  onHover: (i: number | null) => void;
}

export default function HyperScene({ days, offset, accent, progress, active, onHover }: Props) {
  const hover = useRef<number | null>(null);
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 0], fov: 50, near: 0.1, far: 400 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onPointerLeave={() => {
        hover.current = null;
        onHover(null);
      }}
      aria-hidden
    >
      <Field days={days} offset={offset} accent={accent} progress={progress} hover={hover} onHover={onHover} />
    </Canvas>
  );
}
