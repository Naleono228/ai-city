import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import cityEvolutions from "../scene/cityEvolutions.json";

const TREE_SPOTS = [
  // North bank parks & boulevard trees
  [-15, -24], [-18, -28], [-12, -30], [-15, -33], [-19, -22], [-11, -22],
  [15, -24], [18, -28], [12, -30], [15, -33], [19, -22], [11, -22],
  [-40, -17], [-32, -17], [-20, -17], [-10, -17], [10, -17], [20, -17], [32, -17], [40, -17],
  [-42, -26], [-42, -33], [42, -26], [42, -33],
  // Seine riverfront trees
  [-42, -9.5], [-34, -9.5], [-18, -9.5], [-10, -9.5], [10, -9.5], [18, -9.5], [34, -9.5], [42, -9.5],
  [-42, 9.5], [-34, 9.5], [-18, 9.5], [-10, 9.5], [10, 9.5], [18, 9.5], [34, 9.5], [42, 9.5],
  // South bank park & boulevard trees
  [-40, 17], [-32, 17], [-14, 17], [-7, 17], [7, 17], [14, 17], [32, 17], [40, 17],
  [-8, 25], [8, 25], [-8, 32], [8, 32], [-4, 35], [4, 35],
  [-38, 26], [-38, 33], [38, 26], [38, 33],
  // Place Centrale edge trees
  [-7.5, -5.5], [7.5, -5.5], [-7.5, 5.5], [7.5, 5.5],
];

const LAMP_SPOTS = [
  [-36, -11.8], [-22, -11.8], [-8, -11.8], [8, -11.8], [22, -11.8], [36, -11.8],
  [-36, 11.8], [-22, 11.8], [-8, 11.8], [8, 11.8], [22, 11.8], [36, 11.8],
  [-26, -4.5], [-26, 4.5], [26, -4.5], [26, 4.5],
  [-11.5, -26], [11.5, -26], [-11.5, 26], [11.5, 26],
];

const SKYLINE_BLOCKS = [
  { x: -54, z: -40, w: 12, h: 12, d: 10 },
  { x: -34, z: -46, w: 14, h: 10, d: 9 },
  { x: -12, z: -47, w: 16, h: 11, d: 9 },
  { x: 12, z: -47, w: 15, h: 12, d: 9 },
  { x: 36, z: -46, w: 14, h: 10, d: 9 },
  { x: 54, z: -38, w: 11, h: 13, d: 11 },
  { x: -54, z: -18, w: 10, h: 11, d: 12 },
  { x: 54, z: -18, w: 10, h: 10, d: 12 },
  { x: -54, z: 18, w: 10, h: 12, d: 12 },
  { x: 54, z: 18, w: 10, h: 11, d: 12 },
  { x: -50, z: 42, w: 13, h: 11, d: 10 },
  { x: -28, z: 46, w: 15, h: 10, d: 9 },
  { x: 0, z: 48, w: 16, h: 11, d: 9 },
  { x: 28, z: 46, w: 15, h: 10, d: 9 },
  { x: 50, z: 42, w: 12, h: 12, d: 10 },
];

function SkyDome() {
  const skyGeo = useMemo(() => {
    const geo = new THREE.SphereGeometry(185, 24, 16);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color("#f6ecd9");
    const mid = new THREE.Color("#b8def9");
    const top = new THREE.Color("#5da8eb");
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + 15) / 170, 0, 1);
      if (t < 0.32) {
        tmp.lerpColors(low, mid, t / 0.32);
      } else {
        tmp.lerpColors(mid, top, (t - 0.32) / 0.68);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geo;
  }, []);

  return (
    <mesh geometry={skyGeo}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
}

function InstancedTrees() {
  const trunkRef = useRef();
  const crownRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    TREE_SPOTS.forEach(([x, z], i) => {
      const scale = 0.88 + ((i * 17) % 5) * 0.08;
      dummy.position.set(x, 0.85 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 2.35 * scale, z);
      dummy.scale.set(scale, scale * 1.15, scale);
      dummy.updateMatrix();
      crownRef.current.setMatrixAt(i, dummy.matrix);
    });
    trunkRef.current.instanceMatrix.needsUpdate = true;
    crownRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[null, null, TREE_SPOTS.length]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 1.7, 7]} />
        <meshStandardMaterial color="#755235" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[null, null, TREE_SPOTS.length]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#59a849" roughness={0.82} />
      </instancedMesh>
    </group>
  );
}

function InstancedStreetLamps() {
  const poleRef = useRef();
  const globeRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    LAMP_SPOTS.forEach(([x, z], i) => {
      dummy.position.set(x, 1.65, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 3.45, z);
      dummy.updateMatrix();
      globeRef.current.setMatrixAt(i, dummy.matrix);
    });
    poleRef.current.instanceMatrix.needsUpdate = true;
    globeRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={poleRef} args={[null, null, LAMP_SPOTS.length]} castShadow>
        <cylinderGeometry args={[0.07, 0.12, 3.3, 6]} />
        <meshStandardMaterial color="#27313f" metalness={0.6} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={globeRef} args={[null, null, LAMP_SPOTS.length]}>
        <sphereGeometry args={[0.24, 8, 8]} />
        <meshStandardMaterial color="#fff9db" emissive="#fde68a" emissiveIntensity={0.65} />
      </instancedMesh>
    </group>
  );
}

function InstancedSkyline() {
  const bodyRef = useRef();
  const roofRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    SKYLINE_BLOCKS.forEach((b, i) => {
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bodyRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.h + 1.1, b.z);
      dummy.scale.set(b.w * 0.94, 2.2, b.d * 0.94);
      dummy.updateMatrix();
      roofRef.current.setMatrixAt(i, dummy.matrix);
    });
    bodyRef.current.instanceMatrix.needsUpdate = true;
    roofRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[null, null, SKYLINE_BLOCKS.length]} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#efe5d1" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={roofRef} args={[null, null, SKYLINE_BLOCKS.length]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#424d5e" roughness={0.62} />
      </instancedMesh>
    </group>
  );
}

function Bridge({ x }) {
  return (
    <group position={[x, 0, 0]}>
      {/* Bridge deck */}
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.2, 0.45, 12.6]} />
        <meshStandardMaterial color="#ddd2be" roughness={0.8} />
      </mesh>
      {/* Stone balustrades */}
      <mesh position={[-2.4, 0.9, 0]} castShadow>
        <boxGeometry args={[0.32, 0.65, 12.6]} />
        <meshStandardMaterial color="#efe7d6" roughness={0.78} />
      </mesh>
      <mesh position={[2.4, 0.9, 0]} castShadow>
        <boxGeometry args={[0.32, 0.65, 12.6]} />
        <meshStandardMaterial color="#efe7d6" roughness={0.78} />
      </mesh>
      {/* Bridge piers */}
      <mesh position={[0, -0.15, -3.5]}>
        <boxGeometry args={[5.0, 0.9, 1.2]} />
        <meshStandardMaterial color="#cbbda4" roughness={0.85} />
      </mesh>
      <mesh position={[0, -0.15, 3.5]}>
        <boxGeometry args={[5.0, 0.9, 1.2]} />
        <meshStandardMaterial color="#cbbda4" roughness={0.85} />
      </mesh>
    </group>
  );
}

function SouthFountainPark() {
  const sprayRef = useRef();
  useFrame((state) => {
    if (sprayRef.current) {
      sprayRef.current.scale.y = 0.85 + Math.sin(state.clock.elapsedTime * 4) * 0.18;
    }
  });

  return (
    <group position={[0, 0, 28]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[20, 15]} />
        <meshStandardMaterial color="#80bd66" roughness={0.92} />
      </mesh>
      {/* Gravel plaza */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} receiveShadow>
        <circleGeometry args={[5.2, 28]} />
        <meshStandardMaterial color="#ebe2d0" roughness={0.88} />
      </mesh>
      {/* Stone fountain basin */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.4, 2.6, 0.65, 24]} />
        <meshStandardMaterial color="#f2eadb" roughness={0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.64, 0]}>
        <circleGeometry args={[2.1, 24]} />
        <meshStandardMaterial color="#49b6dc" roughness={0.18} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.55, 1.4, 12]} />
        <meshStandardMaterial color="#ebe2d0" roughness={0.75} />
      </mesh>
      <mesh ref={sprayRef} position={[0, 2.15, 0]}>
        <coneGeometry args={[0.45, 0.95, 10]} />
        <meshBasicMaterial color="#bae6fd" transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

function EvolutionUpgrades() {
  const upgrades = new Set(cityEvolutions?.upgrades || []);
  const boatRef = useRef();

  useFrame((state) => {
    if (boatRef.current) {
      const t = state.clock.elapsedTime * 0.25;
      boatRef.current.position.x = Math.sin(t) * 34;
      boatRef.current.position.z = t % (Math.PI * 2) < Math.PI ? -3.2 : 3.2;
      boatRef.current.rotation.y = Math.cos(t) >= 0 ? Math.PI / 2 : -Math.PI / 2;
    }
  });

  if (upgrades.size === 0) return null;

  return (
    <group>
      {upgrades.has("flowerbeds") && (
        <group>
          {[
            [-6.4, -6.4],
            [6.4, -6.4],
            [-6.4, 6.4],
            [6.4, 6.4],
          ].map(([fx, fz], idx) => (
            <group key={idx} position={[fx, 0.34, fz]}>
              <mesh>
                <cylinderGeometry args={[1.05, 1.15, 0.22, 12]} />
                <meshStandardMaterial color="#8c5e3c" roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.16, 0]}>
                <cylinderGeometry args={[0.92, 0.92, 0.14, 12]} />
                <meshStandardMaterial color={idx % 2 === 0 ? "#e11d48" : "#f59e0b"} roughness={0.65} />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {upgrades.has("river_boat") && (
        <group ref={boatRef} position={[0, 0.18, -3.2]}>
          <mesh castShadow>
            <boxGeometry args={[1.4, 0.35, 4.2]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <boxGeometry args={[1.0, 0.34, 2.5]} />
            <meshStandardMaterial color="#2563eb" roughness={0.35} />
          </mesh>
        </group>
      )}

      {upgrades.has("park_benches") && (
        <group>
          {[
            [-14, -10.8],
            [14, -10.8],
            [-14, 10.8],
            [14, 10.8],
          ].map(([bx, bz], idx) => (
            <mesh key={idx} position={[bx, 0.32, bz]} castShadow>
              <boxGeometry args={[2.1, 0.38, 0.65]} />
              <meshStandardMaterial color="#855836" roughness={0.8} />
            </mesh>
          ))}
        </group>
      )}

      {upgrades.has("art_kiosks") && (
        <group>
          {[
            [-18, -6.5],
            [18, -6.5],
          ].map(([kx, kz], idx) => (
            <mesh key={idx} position={[kx, 0.85, kz]} castShadow>
              <boxGeometry args={[2.6, 1.3, 1.05]} />
              <meshStandardMaterial color="#166534" roughness={0.7} />
            </mesh>
          ))}
        </group>
      )}

      {upgrades.has("cafe_lanterns") && (
        <group position={[0, 2.2, 28]}>
          <mesh>
            <torusGeometry args={[5.1, 0.08, 8, 32, Math.PI]} />
            <meshStandardMaterial color="#e6b84c" metalness={0.7} roughness={0.25} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/**
 * Bright sunlit Parisian city layout: sky dome, wide boulevards, River Seine, bridges, parks, and instanced foliage.
 */
export default function ParisEnvironment() {
  const shimmerRef = useRef();

  useFrame((state) => {
    if (shimmerRef.current) {
      shimmerRef.current.position.x = Math.sin(state.clock.elapsedTime * 0.6) * 2.5;
    }
  });

  return (
    <group>
      <SkyDome />

      {/* Sunlit Parisian ground terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[170, 170]} />
        <meshStandardMaterial color="#e8decb" roughness={0.92} />
      </mesh>

      {/* River Seine channel */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[170, 11.2]} />
        <meshStandardMaterial color="#3c9fd0" roughness={0.22} metalness={0.18} />
      </mesh>
      {/* Subtle sunlit river shimmer strip */}
      <mesh ref={shimmerRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <planeGeometry args={[130, 2.2]} />
        <meshBasicMaterial color="#7dd3fc" transparent opacity={0.28} />
      </mesh>

      {/* North & South stone quays */}
      <mesh position={[0, 0.14, -6.3]} receiveShadow>
        <boxGeometry args={[170, 0.34, 1.6]} />
        <meshStandardMaterial color="#dcd0ba" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.14, 6.3]} receiveShadow>
        <boxGeometry args={[170, 0.34, 1.6]} />
        <meshStandardMaterial color="#dcd0ba" roughness={0.85} />
      </mesh>

      {/* Three bridges across the Seine */}
      <Bridge x={-26} />
      <Bridge x={26} />
      {/* Central approaches to Place Centrale */}
      <mesh position={[0, 0.35, -8.5]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.42, 6.0]} />
        <meshStandardMaterial color="#ddd2be" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.35, 8.5]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.42, 6.0]} />
        <meshStandardMaterial color="#ddd2be" roughness={0.8} />
      </mesh>

      {/* Wide Haussmannian boulevards */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -14]} receiveShadow>
        <planeGeometry args={[110, 5.4]} />
        <meshStandardMaterial color="#c9c2b6" roughness={0.88} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 14]} receiveShadow>
        <planeGeometry args={[110, 5.4]} />
        <meshStandardMaterial color="#c9c2b6" roughness={0.88} />
      </mesh>

      {/* Connector avenues from boulevards to building doors */}
      {[
        [0, -18.5, 4.4, 9.5],
        [-30, -18.5, 4.4, 9.5],
        [30, -18.5, 4.4, 9.5],
        [-24, 18.5, 4.4, 9.5],
        [24, 18.5, 4.4, 9.5],
        [0, 18.5, 4.4, 9.5],
      ].map(([cx, cz, cw, cd], idx) => (
        <mesh key={idx} rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.022, cz]} receiveShadow>
          <planeGeometry args={[cw, cd]} />
          <meshStandardMaterial color="#cdc6ba" roughness={0.88} />
        </mesh>
      ))}

      {/* North green parks flanking Академия */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-15, 0.015, -28]} receiveShadow>
        <planeGeometry args={[13, 14]} />
        <meshStandardMaterial color="#7ebe63" roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, 0.015, -28]} receiveShadow>
        <planeGeometry args={[13, 14]} />
        <meshStandardMaterial color="#7ebe63" roughness={0.92} />
      </mesh>

      <SouthFountainPark />
      <EvolutionUpgrades />
      <InstancedTrees />
      <InstancedStreetLamps />
      <InstancedSkyline />
    </group>
  );
}
