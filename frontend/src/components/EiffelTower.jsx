import { useMemo } from "react";
import * as THREE from "three";
import { SHARED_MATERIALS } from "../scene/sharedAssets";

const IRON_MAT = new THREE.MeshStandardMaterial({
  color: "#876a4a",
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
 * Refined Eiffel Tower centerpiece with lattice cross-bracing, arches, and manicured Place Centrale island.
 */
export default function EiffelTower() {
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
      {/* Radiating gravel cross-paths */}
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18.2, 2.2]} />
        <meshStandardMaterial color="#efe5d2" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[2.2, 18.2]} />
        <meshStandardMaterial color="#efe5d2" roughness={0.86} />
      </mesh>

      {/* Four masonry plinths */}
      {plinthPositions.map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow receiveShadow material={DECK_MAT}>
          <boxGeometry args={[1.38, 0.78, 1.38]} />
        </mesh>
      ))}

      {/* Lower converging legs + cross-beams */}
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

      {/* Decorative lower side arches */}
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

      {/* First observation deck */}
      <mesh position={[0, 6.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[4.3, 0.5, 4.3]} />
      </mesh>
      <mesh position={[0, 6.52, 0]} material={GOLD_MAT}>
        <boxGeometry args={[4.5, 0.14, 4.5]} />
      </mesh>

      {/* Mid tapered legs + cross-beams */}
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

      {/* Second observation deck */}
      <mesh position={[0, 12.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[2.4, 0.46, 2.4]} />
      </mesh>
      <mesh position={[0, 12.5, 0]} material={GOLD_MAT}>
        <boxGeometry args={[2.55, 0.12, 2.55]} />
      </mesh>

      {/* Upper needle converging struts + core */}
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

      {/* Summit cupola & golden spire */}
      <mesh position={[0, 24.0, 0]} castShadow material={DECK_MAT}>
        <cylinderGeometry args={[0.42, 0.48, 0.72, 8]} />
      </mesh>
      <mesh position={[0, 25.4, 0]} material={GOLD_MAT}>
        <cylinderGeometry args={[0.04, 0.14, 2.4, 8]} />
      </mesh>
      <mesh position={[0, 26.7, 0]} material={GOLD_MAT}>
        <sphereGeometry args={[0.18, 12, 12]} />
      </mesh>
    </group>
  );
}
