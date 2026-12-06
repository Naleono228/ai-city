import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import cityEvolutions from "../scene/cityEvolutions.json";
import {
  ATMOSPHERE_STATE,
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  holoPylonTexture,
  kioskScreenTexture,
  seineStreakTexture,
  seineWaterTexture,
} from "../scene/sharedAssets";

export const SKY_UNIFORMS = {
  uLow: { value: new THREE.Color("#131c36") },
  uMid: { value: new THREE.Color("#090f20") },
  uTop: { value: new THREE.Color("#02040a") },
};

const SEINE_TIME_UNIFORM = { value: 0 };

export const SEINE_WATER_MATERIAL = new THREE.MeshStandardMaterial({
  map: seineWaterTexture,
  emissive: new THREE.Color("#a855f7"),
  emissiveMap: seineWaterTexture,
  emissiveIntensity: 0.95,
  roughness: 0.24,
  metalness: 0.45,
});

SEINE_WATER_MATERIAL.onBeforeCompile = (shader) => {
  shader.uniforms.uTime = SEINE_TIME_UNIFORM;
  shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>
     transformed.z += sin(position.x * 0.45 + uTime * 1.9) * 0.045
                    + sin(position.y * 1.6 + position.x * 0.2 + uTime * 2.5) * 0.03;`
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
  // North inner & outer skyscraper backdrop
  { x: -56, z: -42, w: 13, h: 42, d: 11, ant: 8 },
  { x: -35, z: -48, w: 14, h: 36, d: 10, ant: 6 },
  { x: -13, z: -49, w: 15, h: 46, d: 11, ant: 9 },
  { x: 13, z: -49, w: 15, h: 44, d: 11, ant: 7 },
  { x: 36, z: -48, w: 14, h: 38, d: 10, ant: 6 },
  { x: 56, z: -41, w: 13, h: 48, d: 11, ant: 9 },
  { x: -64, z: -60, w: 14, h: 52, d: 12, ant: 10 },
  { x: -24, z: -64, w: 16, h: 49, d: 12, ant: 8 },
  { x: 0, z: -66, w: 17, h: 54, d: 12, ant: 11 },
  { x: 25, z: -64, w: 16, h: 50, d: 12, ant: 8 },
  { x: 64, z: -59, w: 14, h: 47, d: 12, ant: 9 },
  // West flank towers
  { x: -55, z: -19, w: 11, h: 34, d: 13, ant: 5 },
  { x: -70, z: -26, w: 13, h: 45, d: 13, ant: 8 },
  { x: -55, z: 19, w: 11, h: 33, d: 13, ant: 5 },
  { x: -70, z: 25, w: 13, h: 43, d: 13, ant: 7 },
  // East flank towers
  { x: 55, z: -19, w: 11, h: 35, d: 13, ant: 6 },
  { x: 70, z: -26, w: 13, h: 46, d: 13, ant: 8 },
  { x: 55, z: 19, w: 11, h: 36, d: 13, ant: 6 },
  { x: 70, z: 25, w: 13, h: 44, d: 13, ant: 7 },
  // South flank towers (keeping foreground center approach clear)
  { x: -58, z: 42, w: 13, h: 39, d: 11, ant: 7 },
  { x: -42, z: 49, w: 14, h: 35, d: 10, ant: 6 },
  { x: -64, z: 58, w: 15, h: 46, d: 12, ant: 8 },
  { x: -44, z: 65, w: 15, h: 42, d: 12, ant: 7 },
  { x: 42, z: 49, w: 14, h: 34, d: 10, ant: 5 },
  { x: 58, z: 42, w: 13, h: 41, d: 11, ant: 7 },
  { x: 64, z: 58, w: 15, h: 45, d: 12, ant: 8 },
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
            float t = clamp(vY * 1.12 + 0.09, 0.0, 1.0);
            vec3 col = t < 0.34
              ? mix(uLow, uMid, t / 0.34)
              : mix(uMid, uTop, (t - 0.34) / 0.66);
            float haze = 1.0 - smoothstep(-0.04, 0.28, vY);
            vec3 hazeCol = mix(uLow, uMid, 0.35) * 1.18;
            col = mix(col, hazeCol, haze * 0.42);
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
      <sphereGeometry args={[240, 24, 16]} />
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
      positions[i * 3] = Math.cos(a) * rHoriz * 225;
      positions[i * 3 + 1] = u * 225;
      positions[i * 3 + 2] = Math.sin(a) * rHoriz * 225;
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
        <meshStandardMaterial color="#252d3d" roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={trunkRef} args={[null, null, TREE_SPOTS.length]} castShadow>
        <cylinderGeometry args={[0.14, 0.24, 1.85, 7]} />
        <meshStandardMaterial color="#362920" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={crownLowRef} args={[null, null, TREE_SPOTS.length]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#1d3d32" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={crownHighRef} args={[null, null, TREE_SPOTS.length]} castShadow receiveShadow>
        <dodecahedronGeometry args={[0.92, 1]} />
        <meshStandardMaterial color="#285244" roughness={0.82} />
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
    globeMat.emissiveIntensity = 0.7 + k * 2.8;
    glowMat.opacity = k * 0.52;
    poolMat.opacity = k * 0.38;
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
        <sphereGeometry args={[0.95, 8, 8]} />
      </instancedMesh>
      <instancedMesh ref={poolRef} args={[null, null, LAMP_SPOTS.length]} material={poolMat}>
        <circleGeometry args={[4.4, 14]} />
      </instancedMesh>
    </group>
  );
}

const ALL_BENCH_SPOTS = [
  ...BENCH_SPOTS,
  [-34, -10.6, 0],
  [34, -10.6, 0],
  [-34, 10.6, Math.PI],
  [34, 10.6, Math.PI],
];

function InstancedBenches() {
  const seatRef = useRef();
  const legRef = useRef();
  const glowRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    ALL_BENCH_SPOTS.forEach(([x, z, rotY], i) => {
      dummy.position.set(x, 0.34, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seatRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 0.16, z);
      dummy.updateMatrix();
      legRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x, 0.21, z);
      dummy.updateMatrix();
      glowRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (seatRef.current) seatRef.current.instanceMatrix.needsUpdate = true;
    if (legRef.current) legRef.current.instanceMatrix.needsUpdate = true;
    if (glowRef.current) glowRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={seatRef} args={[null, null, ALL_BENCH_SPOTS.length]} castShadow receiveShadow>
        <boxGeometry args={[2.0, 0.18, 0.62]} />
        <meshStandardMaterial color="#8c5b37" roughness={0.72} />
      </instancedMesh>
      <instancedMesh ref={legRef} args={[null, SHARED_MATERIALS.blackMetalFrame, ALL_BENCH_SPOTS.length]}>
        <boxGeometry args={[1.72, 0.28, 0.44]} />
      </instancedMesh>
      <instancedMesh ref={glowRef} args={[null, SHARED_MATERIALS.warmDeckGlow, ALL_BENCH_SPOTS.length]}>
        <boxGeometry args={[1.65, 0.05, 0.36]} />
      </instancedMesh>
    </group>
  );
}

function InstancedSkyline() {
  const bodyRef = useRef();
  const stepRef = useRef();
  const crownRef = useRef();
  const antennaRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    SKYLINE_BLOCKS.forEach((b, i) => {
      const stepH = b.h * 0.22;
      const crownH = 2.0 + (i % 3) * 0.5;
      const antH = b.ant || 6;

      dummy.rotation.set(0, 0, 0);

      // Main glass curtain-wall shaft
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      bodyRef.current.setMatrixAt(i, dummy.matrix);

      // Stepped upper setback block
      dummy.position.set(b.x, b.h + stepH / 2, b.z);
      dummy.scale.set(b.w * 0.72, stepH, b.d * 0.72);
      dummy.updateMatrix();
      stepRef.current.setMatrixAt(i, dummy.matrix);

      // Dark-steel rooftop mechanical penthouse
      const crownY = b.h + stepH + crownH / 2;
      dummy.position.set(b.x, crownY, b.z);
      dummy.scale.set(b.w * 0.48, crownH, b.d * 0.48);
      dummy.updateMatrix();
      crownRef.current.setMatrixAt(i, dummy.matrix);

      // Slender rooftop steel spire antenna
      const antBaseY = b.h + stepH + crownH;
      dummy.position.set(b.x, antBaseY + antH / 2, b.z);
      dummy.scale.set(1, antH, 1);
      dummy.updateMatrix();
      antennaRef.current.setMatrixAt(i, dummy.matrix);
    });
    bodyRef.current.instanceMatrix.needsUpdate = true;
    stepRef.current.instanceMatrix.needsUpdate = true;
    crownRef.current.instanceMatrix.needsUpdate = true;
    antennaRef.current.instanceMatrix.needsUpdate = true;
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
        ref={stepRef}
        args={[null, null, SKYLINE_BLOCKS.length]}
        material={SHARED_MATERIALS.skylineFacade}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh
        ref={crownRef}
        args={[null, null, SKYLINE_BLOCKS.length]}
        material={SHARED_MATERIALS.steelDark}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh
        ref={antennaRef}
        args={[null, null, SKYLINE_BLOCKS.length]}
        material={SHARED_MATERIALS.steelTrim}
      >
        <cylinderGeometry args={[0.06, 0.14, 1, 6]} />
      </instancedMesh>
    </group>
  );
}

function Bridge({ x }) {
  return (
    <group position={[x, 0, 0]}>
      {/* Deep obsidian steel support piers down to canyon floor */}
      {[
        [-2.7, -3.4],
        [2.7, -3.4],
        [-2.7, 3.4],
        [2.7, 3.4],
      ].map(([px, pz], idx) => (
        <mesh key={`pier-${idx}`} position={[px, -0.95, pz]} material={SHARED_MATERIALS.obsidianStone} castShadow>
          <boxGeometry args={[0.56, 3.05, 0.72]} />
        </mesh>
      ))}

      {/* Wide modern metallic skybridge deck */}
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[6.2, 0.3, 13.6]} />
        <meshStandardMaterial color="#1f293b" roughness={0.48} metalness={0.55} />
      </mesh>
      {/* Recessed warm deck edge illumination */}
      {[-2.86, 2.86].map((lx) => (
        <mesh key={`deckglow-${lx}`} position={[lx, 0.66, 0]} material={SHARED_MATERIALS.warmDeckGlow}>
          <boxGeometry args={[0.09, 0.04, 13.5]} />
        </mesh>
      ))}

      {/* Translucent glass balustrades & slim black steel handrails */}
      {[-3.0, 3.0].map((rx) => (
        <group key={`railgrp-${rx}`} position={[rx, 1.15, 0]}>
          <mesh material={SHARED_MATERIALS.bridgeGlass}>
            <boxGeometry args={[0.06, 0.98, 13.4]} />
          </mesh>
          <mesh position={[0, 0.51, 0]} material={SHARED_MATERIALS.blackMetalFrame}>
            <boxGeometry args={[0.12, 0.07, 13.5]} />
          </mesh>
        </group>
      ))}

      {/* Architectural glowing neon pylons */}
      {[-4.6, 4.6].map((pz, idx) => (
        <group key={`pylon-${idx}`}>
          {[-3.02, 3.02].map((px, pSide) => (
            <group key={`p-${pSide}`} position={[px, 2.2, pz]}>
              <mesh material={SHARED_MATERIALS.obsidianStone} castShadow>
                <boxGeometry args={[0.42, 3.6, 0.48]} />
              </mesh>
              <mesh position={[0, 0.1, pz > 0 ? 0.25 : -0.25]} material={pSide === 0 ? SHARED_MATERIALS.violetNeon : SHARED_MATERIALS.warmDeckGlow}>
                <boxGeometry args={[0.1, 3.1, 0.06]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

function PlazaFountain({ position = [0, 0, 28], scale = 1 }) {
  const sprayRef = useRef();
  const ringRef = useRef();

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (sprayRef.current) {
      sprayRef.current.scale.y = 0.85 + Math.sin(t * 4.2 + position[0]) * 0.18;
    }
    if (ringRef.current) {
      const s = 0.85 + 0.14 * Math.sin(t * 3.0 + position[0]);
      ringRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <group position={position} scale={[scale, scale, scale]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow>
        <circleGeometry args={[5.1, 28]} />
        <meshStandardMaterial color="#1e293b" roughness={0.68} metalness={0.28} />
      </mesh>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.5, 2.75, 0.65, 24]} />
        <meshStandardMaterial color="#273449" roughness={0.55} metalness={0.38} />
      </mesh>
      {/* Glowing perimeter fountain ring */}
      <mesh position={[0, 0.68, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.32, 2.48, 28]} />
        <meshBasicMaterial color="#38bdf8" toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.65, 0]}>
        <circleGeometry args={[2.22, 24]} />
        <meshStandardMaterial color="#0ea5e9" emissive="#22d3ee" emissiveIntensity={1.15} roughness={0.14} metalness={0.35} />
      </mesh>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.68, 0]}>
        <ringGeometry args={[1.05, 1.24, 24]} />
        <meshBasicMaterial color="#c084fc" transparent opacity={0.75} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.05, 0]} castShadow>
        <cylinderGeometry args={[0.38, 0.58, 1.15, 12]} />
        <meshStandardMaterial color="#334155" roughness={0.52} metalness={0.45} />
      </mesh>
      <mesh position={[0, 1.65, 0]} castShadow>
        <cylinderGeometry args={[1.1, 0.65, 0.25, 18]} />
        <meshStandardMaterial color="#2b364d" roughness={0.52} metalness={0.45} />
      </mesh>
      <mesh position={[0, 2.05, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 0.7, 10]} />
        <meshStandardMaterial color="#334155" roughness={0.52} metalness={0.45} />
      </mesh>
      <mesh ref={sprayRef} position={[0, 2.7, 0]}>
        <coneGeometry args={[0.52, 1.05, 12]} />
        <meshBasicMaterial color="#67e8f9" transparent opacity={0.88} toneMapped={false} />
      </mesh>
    </group>
  );
}

function SouthFountainPark() {
  return (
    <group position={[0, 0, 28]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[20.5, 15.5]} />
      </mesh>
      {[-9.6, 9.6].map((hx, idx) => (
        <mesh key={idx} position={[hx, 0.35, 0]} castShadow>
          <boxGeometry args={[0.7, 0.65, 14.5]} />
          <meshStandardMaterial color="#18332a" roughness={0.9} />
        </mesh>
      ))}
      <PlazaFountain position={[0, 0, 0]} scale={1} />
    </group>
  );
}

const BUOY_SPOTS = [
  [-46, -1.9],
  [-34, 1.9],
  [-15, -1.9],
  [15, 1.9],
  [34, -1.9],
  [46, 1.9],
];

function InstancedCanalBuoys() {
  const hullRef = useRef();
  const beaconRef = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < BUOY_SPOTS.length; i += 1) {
      const [bx, bz] = BUOY_SPOTS[i];
      const bob = Math.sin(t * 2.2 + i * 1.4) * 0.14;
      dummy.rotation.set(Math.sin(t * 1.5 + i) * 0.08, t * 0.7 + i, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(bx, -0.55 + bob, bz);
      dummy.updateMatrix();
      hullRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx, -0.05 + bob, bz);
      dummy.updateMatrix();
      beaconRef.current?.setMatrixAt(i, dummy.matrix);
    }
    if (hullRef.current) hullRef.current.instanceMatrix.needsUpdate = true;
    if (beaconRef.current) beaconRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={hullRef} args={[null, SHARED_MATERIALS.obsidianStone, BUOY_SPOTS.length]}>
        <cylinderGeometry args={[0.32, 0.42, 0.68, 10]} />
      </instancedMesh>
      <instancedMesh ref={beaconRef} args={[null, SHARED_MATERIALS.warmDeckGlow, BUOY_SPOTS.length]}>
        <octahedronGeometry args={[0.24, 0]} />
      </instancedMesh>
    </group>
  );
}

const CURB_SEGMENTS = [
  // Boulevard inner & outer edges (gapped cleanly at bridges, crosswalks & entrances)
  [-38.5, -11.2, 19.0], [-13.2, -11.2, 20.5], [13.2, -11.2, 20.5], [38.5, -11.2, 19.0],
  [-38.5, 11.2, 19.0], [-13.2, 11.2, 20.5], [13.2, 11.2, 20.5], [38.5, 11.2, 19.0],
  [-41.0, -16.8, 15.0], [-14.0, -16.8, 19.0], [14.0, -16.8, 19.0], [41.0, -16.8, 15.0],
  [-39.0, 16.8, 19.0], [-14.0, 16.8, 13.0], [14.0, 16.8, 13.0], [39.0, 16.8, 19.0],
];

function InstancedCurbs() {
  const stoneRef = useRef();
  const neonRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    CURB_SEGMENTS.forEach(([cx, cz, len], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.position.set(cx, 0.08, cz);
      dummy.scale.set(len, 0.16, 0.24);
      dummy.updateMatrix();
      stoneRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(cx, 0.17, cz);
      dummy.scale.set(len, 0.04, 0.08);
      dummy.updateMatrix();
      neonRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (stoneRef.current) stoneRef.current.instanceMatrix.needsUpdate = true;
    if (neonRef.current) neonRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <group>
      <instancedMesh ref={stoneRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.obsidianStone, CURB_SEGMENTS.length]} receiveShadow />
      <instancedMesh ref={neonRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.ledCyan, CURB_SEGMENTS.length]} />
    </group>
  );
}

const KIOSK_SPOTS = [
  [-36, -17.4, 0],
  [-16, -17.4, 0],
  [16, -17.4, 0],
  [36, -17.4, 0],
  [-36, 17.4, Math.PI],
  [-18, 17.4, Math.PI],
  [18, 17.4, Math.PI],
  [36, 17.4, Math.PI],
];

function InstancedStreetKiosks() {
  const bodyRef = useRef();
  const screenRef = useRef();
  const roofRef = useRef();
  const screenMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: kioskScreenTexture,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => () => screenMat.dispose(), [screenMat]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const fwd = new THREE.Vector3();
    KIOSK_SPOTS.forEach(([kx, kz, rotY], i) => {
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(kx, 1.05, kz);
      dummy.updateMatrix();
      bodyRef.current?.setMatrixAt(i, dummy.matrix);

      fwd.set(0, 0, 0.28).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
      dummy.position.set(kx + fwd.x, 1.18, kz + fwd.z);
      dummy.updateMatrix();
      screenRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(kx + fwd.x * 0.6, 2.18, kz + fwd.z * 0.6);
      dummy.updateMatrix();
      roofRef.current?.setMatrixAt(i, dummy.matrix);
    });
    [bodyRef.current, screenRef.current, roofRef.current].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, []);

  return (
    <group>
      <instancedMesh ref={bodyRef} args={[null, SHARED_MATERIALS.obsidianStone, KIOSK_SPOTS.length]} castShadow>
        <boxGeometry args={[1.05, 2.1, 0.52]} />
      </instancedMesh>
      <instancedMesh ref={screenRef} args={[null, screenMat, KIOSK_SPOTS.length]}>
        <planeGeometry args={[0.78, 1.55]} />
      </instancedMesh>
      <instancedMesh ref={roofRef} args={[null, SHARED_MATERIALS.warmDeckGlow, KIOSK_SPOTS.length]}>
        <boxGeometry args={[1.25, 0.08, 0.92]} />
      </instancedMesh>
    </group>
  );
}

const ARCH_SPOTS = [
  [-26, -6.9],
  [-26, 6.9],
  [26, -6.9],
  [26, 6.9],
];

function InstancedBridgeArches() {
  const pillarRef = useRef();
  const beamRef = useRef();
  const glowRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    ARCH_SPOTS.forEach(([ax, az], i) => {
      dummy.rotation.set(0, 0, 0);
      [-3.1, 3.1].forEach((ox, side) => {
        dummy.position.set(ax + ox, 2.35, az);
        dummy.scale.set(0.32, 4.3, 0.36);
        dummy.updateMatrix();
        pillarRef.current?.setMatrixAt(i * 2 + side, dummy.matrix);
      });

      dummy.position.set(ax, 4.5, az);
      dummy.scale.set(6.55, 0.28, 0.4);
      dummy.updateMatrix();
      beamRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(ax, 4.32, az);
      dummy.scale.set(6.1, 0.09, 0.44);
      dummy.updateMatrix();
      glowRef.current?.setMatrixAt(i, dummy.matrix);
    });
    [pillarRef.current, beamRef.current, glowRef.current].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, []);

  return (
    <group>
      <instancedMesh ref={pillarRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.obsidianStone, ARCH_SPOTS.length * 2]} castShadow />
      <instancedMesh ref={beamRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.obsidianStone, ARCH_SPOTS.length]} castShadow />
      <instancedMesh ref={glowRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.ledCyan, ARCH_SPOTS.length]} />
    </group>
  );
}

const DRONE_PATHS = [
  { mode: "bvd", baseZ: -14, rx: 43, rz: 2.2, y: 15.2, speed: 0.28, phase: 0.0 },
  { mode: "bvd", baseZ: -14, rx: 38, rz: 2.6, y: 17.4, speed: -0.24, phase: 2.4 },
  { mode: "bvd", baseZ: 14, rx: 43, rz: 2.2, y: 15.8, speed: 0.26, phase: 1.1 },
  { mode: "bvd", baseZ: 14, rx: 36, rz: 2.4, y: 18.2, speed: -0.29, phase: 4.0 },
  { mode: "orbit", rx: 44, rz: 36, y: 37.5, speed: 0.16, phase: 0.5 },
  { mode: "orbit", rx: 48, rz: 38, y: 39.2, speed: -0.14, phase: 2.1 },
  { mode: "orbit", rx: 41, rz: 33, y: 36.2, speed: 0.19, phase: 3.7 },
  { mode: "orbit", rx: 50, rz: 40, y: 41.0, speed: -0.15, phase: 5.1 },
];

function AeroShuttles() {
  const hullRef = useRef();
  const wingRef = useRef();
  const glowRef = useRef();
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#38bdf8",
        toneMapped: false,
      }),
    []
  );

  useEffect(() => () => glowMat.dispose(), [glowMat]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < DRONE_PATHS.length; i += 1) {
      const p = DRONE_PATHS[i];
      const u = t * p.speed + p.phase;
      let x;
      let z;
      let dx;
      let dz;
      if (p.mode === "bvd") {
        x = Math.sin(u) * p.rx;
        z = p.baseZ + Math.cos(u * 2) * p.rz;
        dx = Math.cos(u) * p.rx * p.speed;
        dz = -2 * Math.sin(u * 2) * p.rz * p.speed;
      } else {
        x = Math.cos(u) * p.rx;
        z = Math.sin(u) * p.rz;
        dx = -Math.sin(u) * p.rx * p.speed;
        dz = Math.cos(u) * p.rz * p.speed;
      }
      const y = p.y + Math.sin(t * 2.0 + i) * 0.45;
      const yaw = Math.atan2(dx, dz);

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, -0.12 * Math.sign(p.speed));
      dummy.scale.set(0.7, 0.36, 1.85);
      dummy.updateMatrix();
      hullRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.scale.set(2.35, 0.1, 0.65);
      dummy.updateMatrix();
      wingRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(x - Math.sin(yaw) * 0.85, y, z - Math.cos(yaw) * 0.85);
      dummy.scale.set(0.32, 0.18, 0.35);
      dummy.updateMatrix();
      glowRef.current?.setMatrixAt(i, dummy.matrix);
    }
    if (hullRef.current) hullRef.current.instanceMatrix.needsUpdate = true;
    if (wingRef.current) wingRef.current.instanceMatrix.needsUpdate = true;
    if (glowRef.current) glowRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={hullRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.obsidianStone, DRONE_PATHS.length]} />
      <instancedMesh ref={wingRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.steelTrim, DRONE_PATHS.length]} />
      <instancedMesh ref={glowRef} args={[SHARED_GEOMETRIES.unitBox, glowMat, DRONE_PATHS.length]} />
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
 * Rich AI City environment: techno-magic recessed data canyon canal, glass-and-metal skybridges,
 * illuminated plazas/fountains, instanced curbs/benches/kiosks/arches, canal buoys, and flying aero-shuttles.
 */
export default function ParisEnvironment() {
  const streakLowMatRef = useRef();
  const streakHighMatRef = useRef();

  const upperStreakTexture = useMemo(() => {
    const tex = seineStreakTexture.clone();
    tex.needsUpdate = true;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 1);
    return tex;
  }, []);

  useEffect(() => () => upperStreakTexture.dispose(), [upperStreakTexture]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    SEINE_TIME_UNIFORM.value = state.clock.elapsedTime;
    seineWaterTexture.offset.x = (seineWaterTexture.offset.x + dt * 0.035) % 1;
    seineStreakTexture.offset.x = (seineStreakTexture.offset.x - dt * 0.065) % 1;
    upperStreakTexture.offset.x = (upperStreakTexture.offset.x + dt * 0.095) % 1;
    if (streakLowMatRef.current) {
      streakLowMatRef.current.opacity = 0.55 - 0.1 * ATMOSPHERE_STATE.starsK;
    }
    if (streakHighMatRef.current) {
      streakHighMatRef.current.opacity = 0.36;
    }
  });

  return (
    <group>
      <SkyDome />
      <StarField />

      {/* Split North & South city terrain forming open recessed canyon canal (z in [-5.55, 5.55]) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -46.55]} receiveShadow>
        <planeGeometry args={[175, 82]} />
        <meshStandardMaterial color="#1e293b" roughness={0.84} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 46.55]} receiveShadow>
        <planeGeometry args={[175, 82]} />
        <meshStandardMaterial color="#1e293b" roughness={0.84} />
      </mesh>

      {/* Deep obsidian canyon retaining walls & glowing gold/violet data conduits */}
      {[-5.65, 5.65].map((wz, idx) => (
        <group key={`cwall-${idx}`} position={[0, 0, wz]}>
          <mesh position={[0, -1.25, 0]} material={SHARED_MATERIALS.obsidianStone} receiveShadow>
            <boxGeometry args={[175, 2.55, 0.28]} />
          </mesh>
          <mesh position={[0, -0.65, wz < 0 ? 0.16 : -0.16]} material={SHARED_MATERIALS.violetNeon}>
            <boxGeometry args={[175, 0.08, 0.04]} />
          </mesh>
          <mesh position={[0, -1.55, wz < 0 ? 0.16 : -0.16]} material={SHARED_MATERIALS.warmDeckGlow}>
            <boxGeometry args={[175, 0.07, 0.04]} />
          </mesh>
        </group>
      ))}

      {/* Recessed techno-magic canyon bottom & dual counter-flowing data streams */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.45, 0]} material={SEINE_WATER_MATERIAL}>
        <planeGeometry args={[175, 11.4, 140, 6]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.75, 0]}>
        <planeGeometry args={[175, 10.6]} />
        <meshBasicMaterial
          ref={streakLowMatRef}
          map={seineStreakTexture}
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.95, 0]}>
        <planeGeometry args={[175, 9.8]} />
        <meshBasicMaterial
          ref={streakHighMatRef}
          map={upperStreakTexture}
          transparent
          opacity={0.36}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <InstancedCanalBuoys />

      {/* North & South basalt quays + violet-gold neon rim strips */}
      <mesh position={[0, 0.14, -6.3]} receiveShadow>
        <boxGeometry args={[175, 0.36, 1.8]} />
        <meshStandardMaterial color="#1f293b" roughness={0.68} metalness={0.32} />
      </mesh>
      <mesh position={[0, 0.14, 6.3]} receiveShadow>
        <boxGeometry args={[175, 0.36, 1.8]} />
        <meshStandardMaterial color="#1f293b" roughness={0.68} metalness={0.32} />
      </mesh>
      <mesh position={[0, 0.34, -5.45]} material={SHARED_MATERIALS.violetNeon}>
        <boxGeometry args={[175, 0.06, 0.1]} />
      </mesh>
      <mesh position={[0, 0.34, 5.45]} material={SHARED_MATERIALS.warmDeckGlow}>
        <boxGeometry args={[175, 0.06, 0.1]} />
      </mesh>

      {/* Modern glass-and-metal skybridges & holographic entrance arches */}
      <Bridge x={-26} />
      <Bridge x={26} />
      <InstancedBridgeArches />
      <mesh position={[0, 0.36, -8.5]} castShadow receiveShadow material={SHARED_MATERIALS.obsidianStone}>
        <boxGeometry args={[6.4, 0.44, 6.0]} />
      </mesh>
      <mesh position={[0, 0.36, 8.5]} castShadow receiveShadow material={SHARED_MATERIALS.obsidianStone}>
        <boxGeometry args={[6.4, 0.44, 6.0]} />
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

      {/* Instanced curbs, connector avenues, pedestrian crosswalks, holo pylons & street kiosks */}
      <InstancedCurbs />
      <InstancedStreetsAndCrosswalks />
      <InstancedHoloPylons />
      <InstancedStreetKiosks />

      {/* North green parks flanking Академия + illuminated plaza fountains */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-15, 0.015, -28]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[13.5, 14.5]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[15, 0.015, -28]} material={SHARED_MATERIALS.parkGrass} receiveShadow>
        <planeGeometry args={[13.5, 14.5]} />
      </mesh>
      <PlazaFountain position={[-15, 0, -28.5]} scale={0.72} />
      <PlazaFountain position={[15, 0, -28.5]} scale={0.72} />

      <SouthFountainPark />
      <EvolutionUpgrades />
      <InstancedTrees />
      <InstancedStreetLamps />
      <InstancedBenches />
      <AeroShuttles />
      <InstancedSkyline />
    </group>
  );
}
