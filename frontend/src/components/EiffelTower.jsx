import { useMemo } from "react";
import * as THREE from "three";

const IRON_MAT = new THREE.MeshStandardMaterial({
  color: "#735d47",
  metalness: 0.55,
  roughness: 0.42,
});

const DECK_MAT = new THREE.MeshStandardMaterial({
  color: "#5f4c3a",
  metalness: 0.5,
  roughness: 0.48,
});

const GOLD_MAT = new THREE.MeshStandardMaterial({
  color: "#e6b84c",
  metalness: 0.78,
  roughness: 0.25,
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
 * Iconic Eiffel Tower centerpiece on Place Centrale (0, 0, 0).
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
      {/* Place Centrale island stone terrace */}
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <cylinderGeometry args={[9.8, 10.2, 0.28, 36]} />
        <meshStandardMaterial color="#e7dcc7" roughness={0.86} metalness={0.04} />
      </mesh>
      <mesh position={[0, 0.3, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[8.5, 32]} />
        <meshStandardMaterial color="#71b65a" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.1, 24]} />
        <meshStandardMaterial color="#efe5d1" roughness={0.85} />
      </mesh>

      {/* Four masonry plinths */}
      {plinthPositions.map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow receiveShadow material={DECK_MAT}>
          <boxGeometry args={[1.35, 0.75, 1.35]} />
        </mesh>
      ))}

      {/* Lower converging legs */}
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

      {/* Decorative lower side arches */}
      {[0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2].map((ry, idx) => (
        <mesh
          key={idx}
          position={[Math.sin(ry) * 2.25, 2.35, Math.cos(ry) * 2.25]}
          rotation={[0, ry, 0]}
          material={IRON_MAT}
        >
          <torusGeometry args={[1.45, 0.12, 8, 18, Math.PI]} />
        </mesh>
      ))}

      {/* First observation deck */}
      <mesh position={[0, 6.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[4.2, 0.5, 4.2]} />
      </mesh>
      <mesh position={[0, 6.52, 0]} material={GOLD_MAT}>
        <boxGeometry args={[4.4, 0.14, 4.4]} />
      </mesh>

      {/* Mid tapered legs */}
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

      {/* Second observation deck */}
      <mesh position={[0, 12.2, 0]} castShadow receiveShadow material={DECK_MAT}>
        <boxGeometry args={[2.35, 0.46, 2.35]} />
      </mesh>
      <mesh position={[0, 12.5, 0]} material={GOLD_MAT}>
        <boxGeometry args={[2.5, 0.12, 2.5]} />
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
        <sphereGeometry args={[0.17, 10, 10]} />
      </mesh>
    </group>
  );
}
