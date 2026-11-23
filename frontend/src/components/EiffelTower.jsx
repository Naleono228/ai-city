import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ATMOSPHERE_STATE, SHARED_MATERIALS } from "../scene/sharedAssets";
import ParisSign3D from "./ParisSign3D";

const IRON_MAT = new THREE.MeshStandardMaterial({
  color: "#1c2436",
  emissive: "#0ea5e9",
  emissiveIntensity: 0.14,
  metalness: 0.78,
  roughness: 0.26,
});

const DECK_MAT = new THREE.MeshStandardMaterial({
  color: "#131824",
  metalness: 0.72,
  roughness: 0.3,
});

const GOLD_NEON_MAT = new THREE.MeshBasicMaterial({
  color: "#f59e0b",
  toneMapped: false,
});

const CYAN_NEON_MAT = new THREE.MeshBasicMaterial({
  color: "#22d3ee",
  toneMapped: false,
});

const VIOLET_NEON_MAT = new THREE.MeshBasicMaterial({
  color: "#a855f7",
  toneMapped: false,
});

const UP_VEC = new THREE.Vector3(0, 1, 0);

function makeStrutTransform(startArr, endArr) {
  const start = new THREE.Vector3(...startArr);
  const end = new THREE.Vector3(...endArr);
  const mid = start.clone().add(end).multiplyScalar(0.5);
  const dir = end.clone().sub(start);
  const length = dir.length();
  const quat = new THREE.Quaternion().setFromUnitVectors(UP_VEC, dir.normalize());
  return {
    position: [mid.x, mid.y, mid.z],
    quaternion: quat,
    length,
  };
}

/**
 * Cyberpunk Eiffel Tower centerpiece acting as the Chief AI Mayor's Central Brain:
 * dark metallic lattice with cyan/violet/gold neon ribs, holographic core + 3 orbital rings,
 * vertical skyward beacon beam, and clickable sign opening «Доска задач Мэра».
 */
export default function EiffelTower({ stats = {}, onSelectMayor }) {
  const beaconRef = useRef();
  const sparkleRef = useRef();
  const coreRef = useRef();
  const ring1Ref = useRef();
  const ring2Ref = useRef();
  const ring3Ref = useRef();

  const beaconMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#67e8f9",
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    []
  );

  const skyBeamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#22d3ee",
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    []
  );

  const { sparkleGeo, sparkleMat } = useMemo(() => {
    const count = 92;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const corners = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (let i = 0; i < count; i += 1) {
      const [sx, sz] = corners[i % 4];
      const tier = Math.floor(i / 4) / Math.ceil(count / 4);
      const y = 1.2 + tier * 22.0;
      const spread = THREE.MathUtils.lerp(2.9, 0.28, Math.pow(tier, 0.82));
      const jitterX = (((i * 37) % 11) - 5) * 0.04;
      const jitterZ = (((i * 53) % 11) - 5) * 0.04;
      pos[i * 3] = sx * spread + jitterX;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = sz * spread + jitterZ;
      col[i * 3] = 0.22;
      col[i * 3 + 1] = 0.85;
      col[i * 3 + 2] = 1.0;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    return { sparkleGeo: g, sparkleMat: m };
  }, []);

  useEffect(() => {
    return () => {
      beaconMat.dispose();
      skyBeamMat.dispose();
      sparkleGeo.dispose();
      sparkleMat.dispose();
    };
  }, [beaconMat, skyBeamMat, sparkleGeo, sparkleMat]);

  useFrame((state, delta) => {
    const k = ATMOSPHERE_STATE.eiffelK;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    IRON_MAT.emissiveIntensity = 0.1 + k * 0.28;
    skyBeamMat.opacity = 0.1 + k * 0.14;

    if (coreRef.current) {
      const pulse = 1 + Math.sin(t * 2.8) * 0.09;
      coreRef.current.scale.set(pulse, pulse, pulse);
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.y += dt * 1.15;
      ring1Ref.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.7) * 0.18;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y -= dt * 0.85;
      ring2Ref.current.rotation.z = Math.PI / 4 + Math.cos(t * 0.6) * 0.2;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.x += dt * 0.65;
      ring3Ref.current.rotation.y += dt * 0.5;
    }

    const showEffects = k >= 0.05;
    if (beaconRef.current) {
      beaconRef.current.visible = showEffects;
      if (showEffects) {
        beaconRef.current.rotation.y += dt * 0.85;
        beaconMat.opacity = 0.14 * k;
      }
    }

    if (sparkleRef.current) {
      sparkleRef.current.visible = showEffects;
      if (showEffects) {
        const isSparkleWindow = t % 20 < 5;
        sparkleMat.opacity = 0.45 + 0.55 * k;
        const colAttr = sparkleGeo.attributes.color;
        const arr = colAttr.array;
        if (isSparkleWindow) {
          for (let i = 0; i < colAttr.count; i += 1) {
            const flash = Math.sin(t * 22 + i * 3.17) > 0.35 ? 1.0 : 0.25;
            arr[i * 3] = 0.22 * flash;
            arr[i * 3 + 1] = 0.9 * flash;
            arr[i * 3 + 2] = 1.0 * flash;
          }
          colAttr.needsUpdate = true;
        } else if (arr[0] !== 0.2 || arr[3] !== 0.2) {
          for (let i = 0; i < colAttr.count; i += 1) {
            arr[i * 3] = 0.2;
            arr[i * 3 + 1] = 0.78;
            arr[i * 3 + 2] = 0.96;
          }
          colAttr.needsUpdate = true;
        }
      }
    }
  });

  const lowerLegs = useMemo(() => {
    const corners = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    return corners.map(([sx, sz]) =>
      makeStrutTransform([sx * 3.1, 0.5, sz * 3.1], [sx * 1.55, 6.2, sz * 1.55])
    );
  }, []);

  const lowerCrossBraces = useMemo(() => {
    const pairs = [
      [[-2.4, 3.1, -2.4], [2.4, 3.1, -2.4]],
      [[-2.4, 3.1, 2.4], [2.4, 3.1, 2.4]],
      [[-2.4, 3.1, -2.4], [-2.4, 3.1, 2.4]],
      [[2.4, 3.1, -2.4], [2.4, 3.1, 2.4]],
      [[-1.95, 4.6, -1.95], [1.95, 4.6, -1.95]],
      [[-1.95, 4.6, 1.95], [1.95, 4.6, 1.95]],
      [[-1.95, 4.6, -1.95], [-1.95, 4.6, 1.95]],
      [[1.95, 4.6, -1.95], [1.95, 4.6, 1.95]],
    ];
    return pairs.map(([a, b]) => makeStrutTransform(a, b));
  }, []);

  const midLegs = useMemo(() => {
    const corners = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    return corners.map(([sx, sz]) =>
      makeStrutTransform([sx * 1.45, 6.4, sz * 1.45], [sx * 0.85, 12.2, sz * 0.85])
    );
  }, []);

  const midCrossBraces = useMemo(() => {
    const pairs = [
      [[-1.2, 9.2, -1.2], [1.2, 9.2, -1.2]],
      [[-1.2, 9.2, 1.2], [1.2, 9.2, 1.2]],
      [[-1.2, 9.2, -1.2], [-1.2, 9.2, 1.2]],
      [[1.2, 9.2, -1.2], [1.2, 9.2, 1.2]],
    ];
    return pairs.map(([a, b]) => makeStrutTransform(a, b));
  }, []);

  const upperLegs = useMemo(() => {
    const corners = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    return corners.map(([sx, sz]) =>
      makeStrutTransform([sx * 0.78, 12.4, sz * 0.78], [sx * 0.22, 23.8, sz * 0.22])
    );
  }, []);

  const plinthPositions = useMemo(
    () => [
      [-3.1, 0.42, -3.1],
      [3.1, 0.42, -3.1],
      [-3.1, 0.42, 3.1],
      [3.1, 0.42, 3.1],
    ],
    []
  );

  const activeTasks = stats?.active_tasks ?? stats?.active_agents ?? 0;
  const totalLessons = stats?.total_lessons ?? 0;

  return (
    <group
      position={[0, 0, 0]}
      onClick={(e) => {
        if (e.delta > 5) return;
        e.stopPropagation();
        onSelectMayor?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      {/* Place Centrale dark basalt cyber island terrace + emerald lawn & neon ring */}
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <cylinderGeometry args={[9.9, 10.4, 0.28, 40]} />
        <meshStandardMaterial color="#171e2f" roughness={0.68} metalness={0.32} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} material={CYAN_NEON_MAT}>
        <ringGeometry args={[9.35, 9.6, 48]} />
      </mesh>
      <mesh
        position={[0, 0.3, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={SHARED_MATERIALS.parkGrass}
        receiveShadow
      >
        <circleGeometry args={[8.8, 36]} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.2, 28]} />
        <meshStandardMaterial color="#1e273b" roughness={0.65} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18.2, 2.2]} />
        <meshStandardMaterial color="#232d42" roughness={0.72} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.2, 18.2]} />
        <meshStandardMaterial color="#232d42" roughness={0.72} />
      </mesh>

      {plinthPositions.map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow receiveShadow material={DECK_MAT}>
          <boxGeometry args={[1.38, 0.78, 1.38]} />
        </mesh>
      ))}

      {/* Lower dark steel legs + glowing cyan neon edge ribs */}
      {lowerLegs.map((leg, idx) => (
        <group key={idx}>
          <mesh
            position={leg.position}
            quaternion={leg.quaternion}
            castShadow
            material={IRON_MAT}
          >
            <boxGeometry args={[0.68, leg.length, 0.68]} />
          </mesh>
          <mesh
            position={leg.position}
            quaternion={leg.quaternion}
            material={CYAN_NEON_MAT}
          >
            <boxGeometry args={[0.74, leg.length * 0.96, 0.14]} />
          </mesh>
        </group>
      ))}
      {lowerCrossBraces.map((strut, idx) => (
        <mesh
          key={idx}
          position={strut.position}
          quaternion={strut.quaternion}
          material={VIOLET_NEON_MAT}
        >
          <boxGeometry args={[0.16, strut.length, 0.16]} />
        </mesh>
      ))}

      {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ry, idx) => (
        <mesh
          key={idx}
          position={[Math.sin(ry) * 2.25, 2.35, Math.cos(ry) * 2.25]}
          rotation={[0, ry, 0]}
          material={GOLD_NEON_MAT}
        >
          <torusGeometry args={[1.45, 0.11, 8, 22, Math.PI]} />
        </mesh>
      ))}

      <mesh position={[0, 6.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[4.3, 0.5, 4.3]} />
      </mesh>
      <mesh position={[0, 6.52, 0]} material={GOLD_NEON_MAT}>
        <boxGeometry args={[4.54, 0.12, 4.54]} />
      </mesh>

      {/* Mid tower lattice + violet neon cross-braces */}
      {midLegs.map((leg, idx) => (
        <group key={idx}>
          <mesh
            position={leg.position}
            quaternion={leg.quaternion}
            castShadow
            material={IRON_MAT}
          >
            <boxGeometry args={[0.46, leg.length, 0.46]} />
          </mesh>
          <mesh
            position={leg.position}
            quaternion={leg.quaternion}
            material={VIOLET_NEON_MAT}
          >
            <boxGeometry args={[0.52, leg.length * 0.94, 0.11]} />
          </mesh>
        </group>
      ))}
      {midCrossBraces.map((strut, idx) => (
        <mesh
          key={idx}
          position={strut.position}
          quaternion={strut.quaternion}
          material={VIOLET_NEON_MAT}
        >
          <boxGeometry args={[0.14, strut.length, 0.14]} />
        </mesh>
      ))}

      <mesh position={[0, 12.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[2.4, 0.46, 2.4]} />
      </mesh>
      <mesh position={[0, 12.5, 0]} material={CYAN_NEON_MAT}>
        <boxGeometry args={[2.6, 0.1, 2.6]} />
      </mesh>

      {/* Upper spire + cyan neon ribs */}
      {upperLegs.map((leg, idx) => (
        <group key={idx}>
          <mesh
            position={leg.position}
            quaternion={leg.quaternion}
            castShadow
            material={IRON_MAT}
          >
            <boxGeometry args={[0.28, leg.length, 0.28]} />
          </mesh>
          <mesh
            position={leg.position}
            quaternion={leg.quaternion}
            material={CYAN_NEON_MAT}
          >
            <boxGeometry args={[0.32, leg.length * 0.96, 0.08]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 18.0, 0]} castShadow material={IRON_MAT}>
        <cylinderGeometry args={[0.24, 0.72, 11.4, 8]} />
      </mesh>

      <mesh position={[0, 24.0, 0]} castShadow material={DECK_MAT}>
        <cylinderGeometry args={[0.42, 0.48, 0.72, 8]} />
      </mesh>
      <mesh position={[0, 25.0, 0]} material={GOLD_NEON_MAT}>
        <cylinderGeometry args={[0.05, 0.15, 1.7, 8]} />
      </mesh>

      {/* Holographic Chief AI Mayor Core at summit (y=26.8) */}
      <group position={[0, 26.8, 0]}>
        <mesh ref={coreRef} material={CYAN_NEON_MAT}>
          <sphereGeometry args={[0.72, 20, 16]} />
        </mesh>
        <mesh>
          <sphereGeometry args={[1.15, 16, 12]} />
          <meshBasicMaterial
            color="#a855f7"
            transparent
            opacity={0.32}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={ring1Ref} material={CYAN_NEON_MAT}>
          <torusGeometry args={[1.55, 0.055, 8, 36]} />
        </mesh>
        <mesh ref={ring2Ref} material={VIOLET_NEON_MAT}>
          <torusGeometry args={[2.05, 0.05, 8, 36]} />
        </mesh>
        <mesh ref={ring3Ref} material={GOLD_NEON_MAT}>
          <torusGeometry args={[2.55, 0.045, 8, 36]} />
        </mesh>
      </group>

      {/* Vertical skyward beacon light beam from Mayor Core */}
      <mesh position={[0, 43.8, 0]} material={skyBeamMat}>
        <cylinderGeometry args={[0.35, 0.9, 34, 16, 1, true]} />
      </mesh>

      {/* Night rotating twin beacons */}
      <group ref={beaconRef} position={[0, 26.8, 0]} visible={false}>
        <mesh position={[20, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={beaconMat}>
          <coneGeometry args={[2.2, 40, 12, 1, true]} />
        </mesh>
        <mesh position={[-20, 0, 0]} rotation={[0, 0, -Math.PI / 2]} material={beaconMat}>
          <coneGeometry args={[2.2, 40, 12, 1, true]} />
        </mesh>
      </group>

      {/* Cyber sparkle points */}
      <points ref={sparkleRef} geometry={sparkleGeo} material={sparkleMat} visible={false} />

      {/* Central Brain glassmorphic 3D badge */}
      <ParisSign3D
        position={[0, 31.4, 0]}
        width={8.6}
        height={2.2}
        color="#22d3ee"
        title="МЭР • ЦЕНТРАЛЬНЫЙ МОЗГ"
        subtitle={`Активно: ${activeTasks} · Правил: ${totalLessons}`}
      />
    </group>
  );
}
