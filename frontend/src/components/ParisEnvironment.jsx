import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import cityEvolutions from "../scene/cityEvolutions.json";
import {
  ATMOSPHERE_STATE,
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  cloudMaterial,
  holoPylonTexture,
  seineStreakTexture,
  seineWaterTexture,
} from "../scene/sharedAssets";

export const SKY_UNIFORMS = {
  uLow: { value: new THREE.Color("#f9efdc") },
  uMid: { value: new THREE.Color("#bce2fb") },
  uTop: { value: new THREE.Color("#4f9ee8") },
};

const SEINE_TIME_UNIFORM = { value: 0 };

export const SEINE_WATER_MATERIAL = new THREE.MeshStandardMaterial({
  map: seineWaterTexture,
  roughness: 0.18,
  metalness: 0.2,
});

SEINE_WATER_MATERIAL.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = SEINE_TIME_UNIFORM;
  shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>
     transformed.z += sin(position.x * 0.45 + uTime * 1.7) * 0.05
                    + sin(position.y * 1.6 + position.x * 0.2 + uTime * 2.3) * 0.035;`
  );
};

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
  { x: -30, y: 36, z: -20, s: 1.0 },
  { x: 35, y: 38, z: 10, s: 1.1 },
  { x: -45, y: 35, z: 30, s: 1.0 },
  { x: 10, y: 40, z: -40, s: 1.2 },
];

function SkyDome() {
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: SKY_UNIFORMS,
        vertexShader: `
          varying float vY;
          void main() {
            vY = normalize(position).y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uLow;
          uniform vec3 uMid;
          uniform vec3 uTop;
          varying float vY;
          void main() {
            float t = clamp((vY * 190.0 + 15.0) / 170.0, 0.0, 1.0);
            vec3 col = t < 0.34
              ? mix(uLow, uMid, t / 0.34)
              : mix(uMid, uTop, (t - 0.34) / 0.66);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    []
  );

  useEffect(() => () => skyMat.dispose(), [skyMat]);

  return (
    <mesh material={skyMat}>
      <sphereGeometry args={[190, 24, 16]} />
    </mesh>
  );
}

function StarField() {
  const pointsRef = useRef();
  const { geo, mat } = useMemo(() => {
    const count = 400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const a = ((i * 137.508) % 360) * (Math.PI / 180);
      const u = 0.14 + (((i * 73 + 19) % 100) / 100) * 0.84;
      const rHoriz = Math.sqrt(Math.max(0, 1 - u * u));
      positions[i * 3] = Math.cos(a) * rHoriz * 180;
      positions[i * 3 + 1] = u * 180;
      positions[i * 3 + 2] = Math.sin(a) * rHoriz * 180;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const m = new THREE.PointsMaterial({
      color: "#e6f0ff",
      size: 1.55,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    return { geo: g, mat: m };
  }, []);

  useEffect(() => {
    return () => {
      geo.dispose();
      mat.dispose();
    };
  }, [geo, mat]);

  useFrame(() => {
    const k = ATMOSPHERE_STATE.starsK;
    mat.opacity = k;
    if (pointsRef.current) {
      pointsRef.current.visible = k > 0.02;
    }
  });

  return <points ref={pointsRef} geometry={geo} material={mat} />;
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
          <mesh position={[0, 0, 0]} material={cloudMaterial}>
            <sphereGeometry args={[3.2, 10, 8]} />
          </mesh>
          <mesh position={[-2.6, -0.4, 0.4]} material={cloudMaterial}>
            <sphereGeometry args={[2.3, 10, 8]} />
          </mesh>
          <mesh position={[2.7, -0.3, -0.3]} material={cloudMaterial}>
            <sphereGeometry args={[2.5, 10, 8]} />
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
  const glowRef = useRef();
  const poolRef = useRef();

  const globeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#fffbeb",
        emissive: "#fde68a",
        emissiveIntensity: 0.4,
      }),
    []
  );
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffd38a",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  const poolMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffd38a",
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      globeMat.dispose();
      glowMat.dispose();
      poolMat.dispose();
    };
  }, [globeMat, glowMat, poolMat]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    LAMP_SPOTS.forEach(([x, z], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(x, 0.25, z);
      dummy.updateMatrix();
      baseRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 1.8, z);
      dummy.updateMatrix();
      poleRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 3.6, z);
      dummy.updateMatrix();
      globeRef.current.setMatrixAt(i, dummy.matrix);
      glowRef.current.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 0.05, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      poolRef.current.setMatrixAt(i, dummy.matrix);
    });
    baseRef.current.instanceMatrix.needsUpdate = true;
    poleRef.current.instanceMatrix.needsUpdate = true;
    globeRef.current.instanceMatrix.needsUpdate = true;
    glowRef.current.instanceMatrix.needsUpdate = true;
    poolRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(() => {
    const k = ATMOSPHERE_STATE.lampsK;
    globeMat.emissiveIntensity = 0.4 + k * 2.4;
    glowMat.opacity = k * 0.35;
    poolMat.opacity = k * 0.22;
    if (glowRef.current) glowRef.current.visible = k > 0.02;
    if (poolRef.current) poolRef.current.visible = k > 0.02;
  });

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
      <instancedMesh ref={globeRef} args={[null, null, LAMP_SPOTS.length]} material={globeMat}>
        <sphereGeometry args={[0.25, 10, 10]} />
      </instancedMesh>
      <instancedMesh ref={glowRef} args={[null, null, LAMP_SPOTS.length]} material={glowMat}>
        <sphereGeometry args={[0.65, 8, 8]} />
      </instancedMesh>
      <instancedMesh ref={poolRef} args={[null, null, LAMP_SPOTS.length]} material={poolMat}>
        <circleGeometry args={[2.4, 14]} />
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
      <mesh position={[0, 0.56, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.4, 0.36, 12.8]} />
        <meshStandardMaterial color="#252e42" roughness={0.62} metalness={0.35} />
      </mesh>
      <mesh position={[-2.5, 1.0, 0]} castShadow>
        <boxGeometry args={[0.34, 0.65, 12.8]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.42} />
      </mesh>
      <mesh position={[2.5, 1.0, 0]} castShadow>
        <boxGeometry args={[0.34, 0.65, 12.8]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.42} />
      </mesh>
      {[-2.5, 2.5].map((rx) => (
        <mesh key={`rail-${rx}`} position={[rx, 1.35, 0]}>
          <boxGeometry args={[0.08, 0.08, 12.8]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
        </mesh>
      ))}
      {[-5.6, 0, 5.6].map((pz, idx) => (
        <group key={idx}>
          <mesh position={[-2.5, 1.15, pz]} castShadow>
            <boxGeometry args={[0.56, 0.95, 0.56]} />
            <meshStandardMaterial color="#3d4b66" roughness={0.55} metalness={0.35} />
          </mesh>
          <mesh position={[2.5, 1.15, pz]} castShadow>
            <boxGeometry args={[0.56, 0.95, 0.56]} />
            <meshStandardMaterial color="#3d4b66" roughness={0.55} metalness={0.35} />
          </mesh>
        </group>
      ))}
      {[-2.4, 2.4].map((ax, idx) => (
        <mesh key={idx} position={[ax, 0.08, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[4.4, 0.2, 8, 24, Math.PI]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} />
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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[20.5, 15.5]} />
      </mesh>
      {[-9.6, 9.6].map((hx, idx) => (
        <mesh key={idx} position={[hx, 0.35, 0]} castShadow>
          <boxGeometry args={[0.7, 0.65, 14.5]} />
          <meshStandardMaterial color="#3c7d36" roughness={0.9} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow>
        <circleGeometry args={[5.4, 28]} />
        <meshStandardMaterial color="#1f2738" roughness={0.72} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.5, 2.7, 0.65, 24]} />
        <meshStandardMaterial color="#2b364d" roughness={0.58} metalness={0.35} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.64, 0]}>
        <circleGeometry args={[2.18, 24]} />
        <meshStandardMaterial color="#06b6d4" emissive="#0891b2" emissiveIntensity={0.75} roughness={0.14} metalness={0.35} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.58, 1.15, 12]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh position={[0, 1.65, 0]} castShadow>
        <cylinderGeometry args={[1.1, 0.65, 0.25, 18]} />
        <meshStandardMaterial color="#2b364d" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh position={[0, 2.05, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 0.7, 10]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.4} />
      </mesh>
      <mesh ref={sprayRef} position={[0, 2.65, 0]}>
        <coneGeometry args={[0.48, 0.95, 10]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.85} toneMapped={false} />
      </mesh>
    </group>
  );
}

function SeineCruiseBoat() {
  const boatRef = useRef();

  useFrame((state) => {
    if (!boatRef.current) return;
    const t = state.clock.elapsedTime * 0.26;
    const x = 16.8 + Math.sin(t) * 3.8;
    const z = Math.cos(t) * 2.4;
    const dx = 3.8 * Math.cos(t);
    const dz = -2.4 * Math.sin(t);
    boatRef.current.position.set(x, 0.22 + Math.sin(t * 6) * 0.03, z);
    boatRef.current.rotation.y = Math.atan2(dx, dz);
  });

  return (
    <group ref={boatRef} position={[16.8, 0.22, 2.4]}>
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

const CONNECTOR_AVENUES = [
  [0, -18.5, 4.6, 9.5],
  [-30, -18.5, 4.6, 9.5],
  [30, -18.5, 4.6, 9.5],
  [-24, 18.5, 4.6, 9.5],
  [24, 18.5, 4.6, 9.5],
  [0, 18.5, 4.6, 9.5],
];

function InstancedStreetsAndCrosswalks() {
  const aveRef = useRef();
  const zebraRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    CONNECTOR_AVENUES.forEach(([cx, cz, cw, cd], i) => {
      dummy.position.set(cx, 0.024, cz);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(cw, cd, 1);
      dummy.updateMatrix();
      aveRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (aveRef.current) aveRef.current.instanceMatrix.needsUpdate = true;

    let zIdx = 0;
    [-26, 0, 26].forEach((zx) => {
      [-1.5, -0.5, 0.5, 1.5].forEach((dx) => {
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.scale.set(0.42, 1.2, 1);

        dummy.position.set(zx + dx, 0.032, -11.9);
        dummy.updateMatrix();
        zebraRef.current?.setMatrixAt(zIdx++, dummy.matrix);

        dummy.position.set(zx + dx, 0.032, 11.9);
        dummy.updateMatrix();
        zebraRef.current?.setMatrixAt(zIdx++, dummy.matrix);
      });
    });
    if (zebraRef.current) zebraRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh
        ref={aveRef}
        args={[null, SHARED_MATERIALS.cobblestone, CONNECTOR_AVENUES.length]}
        receiveShadow
      >
        <planeGeometry args={[1, 1]} />
      </instancedMesh>
      <instancedMesh ref={zebraRef} args={[null, null, 24]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.92} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

const HOLO_PYLON_SPOTS = [
  [-38, -11.3],
  [-14, -11.3],
  [14, -11.3],
  [38, -11.3],
  [-38, 11.3],
  [-14, 11.3],
  [14, 11.3],
  [38, 11.3],
];

function InstancedHoloPylons() {
  const baseRef = useRef();
  const frameRef = useRef();
  const screenRef = useRef();
  const screenMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: holoPylonTexture,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => () => screenMat.dispose(), [screenMat]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    HOLO_PYLON_SPOTS.forEach(([px, pz], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(px, 0.14, pz);
      dummy.updateMatrix();
      baseRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 1.75, pz);
      dummy.updateMatrix();
      frameRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 1.78, pz);
      dummy.updateMatrix();
      screenRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (baseRef.current) baseRef.current.instanceMatrix.needsUpdate = true;
    if (frameRef.current) frameRef.current.instanceMatrix.needsUpdate = true;
    if (screenRef.current) screenRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh
        ref={baseRef}
        args={[SHARED_GEOMETRIES.pylonBase, SHARED_MATERIALS.wroughtIron, HOLO_PYLON_SPOTS.length]}
      />
      <instancedMesh
        ref={frameRef}
        args={[SHARED_GEOMETRIES.pylonFrame, SHARED_MATERIALS.darkServer, HOLO_PYLON_SPOTS.length]}
      />
      <instancedMesh
        ref={screenRef}
        args={[SHARED_GEOMETRIES.pylonScreen, screenMat, HOLO_PYLON_SPOTS.length]}
      />
    </group>
  );
}

/**
 * Rich Parisian city layout with dynamic sky/stars, drifting clouds, displaced Seine ripples,
 * glowing night streetlamps, arched bridges, and Haussmannian skyline.
 */
export default function ParisEnvironment() {
  const streakMatRef = useRef();

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    SEINE_TIME_UNIFORM.value = state.clock.elapsedTime;
    seineWaterTexture.offset.x = (seineWaterTexture.offset.x + dt * 0.03) % 1;
    seineStreakTexture.offset.x = (seineStreakTexture.offset.x - dt * 0.045) % 1;
    if (streakMatRef.current) {
      streakMatRef.current.opacity = 0.25 - 0.13 * ATMOSPHERE_STATE.starsK;
    }
  });

  return (
    <group>
      <SkyDome />
      <StarField />
      <DriftingClouds />

      {/* Cyberpunk ground terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[175, 175]} />
        <meshStandardMaterial color="#111520" roughness={0.88} />
      </mesh>

      {/* River Seine channel with animated wave displacement & streak layer */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} material={SEINE_WATER_MATERIAL}>
        <planeGeometry args={[175, 11.4, 140, 6]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.075, 0]}>
        <planeGeometry args={[175, 11.2]} />
        <meshBasicMaterial
          ref={streakMatRef}
          map={seineStreakTexture}
          transparent
          opacity={0.45}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <SeineCruiseBoat />

      {/* North & South cyber basalt quays + neon turquoise rim strips */}
      <mesh position={[0, 0.14, -6.3]} receiveShadow>
        <boxGeometry args={[175, 0.36, 1.8]} />
        <meshStandardMaterial color="#1c2333" roughness={0.75} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.14, 6.3]} receiveShadow>
        <boxGeometry args={[175, 0.36, 1.8]} />
        <meshStandardMaterial color="#1c2333" roughness={0.75} metalness={0.22} />
      </mesh>
      <mesh position={[0, 0.34, -5.45]}>
        <boxGeometry args={[175, 0.06, 0.1]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.34, 5.45]}>
        <boxGeometry args={[175, 0.06, 0.1]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.56, -5.65]} material={SHARED_MATERIALS.wroughtIron}>
        <boxGeometry args={[175, 0.08, 0.08]} />
      </mesh>
      <mesh position={[0, 0.56, 5.65]} material={SHARED_MATERIALS.wroughtIron}>
        <boxGeometry args={[175, 0.08, 0.08]} />
      </mesh>

      {/* Arched bridges across the Seine */}
      <Bridge x={-26} />
      <Bridge x={26} />
      <mesh position={[0, 0.36, -8.5]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.44, 6.0]} />
        <meshStandardMaterial color="#1f2738" roughness={0.72} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.36, 8.5]} castShadow receiveShadow>
        <boxGeometry args={[6.4, 0.44, 6.0]} />
        <meshStandardMaterial color="#1f2738" roughness={0.72} metalness={0.25} />
      </mesh>

      {/* Cyberpunk asphalt boulevards + neon guide strips */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -14]} material={SHARED_MATERIALS.cobblestone} receiveShadow>
        <planeGeometry args={[112, 5.4]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 14]} material={SHARED_MATERIALS.cobblestone} receiveShadow>
        <planeGeometry args={[112, 5.4]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, -14]}>
        <planeGeometry args={[112, 0.14]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 14]}>
        <planeGeometry args={[112, 0.14]} />
        <meshBasicMaterial color="#a855f7" transparent opacity={0.85} toneMapped={false} />
      </mesh>

      {/* Instanced connector avenues and pedestrian zebra crosswalks */}
      <InstancedStreetsAndCrosswalks />
      <InstancedHoloPylons />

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
