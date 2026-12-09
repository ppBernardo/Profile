import { Suspense, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type MutableRefObject, type ReactNode, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Center, PerformanceMonitor, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FighterModel } from '../data/sides';
import { DEATH_STAR_URL, gateTravel, portTravel, travelOf, type TrenchState } from '../lib/trench';

const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;
const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const expoOut = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/** Comprimento de um bloco de trincheira; dois blocos iguais se revezam para parecer infinita. */
const LEN = 120;
/** A nave fica a esta distância à frente da câmera. */
const SHIP_Z = -5;

/** Gerador pseudoaleatório com semente: os dois blocos da trincheira saem idênticos. */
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

/** Maior dimensão de um modelo em espaço local. */
function maxDim(scene: THREE.Object3D) {
  const probe = scene.clone(true);
  probe.position.set(0, 0, 0);
  probe.rotation.set(0, 0, 0);
  probe.scale.set(1, 1, 1);
  probe.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(probe).getSize(new THREE.Vector3());
  return Math.max(size.x, size.y, size.z) || 1;
}

/** Tudo que a cena calcula por quadro e as partes compartilham. */
interface Flight {
  u: number;
  travel: number;
  speed: number;
  /** Quanto a câmera subiu da trincheira (final da defesa). */
  lift: number;
  /** Progresso do encerramento (u - n - 1), no ritmo do scroll. */
  p: number;
  /** Ponteiro suavizado: a câmera e as naves nunca pulam com o mouse. */
  px: number;
  py: number;
}

/** No encerramento: quando a trincheira some (corte) e quando as partículas nascem (clarão). */
const CUT = 0.36;
const burstAt = (attack: boolean) => (attack ? CUT : 0.62);
/** Fração da missão em que o rebelde perseguido é abatido (defesa). */
const HIT = 0.3;
const SUPERLASER = '#7dff6a';

/** Um bloco de trincheira: chão, paredes, superfície e relevo (greebles). */
function TrenchTile({ accent, compact }: { accent: string; compact: boolean }) {
  const boxes = useRef<THREE.InstancedMesh>(null);
  const strips = useRef<THREE.InstancedMesh>(null);
  const COUNT = compact ? 260 : 460;
  const STRIPS = 36;

  useEffect(() => {
    const r = rng(7);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    const mesh = boxes.current;
    if (mesh) {
      for (let i = 0; i < COUNT; i++) {
        const z = -r() * LEN;
        const kind = r();
        let x = 0, y = 0, sx = 1, sy = 1, sz = 1;
        if (kind < 0.42) {
          // parede (esquerda ou direita), saindo para dentro
          const side = r() < 0.5 ? -1 : 1;
          sx = 0.15 + r() * 0.7; sy = 0.3 + r() * 1.6; sz = 0.6 + r() * 5;
          x = side * (4 - sx / 2); y = -1.8 + r() * 4.4;
        } else if (kind < 0.7) {
          // chão, deixando a pista central livre
          const side = r() < 0.5 ? -1 : 1;
          sx = 0.4 + r() * 1.4; sy = 0.1 + r() * 0.55; sz = 0.6 + r() * 5;
          x = side * (1.7 + r() * 1.9); y = -2 + sy / 2;
        } else {
          // superfície, dos dois lados da trincheira
          const side = r() < 0.5 ? -1 : 1;
          sx = 0.8 + r() * 4; sy = 0.2 + r() * 1.3; sz = 0.8 + r() * 6;
          x = side * (4.6 + r() * 16); y = 3 + sy / 2;
        }
        m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c.setScalar(0.35 + r() * 0.55));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    const lights = strips.current;
    if (lights) {
      for (let i = 0; i < STRIPS; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        m.compose(new THREE.Vector3(side * 3.93, -1.2 + r() * 3.4, -r() * LEN), q, new THREE.Vector3(0.06, 0.07, 1.5 + r() * 4));
        lights.setMatrixAt(i, m);
      }
      lights.instanceMatrix.needsUpdate = true;
    }
  }, [COUNT]);

  return (
    <group>
      <mesh position={[0, -2.1, -LEN / 2]}>
        <boxGeometry args={[8.4, 0.2, LEN]} />
        <meshStandardMaterial color="#26282d" roughness={0.75} metalness={0.35} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 4.2, 0.5, -LEN / 2]}>
            <boxGeometry args={[0.4, 5, LEN]} />
            <meshStandardMaterial color="#2b2d33" roughness={0.75} metalness={0.35} />
          </mesh>
          <mesh position={[s * 19.4, 2.9, -LEN / 2]}>
            <boxGeometry args={[30, 0.2, LEN]} />
            <meshStandardMaterial color="#222429" roughness={0.8} metalness={0.3} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={boxes} args={[undefined, undefined, COUNT]} frustumCulled={false}>
        <boxGeometry />
        <meshStandardMaterial color="#8d9096" roughness={0.7} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={strips} args={[undefined, undefined, STRIPS]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** A trincheira inteira: blocos que se revezam, portais das missões, duto e tiros. */
function Trench({ accent, laser, count, flight, compact, attack, children }: { accent: string; laser: string; count: number; flight: MutableRefObject<Flight>; compact: boolean; attack: boolean; children?: ReactNode }) {
  const root = useRef<THREE.Group>(null);
  const a = useRef<THREE.Group>(null);
  const b = useRef<THREE.Group>(null);
  const gates = useRef<(THREE.Group | null)[]>([]);
  const port = useRef<THREE.Group>(null);
  const incoming = useRef<THREE.InstancedMesh>(null);
  const outgoing = useRef<THREE.InstancedMesh>(null);
  const torpedoes = useRef<THREE.Group>(null);
  const BOLTS = 8;
  const seeds = useMemo(() => {
    const r = rng(21);
    return Array.from({ length: BOLTS }, () => ({ x: (r() < 0.5 ? -1 : 1) * (0.8 + r() * 2.6), y: -1.4 + r() * 3.6, off: r() * 110, v: 70 + r() * 50 }));
  }, []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  const cy = compact ? 0.9 : 0.3;

  useFrame((s) => {
    const { u, travel, speed } = flight.current;
    const t = s.clock.elapsedTime;
    const p = flight.current.p; // progresso do encerramento
    const g = root.current;
    if (!g) return;
    g.visible = u > 0.88 && p < CUT;
    if (!g.visible) return;

    const mod = ((travel % LEN) + LEN) % LEN;
    if (a.current) a.current.position.z = mod;
    if (b.current) b.current.position.z = mod - LEN;

    gates.current.forEach((gate, i) => {
      if (!gate) return;
      const z = -(gateTravel(i) - travel);
      gate.visible = z > -115 && z < 4;
      gate.position.z = z;
      // Acende ao se aproximar e pulsa quando a nave cruza.
      const near = clamp01(1 - Math.abs(z - SHIP_Z) / 30);
      gate.scale.setScalar(1 + near * 0.04 * Math.sin(t * 6));
      gate.children.forEach((child) => {
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.opacity = (child.userData.base as number) * (0.45 + near * 0.55);
      });
    });

    const pz = -(portTravel(count) - travel);
    if (port.current) {
      port.current.visible = attack && pz > -115 && pz < 2;
      port.current.position.z = pz;
      port.current.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
    }

    // Tiros das baterias vindo de frente.
    if (incoming.current) {
      seeds.forEach((b0, i) => {
        // Ataque: as baterias atiram de frente. Defesa: atiram para a frente, no rebelde.
        const z = attack ? -105 + ((t * b0.v + b0.off) % 110) : 4 - ((t * b0.v * 1.3 + b0.off) % 110);
        m.compose(v.set(b0.x, b0.y, z), q, sc.set(0.05, 0.05, 3.2));
        incoming.current!.setMatrixAt(i, m);
      });
      incoming.current.instanceMatrix.needsUpdate = true;
    }
    // Tiros da própria nave, só em alta velocidade.
    if (outgoing.current) {
      seeds.forEach((b0, i) => {
        const z = SHIP_Z - 1 - ((t * 130 + b0.off) % 95);
        const on = speed > 0.25 && p < 0 ? 1 : 0;
        m.compose(v.set(i % 2 === 0 ? -0.42 : 0.42, cy - 0.85, z), q, sc.set(0.04 * on, 0.04 * on, 2.6 * on));
        outgoing.current!.setMatrixAt(i, m);
      });
      outgoing.current.instanceMatrix.needsUpdate = true;
    }

    // Torpedos: saem da nave e mergulham no duto.
    if (torpedoes.current) {
      const k = clamp01((p - 0.04) / 0.28);
      torpedoes.current.visible = attack && k > 0 && k < 1;
      const e = k * k;
      torpedoes.current.position.set(0, lerp(cy - 0.95, -1.9, e) + Math.sin(k * Math.PI) * 0.5, lerp(SHIP_Z - 0.5, pz, e));
    }
  });

  return (
    <group ref={root} visible={false}>
      <group ref={a}>
        <TrenchTile accent={accent} compact={compact} />
      </group>
      <group ref={b}>
        <TrenchTile accent={accent} compact={compact} />
      </group>

      {Array.from({ length: count }, (_, i) => {
        const last = i === count - 1;
        const color = last ? '#ffffff' : accent;
        const bar = (pos: [number, number, number], size: [number, number, number]) => (
          <mesh position={pos} userData={{ base: 1 }}>
            <boxGeometry args={size} />
            <meshBasicMaterial color={color} transparent toneMapped={false} />
          </mesh>
        );
        return (
          <group key={i} ref={(el) => (gates.current[i] = el)} position={[0, 0.4, 0]} visible={false}>
            {bar([0, 2.3, 0], [7.4, 0.12, 0.12])}
            {bar([0, -2.3, 0], [7.4, 0.12, 0.12])}
            {bar([-3.7, 0, 0], [0.12, 4.72, 0.12])}
            {bar([3.7, 0, 0], [0.12, 4.72, 0.12])}
            <mesh userData={{ base: 0.1 }}>
              <planeGeometry args={[7.3, 4.5]} />
              <meshBasicMaterial color={color} transparent opacity={0.1} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
            </mesh>
          </group>
        );
      })}

      <group ref={port} position={[0, -1.96, 0]} visible={false}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.85, 40]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.55, 32]} />
          <meshBasicMaterial color="#000000" />
        </mesh>
        <pointLight position={[0, 0.8, 0]} intensity={30} distance={14} color="#ffffff" />
      </group>

      <instancedMesh ref={incoming} args={[undefined, undefined, BOLTS]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial color={SUPERLASER} toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={outgoing} args={[undefined, undefined, BOLTS]} frustumCulled={false}>
        <boxGeometry />
        <meshBasicMaterial color={laser} toneMapped={false} />
      </instancedMesh>

      <group ref={torpedoes} visible={false}>
        {[-0.22, 0.22].map((x) => (
          <mesh key={x} position={[x, 0, 0]}>
            <sphereGeometry args={[0.13, 12, 12]} />
            <meshBasicMaterial color="#ffd0f0" toneMapped={false} />
          </mesh>
        ))}
        <pointLight intensity={18} distance={8} color="#ff9ad5" />
      </group>
      {children}
    </group>
  );
}

/** Uma peça de nave pronta para desenhar em lote: geometria já normalizada + material original. */
interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

const bakedCache = new Map<string, Part[]>();

/**
 * Funde um modelo em uma geometria por material, já centralizado, com maior dimensão 1 e a
 * frente virada para -Z (para longe da câmera) quando `away`. O X-wing tem 111 peças: desenhar
 * cada cópia solta custa 111 chamadas; em lote, todas as cópias juntas custam uma por material.
 */
function bake(url: string, scene: THREE.Object3D, fix: [number, number, number], away: boolean): Part[] {
  const key = `${url}|${away}`;
  const hit = bakedCache.get(key);
  if (hit) return hit;
  const root = scene.clone(true);
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const unit = 1 / (Math.max(size.x, size.y, size.z) || 1);
  const norm = new THREE.Matrix4();
  if (away) norm.makeRotationY(Math.PI);
  norm.multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...fix)));
  norm.multiply(new THREE.Matrix4().makeScale(unit, unit, unit));
  norm.multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z));

  const groups = new Map<string, { material: THREE.Material; geoms: THREE.BufferGeometry[] }>();
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    src.applyMatrix4(m4.multiplyMatrices(norm, mesh.matrixWorld));
    if (!src.getAttribute('normal')) src.computeVertexNormals();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', src.getAttribute('position'));
    g.setAttribute('normal', src.getAttribute('normal'));
    const uv = src.getAttribute('uv');
    if (uv) g.setAttribute('uv', uv);
    const entry = groups.get(material.uuid) ?? { material, geoms: [] };
    entry.geoms.push(g);
    groups.set(material.uuid, entry);
  });

  const parts: Part[] = [];
  groups.forEach(({ material, geoms }) => {
    if (!geoms.every((g) => g.getAttribute('uv'))) geoms.forEach((g) => g.deleteAttribute('uv'));
    const merged = geoms.length === 1 ? geoms[0] : mergeGeometries(geoms, false);
    if (merged) parts.push({ geometry: merged, material });
  });
  bakedCache.set(key, parts);
  return parts;
}

interface FleetHandle {
  /** Escreve a pose da nave i (posição, rotação e escala do objeto; escala 0 esconde). */
  set: (i: number, pose: THREE.Object3D) => void;
  commit: () => void;
}

/** Várias cópias da mesma nave, desenhadas em lote. */
const Fleet = forwardRef<FleetHandle, { parts: Part[]; count: number }>(function Fleet({ parts, count }, ref) {
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  useImperativeHandle(
    ref,
    () => ({
      set(i, pose) {
        pose.updateMatrix();
        for (const m of meshes.current) m?.setMatrixAt(i, pose.matrix);
      },
      commit() {
        for (const m of meshes.current) if (m) m.instanceMatrix.needsUpdate = true;
      },
    }),
    []
  );
  return (
    <>
      {parts.map((part, k) => (
        <instancedMesh key={k} ref={(el) => (meshes.current[k] = el)} args={[part.geometry, part.material, count]} frustumCulled={false} />
      ))}
    </>
  );
});

/** Pose de voo de uma nave: posição suavizada e a velocidade lateral/vertical que vira inclinação. */
interface Pose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  roll: number;
}

/**
 * A nave do lado escolhido, vista por trás, com dois alas em V logo atrás dela. O líder segue o
 * ponteiro e serpenteia sozinho; os alas seguem o líder com atraso, como numa formação de
 * verdade. A inclinação vem da velocidade lateral real, então toda curva começa e termina suave.
 */
function Squadron({ model, flight, compact, attack }: { model: FighterModel; flight: MutableRefObject<Flight>; compact: boolean; attack: boolean }) {
  const { scene } = useGLTF(model.url);
  const parts = useMemo(() => bake(model.url, scene, model.fix, true), [model, scene]);
  const fleet = useRef<FleetHandle>(null);
  const glow = useRef<THREE.PointLight>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cy = compact ? 0.9 : 0.3;
  const size = compact ? 1.05 : 1.35;
  const poses = useRef<Pose[]>([0, 1, 2].map((i) => ({ x: i === 0 ? 0 : (i === 1 ? -1 : 1) * 3, y: cy - 0.85, z: SHIP_Z, vx: 0, vy: 0, roll: 0 })));

  useFrame((s, dt) => {
    // Nunca zero: a velocidade é uma divisão pelo intervalo do quadro.
    const d = THREE.MathUtils.clamp(dt, 1 / 240, 0.05);
    const t = s.clock.elapsedTime;
    const f = flight.current;
    const p = f.p;
    const reach = compact ? 0.5 : 1.4;
    // Ataque: depois de soltar os torpedos, sobe e sai da trincheira. Defesa: sobe junto com a câmera.
    const climb = attack ? smooth(clamp01((p - 0.1) / 0.26)) : f.lift / 3.2;

    const step = (pose: Pose, tx: number, ty: number, tz: number, lambda: number) => {
      const nx = damp(pose.x, tx, lambda, d);
      const ny = damp(pose.y, ty, lambda, d);
      pose.vx = damp(pose.vx, (nx - pose.x) / d, 5, d);
      pose.vy = damp(pose.vy, (ny - pose.y) / d, 5, d);
      pose.x = nx;
      pose.y = ny;
      pose.z = damp(pose.z, tz, 3, d);
      pose.roll = damp(pose.roll, THREE.MathUtils.clamp(-pose.vx * 0.62, -1.15, 1.15), 4.5, d);
    };
    const write = (i: number, pose: Pose, scale: number, pitch: number) => {
      dummy.position.set(pose.x, pose.y, pose.z);
      dummy.rotation.set(pitch + THREE.MathUtils.clamp(pose.vy * 0.12, -0.35, 0.35), THREE.MathUtils.clamp(-pose.vx * 0.1, -0.3, 0.3), pose.roll);
      dummy.scale.setScalar(scale);
      fleet.current?.set(i, dummy);
    };

    // Líder: ponteiro + um oito lento, e avança um pouco nas arrancadas.
    const lead = poses.current[0];
    step(
      lead,
      f.px * reach + Math.sin(t * 0.52) * reach * 0.5 + Math.sin(t * 0.97 + 1) * reach * 0.22,
      cy - 0.85 + f.py * 0.4 + Math.sin(t * 0.71) * 0.24 + Math.sin(t * 1.33 + 2) * 0.1 + climb * 3.2,
      SHIP_Z - f.speed * 1.1 - (attack ? climb * 6 : 0),
      3.2
    );
    write(0, lead, p < CUT ? size : 0, (attack ? climb * 0.7 : Math.min(climb, 1) * 0.5) - f.speed * 0.06);
    if (glow.current) {
      glow.current.position.set(lead.x, lead.y, lead.z + 0.9);
      glow.current.intensity = p < CUT ? 5 + f.speed * 8 : 0;
    }

    // Alas: em V atrás do líder (mais perto da câmera), abertos no mergulho, juntos na trincheira.
    const spread = (compact ? 1.25 : 2.5) + (f.u < 1 ? (1 - smooth(clamp01(f.u))) * 1.4 : 0) - f.speed * 0.35;
    for (let i = 1; i <= 2; i++) {
      const side = i === 1 ? -1 : 1;
      const wing = poses.current[i];
      step(
        wing,
        lead.x * 0.85 + side * spread + Math.sin(t * 0.63 + i * 2.1) * (compact ? 0.2 : 0.45),
        lead.y + 0.3 + Math.sin(t * 0.81 + i * 1.3) * 0.32,
        lead.z + (compact ? 0.7 : 1.1) + Math.sin(t * 0.47 + i * 1.9) * 0.6,
        1.9
      );
      const gone = attack ? p >= 0.05 : p >= CUT;
      write(i, wing, gone ? 0 : size * 0.85, -f.speed * 0.05);
    }
    fleet.current?.commit();
  });

  return (
    <>
      <Fleet ref={fleet} parts={parts} count={3} />
      <pointLight ref={glow} intensity={5} distance={5} color={model.engine} />
    </>
  );
}

/** Um modelo de caça normalizado, com a frente em +Z. */
function Craft({ model, object, size }: { model: FighterModel; object: THREE.Object3D; size: number }) {
  const unit = useMemo(() => 1 / maxDim(object), [object]);
  return (
    <group scale={size}>
      <group rotation={model.fix} scale={unit}>
        <Center>
          <primitive object={object} />
        </Center>
      </group>
    </group>
  );
}

/** Ataque: caças inimigos passam rasantes por cima da trincheira, vindo de frente. */
function Interceptors({ model }: { model: FighterModel }) {
  const { scene } = useGLTF(model.url);
  const ships = useMemo(() => [scene.clone(true), scene.clone(true)], [scene]);
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    refs.current.forEach((g, i) => {
      if (!g) return;
      const k = (t * 0.16 + i * 0.47) % 1;
      const side = i === 0 ? -1 : 1;
      g.position.set(side * (2.4 - k * 1.2), 3.4 + Math.sin(k * Math.PI) * 1.6, -120 + k * 135);
      g.rotation.z = side * 0.5 + Math.sin(t * 2 + i) * 0.15;
    });
  });
  return (
    <>
      {ships.map((ship, i) => (
        <group key={i} ref={(el) => (refs.current[i] = el)}>
          <Craft model={model} object={ship} size={1.3} />
        </group>
      ))}
    </>
  );
}

/**
 * Defesa: um esquadrão rebelde inteiro foge à frente, um X-wing por missão. A cada portal o
 * próximo da fila é alcançado e abatido; os outros seguem em zigue-zague até não restar nenhum.
 */
function Prey({ model, count, flight, compact }: { model: FighterModel; count: number; flight: MutableRefObject<Flight>; compact: boolean }) {
  const { scene } = useGLTF(model.url);
  const parts = useMemo(() => bake(model.url, scene, model.fix, true), [model, scene]);
  const fleet = useRef<FleetHandle>(null);
  const boom = useRef<THREE.Mesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cy = compact ? 0.9 : 0.3;
  const size = compact ? 1.2 : 1.9;
  // Lugar de cada um na formação: espalhados na largura, altura e profundidade da trincheira.
  const slots = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        x: (((i * 0.618 + 0.2) % 1) - 0.5) * (compact ? 2.4 : 5.2),
        y: ((i * 0.37 + 0.1) % 1) * 2.4,
        z: -14 - (i % 4) * 3.5,
        phase: i * 1.7,
      })),
    [count, compact]
  );

  useFrame((s) => {
    const t = s.clock.elapsedTime;
    const { u } = flight.current;
    let hit = false;
    for (let i = 0; i < count; i++) {
      const slot = slots[i];
      // w: progresso dentro da missão deste X-wing (negativo = ainda não é a vez dele).
      const w = u - (i + 1);
      const alive = u > 0.9 && w < HIT;
      // Na vez dele, perde terreno e é alcançado: vem para perto e para o centro.
      const caught = smooth(clamp01(w / HIT));
      const x = lerp(slot.x + Math.sin(t * 0.8 + slot.phase) * 0.7, Math.sin(t * 1.4 + slot.phase) * 0.9, caught);
      const y = cy - 0.7 + lerp(slot.y, 0.5, caught) + Math.sin(t * 1.5 + slot.phase) * 0.3;
      const z = lerp(slot.z, -11, caught);
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, 0, -Math.cos(t * 0.8 + slot.phase) * 0.45 - Math.cos(t * 1.4 + slot.phase) * 0.4 * caught);
      dummy.scale.setScalar(alive ? size : 0);
      fleet.current?.set(i, dummy);
      const e = (w - HIT) / 0.16;
      if (boom.current && e >= 0 && e < 1) {
        hit = true;
        boom.current.position.set(x, y, z);
        // Em tela estreita a câmera abre mais e fica perto: a explosão precisa ser menor e mais leve.
        boom.current.scale.setScalar((0.3 + expoOut(e) * 1.5) * (compact ? 0.45 : 1));
        (boom.current.material as THREE.MeshBasicMaterial).opacity = (1 - e) * (compact ? 0.55 : 0.85);
      }
    }
    fleet.current?.commit();
    if (boom.current) boom.current.visible = hit;
  });

  return (
    <>
      <Fleet ref={fleet} parts={parts} count={count} />
      <mesh ref={boom} visible={false}>
        <sphereGeometry args={[1, 18, 18]} />
        <meshBasicMaterial color="#ffd9a0" transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
    </>
  );
}

/** Defesa, final: a estação vista do espaço; o superlaser carrega e dispara na direção da câmera. */
function Superlaser({ flight, compact }: { flight: MutableRefObject<Flight>; compact: boolean }) {
  const root = useRef<THREE.Group>(null);
  const focus = useRef<THREE.Mesh>(null);
  const beam = useRef<THREE.Mesh>(null);
  const feeds = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  // Prato do superlaser no modelo (raio 5): longitude 0.1, latitude 0.36.
  const dish = useMemo(() => new THREE.Vector3(Math.cos(0.36) * Math.sin(0.1), Math.sin(0.36), Math.cos(0.36) * Math.cos(0.1)), []);
  const home = useMemo(() => new THREE.Vector3(compact ? 0 : 1.5, compact ? 2.5 : -0.6, compact ? -34 : -24), [compact]);
  const focusPos = useMemo(() => dish.clone().multiplyScalar(6.6), [dish]);
  const rim = useMemo(() => {
    // Oito pontos na borda do prato, de onde saem os feixes que convergem.
    const up = new THREE.Vector3(0, 1, 0);
    const a = new THREE.Vector3().crossVectors(dish, up).normalize();
    const b = new THREE.Vector3().crossVectors(dish, a).normalize();
    return Array.from({ length: 8 }, (_, i) => {
      const th = (i / 8) * Math.PI * 2;
      const from = dish.clone().multiplyScalar(4.95).addScaledVector(a, Math.cos(th) * 1.15).addScaledVector(b, Math.sin(th) * 1.15);
      const mid = from.clone().add(focusPos).multiplyScalar(0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(up, focusPos.clone().sub(from).normalize());
      return { mid, quat, len: from.distanceTo(focusPos) };
    });
  }, [dish, focusPos]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useFrame((s) => {
    const g = root.current;
    if (!g) return;
    const p = flight.current.p;
    g.visible = p >= CUT && p < burstAt(false) + 0.03;
    if (!g.visible) return;
    const t = s.clock.elapsedTime;
    const k = clamp01((p - CUT) / (burstAt(false) - CUT));
    g.position.copy(home);
    g.position.z += (1 - expoOut(k)) * -10;
    const charge = smooth(clamp01(k / 0.6));
    const fire = clamp01((k - 0.62) / 0.38);
    if (feeds.current) {
      feeds.current.visible = charge > 0.02;
      feeds.current.children.forEach((c) => c.scale.set(charge, 1, charge));
    }
    if (focus.current) {
      focus.current.visible = charge > 0.05;
      focus.current.scale.setScalar(charge * (0.5 + Math.sin(t * 30) * 0.05) + fire * 0.9);
    }
    if (light.current) light.current.intensity = charge * 120 + fire * 400;
    if (beam.current) {
      // Do foco até a câmera (na origem do mundo), em coordenadas locais da estação.
      beam.current.visible = fire > 0;
      tmp.copy(g.position).multiplyScalar(-1);
      const dir = tmp.sub(focusPos);
      const len = dir.length() * expoOut(fire);
      beam.current.position.copy(focusPos).addScaledVector(dir.normalize(), len / 2);
      beam.current.quaternion.setFromUnitVectors(up, dir);
      beam.current.scale.set(0.25 + fire * 0.9, Math.max(len, 0.01), 0.25 + fire * 0.9);
    }
  });

  return (
    <group ref={root} visible={false}>
      <Suspense fallback={null}>
        <StationModel copy />
      </Suspense>
      <group ref={feeds}>
        {rim.map((r, i) => (
          <mesh key={i} position={r.mid} quaternion={r.quat}>
            <cylinderGeometry args={[0.045, 0.045, r.len, 6]} />
            <meshBasicMaterial color={SUPERLASER} toneMapped={false} fog={false} />
          </mesh>
        ))}
      </group>
      <mesh ref={focus} position={focusPos} visible={false}>
        <sphereGeometry args={[1, 20, 20]} />
        <meshBasicMaterial color="#eaffe4" toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={beam} visible={false}>
        <cylinderGeometry args={[1, 1, 1, 48, 1, true]} />
        <meshBasicMaterial color={SUPERLASER} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} side={THREE.DoubleSide} />
      </mesh>
      <pointLight ref={light} position={focusPos} intensity={0} distance={30} color={SUPERLASER} />
    </group>
  );
}

function StationModel({ copy = false }: { copy?: boolean }) {
  const { scene } = useGLTF(DEATH_STAR_URL);
  const scale = useMemo(() => 10 / maxDim(scene), [scene]);
  // Um objeto 3D só pode estar num lugar da cena: a segunda aparição usa um clone (mesma geometria e texturas).
  const object = useMemo(() => (copy ? scene.clone(true) : scene), [scene, copy]);
  return (
    <group scale={scale}>
      <Center>
        <primitive object={object} />
      </Center>
    </group>
  );
}

/** Abertura: a Estrela da Morte cresce até tomar a tela, e então entramos na trincheira. */
function Approach({ accent, flight }: { accent: string; flight: MutableRefObject<Flight> }) {
  const g = useRef<THREE.Group>(null);
  const wide = useThree((s) => s.viewport.aspect > 1);
  useFrame((s) => {
    const { u } = flight.current;
    if (!g.current) return;
    g.current.visible = u < 0.92;
    const k = clamp01(u / 0.92);
    const z = lerp(-46, -8.5, k * k);
    // Em tela larga começa à direita do título e centraliza ao mergulhar.
    g.current.position.set(wide ? -z * 0.24 * (1 - k) : 0, lerp(wide ? 0.4 : 5, -1.5, k), z);
    g.current.rotation.set(0.25 + k * 0.5, s.clock.elapsedTime * 0.03 + 0.6, 0.08);
  });
  return (
    <group ref={g}>
      <Suspense
        fallback={
          <mesh>
            <sphereGeometry args={[5, 28, 18]} />
            <meshBasicMaterial color={accent} wireframe transparent opacity={0.25} fog={false} />
          </mesh>
        }
      >
        <StationModel />
      </Suspense>
    </group>
  );
}

/** Sorteia pontos dentro das letras de um texto desenhado num canvas 2D. */
function textPoints(lines: string[], n: number, width: number) {
  const W = 1024, H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const out = new Float32Array(n * 3);
  if (!ctx) return out;
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 150;
  const font = (px: number) => `600 ${px}px "Cormorant Garamond", Georgia, serif`;
  ctx.font = font(size);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
  size = Math.min(size, (size * (W - 40)) / widest, (H - 20) / (lines.length * 1.05));
  ctx.font = font(size);
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.05));
  const data = ctx.getImageData(0, 0, W, H).data;
  const hits: number[] = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 120) hits.push(x, y);
  const total = hits.length / 2;
  if (!total) return out;
  for (let i = 0; i < n; i++) {
    const k = Math.floor(Math.random() * total) * 2;
    out[i * 3] = ((hits[k] + Math.random() * 2) / W - 0.5) * width;
    out[i * 3 + 1] = -((hits[k + 1] + Math.random() * 2) / H - 0.5) * width * (H / W);
    out[i * 3 + 2] = (Math.random() - 0.5) * 0.15;
  }
  return out;
}

/** Final: a estação vira partículas, que explodem e se reorganizam no texto de encerramento. */
function Aftermath({ accent, lines, flight, compact, attack }: { accent: string; lines: string[]; flight: MutableRefObject<Flight>; compact: boolean; attack: boolean }) {
  const N = compact ? 3200 : 5200;
  const points = useRef<THREE.Points>(null);
  const viewport = useThree((s) => s.viewport);
  const aspect = viewport.aspect;
  const key = lines.join('|');

  const data = useMemo(() => {
    const sphere = new Float32Array(N * 3);
    const burst = new Float32Array(N * 3);
    const colors = new Float32Array(N * 3);
    const delay = new Float32Array(N);
    const c = new THREE.Color();
    const hot = new THREE.Color(accent);
    for (let i = 0; i < N; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      const x = Math.sin(ph) * Math.cos(th), y = Math.cos(ph), z = Math.sin(ph) * Math.sin(th);
      // Ataque: nasce do tamanho da estação. Defesa: nasce do ponto onde o feixe atinge a câmera.
      const r = attack ? 2.4 : 0.3;
      sphere.set([x * r, y * r, z * r], i * 3);
      // Explosão em disco: mais larga no plano do equador, como no filme.
      const f = 3 + Math.pow(Math.random(), 0.6) * (compact ? 6 : 12);
      burst.set([x * f, y * f * 0.55, z * f * 0.6], i * 3);
      c.set('#ffffff').lerp(hot, Math.random() < 0.45 ? 0.75 : 0.05);
      colors.set([c.r, c.g, c.b], i * 3);
      delay[i] = Math.random() * 0.25;
    }
    return { sphere, burst, colors, delay };
  }, [N, accent, compact, attack]);

  // Largura do texto: quanto cabe na tela, a 12 unidades da câmera (fov 50).
  const width = useMemo(() => Math.min(13, 2 * Math.tan(THREE.MathUtils.degToRad(25)) * 12 * aspect * 0.86), [aspect]);
  const target = useMemo(() => {
    void key;
    return textPoints(lines, N, width);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, N, width]);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.sphere.slice(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    return g;
  }, [data]);
  useEffect(() => () => geo.dispose(), [geo]);

  useFrame((s) => {
    const pts = points.current;
    if (!pts) return;
    const p = flight.current.p;
    const start = burstAt(attack);
    pts.visible = p >= start;
    if (!pts.visible) return;
    const k = clamp01((p - start) / (0.96 - start));
    const t = s.clock.elapsedTime;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const { sphere, burst, delay } = data;
    for (let i = 0; i < N; i++) {
      const out = expoOut(clamp01(k / 0.42));
      const back = smooth(clamp01((k - 0.42 - delay[i] * 0.5) / 0.42));
      const j = i * 3;
      for (let a = 0; a < 3; a++) {
        const exploded = lerp(sphere[j + a], burst[j + a], out);
        arr[j + a] = lerp(exploded, target[j + a], back);
      }
      // Depois de formar o texto, as partículas respiram de leve.
      arr[j + 1] += Math.sin(t * 1.2 + i) * 0.012 * back;
    }
    pos.needsUpdate = true;
    (pts.material as THREE.PointsMaterial).size = lerp(0.11, compact ? 0.045 : 0.06, smooth(clamp01((k - 0.4) / 0.4)));
  });

  return (
    <points ref={points} geometry={geo} position={[0, compact ? 1.6 : 0.2, -12]} visible={false} frustumCulled={false}>
      <pointsMaterial size={0.1} sizeAttenuation vertexColors transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} fog={false} toneMapped={false} />
    </points>
  );
}

function Stars({ count }: { count: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 150 + Math.random() * 60;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), -Math.abs(r * Math.sin(ph) * Math.sin(th))], i * 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);
  return (
    <points geometry={geo}>
      <pointsMaterial color="#ffffff" size={0.5} sizeAttenuation transparent opacity={0.8} depthWrite={false} fog={false} />
    </points>
  );
}

interface RigProps {
  count: number;
  state: MutableRefObject<TrenchState>;
  flight: MutableRefObject<Flight>;
  fade: RefObject<HTMLDivElement>;
  flash: RefObject<HTMLDivElement>;
  compact: boolean;
  attack: boolean;
}

/** Suaviza o scroll em voo, mede a velocidade, move a câmera e escreve os clarões no HTML. */
function Rig({ count, state, flight, fade, flash, compact, attack }: RigProps) {
  const first = useRef(true);
  useFrame((s, dt) => {
    const d = Math.min(dt, 0.05);
    const f = flight.current;
    const st = state.current;
    f.u = first.current ? st.u : damp(f.u, st.u, 5, d);
    f.px = damp(f.px, st.px, 3, d);
    f.py = damp(f.py, st.py, 3, d);
    first.current = false;
    const travel = travelOf(f.u, count);
    const raw = Math.abs(travel - f.travel) / Math.max(d, 0.001);
    f.travel = travel;
    f.speed = damp(f.speed, clamp01(raw / 110), 6, d);

    f.p = f.u - (count + 1);
    const p = f.p;
    const cam = s.camera as THREE.PerspectiveCamera;
    const after = p >= CUT;
    // Defesa: antes do corte a câmera sobe da trincheira, olhando para o céu.
    const rise = attack ? 0 : smooth(clamp01(p / (CUT - 0.02)));
    f.lift = rise * 9;
    const t = s.clock.elapsedTime;
    // Balanço lento em vez de tremor: em velocidade a câmera oscila de leve, sem serrilhar o movimento.
    const sway = after ? 0 : 0.03 + f.speed * 0.05;
    cam.position.set(
      after ? 0 : f.px * 0.5 + Math.sin(t * 1.7) * sway,
      after ? 0 : (compact ? 0.9 : 0.3) + f.py * 0.25 + Math.cos(t * 1.3) * sway + f.lift,
      0
    );
    // No celular a câmera aponta para baixo: a ação sobe para a metade livre da tela, acima do painel.
    cam.lookAt(after ? 0 : f.px * 0.8, after ? 0 : (compact ? -8.5 : 0) + f.lift + rise * 26, -30);
    cam.rotation.z += after ? 0 : -f.px * 0.04 + Math.sin(t * 0.7) * 0.008;
    const fov = after ? 50 : (compact ? 68 : 56) + f.speed * 14;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = damp(cam.fov, fov, 5, d);
      cam.updateProjectionMatrix();
    }

    // Corte do mergulho para a trincheira (escuro) e explosão (branco).
    const burst = burstAt(attack);
    const dive = clamp01(1 - Math.abs(f.u - 0.92) / 0.14);
    const cut = attack ? 0 : clamp01(1 - Math.abs(p - CUT) / 0.08);
    if (fade.current) fade.current.style.opacity = String(Math.max(dive, cut));
    if (flash.current) flash.current.style.opacity = String(clamp01(1 - Math.abs(p - burst) / (p < burst ? 0.05 : 0.18)));
  });
  return null;
}

interface Props {
  accent: string;
  model: FighterModel;
  /** Caça do outro lado: intercepta no ataque, foge na defesa. */
  enemy: FighterModel;
  /** true = Resistência ataca a estação; false = Império a defende. */
  attack: boolean;
  count: number;
  lines: string[];
  state: MutableRefObject<TrenchState>;
  fade: RefObject<HTMLDivElement>;
  flash: RefObject<HTMLDivElement>;
  compact: boolean;
  active: boolean;
}

export default function TrenchScene({ accent, model, enemy, attack, count, lines, state, fade, flash, compact, active }: Props) {
  const flight = useRef<Flight>({ u: 0, travel: 0, speed: 0, lift: 0, p: -1, px: 0, py: 0 });
  // Resolução adaptativa: começa nítida e baixa sozinha se o aparelho não segurar a taxa de quadros.
  const top = compact ? 1.25 : 1.5;
  const [dpr, setDpr] = useState(top);
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={dpr}
      camera={{ position: [0, 0.3, 0], fov: 56, near: 0.1, far: 320 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      aria-hidden
    >
      <PerformanceMonitor onDecline={() => setDpr((v) => Math.max(0.75, v - 0.25))} onIncline={() => setDpr((v) => Math.min(top, v + 0.25))} flipflops={3} onFallback={() => setDpr(1)} />
      <fog attach="fog" args={['#050405', 18, 112]} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[-6, 10, 4]} intensity={2.6} />
      <directionalLight position={[5, 3, -8]} intensity={1.4} color={accent} />
      <Rig count={count} state={state} flight={flight} fade={fade} flash={flash} compact={compact} attack={attack} />
      <Stars count={compact ? 500 : 1000} />
      <Approach accent={accent} flight={flight} />
      <Trench accent={accent} laser={model.laser} count={count} flight={flight} compact={compact} attack={attack}>
        <Suspense fallback={null}>{attack ? <Interceptors model={enemy} /> : <Prey model={enemy} count={count} flight={flight} compact={compact} />}</Suspense>
      </Trench>
      <Suspense fallback={null}>
        <Squadron model={model} flight={flight} compact={compact} attack={attack} />
      </Suspense>
      {!attack && <Superlaser flight={flight} compact={compact} />}
      <Aftermath accent={accent} lines={lines} flight={flight} compact={compact} attack={attack} />
    </Canvas>
  );
}
