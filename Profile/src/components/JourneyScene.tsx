import { Suspense, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Center, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { FighterModel } from '../data/sides';

/** Estado que a seção escreve e a cena lê a cada quadro, sem re-render do React. */
export interface JourneyState {
  /** Lado da tela onde a nave deve voar (-1 esquerda, 0 centro, 1 direita). */
  side: number;
  /** Progresso do scroll na seção (0 → 1). */
  progress: number;
  /** Velocidade do scroll, normalizada (-1 → 1): vira manobra da nave. */
  velocity: number;
  /** Ponteiro normalizado (-1 → 1). */
  px: number;
  py: number;
}

interface Props {
  accent: string;
  /** Caça do lado escolhido: TIE Fighter (Império) ou X-wing (Resistência). */
  model: FighterModel;
  state: MutableRefObject<JourneyState>;
  active: boolean;
  compact: boolean;
}

const damp = THREE.MathUtils.damp;

/** O caça acompanha a história: voa para o lado oposto a cada capítulo, inclina nas curvas e faz tonneau quando o scroll acelera. */
function Fighter({ model, state, compact }: { model: FighterModel; state: MutableRefObject<JourneyState>; compact: boolean }) {
  const { scene } = useGLTF(model.url);
  // Clone: o mesmo modelo já está em outra cena do site (um objeto 3D só pode ter um pai).
  const ship = useMemo(() => scene.clone(true), [scene]);
  const scale = useMemo(() => {
    const size = new THREE.Box3().setFromObject(ship).getSize(new THREE.Vector3());
    return 3.1 / (Math.max(size.x, size.y, size.z) || 1);
  }, [ship]);

  const rig = useRef<THREE.Group>(null);
  const engine = useRef<THREE.PointLight>(null);
  /** Manobra em andamento ao trocar de capítulo: de onde sai, para onde vai e quanto já voou (0 → 1). */
  const move = useRef({ side: 0, fromX: 0, toX: 0, fromYaw: 0, t: 1, dir: 1, kind: 0, count: 0, started: false });

  useFrame((s, dt) => {
    const st = state.current;
    const t = s.clock.elapsedTime;
    const g = rig.current;
    if (!g) return;
    const m = move.current;

    // A velocidade só é atualizada enquanto a página rola, então decai aqui até zerar.
    st.velocity = damp(st.velocity, 0, 2.5, dt);

    const span = compact ? 0 : 2.7;
    const baseY = compact ? 1.9 : 0.1;
    const baseZ = compact ? -2.5 : 0;
    // Pose de cruzeiro: três quartos, nariz voltado para o capítulo em foco.
    const idleYaw = -st.side * 0.85 + Math.sin(st.progress * Math.PI * 6) * 0.2 + st.px * 0.25;
    const idlePitch = 0.12 + st.velocity * 0.35 - st.py * 0.15 + Math.sin(t * 0.6) * 0.05;
    const idleRoll = st.velocity * 0.5 + Math.sin(t * 0.5) * 0.06;

    // Capítulo mudou: começa uma manobra até a nova posição.
    if (st.side !== m.side) {
      if (m.started) {
        m.fromX = g.position.x;
        m.fromYaw = g.rotation.y;
        m.toX = st.side * span;
        m.dir = Math.sign(st.side - m.side) || 1;
        m.kind = m.count++ % 2; // alterna looping e tonneau
        m.t = 0;
      } else {
        // Primeira leitura: só posiciona, sem manobra.
        g.position.x = st.side * span;
        m.started = true;
      }
      m.side = st.side;
    }

    if (m.t < 1) {
      m.t = Math.min(1, m.t + dt / (compact ? 1.5 : 1.9));
      // Acelera na saída e freia na chegada.
      const e = m.t < 0.5 ? 4 * m.t ** 3 : 1 - (-2 * m.t + 2) ** 3 / 2;
      const arc = Math.sin(Math.PI * e);

      // Trajetória em arco: sobe, vem na direção da câmera e desce na nova posição.
      g.position.x = THREE.MathUtils.lerp(m.fromX, m.toX, e) + st.px * 0.3 * e;
      g.position.y = baseY + arc * (compact ? 0.5 : 0.95) + Math.sin(t * 0.8) * 0.16 * (1 - arc);
      g.position.z = baseZ + arc * (compact ? 1.2 : 2.3);

      // Nariz aponta para onde está indo e a nave inclina para dentro da curva.
      const yaw = THREE.MathUtils.lerp(m.fromYaw, idleYaw, e) + m.dir * arc * 1.15;
      const bank = -m.dir * arc * 0.85;
      // A manobra em si: looping (cambalhota) ou tonneau, uma volta completa.
      const turn = e * Math.PI * 2;
      g.rotation.y = yaw;
      g.rotation.x = idlePitch * e - arc * 0.25 - (m.kind === 0 ? turn : 0);
      g.rotation.z = bank + idleRoll * e + (m.kind === 1 ? -m.dir * turn : 0);

      if (m.t >= 1) {
        // A volta completa equivale a zero: zera para o cruzeiro não "desenrolar" o giro.
        if (m.kind === 0) g.rotation.x += Math.PI * 2;
        else g.rotation.z += m.dir * Math.PI * 2;
      }
      if (engine.current) engine.current.intensity = 14 + arc * 55 + Math.sin(t * 12) * 2;
      return;
    }

    // Cruzeiro: flutua no lugar, reage ao mouse e ao ritmo do scroll.
    g.position.x = damp(g.position.x, st.side * span + st.px * 0.3, 2.4, dt);
    g.position.y = damp(g.position.y, baseY + Math.sin(t * 0.8) * 0.16 + st.py * 0.2, 2.4, dt);
    g.position.z = damp(g.position.z, baseZ, 2.4, dt);
    g.rotation.y = damp(g.rotation.y, idleYaw, 2.4, dt);
    g.rotation.x = damp(g.rotation.x, idlePitch, 2.8, dt);
    g.rotation.z = damp(g.rotation.z, idleRoll, 2.8, dt);

    if (engine.current) engine.current.intensity = 10 + Math.abs(st.velocity) * 40 + Math.sin(t * 9) * 1.5;
  });

  return (
    <group ref={rig} scale={compact ? 0.6 : 1}>
      <group rotation={model.fix} scale={scale}>
        <Center>
          <primitive object={ship} />
        </Center>
      </group>
      {/* Brilho dos motores, atrás da nave */}
      <pointLight ref={engine} position={[0, 0, -1.7]} intensity={10} distance={6} color={model.engine} />
    </group>
  );
}

/** Poeira estelar passando: dá sensação de viagem conforme a página rola. */
function Debris({ accent, state, count }: { accent: string; state: MutableRefObject<JourneyState>; count: number }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 16;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 2] = -1 - Math.random() * 8;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);
  const ref = useRef<THREE.Points>(null);
  useFrame((_, dt) => {
    const p = ref.current;
    if (!p) return;
    p.position.y = damp(p.position.y, state.current.progress * 9 - 4.5, 3, dt);
    p.rotation.z += dt * 0.01;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color={accent} size={0.05} sizeAttenuation transparent opacity={0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

export default function JourneyScene({ accent, model, state, active, compact }: Props) {
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      dpr={[1, compact ? 1.5 : 1.8]}
      camera={{ position: [0, 0, 7.5], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      aria-hidden
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 5, 6]} intensity={3} />
      <directionalLight position={[-5, -2, -4]} intensity={3} color={accent} />
      <pointLight position={[0, -2.5, 3]} intensity={14} distance={9} color={accent} />
      <Suspense fallback={null}>
        <Fighter model={model} state={state} compact={compact} />
      </Suspense>
      <Debris accent={accent} state={state} count={compact ? 260 : 620} />
    </Canvas>
  );
}
