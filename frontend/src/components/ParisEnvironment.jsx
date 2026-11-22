import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import cityEvolutions from "../scene/cityEvolutions.json";
import { SHARED_MATERIALS, seineWaterTexture } from "../scene/sharedAssets";

const TREE_SPOTS = [
  [-15, -24], [-18, -28], [-12, -30], [-15, -33], [-19, -22], [-11, -22],
  [15, -24], [18, -28], [12, -30], [15, -33], [19, -22], [11, -22],
  [-40, -17], [-32, -17], [-20, -17], [-10, -17], [10, -17], [20, -17], [32, -17], [40, -17],
  [-42, -26], [-42, -33], [42, -26], [42, -33],
  [-42, -9.5], [-34, -9.5], [-18, -9.5], [-10, -9.5], [10, -9.5], [18, -9.5], [34, -9.5], [42, -9.5],
  [-42, 9.5], [-34, 9.5], [-18, 9.5], [-10, 9.5], [10, 9.5], [18, 9.5], [34, 9.5], [42, 9.5],
  [-40, 17], [-32, 17], [-14, 17], [-7, 17], [7, 17], [14, 17], [32, 17], [40, 17],
  [-8, 25], [8, 25], [-8, 32], [8, 32], [-4, 35], [4, 35],
  [-38, 26], [-38, 33], [38, 26], [38, 33],
  [-7.5, -5.5], [7.5, -5.5], [-7.5, 5.5], [7.5, 5.5],
];

const LAMP_SPOTS = [
  [-36, -11.4], [-22, -11.4], [-8, -11.4], [8, -11.4], [22, -11.4], [36, -11.4],
  [-36, 11.4], [-22, 11.4], [-8, 11.4], [8, 11.4], [22, 11.4], [36, 11.4],
  [-28.2, -3.8], [-23.8, -3.8], [-28.2, 3.8], [-23.8, 3.8],
  [23.8, -3.8], [28.2, -3.8], [23.8, 3.8], [28.2, 3.8],
  [-11.5, -26], [11.5, -26], [-11.5, 26], [11.5, 26],
];

const BENCH_SPOTS = [
  [-19, -8.2, 0], [-13, -8.2, 0], [13, -8.2, 0], [19, -8.2, 0],
  [-19, 8.2, Math.PI], [-13, 8.2, Math.PI], [13, 8.2, Math.PI], [19, 8.2, Math.PI],
  [-15, -26.5, Math.PI / 2], [15, -26.5, -Math.PI / 2],
  [-6.2, 28, Math.PI / 2], [6.2, 28, -Math.PI / 2],
];

const SKYLINE_BLOCKS = [
  { x: -54, z: -40, w: 12, h: 13, d: 10 },
  { x: -34, z: -46, w: 14, h: 11, d: 9 },
  { x: -12, z: -47, w: 16, h: 12, d: 9 },
  { x: 12, z: -47, w: 15, h: 13, d: 9 },
  { x: 36, z: -46, w: 14, h: 11, d: 9 },
  { x: 54, z: -38, w: 11, h: 14, d: 11 },
  { x: -54, z: -18, w: 10, h: 12, d: 12 },
  { x: 54, z: -18, w: 10, h: 11, d: 12 },
  { x: -54, z: 18, w: 10, h: 12, d: 12 },
  { x: 54, z: 18, w: 10, h: 12, d: 12 },
  { x: -50, z: 42, w: 13, h: 12, d: 10 },
  { x: -28, z: 46, w: 15, h: 11, d: 9 },
  { x: 0, z: 48, w: 16, h: 12, d: 9 },
  { x: 28, z: 46, w: 15, h: 11, d: 9 },
  { x: 50, z: 42, w: 12, h: 13, d: 10 },
];

const CLOUD_GROUPS = [
  { x: -52, y: 42, z: -64, s: 1.3 },
  { x: -18, y: 45, z: -72, s: 1.5 },
  { x: 22, y: 40, z: -60, s: 1.2 },
  { x: 56, y: 44, z: -68, s: 1.4 },
  { x: -46, y: 41, z: -30, s: 1.1 },
  { x: 48, y: 43, z: -34, s: 1.15 },
];

function SkyDome() {
  const skyGeo = useMemo(() => {
    const geo = new THREE.SphereGeometry(190, 24, 16);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const low = new THREE.Color("#f9efdc");
    const mid = new THREE.Color("#bce2fb");
    const top = new THREE.Color("#4f9ee8");
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      const t = THREE.MathUtils.clamp((y + 15) / 170, 0, 1);
      if (t < 0.34) {
        tmp.lerpColors(low, mid, t / 0.34);
      } else {
        tmp.lerpColors(mid, top, (t - 0.34) / 0.66);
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

function DriftingClouds() {
  const groupRef = useRef();

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!groupRef.current) return;
    groupRef.current.children.forEach((cloud, idx) => {
      cloud.position.x += dt * (0.55 + (idx % 3) * 0.18);
      if (cloud.position.x > 85) cloud.position.x = -85;
    });
  });

  return (
    <group ref={groupRef}>
      {CLOUD_GROUPS.map((c, idx) => (
        <group key={idx} position={[c.x, c.y, c.z]} scale={[c.s, c.s * 0.72, c.s]}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[3.2, 10, 8]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.82} depthWrite={false} />
          </mesh>
          <mesh position={[-2.6, -0.4, 0.4]}>
            <sphereGeometry args={[2.3, 10, 8]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.78} depthWrite={false} />
          </mesh>
          <mesh position={[2.7, -0.3, -0.3]}>
            <sphereGeometry args={[2.5, 10, 8]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.78} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function InstancedTrees() {
  const trunkRef = useRef();
  const crownLowRef = useRef();
  const crownHighRef = useRef();
  const pitRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    TREE_SPOTS.forEach(([x, z], i) => {
      const scale = 0.88 + ((i * 17) % 5) * 0.09;

      dummy.position.set(x, 0.04, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pitRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 0.9 * scale, z);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 2.25 * scale, z);
      dummy.scale.set(scale * 1.05, scale * 0.95, scale * 1.05);
      dummy.updateMatrix();
      crownLowRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x + 0.15 * scale, 2.95 * scale, z - 0.1 * scale);
      dummy.scale.set(scale * 0.78, scale * 0.82, scale * 0.78);
      dummy.updateMatrix();
      crownHighRef.current.setMatrixAt(i, dummy.matrix);
    });
    pitRef.current.instanceMatrix.needsUpdate = true;
    trunkRef.current.instanceMatrix.needsUpdate = true;
    crownLowRef.current.instanceMatrix.needsUpdate = true;
    crownHighRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={pitRef} args={[null, null, TREE_SPOTS.length]} receiveShadow>
        <cylinderGeometry args={[0.72, 0.76, 0.07, 10]} />
        <meshStandardMaterial color="#d8cdb8" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={trunkRef} args={[null, null, TREE_SPOTS.length]} castShadow>
        <cylinderGeometry args={[0.14, 0.24, 1.85, 7]} />
        <meshStandardMaterial color="#6e4b30" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crownLowRef} args={[null, null, TREE_SPOTS.length]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#4b9944" roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={crownHighRef} args={[null, null, TREE_SPOTS.length]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.92, 1]} />
        <meshStandardMaterial color="#6bbb57" roughness={0.78} />
      </instancedMesh>
    </group>
  );
}

function InstancedStreetLamps() {
  const baseRef = useRef();
  const poleRef = useRef();
  const globeRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    LAMP_SPOTS.forEach(([x, z], i) => {
      dummy.position.set(x, 0.25, z);
      dummy.updateMatrix();
      baseRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 1.8, z);
      dummy.updateMatrix();
      poleRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 3.6, z);
      dummy.updateMatrix();
      globeRef.current.setMatrixAt(i, dummy.matrix);
    });
    baseRef.current.instanceMatrix.needsUpdate = true;
    poleRef.current.instanceMatrix.needsUpdate = true;
    globeRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={baseRef} args={[null, null, LAMP_SPOTS.length]} castShadow>
        <cylinderGeometry args={[0.16, 0.24, 0.5, 8]} />
        <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={poleRef} args={[null, null, LAMP_SPOTS.length]} castShadow>
        <cylinderGeometry args={[0.06, 0.11, 3.3, 6]} />
        <meshStandardMaterial color="#27313f" metalness={0.62} roughness={0.42} />
      </instancedMesh>
      <instancedMesh ref={globeRef} args={[null, null, LAMP_SPOTS.length]}>
        <sphereGeometry args={[0.25, 10, 10]} />
        <meshStandardMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={0.85} />
      </instancedMesh>
    </group>
  );
}

function InstancedBenches() {
  const benchRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    BENCH_SPOTS.forEach(([x, z, rotY], i) => {
      dummy.position.set(x, 0.28, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      benchRef.current.setMatrixAt(i, dummy.matrix);
    });
    benchRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={benchRef} args={[null, null, BENCH_SPOTS.length]} castShadow receiveShadow>
      <boxGeometry args={[1.9, 0.36, 0.62]} />
      <meshStandardMaterial color="#8c5b37" roughness={0.78} />
    </instancedMesh>
  );
}

function InstancedSkyline() {
  const bodyRef = useRef();
  const roofRef = useRef();

  const roofGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.52, Math.SQRT1_2, 1, 4);
    g.rotateY(Math.PI / 4);
    return g;
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    SKYLINE_BLOCKS.forEach((b, i) => {
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bodyRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.h + 1.15, b.z);
      dummy.scale.set(b.w * 1.04, 2.3, b.d * 1.04);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      roofRef.current.setMatrixAt(i, dummy.matrix);
    });
    bodyRef.current.instanceMatrix.needsUpdate = true;
    roofRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh
        ref={bodyRef}
        args={[null, null, SKYLINE_BLOCKS.length]}
        material={SHARED_MATERIALS.skylineFacade}
        receiveShadow
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh
        ref={roofRef}
        args={[roofGeo, SHARED_MATERIALS.mansardRoof, SKYLINE_BLOCKS.length]}
      />
    </group>
  );
}

function Bridge({ x }) {
  return (
    <group position={[x, 0, 0]}>
      {/* Bridge deck */}
      <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 0.36, 12.8]} />
        <meshStandardMaterial color="#e5dac6" roughness={0.78} />
      </mesh>
      {/* Stone & wrought iron balustrades */}
      <mesh position={[-2.5, 1.0, 0]} castShadow>
        <boxGeometry args={[0.34, 0.65, 12.8]} />
        <meshStandardMaterial color="#f2eadc" roughness={0.75} />
      </mesh>
      <mesh position={[2.5, 1.0, 0]} castShadow>
        <boxGeometry args={[0.34, 0.65, 12.8]} />
        <meshStandardMaterial color="#f2eadc" roughness={0.75} />
      </mesh>
      {/* Stone corner pillars */}
      {[-5.6, 0, 5.6].map((pz, idx) => (
        <group key={idx}>
          <mesh position={[-2.5, 1.15, pz]} castShadow>
            <boxGeometry args={[0.56, 0.95, 0.56]} />
            <meshStandardMaterial color="#efe5d2" roughness={0.75} />
          </mesh>
          <mesh position={[2.5, 1.15, pz]} castShadow>
            <boxGeometry args={[0.56, 0.95, 0.56]} />
            <meshStandardMaterial color="#efe5d2" roughness={0.75} />
          </mesh>
        </group>
      ))}
      {/* Arched bridge side ribs */}
      {[-2.4, 2.4].map((ax, idx) => (
        <mesh key={idx} position={[ax, 0.08, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[4.4, 0.24, 8, 22, Math.PI]} />
          <meshStandardMaterial color="#d2c4ac" roughness={0.82} />
        </mesh>
      ))}
    </group>
  );
}

function SouthFountainPark() {
  const sprayRef = useRef();
  useFrame((state) => {
    if (sprayRef.current) {
      sprayRef.current.scale.y = 0.85 + Math.sin(state.clock.elapsedTime * 4) * 0.16;
    }
  });

  return (
    <group position={[0, 0, 28]}>
      {/* Lawn & border curb */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[20.5, 15.5]} />
      </mesh>
      {/* Trimmed boxwood hedges */}
      {[-9.6, 9.6].map((hx, idx) => (
        <mesh key={idx} position={[hx, 0.35, 0]} castShadow>
          <boxGeometry args={[0.7, 0.65, 14.5]} />
          <meshStandardMaterial color="#3c7d36" roughness={0.9} />
        </mesh>
      ))}
      {/* Gravel plaza */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow>
        <circleGeometry args={[5.4, 28]} />
        <meshStandardMaterial color="#f0e7d6" roughness={0.86} />
      </mesh>
      {/* Two-tier Parisian stone fountain */}
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.5, 2.7, 0.65, 24]} />
        <meshStandardMaterial color="#f5ede0" roughness={0.72} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.64, 0]}>
        <circleGeometry args={[2.18, 24]} />
        <meshStandardMaterial color="#42a9d6" roughness={0.16} metalness={0.22} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.58, 1.15, 12]} />
        <meshStandardMaterial color="#ebe2d0" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.65, 0]} castShadow>
        <cylinderGeometry args={[1.1, 0.65, 0.25, 18]} />
        <meshStandardMaterial color="#f5ede0" roughness={0.72} />
      </mesh>
      <mesh position={[0, 2.05, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 0.7, 10]} />
        <meshStandardMaterial color="#ebe2d0" roughness={0.75} />
      </mesh>
      <mesh ref={sprayRef} position={[0, 2.65, 0]}>
        <coneGeometry args={[0.48, 0.95, 10]} />
        <meshBasicMaterial color="#bae6fd" transparent opacity={0.78} />
      </mesh>
    </group>
  );
}

function SeineCruiseBoat() {
  const boatRef = useRef();

  useFrame((state) => {
    if (!boatRef.current) return;
    const t = state.clock.elapsedTime * 0.22;
    const x = Math.sin(t) * 34;
    const movingRight = Math.cos(t) >= 0;
    boatRef.current.position.x = x;
    boatRef.current.position.z = movingRight ? 3.2 : -3.2;
    boatRef.current.rotation.y = movingRight ? Math.PI / 2 : -Math.PI / 2;
  });

  return (
    <group ref={boatRef} position={[0, 0.2, 3.2]}>
      <mesh castShadow>
        <boxGeometry args={[1.45, 0.36, 4.4]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.42} />
      </mesh>
      <mesh position={[0, 0.36, -0.1]}>
        <boxGeometry args={[1.05, 0.38, 2.7]} />
        <meshStandardMaterial color="#38bdf8" roughness={0.18} metalness={0.35} />
      </mesh>
      <mesh position={[0, 0.56, -0.1]}>
        <boxGeometry args={[1.12, 0.08, 2.8]} />
        <meshStandardMaterial color="#e11d48" roughness={0.5} />
      </mesh>
    </group>
  );
}

function EvolutionUpgrades() {
  const upgrades = new Set(cityEvolutions?.upgrades || []);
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
 * Rich sunlit Parisian city layout: gradient sky, drifting clouds, shimmering Seine with Bateau-Mouche,
 * arched bridges, textured boulevards, crosswalks, lush multi-cluster trees, and Haussmannian skyline.
 */
export default function ParisEnvironment() {
  useFrame((_, delta) => {
    seineWaterTexture.offset.x = (seineWaterTexture.offset.x + Math.min(delta, 0.05) * 0.03) % 1;
  });

  return (
    <group>
      <SkyDome />
      <DriftingClouds />

      {/* Sunlit Parisian ground terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[175, 175]} />
        <meshStandardMaterial color="#ebe2d0" roughness={0.92} />
      </mesh>

      {/* River Seine channel with scrolling sunlit ripples */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[175, 11.4]} />
        <meshStandardMaterial map={seineWaterTexture} roughness={0.18} metalness={0.2} />
      </mesh>

      <SeineCruiseBoat />

      {/* North & South stone quays + wrought iron river railings */}
      <mesh position={[0, 0.14, -6.3]} receiveShadow>
        <boxGeometry args={[175, 0.36, 1.8]} />
        <meshStandardMaterial color="#dfd4be" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.14, 6.3]} receiveShadow>
        <boxGeometry args={[175, 0.36, 1.8]} />
        <meshStandardMaterial color="#dfd4be" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.56, -5.65]} material={SHARED_MATERIALS.wroughtIron}>
        <boxGeometry args={[175, 0.08, 0.08]} />
      </mesh>
      <mesh position={[0, 0.56, 5.65]} material={SHARED_MATERIALS.wroughtIron}>
        <boxGeometry args={[175, 0.08, 0.08]} />
      </mesh>

      {/* Three arched bridges across the Seine */}
      <Bridge x={-26} />
      <Bridge x={26} />
      <mesh position={[0, 0.36, -8.5]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.44, 6.0]} />
        <meshStandardMaterial color="#e0d5c0" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.36, 8.5]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.44, 6.0]} />
        <meshStandardMaterial color="#e0d5c0" roughness={0.8} />
      </mesh>

      {/* Wide Haussmannian cobblestone boulevards + raised sidewalks */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -14]} material={SHARED_MATERIALS.cobblestone} receiveShadow>
        <planeGeometry args={[112, 5.4]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 14]} material={SHARED_MATERIALS.cobblestone} receiveShadow>
        <planeGeometry args={[112, 5.4]} />
      </mesh>

      {/* Connector avenues from boulevards to building doors */}
      {[
        [0, -18.5, 4.6, 9.5],
        [-30, -18.5, 4.6, 9.5],
        [30, -18.5, 4.6, 9.5],
        [-24, 18.5, 4.6, 9.5],
        [24, 18.5, 4.6, 9.5],
        [0, 18.5, 4.6, 9.5],
      ].map(([cx, cz, cw, cd], idx) => (
        <mesh
          key={idx}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[cx, 0.024, cz]}
          material={SHARED_MATERIALS.cobblestone}
          receiveShadow
        >
          <planeGeometry args={[cw, cd]} />
        </mesh>
      ))}

      {/* Crisp pedestrian zebra crosswalks */}
      {[-26, 0, 26].map((zx, bIdx) => (
        <group key={bIdx}>
          {[-1.5, -0.5, 0.5, 1.5].map((dx, sIdx) => (
            <group key={sIdx}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[zx + dx, 0.032, -11.9]}>
                <planeGeometry args={[0.42, 1.2]} />
                <meshBasicMaterial color="#fcfaf5" transparent opacity={0.85} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[zx + dx, 0.032, 11.9]}>
                <planeGeometry args={[0.42, 1.2]} />
                <meshBasicMaterial color="#fcfaf5" transparent opacity={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* North green parks flanking Академия */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-15, 0.015, -28]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[13.5, 14.5]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, 0.015, -28]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[13.5, 14.5]} />
      </mesh>

      <SouthFountainPark />
      <EvolutionUpgrades />
      <InstancedTrees />
      <InstancedStreetLamps />
      <InstancedBenches />
      <InstancedSkyline />
    </group>
  );
}
