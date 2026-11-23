import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ATMOSPHERE_STATE, SHARED_MATERIALS } from "../scene/sharedAssets";

const IRON_MAT = new THREE.MeshStandardMaterial({
  color: "#876a4a",
  emissive: "#ffb24a",
  emissiveIntensity: 0,
  metalness: 0.58,
  roughness: 0.36,
});

const DECK_MAT = new THREE.MeshStandardMaterial({
  color: "#6b543c",
  metalness: 0.52,
  roughness: 0.42,
});

const GOLD_MAT = new THREE.MeshStandardMaterial({
  color: "#ecc253",
  metalness: 0.8,
  roughness: 0.22,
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
 * Refined Eiffel Tower centerpiece with night warm illumination, rotating summit beacons,
 * periodic 5-second sparkle bursts, and manicured Place Centrale island.
 */
export default function EiffelTower() {
  const beaconRef = useRef();
  const sparkleRef = useRef();

  const beaconMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffe8a3",
        transparent: true,
        opacity: 0,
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
      col[i * 3] = 1.0;
      col[i * 3 + 1] = 0.88;
      col[i * 3 + 2] = 0.65;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    return { sparkleGeo: g, sparkleMat: m };
  }, []);

  useEffect(() => {
    return () => {
      beaconMat.dispose();
      sparkleGeo.dispose();
      sparkleMat.dispose();
    };
  }, [beaconMat, sparkleGeo, sparkleMat]);

  useFrame((state, delta) => {
    const k = ATMOSPHERE_STATE.eiffelK;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    IRON_MAT.emissiveIntensity = k * 0.6;

    const showEffects = k >= 0.05;
    if (beaconRef.current) {
      beaconRef.current.visible = showEffects;
      if (showEffects) {
        beaconRef.current.rotation.y += dt * 0.85;
        beaconMat.opacity = 0.18 * k;
      }
    }

    if (sparkleRef.current) {
      sparkleRef.current.visible = showEffects;
      if (showEffects) {
        const isSparkleWindow = t % 20 < 5;
        sparkleMat.opacity = k;
        const colAttr = sparkleGeo.attributes.color;
        const arr = colAttr.array;
        if (isSparkleWindow) {
          for (let i = 0; i < colAttr.count; i += 1) {
            const flash = Math.sin(t * 22 + i * 3.17) > 0.35 ? 1.0 : 0.25;
            arr[i * 3] = 1.0 * flash;
            arr[i * 3 + 1] = 0.94 * flash;
            arr[i * 3 + 2] = 0.72 * flash;
          }
          colAttr.needsUpdate = true;
        } else if (arr[0] !== 0.9 || arr[3] !== 0.9) {
          for (let i = 0; i < colAttr.count; i += 1) {
            arr[i * 3] = 0.9;
            arr[i * 3 + 1] = 0.75;
            arr[i * 3 + 2] = 0.45;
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

  return (
    <group position={[0, 0, 0]}>
      {/* Place Centrale stone island terrace + manicured lawn & gravel walkways */}
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <cylinderGeometry args={[9.9, 10.4, 0.28, 40]} />
        <meshStandardMaterial color="#e5dac5" roughness={0.85} metalness={0.04} />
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
        <meshStandardMaterial color="#f3ead8" roughness={0.84} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18.2, 2.2]} />
        <meshStandardMaterial color="#efe5d2" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.2, 18.2]} />
        <meshStandardMaterial color="#efe5d2" roughness={0.86} />
      </mesh>

      {plinthPositions.map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow receiveShadow material={DECK_MAT}>
          <boxGeometry args={[1.38, 0.78, 1.38]} />
        </mesh>
      ))}

      {lowerLegs.map((leg, idx) => (
        <mesh
          key={idx}
          position={leg.position}
          quaternion={leg.quaternion}
          castShadow
          material={IRON_MAT}
        >
          <boxGeometry args={[0.68, leg.length, 0.68]} />
        </mesh>
      ))}
      {lowerCrossBraces.map((strut, idx) => (
        <mesh
          key={idx}
          position={strut.position}
          quaternion={strut.quaternion}
          material={IRON_MAT}
        >
          <boxGeometry args={[0.18, strut.length, 0.18]} />
        </mesh>
      ))}

      {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ry, idx) => (
        <mesh
          key={idx}
          position={[Math.sin(ry) * 2.25, 2.35, Math.cos(ry) * 2.25]}
          rotation={[0, ry, 0]}
          material={IRON_MAT}
        >
          <torusGeometry args={[1.45, 0.12, 8, 20, Math.PI]} />
        </mesh>
      ))}

      <mesh position={[0, 6.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[4.3, 0.5, 4.3]} />
      </mesh>
      <mesh position={[0, 6.52, 0]} material={GOLD_MAT}>
        <boxGeometry args={[4.5, 0.14, 4.5]} />
      </mesh>

      {midLegs.map((leg, idx) => (
        <mesh
          key={idx}
          position={leg.position}
          quaternion={leg.quaternion}
          castShadow
          material={IRON_MAT}
        >
          <boxGeometry args={[0.46, leg.length, 0.46]} />
        </mesh>
      ))}
      {midCrossBraces.map((strut, idx) => (
        <mesh
          key={idx}
          position={strut.position}
          quaternion={strut.quaternion}
          material={IRON_MAT}
        >
          <boxGeometry args={[0.14, strut.length, 0.14]} />
        </mesh>
      ))}

      <mesh position={[0, 12.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[2.4, 0.46, 2.4]} />
      </mesh>
      <mesh position={[0, 12.5, 0]} material={GOLD_MAT}>
        <boxGeometry args={[2.55, 0.12, 2.55]} />
      </mesh>

      {upperLegs.map((leg, idx) => (
        <mesh
          key={idx}
          position={leg.position}
          quaternion={leg.quaternion}
          castShadow
          material={IRON_MAT}
        >
          <boxGeometry args={[0.28, leg.length, 0.28]} />
        </mesh>
      ))}
      <mesh position={[0, 18.0, 0]} castShadow material={IRON_MAT}>
        <cylinderGeometry args={[0.24, 0.72, 11.4, 8]} />
      </mesh>

      <mesh position={[0, 24.0, 0]} castShadow material={DECK_MAT}>
        <cylinderGeometry args={[0.42, 0.48, 0.72, 8]} />
      </mesh>
      <mesh position={[0, 25.4, 0]} material={GOLD_MAT}>
        <cylinderGeometry args={[0.04, 0.14, 2.4, 8]} />
      </mesh>
      <mesh position={[0, 26.7, 0]} material={GOLD_MAT}>
        <sphereGeometry args={[0.18, 12, 12]} />
      </mesh>

      {/* Night rotating twin beacons */}
      <group ref={beaconRef} position={[0, 26.0, 0]} visible={false}>
        <mesh position={[20, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={beaconMat}>
          <coneGeometry args={[2.2, 40, 12, 1, true]} />
        </mesh>
        <mesh position={[-20, 0, 0]} rotation={[0, 0, -Math.PI / 2]} material={beaconMat}>
          <coneGeometry args={[2.2, 40, 12, 1, true]} />
        </mesh>
      </group>

      {/* Night sparkle points */}
      <points ref={sparkleRef} geometry={sparkleGeo} material={sparkleMat} visible={false} />
    </group>
  );
}
