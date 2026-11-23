import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PARIS_BUILDINGS } from "../scene/pathfinding";
import {
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  getAwningMaterial,
  getCyberAccent,
  getMonitorMaterial,
  getNeonMaterial,
  getRugMaterial,
} from "../scene/sharedAssets";
import AcademyStands from "./AcademyStands";
import CafeTerrace from "./CafeTerrace";
import ParisSign3D from "./ParisSign3D";

function InstancedDesks({ stations = [], monitorMat, scale = 1 }) {
  const topRef = useRef();
  const legRef = useRef();
  const standRef = useRef();
  const screenRef = useRef();
  const seatRef = useRef();
  const backRef = useRef();
  const kbdRef = useRef();
  const cupRef = useRef();
  const lampBaseRef = useRef();
  const lampStemRef = useRef();
  const lampShadeRef = useRef();
  const count = stations.length;

  useLayoutEffect(() => {
    if (count === 0) return;
    const root = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const out = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scl = new THREE.Vector3(scale, scale, scale);
    const idQuat = new THREE.Quaternion();
    const unitScl = new THREE.Vector3(1, 1, 1);

    const legOffsets = [
      [-0.78, 0.34, -0.35],
      [0.78, 0.34, -0.35],
      [-0.78, 0.34, 0.35],
      [0.78, 0.34, 0.35],
    ];

    stations.forEach((s, i) => {
      const rotY = Math.atan2(s.dx - s.lookDx, s.dz - s.lookDz);
      euler.set(0, rotY, 0);
      quat.setFromEuler(euler);
      root.compose(pos.set(s.dx, 0.1, s.dz), quat, scl);

      local.compose(pos.set(0, 0.72, 0), idQuat, unitScl);
      out.copy(root).multiply(local);
      topRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.85, -0.22), idQuat, unitScl);
      out.copy(root).multiply(local);
      standRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 1.15, -0.22), idQuat, unitScl);
      out.copy(root).multiply(local);
      screenRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.44, 0.92), idQuat, unitScl);
      out.copy(root).multiply(local);
      seatRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.7, 1.14), idQuat, unitScl);
      out.copy(root).multiply(local);
      backRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.77, 0.12), idQuat, unitScl);
      out.copy(root).multiply(local);
      kbdRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0.58, 0.80, 0.10), idQuat, unitScl);
      out.copy(root).multiply(local);
      cupRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.62, 0.77, -0.18), idQuat, unitScl);
      out.copy(root).multiply(local);
      lampBaseRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.62, 0.91, -0.18), idQuat, unitScl);
      out.copy(root).multiply(local);
      lampStemRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.62, 1.04, -0.14), idQuat, unitScl);
      out.copy(root).multiply(local);
      lampShadeRef.current?.setMatrixAt(i, out);

      legOffsets.forEach(([lx, ly, lz], lIdx) => {
        local.compose(pos.set(lx, ly, lz), idQuat, unitScl);
        out.copy(root).multiply(local);
        legRef.current?.setMatrixAt(i * 4 + lIdx, out);
      });
    });

    [
      topRef.current,
      legRef.current,
      standRef.current,
      screenRef.current,
      seatRef.current,
      backRef.current,
      kbdRef.current,
      cupRef.current,
      lampBaseRef.current,
      lampStemRef.current,
      lampShadeRef.current,
    ].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [stations, count, scale]);

  if (count === 0) return null;

  return (
    <group>
      <instancedMesh ref={topRef} args={[SHARED_GEOMETRIES.deskTop, SHARED_MATERIALS.deskWood, count]} receiveShadow />
      <instancedMesh ref={legRef} args={[SHARED_GEOMETRIES.deskLeg, SHARED_MATERIALS.metalFrame, count * 4]} />
      <instancedMesh ref={standRef} args={[SHARED_GEOMETRIES.monitorStand, SHARED_MATERIALS.metalFrame, count]} />
      <instancedMesh ref={screenRef} args={[SHARED_GEOMETRIES.monitorScreen, monitorMat, count]} />
      <instancedMesh ref={seatRef} args={[SHARED_GEOMETRIES.chairSeat, SHARED_MATERIALS.chairSeat, count]} />
      <instancedMesh ref={backRef} args={[SHARED_GEOMETRIES.chairBack, SHARED_MATERIALS.chairSeat, count]} />
      <instancedMesh ref={kbdRef} args={[SHARED_GEOMETRIES.keyboard, SHARED_MATERIALS.keyboardDark, count]} />
      <instancedMesh ref={cupRef} args={[SHARED_GEOMETRIES.coffeeCup, SHARED_MATERIALS.coffeeCeramic, count]} />
      <instancedMesh ref={lampBaseRef} args={[SHARED_GEOMETRIES.lampBase, SHARED_MATERIALS.brassMetal, count]} />
      <instancedMesh ref={lampStemRef} args={[SHARED_GEOMETRIES.lampStem, SHARED_MATERIALS.metalFrame, count]} />
      <instancedMesh ref={lampShadeRef} args={[SHARED_GEOMETRIES.lampShade, SHARED_MATERIALS.lampShadeGlow, count]} />
    </group>
  );
}

function InstancedCafeTables({ stations = [] }) {
  const pedRef = useRef();
  const topRef = useRef();
  const cupRef = useRef();
  const chairRef = useRef();
  const count = stations.length;

  useLayoutEffect(() => {
    if (count === 0) return;
    const dummy = new THREE.Object3D();
    stations.forEach((s, i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(s.dx, 0.46, s.dz);
      dummy.updateMatrix();
      pedRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.dx, 0.82, s.dz);
      dummy.updateMatrix();
      topRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(s.dx + 0.18, 0.9, s.dz + 0.12);
      dummy.updateMatrix();
      cupRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.scale.set(0.8, 1, 0.8);
      dummy.position.set(s.dx - 0.92, 0.52, s.dz);
      dummy.updateMatrix();
      chairRef.current?.setMatrixAt(i * 2, dummy.matrix);

      dummy.position.set(s.dx + 0.92, 0.52, s.dz);
      dummy.updateMatrix();
      chairRef.current?.setMatrixAt(i * 2 + 1, dummy.matrix);
    });
    [pedRef.current, topRef.current, cupRef.current, chairRef.current].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [stations, count]);

  if (count === 0) return null;

  return (
    <group>
      <instancedMesh ref={pedRef} args={[SHARED_GEOMETRIES.cafeTablePedestal, SHARED_MATERIALS.wroughtIron, count]} />
      <instancedMesh ref={topRef} args={[SHARED_GEOMETRIES.cafeTableTop, SHARED_MATERIALS.marbleTable, count]} />
      <instancedMesh ref={cupRef} args={[SHARED_GEOMETRIES.coffeeCup, SHARED_MATERIALS.brassMetal, count]} />
      <instancedMesh ref={chairRef} args={[SHARED_GEOMETRIES.chairSeat, SHARED_MATERIALS.chairSeat, count * 2]} />
    </group>
  );
}

function InstancedWindows({ windowCols = [], depth, doorSign }) {
  const trimRef = useRef();
  const glassRef = useRef();
  const ironRef = useRef();
  const frontCount = windowCols.length * 2;
  const totalWindows = frontCount * 2;

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    let idx = 0;
    let ironIdx = 0;
    const rows = [2.85, 5.05];

    windowCols.forEach((wx) => {
      rows.forEach((wy) => {
        // Front facade
        dummy.position.set(wx, wy, doorSign * (depth / 2 + 0.02));
        dummy.updateMatrix();
        trimRef.current?.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(wx, wy, doorSign * (depth / 2 + 0.05));
        dummy.updateMatrix();
        glassRef.current?.setMatrixAt(idx, dummy.matrix);
        idx += 1;

        dummy.position.set(wx, wy - 0.52, doorSign * (depth / 2 + 0.15));
        dummy.updateMatrix();
        ironRef.current?.setMatrixAt(ironIdx++, dummy.matrix);

        // Back facade
        dummy.position.set(wx, wy, -doorSign * (depth / 2 + 0.02));
        dummy.updateMatrix();
        trimRef.current?.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(wx, wy, -doorSign * (depth / 2 + 0.05));
        dummy.updateMatrix();
        glassRef.current?.setMatrixAt(idx, dummy.matrix);
        idx += 1;
      });
    });

    [trimRef.current, glassRef.current, ironRef.current].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [windowCols, depth, doorSign]);

  return (
    <group>
      <instancedMesh ref={trimRef} args={[null, SHARED_MATERIALS.limestoneTrim, totalWindows]}>
        <boxGeometry args={[1.4, 1.68, 0.06]} />
      </instancedMesh>
      <instancedMesh ref={glassRef} args={[null, SHARED_MATERIALS.windowGlass, totalWindows]}>
        <boxGeometry args={[1.15, 1.44, 0.06]} />
      </instancedMesh>
      <instancedMesh ref={ironRef} args={[null, SHARED_MATERIALS.wroughtIron, frontCount]}>
        <boxGeometry args={[1.38, 0.32, 0.14]} />
      </instancedMesh>
    </group>
  );
}

function InstancedCornerPlants({ width, depth }) {
  const potRef = useRef();
  const foliageRef = useRef();

  const corners = useMemo(() => {
    const cx = width / 2 - 0.85;
    const cz = depth / 2 - 0.85;
    return [
      [-cx, -cz],
      [cx, -cz],
      [-cx, cz],
      [cx, cz],
    ];
  }, [width, depth]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    corners.forEach(([px, pz], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(px, 0.40, pz);
      dummy.updateMatrix();
      potRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.82, pz);
      dummy.updateMatrix();
      foliageRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (potRef.current) potRef.current.instanceMatrix.needsUpdate = true;
    if (foliageRef.current) foliageRef.current.instanceMatrix.needsUpdate = true;
  }, [corners]);

  return (
    <group>
      <instancedMesh ref={potRef} args={[SHARED_GEOMETRIES.planterPot, SHARED_MATERIALS.terracottaPot, 4]} />
      <instancedMesh ref={foliageRef} args={[SHARED_GEOMETRIES.plantFoliage, SHARED_MATERIALS.indoorPlant, 4]} />
    </group>
  );
}

const RACK_X = [-2.6, 0, 2.6];
const LED_COLORS = ["#22c55e", "#38bdf8", "#f59e0b"];

function DevServerRacks({ backZ, doorSign }) {
  const rackRef = useRef();
  const ledRef = useRef();
  const ledDummy = useMemo(() => new THREE.Object3D(), []);
  const ledMeta = useMemo(() => {
    const arr = [];
    RACK_X.forEach((rx, rIdx) => {
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          arr.push({
            x: rx + (col === 0 ? -0.2 : 0.2),
            y: 0.72 + row * 0.42,
            z: backZ + doorSign * 0.34,
            phase: rIdx * 1.9 + row * 1.3 + col * 2.4,
            rate: 3.2 + ((rIdx + row + col) % 3) * 1.4,
            color: LED_COLORS[(rIdx + row + col) % LED_COLORS.length],
          });
        }
      }
    });
    return arr;
  }, [backZ, doorSign]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    RACK_X.forEach((rx, i) => {
      dummy.position.set(rx, 1.10, backZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rackRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (rackRef.current) rackRef.current.instanceMatrix.needsUpdate = true;

    const c = new THREE.Color();
    ledMeta.forEach((led, i) => {
      dummy.position.set(led.x, led.y, led.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ledRef.current?.setMatrixAt(i, dummy.matrix);
      ledRef.current?.setColorAt(i, c.set(led.color));
    });
    if (ledRef.current) {
      ledRef.current.instanceMatrix.needsUpdate = true;
      if (ledRef.current.instanceColor) ledRef.current.instanceColor.needsUpdate = true;
    }
  }, [backZ, ledMeta]);

  useFrame((state) => {
    if (!ledRef.current) return;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < ledMeta.length; i += 1) {
      const led = ledMeta[i];
      const on = Math.sin(t * led.rate + led.phase) > -0.15;
      ledDummy.position.set(led.x, led.y, led.z);
      ledDummy.scale.set(on ? 1 : 0.2, on ? 1 : 0.2, 1);
      ledDummy.updateMatrix();
      ledRef.current.setMatrixAt(i, ledDummy.matrix);
    }
    ledRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={rackRef} args={[SHARED_GEOMETRIES.serverRack, SHARED_MATERIALS.darkServer, 3]} />
      <instancedMesh ref={ledRef} args={[SHARED_GEOMETRIES.serverLed, SHARED_MATERIALS.ledWhite, 18]} />
    </group>
  );
}

function DepartmentInterior({ name, color, doorSign, academy }) {
  const monitorMat = useMemo(() => getMonitorMaterial(color), [color]);
  const rugMat = useMemo(() => getRugMaterial(color), [color]);
  const meta = PARIS_BUILDINGS[name] || PARIS_BUILDINGS["Академия"];
  const backZ = -doorSign * (meta.depth / 2 - 0.72);

  if (name === "Кафе") {
    return (
      <group>
        <mesh position={[0, 0.19, -0.4]} rotation={[-Math.PI / 2, 0, 0]} material={rugMat} receiveShadow>
          <planeGeometry args={[meta.width - 2.6, 6.2]} />
        </mesh>
        <InstancedCornerPlants width={meta.width} depth={meta.depth} />
        <mesh position={[0, 0.58, backZ + doorSign * 0.45]}>
          <boxGeometry args={[6.4, 1.05, 0.95]} />
          <meshStandardMaterial color="#784b2a" roughness={0.65} />
        </mesh>
        <mesh position={[-1.4, 1.32, backZ + doorSign * 0.45]} material={SHARED_MATERIALS.brassMetal}>
          <boxGeometry args={[1.1, 0.46, 0.55]} />
        </mesh>
        <mesh position={[1.4, 1.28, backZ + doorSign * 0.45]}>
          <boxGeometry args={[1.5, 0.38, 0.6]} />
          <meshStandardMaterial color="#e0f2fe" transparent opacity={0.6} />
        </mesh>
        <InstancedCafeTables stations={meta.stations.slice(1)} />
      </group>
    );
  }

  if (name === "Академия") {
    return (
      <group>
        <mesh position={[0, 0.19, 2.8]} rotation={[-Math.PI / 2, 0, 0]} material={rugMat} receiveShadow>
          <planeGeometry args={[meta.width - 2.6, 2.8]} />
        </mesh>
        <InstancedCornerPlants width={meta.width} depth={meta.depth} />
        <AcademyStands academy={academy} color={color} />
        <InstancedDesks stations={meta.stations.slice(1)} monitorMat={monitorMat} scale={0.8} />
      </group>
    );
  }

  return (
    <group>
      <mesh position={[0, 0.19, -0.3]} rotation={[-Math.PI / 2, 0, 0]} material={rugMat} receiveShadow>
        <planeGeometry args={[meta.width - 2.2, meta.depth - 3.0]} />
      </mesh>
      <InstancedCornerPlants width={meta.width} depth={meta.depth} />
      {name === "Аналитика" && (
        <mesh position={[0, 0.92, backZ]} material={monitorMat}>
          <boxGeometry args={[6.4, 1.05, 0.18]} />
        </mesh>
      )}
      {name === "Контент-Завод" && (
        <mesh position={[0, 0.92, backZ]} material={monitorMat}>
          <boxGeometry args={[6.0, 1.05, 0.18]} />
        </mesh>
      )}
      {name === "Разработка" && <DevServerRacks backZ={backZ} doorSign={doorSign} />}
      <InstancedDesks stations={meta.stations} monitorMat={monitorMat} />
    </group>
  );
}

/**
 * Parisian Haussmannian building with instanced interior desks, instanced windows,
 * permanent cutaway lower room, and animated removable upper stories.
 */
export default function HaussmannBuilding({
  building,
  isCutaway = false,
  academy = null,
  onSelectBuilding,
}) {
  const meta = PARIS_BUILDINGS[building.name] || PARIS_BUILDINGS["Академия"];
  const width = meta.width;
  const depth = meta.depth;
  const doorSign = meta.bank === "north" ? 1 : -1;
  const wallWingWidth = (width - 3.6) / 2;
  const neonColor = getCyberAccent(building.name, building.color);
  const neonMat = useMemo(() => getNeonMaterial(neonColor), [neonColor]);

  const upperRef = useRef();

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const grp = upperRef.current;
    if (!grp) return;

    const targetY = isCutaway ? 11.5 : 0;
    const targetScale = isCutaway ? 0.05 : 1;
    if (!isCutaway && !grp.visible) {
      grp.visible = true;
    }

    grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 7);
    const s = THREE.MathUtils.lerp(grp.scale.y, targetScale, dt * 8);
    grp.scale.set(1, Math.max(0.01, s), 1);

    if (isCutaway && grp.position.y > 9.2) {
      grp.visible = false;
    }
  });

  const windowCols = useMemo(() => {
    const cols = [];
    for (let wx = -width / 2 + 2.0; wx <= width / 2 - 2.0; wx += 2.6) {
      cols.push(wx);
    }
    return cols;
  }, [width]);

  const signTitle = building.name === "Кафе" ? "КАФЕ «НЕЙРО»" : building.name.toUpperCase();

  return (
    <group
      position={[building.x, 0, building.z]}
      onClick={(e) => {
        if (e.delta > 5) return;
        e.stopPropagation();
        onSelectBuilding?.(building.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      {/* Basalt cyber terrace plinth */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[width + 1.4, 0.16, depth + 1.4]} />
        <meshStandardMaterial color="#1a202c" roughness={0.62} metalness={0.35} />
      </mesh>

      {/* French Oak Parquet Floor */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.18, 0]}
        material={SHARED_MATERIALS.parquetFloor}
        receiveShadow
      >
        <planeGeometry args={[width - 0.35, depth - 0.35]} />
      </mesh>

      {/* Permanent Lower Cutaway Perimeter Walls */}
      <mesh
        position={[0, 0.72, -doorSign * (depth / 2 - 0.18)]}
        material={SHARED_MATERIALS.limestoneLower}
        receiveShadow
      >
        <boxGeometry args={[width, 1.25, 0.35]} />
      </mesh>
      <mesh
        position={[-(width / 2 - 0.18), 0.72, 0]}
        material={SHARED_MATERIALS.limestoneLower}
        receiveShadow
      >
        <boxGeometry args={[0.35, 1.25, depth]} />
      </mesh>
      <mesh
        position={[width / 2 - 0.18, 0.72, 0]}
        material={SHARED_MATERIALS.limestoneLower}
        receiveShadow
      >
        <boxGeometry args={[0.35, 1.25, depth]} />
      </mesh>
      <mesh
        position={[-(width / 2 - wallWingWidth / 2), 0.72, doorSign * (depth / 2 - 0.18)]}
        material={SHARED_MATERIALS.limestoneLower}
        receiveShadow
      >
        <boxGeometry args={[wallWingWidth, 1.25, 0.35]} />
      </mesh>
      <mesh
        position={[width / 2 - wallWingWidth / 2, 0.72, doorSign * (depth / 2 - 0.18)]}
        material={SHARED_MATERIALS.limestoneLower}
        receiveShadow
      >
        <boxGeometry args={[wallWingWidth, 1.25, 0.35]} />
      </mesh>

      {/* Glowing Cyber Ground-Floor Shopfront Windows */}
      {[-1, 1].map((side) => (
        <mesh
          key={`shop-${side}`}
          position={[side * (width / 2 - wallWingWidth / 2), 0.82, doorSign * (depth / 2 + 0.02)]}
        >
          <boxGeometry args={[Math.max(1.2, wallWingWidth - 1.1), 0.68, 0.08]} />
          <meshBasicMaterial color={neonColor} transparent opacity={0.48} toneMapped={false} />
        </mesh>
      ))}

      <DepartmentInterior
        name={building.name}
        color={neonColor}
        doorSign={doorSign}
        academy={building.name === "Академия" ? academy : null}
      />

      {building.name === "Кафе" && <CafeTerrace />}

      <group ref={upperRef}>
        <mesh
          position={[0, 4.1, 0]}
          material={SHARED_MATERIALS.limestoneWall}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[width, 5.5, depth]} />
        </mesh>

        <mesh position={[0, 1.45, 0]} material={SHARED_MATERIALS.limestoneTrim}>
          <boxGeometry args={[width + 0.34, 0.24, depth + 0.34]} />
        </mesh>
        <mesh position={[0, 1.48, 0]} material={neonMat}>
          <boxGeometry args={[width + 0.4, 0.07, depth + 0.4]} />
        </mesh>
        <mesh position={[0, 3.88, 0]} material={SHARED_MATERIALS.limestoneTrim}>
          <boxGeometry args={[width + 0.2, 0.14, depth + 0.2]} />
        </mesh>
        <mesh position={[0, 6.82, 0]} material={SHARED_MATERIALS.limestoneTrim}>
          <boxGeometry args={[width + 0.52, 0.34, depth + 0.52]} />
        </mesh>
        <mesh position={[0, 6.86, 0]} material={neonMat}>
          <boxGeometry args={[width + 0.58, 0.08, depth + 0.58]} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh
            key={`edge-${sx}`}
            position={[sx * (width / 2 + 0.03), 4.15, doorSign * (depth / 2 + 0.03)]}
            material={neonMat}
          >
            <boxGeometry args={[0.08, 5.3, 0.08]} />
          </mesh>
        ))}

        <group position={[0, 1.25, doorSign * (depth / 2 + 0.08)]}>
          <mesh position={[-1.85, 0, 0]} material={SHARED_MATERIALS.limestoneTrim}>
            <boxGeometry args={[0.36, 2.2, 0.26]} />
          </mesh>
          <mesh position={[1.85, 0, 0]} material={SHARED_MATERIALS.limestoneTrim}>
            <boxGeometry args={[0.36, 2.2, 0.26]} />
          </mesh>
          <mesh position={[0, 1.15, 0]} material={SHARED_MATERIALS.limestoneTrim}>
            <boxGeometry args={[4.1, 0.32, 0.32]} />
          </mesh>
          <mesh position={[0, 1.18, doorSign * 0.16]} material={neonMat}>
            <boxGeometry args={[4.1, 0.07, 0.05]} />
          </mesh>
        </group>

        <InstancedWindows windowCols={windowCols} depth={depth} doorSign={doorSign} />

        <mesh
          position={[0, 2.38, doorSign * (depth / 2 + 0.72)]}
          rotation={[doorSign * 0.36, 0, 0]}
          material={getAwningMaterial(neonColor)}
          castShadow
        >
          <boxGeometry args={[4.5, 0.16, 1.6]} />
        </mesh>

        <mesh
          position={[0, 8.2, 0]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[1, 1, depth / width]}
          material={SHARED_MATERIALS.mansardRoof}
          castShadow
        >
          <cylinderGeometry args={[width * 0.54, width * 0.71, 2.5, 4]} />
        </mesh>

        {[-3.4, 0, 3.4].map((dx, idx) => (
          <group key={idx} position={[dx, 7.95, doorSign * (depth * 0.44)]}>
            <mesh material={SHARED_MATERIALS.limestoneTrim}>
              <boxGeometry args={[1.1, 1.15, 0.7]} />
            </mesh>
            <mesh position={[0, 0, doorSign * 0.37]} material={SHARED_MATERIALS.windowGlass}>
              <boxGeometry args={[0.74, 0.85, 0.06]} />
            </mesh>
            <mesh position={[0, 0.72, 0]} material={SHARED_MATERIALS.mansardRoof}>
              <coneGeometry args={[0.78, 0.45, 4]} />
            </mesh>
          </group>
        ))}

        <mesh position={[0, 9.52, 0]} material={SHARED_MATERIALS.wroughtIron}>
          <boxGeometry args={[width * 0.74, 0.16, depth * 0.74]} />
        </mesh>
        {[-width * 0.25, width * 0.25].map((cx, idx) => (
          <group key={idx} position={[cx, 9.95, 0]}>
            <mesh material={SHARED_MATERIALS.limestoneTrim}>
              <boxGeometry args={[0.65, 0.75, 0.65]} />
            </mesh>
            <mesh position={[0, 0.52, 0]} material={SHARED_MATERIALS.deskWood}>
              <cylinderGeometry args={[0.14, 0.16, 0.38, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      <ParisSign3D
        position={[0, 11.4, 0]}
        title={signTitle}
        subtitle={`Агентов: ${building.total_agents ?? 7} (${building.active_agents ?? 0} акт.)`}
        color={neonColor}
        hidden={isCutaway}
      />
    </group>
  );
}
