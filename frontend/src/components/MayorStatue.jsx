import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  ATMOSPHERE_STATE,
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  arcaneRuneTexture,
  getDashboardMaterial,
  makeNameplateTexture,
} from "../scene/sharedAssets";
import ParisSign3D from "./ParisSign3D";

export const MAYOR_CORE_POS = new THREE.Vector3(0, 26.2, 2.6);

const GOLD_NEON_MAT = new THREE.MeshBasicMaterial({
  color: "#f59e0b",
  toneMapped: false,
});

const VIOLET_NEON_MAT = new THREE.MeshBasicMaterial({
  color: "#a855f7",
  toneMapped: false,
});

const CRIMSON_CORE_MAT = new THREE.MeshBasicMaterial({
  color: "#fb7185",
  toneMapped: false,
});

const CORE_WHITE_MAT = new THREE.MeshBasicMaterial({
  color: "#fef3c7",
  toneMapped: false,
});

const BOOK_COLORS = ["#f59e0b", "#a855f7", "#38bdf8", "#ec4899", "#10b981"];

function InstancedWingBlades() {
  const bladeRef = useRef();
  const trimRef = useRef();
  const veinRef = useRef();

  const wings = useMemo(() => {
    const arr = [];
    for (let side of [-1, 1]) {
      for (let i = 0; i < 7; i += 1) {
        const fanAngle = (0.18 + i * 0.21) * side;
        const len = 8.4 - i * 0.62;
        const width = 0.68 - i * 0.04;
        const spreadX = side * (2.1 + Math.sin(0.28 + i * 0.22) * (len * 0.56));
        const liftY = 23.6 + Math.cos(0.2 + i * 0.21) * (len * 0.42) - i * 0.55;
        const backZ = -1.35 - i * 0.16;
        arr.push({
          x: spreadX,
          y: liftY,
          z: backZ,
          rotZ: -fanAngle - side * 0.32,
          rotY: side * (-0.28 + i * 0.03),
          len,
          width,
        });
      }
    }
    return arr;
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    wings.forEach((w, idx) => {
      dummy.position.set(w.x, w.y, w.z);
      dummy.rotation.set(-0.08, w.rotY, w.rotZ);

      dummy.scale.set(w.len, w.width, 0.14);
      dummy.updateMatrix();
      bladeRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.scale.set(w.len * 1.02, w.width * 0.16, 0.16);
      dummy.updateMatrix();
      trimRef.current?.setMatrixAt(idx, dummy.matrix);

      dummy.scale.set(w.len * 0.88, w.width * 0.09, 0.17);
      dummy.updateMatrix();
      veinRef.current?.setMatrixAt(idx, dummy.matrix);
    });
    [bladeRef.current, trimRef.current, veinRef.current].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [wings]);

  return (
    <group>
      <instancedMesh ref={bladeRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.obsidianStone, wings.length]} castShadow />
      <instancedMesh ref={trimRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.arcaneGold, wings.length]} />
      <instancedMesh ref={veinRef} args={[SHARED_GEOMETRIES.unitBox, VIOLET_NEON_MAT, wings.length]} />
    </group>
  );
}

function MayorExecutiveStudy() {
  const booksRef = useRef();
  const nameplateMat = useMemo(() => {
    const tex = makeNameplateTexture("МЭР • ЦЕНТР");
    return new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
  }, []);
  const mayorDashMat = useMemo(() => getDashboardMaterial("Мэр", "#f59e0b"), []);

  useEffect(() => () => nameplateMat.dispose(), [nameplateMat]);

  useLayoutEffect(() => {
    const mesh = booksRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let idx = 0;
    for (const sx of [-1.95, 1.95]) {
      for (let row = 0; row < 2; row += 1) {
        for (let k = 0; k < 5; k += 1) {
          dummy.position.set(sx - 0.38 + k * 0.19, 0.72 + row * 0.48, 5.28);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          mesh.setColorAt(idx, col.set(BOOK_COLORS[(idx + row) % BOOK_COLORS.length]));
          idx += 1;
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  return (
    <group position={[0, 0.34, 0]}>
      {/* Executive floor terrace carpet */}
      <mesh position={[0, 0.02, 6.35]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.4, 3.6]} />
        <meshStandardMaterial color="#1e1b2e" roughness={0.75} />
      </mesh>
      {/* Glass & Obsidian Executive Alcove Pillars + Canopy */}
      {[-2.55, 2.55].map((px, i) => (
        <mesh key={i} position={[px, 1.45, 7.85]} material={SHARED_MATERIALS.obsidianStone} castShadow>
          <boxGeometry args={[0.24, 2.9, 0.24]} />
        </mesh>
      ))}
      <mesh position={[0, 2.92, 6.45]} material={SHARED_MATERIALS.obsidianStone} castShadow>
        <boxGeometry args={[5.6, 0.2, 3.2]} />
      </mesh>
      <mesh position={[0, 3.03, 8.05]} material={GOLD_NEON_MAT}>
        <boxGeometry args={[5.68, 0.06, 0.06]} />
      </mesh>

      {/* Wall metrics dashboard behind Mayor's desk */}
      <mesh position={[0, 1.72, 4.9]} material={SHARED_MATERIALS.blackMetalFrame}>
        <boxGeometry args={[3.15, 1.25, 0.08]} />
      </mesh>
      <mesh position={[0, 1.72, 4.96]} material={mayorDashMat}>
        <planeGeometry args={[2.95, 1.08]} />
      </mesh>

      {/* Flanking bookcases & books */}
      {[-1.95, 1.95].map((sx, idx) => (
        <mesh key={idx} position={[sx, 1.05, 5.2]} material={SHARED_MATERIALS.bookshelfWood} castShadow>
          <boxGeometry args={[1.15, 1.85, 0.34]} />
        </mesh>
      ))}
      <instancedMesh ref={booksRef} args={[SHARED_GEOMETRIES.bookItem, SHARED_MATERIALS.ledWhite, 20]} />

      {/* Large Executive Desk + Dual Monitors + Gold Nameplate */}
      <mesh position={[0, 0.72, 6.35]} material={SHARED_MATERIALS.bookshelfWood} castShadow>
        <boxGeometry args={[2.3, 0.09, 1.05]} />
      </mesh>
      <mesh position={[0, 0.35, 6.35]} material={SHARED_MATERIALS.obsidianStone}>
        <boxGeometry args={[2.0, 0.68, 0.85]} />
      </mesh>
      <mesh position={[0, 0.87, 6.72]} material={nameplateMat}>
        <boxGeometry args={[0.85, 0.22, 0.06]} />
      </mesh>
      {[-0.36, 0.36].map((mx, i) => (
        <mesh key={i} position={[mx, 1.02, 6.18]} rotation={[0, i === 0 ? 0.16 : -0.16, 0]}>
          <boxGeometry args={[0.64, 0.38, 0.04]} />
          <meshStandardMaterial color="#0f172a" emissive="#a855f7" emissiveIntensity={0.85} />
        </mesh>
      ))}

      {/* Executive High-Back Chair & 2 Guest Chairs */}
      <mesh position={[0, 0.52, 5.55]} material={SHARED_MATERIALS.ergoChairMesh}>
        <boxGeometry args={[0.58, 0.12, 0.56]} />
      </mesh>
      <mesh position={[0, 0.98, 5.32]} material={SHARED_MATERIALS.ergoChairMesh}>
        <boxGeometry args={[0.56, 0.85, 0.1]} />
      </mesh>
      {[-0.72, 0.72].map((vx, i) => (
        <group key={i} position={[vx, 0.42, 7.25]}>
          <mesh material={SHARED_MATERIALS.loungeSofa}>
            <boxGeometry args={[0.5, 0.42, 0.5]} />
          </mesh>
          <mesh position={[0, 0.28, 0.2]} material={SHARED_MATERIALS.loungeSofa}>
            <boxGeometry args={[0.5, 0.42, 0.1]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Monumental Dark-Arcane Titan / System Guardian centerpiece replacing EiffelTower.jsx.
 */
export default function MayorStatue({ stats = {}, onSelectMayor }) {
  const groundWaveRef = useRef();
  const coreRef = useRef();
  const ring1Ref = useRef();
  const ring2Ref = useRef();
  const ring3Ref = useRef();
  const crystalRef = useRef();

  const crystalDummy = useMemo(() => new THREE.Object3D(), []);

  const skyBeamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#c084fc",
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    []
  );

  const groundWaveMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#a855f7",
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    []
  );

  const runeCircleMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: arcaneRuneTexture,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );

  useEffect(() => {
    return () => {
      skyBeamMat.dispose();
      groundWaveMat.dispose();
      runeCircleMat.dispose();
    };
  }, [skyBeamMat, groundWaveMat, runeCircleMat]);

  useFrame((state, delta) => {
    const k = ATMOSPHERE_STATE.eiffelK;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    skyBeamMat.opacity = 0.12 + k * 0.14;
    runeCircleMat.opacity = 0.55 + k * 0.4;

    if (coreRef.current) {
      const pulse = 1 + Math.sin(t * 3.0) * 0.09;
      coreRef.current.scale.set(pulse, pulse, pulse);
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.y += dt * 1.1;
      ring1Ref.current.rotation.x = Math.PI / 3 + Math.sin(t * 0.8) * 0.2;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.y -= dt * 0.85;
      ring2Ref.current.rotation.z = Math.PI / 4 + Math.cos(t * 0.65) * 0.22;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.x += dt * 0.7;
      ring3Ref.current.rotation.y += dt * 0.55;
    }

    if (crystalRef.current) {
      for (let i = 0; i < 8; i += 1) {
        const ang = t * 0.62 + (i * Math.PI * 2) / 8;
        const r = 3.55 + Math.sin(t * 1.4 + i) * 0.25;
        const cx = Math.cos(ang) * r;
        const cz = Math.sin(ang) * r;
        const cy = Math.sin(t * 2.2 + i * 1.3) * 0.55;
        crystalDummy.position.set(cx, cy, cz);
        crystalDummy.rotation.set(0.18 * Math.sin(t + i), ang + t * 0.8, 0.15);
        crystalDummy.scale.set(0.32, 0.95, 0.32);
        crystalDummy.updateMatrix();
        crystalRef.current.setMatrixAt(i, crystalDummy.matrix);
      }
      crystalRef.current.instanceMatrix.needsUpdate = true;
    }

    if (groundWaveRef.current) {
      const cycle = (t * 0.26) % 1;
      const radius = 4.0 + cycle * 5.8;
      groundWaveRef.current.scale.set(radius, radius, 1);
      groundWaveMat.opacity = (1 - cycle) * 0.42 * (0.35 + 0.65 * k);
    }
  });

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
      {/* Deep Obsidian Central Island Pier extending into the canyon canal */}
      <mesh position={[0, -1.08, 0]} receiveShadow>
        <cylinderGeometry args={[10.1, 10.7, 2.75, 40]} />
        <meshStandardMaterial color="#0d1322" roughness={0.58} metalness={0.48} />
      </mesh>
      <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]} material={GOLD_NEON_MAT}>
        <ringGeometry args={[9.5, 9.72, 48]} />
      </mesh>
      <mesh position={[0, 0.32, 0]} rotation={[-Math.PI / 2, 0, 0]} material={VIOLET_NEON_MAT}>
        <ringGeometry args={[8.85, 9.0, 48]} />
      </mesh>

      {/* Procedural Arcane Rune Sigil Floor */}
      <mesh position={[0, 0.34, 0]} rotation={[-Math.PI / 2, 0, 0]} material={runeCircleMat}>
        <planeGeometry args={[16.8, 16.8]} />
      </mesh>
      <mesh ref={groundWaveRef} position={[0, 0.35, 0]} rotation={[-Math.PI / 2, 0, 0]} material={groundWaveMat}>
        <ringGeometry args={[0.93, 1.0, 48]} />
      </mesh>

      {/* Stepped Black Obsidian Pedestal with Gold & Violet Runic Trims */}
      <mesh position={[0, 1.32, 0]} castShadow receiveShadow material={SHARED_MATERIALS.obsidianStone}>
        <cylinderGeometry args={[6.4, 7.2, 2.0, 8]} />
      </mesh>
      <mesh position={[0, 2.34, 0]} material={VIOLET_NEON_MAT}>
        <cylinderGeometry args={[6.48, 6.52, 0.08, 8]} />
      </mesh>

      <mesh position={[0, 3.75, 0]} castShadow receiveShadow material={SHARED_MATERIALS.obsidianStone}>
        <cylinderGeometry args={[4.4, 5.2, 2.85, 8]} />
      </mesh>
      <mesh position={[0, 5.2, 0]} material={GOLD_NEON_MAT}>
        <cylinderGeometry args={[4.5, 4.55, 0.1, 8]} />
      </mesh>

      <mesh position={[0, 6.7, 0]} castShadow receiveShadow material={SHARED_MATERIALS.obsidianStone}>
        <cylinderGeometry args={[3.15, 3.75, 3.0, 8]} />
      </mesh>
      <mesh position={[0, 8.22, 0]} material={VIOLET_NEON_MAT}>
        <cylinderGeometry args={[3.28, 3.32, 0.12, 8]} />
      </mesh>

      {/* Executive Office Pavilion at Statue Base */}
      <MayorExecutiveStudy />

      {/* Monumental Dark-Arcane Titan / System Guardian (y = 8.2 .. 35.0) */}
      <group>
        {/* Lower fluted obsidian mantle/robe */}
        <mesh position={[0, 13.9, 0]} castShadow material={SHARED_MATERIALS.obsidianStone}>
          <cylinderGeometry args={[2.05, 3.0, 11.4, 8]} />
        </mesh>
        {/* Vertical gold & violet mantle armor ribs */}
        {[0, Math.PI / 4, (Math.PI * 3) / 4, Math.PI, -Math.PI / 4, -(Math.PI * 3) / 4].map((ry, i) => (
          <mesh
            key={i}
            position={[Math.sin(ry) * 2.48, 13.9, Math.cos(ry) * 2.48]}
            rotation={[0, ry, 0]}
            material={i % 2 === 0 ? SHARED_MATERIALS.arcaneGold : VIOLET_NEON_MAT}
          >
            <boxGeometry args={[0.16, 11.0, 0.18]} />
          </mesh>
        ))}

        {/* Waist belt & tasset armor plates */}
        <mesh position={[0, 19.65, 0]} material={SHARED_MATERIALS.arcaneGold}>
          <cylinderGeometry args={[2.25, 2.35, 0.55, 8]} />
        </mesh>

        {/* Armored Chest & Backplate */}
        <mesh position={[0, 23.2, 0]} castShadow material={SHARED_MATERIALS.obsidianStone}>
          <cylinderGeometry args={[2.75, 1.95, 6.7, 8]} />
        </mesh>
        {/* Gold V-chest crest + Violet arcane heart plate */}
        <mesh position={[0, 24.4, 2.25]} material={SHARED_MATERIALS.arcaneGold}>
          <boxGeometry args={[2.4, 0.38, 0.35]} />
        </mesh>
        <mesh position={[0, 23.1, 2.3]} material={VIOLET_NEON_MAT}>
          <octahedronGeometry args={[0.55, 0]} />
        </mesh>

        {/* Broad Layered Spiked Shoulder Pauldrons */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 3.15, 26.2, 0.1]} rotation={[0, 0, -side * 0.25]}>
            <mesh castShadow material={SHARED_MATERIALS.obsidianStone}>
              <boxGeometry args={[2.1, 1.45, 2.6]} />
            </mesh>
            <mesh position={[side * 0.45, 0.95, 0]} rotation={[0, 0, -side * 0.32]} material={SHARED_MATERIALS.arcaneGold}>
              <coneGeometry args={[0.45, 1.65, 4]} />
            </mesh>
          </group>
        ))}

        {/* Outstretched Gauntleted Arms Framing the Floating Arcane Core */}
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh
              position={[side * 2.35, 25.0, 1.4]}
              rotation={[0.72, -side * 0.48, -side * 0.18]}
              castShadow
              material={SHARED_MATERIALS.obsidianStone}
            >
              <boxGeometry args={[0.92, 3.1, 0.92]} />
            </mesh>
            <mesh
              position={[side * 1.68, 25.25, 2.35]}
              rotation={[0.9, -side * 0.62, 0]}
              material={SHARED_MATERIALS.arcaneGold}
            >
              <boxGeometry args={[0.85, 0.4, 0.96]} />
            </mesh>
          </group>
        ))}

        {/* Hood, Recessed Visor & Multi-Spired Crown */}
        <group position={[0, 28.6, 0.25]}>
          <mesh castShadow material={SHARED_MATERIALS.obsidianStone}>
            <coneGeometry args={[1.65, 3.2, 6]} />
          </mesh>
          <mesh position={[0, -0.35, 0.55]} material={SHARED_MATERIALS.obsidianStone}>
            <boxGeometry args={[1.45, 1.75, 1.25]} />
          </mesh>
          {/* Glowing guardian visor eyes */}
          {[-0.36, 0.36].map((ex, i) => (
            <mesh key={i} position={[ex, -0.25, 1.18]} material={GOLD_NEON_MAT}>
              <boxGeometry args={[0.28, 0.11, 0.08]} />
            </mesh>
          ))}
          {/* Pointed Obsidian & Gold Crown Spires */}
          <mesh position={[0, 2.75, 0]} material={SHARED_MATERIALS.arcaneGold}>
            <coneGeometry args={[0.38, 3.2, 4]} />
          </mesh>
          {[-1, 1].map((sx) => (
            <mesh
              key={sx}
              position={[sx * 0.95, 2.15, 0.15]}
              rotation={[0, 0, -sx * 0.25]}
              material={SHARED_MATERIALS.obsidianStone}
            >
              <coneGeometry args={[0.28, 2.2, 4]} />
            </mesh>
          ))}
        </group>

        {/* Spread Metallic Blade-Wings (InstancedMesh) */}
        <InstancedWingBlades />
      </group>

      {/* Levitating Crimson-Violet-Gold Core + 3 Runic Rings + 8 Orbiting Obsidian Crystals */}
      <group position={[MAYOR_CORE_POS.x, MAYOR_CORE_POS.y, MAYOR_CORE_POS.z]}>
        <mesh ref={coreRef} material={CORE_WHITE_MAT}>
          <sphereGeometry args={[0.88, 20, 16]} />
        </mesh>
        <mesh material={CRIMSON_CORE_MAT}>
          <sphereGeometry args={[1.12, 16, 12]} />
        </mesh>
        <mesh>
          <sphereGeometry args={[1.75, 16, 12]} />
          <meshBasicMaterial
            color="#a855f7"
            transparent
            opacity={0.28}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        <mesh ref={ring1Ref} material={GOLD_NEON_MAT}>
          <torusGeometry args={[1.85, 0.06, 8, 36]} />
        </mesh>
        <mesh ref={ring2Ref} material={VIOLET_NEON_MAT}>
          <torusGeometry args={[2.45, 0.055, 8, 36]} />
        </mesh>
        <mesh ref={ring3Ref} material={GOLD_NEON_MAT}>
          <torusGeometry args={[3.0, 0.05, 8, 36]} />
        </mesh>
        <instancedMesh ref={crystalRef} args={[null, SHARED_MATERIALS.obsidianStone, 8]}>
          <octahedronGeometry args={[0.62, 0]} />
        </instancedMesh>
      </group>

      {/* Arcane Sky Beacon Spire */}
      <mesh position={[MAYOR_CORE_POS.x, 56, MAYOR_CORE_POS.z]} material={skyBeamMat}>
        <cylinderGeometry args={[0.14, 0.42, 52, 16, 1, true]} />
      </mesh>

      {/* Clickable Overhead Mayor Badge */}
      <ParisSign3D
        position={[0, 38.8, 0]}
        width={9.4}
        height={2.2}
        color="#f59e0b"
        title="МЭР • ХРАНИТЕЛЬ СИСТЕМЫ"
        subtitle={`Активно: ${activeTasks} · Правил: ${totalLessons}`}
      />
    </group>
  );
}
