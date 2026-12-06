import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PARIS_BUILDINGS } from "../scene/pathfinding";
import {
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  getCyberAccent,
  getDashboardMaterial,
  getMonitorMaterial,
  getNeonMaterial,
  getRugMaterial,
} from "../scene/sharedAssets";
import AcademyStands from "./AcademyStands";
import CafeTerrace from "./CafeTerrace";
import ParisSign3D from "./ParisSign3D";

const BEACON_AMBER_MAT = new THREE.MeshBasicMaterial({
  color: "#f59e0b",
  toneMapped: false,
});

const BEACON_RED_MAT = new THREE.MeshBasicMaterial({
  color: "#ef4444",
  toneMapped: false,
});

export const TOWER_PROFILES = {
  "Академия": {
    totalH: 34,
    tier2Scale: [0.78, 0.78],
    tier2Offset: [0, 0],
    crownScale: [0.54, 0.54],
    crownOffset: [0, 0],
    accent: "#7dd3fc",
    antennas: [
      { x: -1.8, z: -1.1, h: 4.2, mat: BEACON_AMBER_MAT },
      { x: 1.8, z: -1.1, h: 3.4, mat: BEACON_RED_MAT },
    ],
  },
  "Аналитика": {
    totalH: 31,
    tier2Scale: [0.76, 0.8],
    tier2Offset: [-0.8, 0],
    crownScale: [0.52, 0.56],
    crownOffset: [-1.1, -0.3],
    accent: "#cbd5e1",
    antennas: [{ x: -1.5, z: -0.9, h: 4.4, mat: BEACON_RED_MAT }],
  },
  "Контент-Завод": {
    totalH: 29,
    tier2Scale: [0.8, 0.74],
    tier2Offset: [0.7, 0],
    crownScale: [0.55, 0.5],
    crownOffset: [0.9, -0.3],
    accent: "#7dd3fc",
    antennas: [{ x: 1.5, z: -0.9, h: 4.6, mat: BEACON_AMBER_MAT }],
  },
  "Разработка": {
    totalH: 33,
    tier2Scale: [0.78, 0.78],
    tier2Offset: [0, 0],
    crownScale: [0.52, 0.54],
    crownOffset: [0, -0.4],
    accent: "#67e8f9",
    antennas: [
      { x: -1.5, z: -1.0, h: 4.0, mat: BEACON_RED_MAT },
      { x: 1.5, z: -1.0, h: 4.0, mat: BEACON_AMBER_MAT },
    ],
  },
  "Кафе": {
    totalH: 24,
    tier2Scale: [0.75, 0.75],
    tier2Offset: [0, 0.3],
    crownScale: [0.5, 0.5],
    crownOffset: [0, 0.3],
    accent: "#f59e0b",
    antennas: [{ x: 1.4, z: -0.8, h: 3.2, mat: BEACON_AMBER_MAT }],
  },
};

export function getTowerCrownY(name) {
  return TOWER_PROFILES[name]?.totalH ?? 30;
}

function InstancedDesks({ stations = [], monitorMat, scale = 1 }) {
  const topRef = useRef();
  const legRef = useRef();
  const standRef = useRef();
  const screenRef = useRef();
  const chairBaseRef = useRef();
  const seatRef = useRef();
  const backRef = useRef();
  const headRef = useRef();
  const armRef = useRef();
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
    const monLQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.2, 0));
    const monRQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.2, 0));
    const euler = new THREE.Euler();
    const scl = new THREE.Vector3(scale, scale, scale);
    const idQuat = new THREE.Quaternion();
    const unitScl = new THREE.Vector3(1, 1, 1);

    const legOffsets = [
      [-0.86, 0.34, -0.38],
      [0.86, 0.34, -0.38],
      [-0.86, 0.34, 0.38],
      [0.86, 0.34, 0.38],
    ];

    stations.forEach((s, i) => {
      const rotY = Math.atan2(s.dx - s.lookDx, s.dz - s.lookDz);
      euler.set(0, rotY, 0);
      quat.setFromEuler(euler);
      root.compose(pos.set(s.dx, 0.1, s.dz), quat, scl);

      local.compose(pos.set(0, 0.72, 0), idQuat, unitScl);
      out.copy(root).multiply(local);
      topRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.85, -0.24), idQuat, unitScl);
      out.copy(root).multiply(local);
      standRef.current?.setMatrixAt(i, out);

      // Dual monitors angled slightly inward
      local.compose(pos.set(-0.39, 1.15, -0.22), monLQuat, unitScl);
      out.copy(root).multiply(local);
      screenRef.current?.setMatrixAt(i * 2, out);

      local.compose(pos.set(0.39, 1.15, -0.22), monRQuat, unitScl);
      out.copy(root).multiply(local);
      screenRef.current?.setMatrixAt(i * 2 + 1, out);

      // Ergonomic chair assembly (base, seat, tall back, headrest, 2 armrests)
      local.compose(pos.set(0, 0.22, 0.92), idQuat, unitScl);
      out.copy(root).multiply(local);
      chairBaseRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.44, 0.92), idQuat, unitScl);
      out.copy(root).multiply(local);
      seatRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.74, 1.14), idQuat, unitScl);
      out.copy(root).multiply(local);
      backRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 1.07, 1.14), idQuat, unitScl);
      out.copy(root).multiply(local);
      headRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.25, 0.56, 0.92), idQuat, unitScl);
      out.copy(root).multiply(local);
      armRef.current?.setMatrixAt(i * 2, out);

      local.compose(pos.set(0.25, 0.56, 0.92), idQuat, unitScl);
      out.copy(root).multiply(local);
      armRef.current?.setMatrixAt(i * 2 + 1, out);

      local.compose(pos.set(0, 0.77, 0.14), idQuat, unitScl);
      out.copy(root).multiply(local);
      kbdRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0.68, 0.8, 0.12), idQuat, unitScl);
      out.copy(root).multiply(local);
      cupRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.74, 0.77, -0.18), idQuat, unitScl);
      out.copy(root).multiply(local);
      lampBaseRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.74, 0.91, -0.18), idQuat, unitScl);
      out.copy(root).multiply(local);
      lampStemRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(-0.74, 1.04, -0.14), idQuat, unitScl);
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
      chairBaseRef.current,
      seatRef.current,
      backRef.current,
      headRef.current,
      armRef.current,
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
      <instancedMesh ref={legRef} args={[SHARED_GEOMETRIES.deskLeg, SHARED_MATERIALS.blackMetalFrame, count * 4]} />
      <instancedMesh ref={standRef} args={[SHARED_GEOMETRIES.monitorStand, SHARED_MATERIALS.blackMetalFrame, count]} />
      <instancedMesh ref={screenRef} args={[SHARED_GEOMETRIES.monitorScreen, monitorMat, count * 2]} />
      <instancedMesh ref={chairBaseRef} args={[SHARED_GEOMETRIES.chairBase, SHARED_MATERIALS.blackMetalFrame, count]} />
      <instancedMesh ref={seatRef} args={[SHARED_GEOMETRIES.chairSeat, SHARED_MATERIALS.ergoChairMesh, count]} />
      <instancedMesh ref={backRef} args={[SHARED_GEOMETRIES.chairBack, SHARED_MATERIALS.ergoChairMesh, count]} />
      <instancedMesh ref={headRef} args={[SHARED_GEOMETRIES.chairHeadrest, SHARED_MATERIALS.ergoChairMesh, count]} />
      <instancedMesh ref={armRef} args={[SHARED_GEOMETRIES.chairArmrest, SHARED_MATERIALS.blackMetalFrame, count * 2]} />
      <instancedMesh ref={kbdRef} args={[SHARED_GEOMETRIES.keyboard, SHARED_MATERIALS.keyboardDark, count]} />
      <instancedMesh ref={cupRef} args={[SHARED_GEOMETRIES.coffeeCup, SHARED_MATERIALS.coffeeCeramic, count]} />
      <instancedMesh ref={lampBaseRef} args={[SHARED_GEOMETRIES.lampBase, SHARED_MATERIALS.brassMetal, count]} />
      <instancedMesh ref={lampStemRef} args={[SHARED_GEOMETRIES.lampStem, SHARED_MATERIALS.blackMetalFrame, count]} />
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
      <instancedMesh ref={chairRef} args={[SHARED_GEOMETRIES.chairSeat, SHARED_MATERIALS.ergoChairMesh, count * 2]} />
    </group>
  );
}

/**
 * Green indoor loft plants in white ceramic planters along corners and corridor openings.
 */
function InstancedLoftPlants({ width, depth, isAcademy = false }) {
  const potRef = useRef();
  const lowRef = useRef();
  const topRef = useRef();

  const spots = useMemo(() => {
    const cx = width / 2 - 0.85;
    const cz = depth / 2 - 0.85;
    const partZ = isAcademy ? 0.85 : 0.15;
    return [
      [-cx, -cz],
      [cx, -cz],
      [-cx, cz],
      [cx, cz],
      [-1.95, partZ + 0.45],
      [1.95, partZ + 0.45],
      [-cx, partZ - 0.42],
      [cx, partZ - 0.42],
    ];
  }, [width, depth, isAcademy]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    spots.forEach(([px, pz], i) => {
      const s = i < 4 ? 1.05 : 0.88;
      dummy.rotation.set(0, (i * 1.1) % Math.PI, 0);

      dummy.scale.set(s, s, s);
      dummy.position.set(px, 0.41, pz);
      dummy.updateMatrix();
      potRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.82 * s, pz);
      dummy.updateMatrix();
      lowRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + 0.08, 1.14 * s, pz - 0.06);
      dummy.updateMatrix();
      topRef.current?.setMatrixAt(i, dummy.matrix);
    });
    [potRef.current, lowRef.current, topRef.current].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  }, [spots]);

  return (
    <group>
      <instancedMesh ref={potRef} args={[SHARED_GEOMETRIES.planterPot, SHARED_MATERIALS.whitePlanter, spots.length]} />
      <instancedMesh ref={lowRef} args={[SHARED_GEOMETRIES.plantFoliage, SHARED_MATERIALS.indoorPlant, spots.length]} />
      <instancedMesh ref={topRef} args={[SHARED_GEOMETRIES.plantFoliageTop, SHARED_MATERIALS.indoorPlant, spots.length]} />
    </group>
  );
}

/**
 * Translucent glass office partitions in slim black steel frames with wide central corridors.
 */
function LoftGlassPartitions({ width, isAcademy = false }) {
  const paneRef = useRef();
  const frameRef = useRef();

  const segments = useMemo(() => {
    const corrHalf = isAcademy ? 1.85 : 1.68;
    const wallStop = width / 2 - 0.55;
    const wingLen = Math.max(2.2, wallStop - corrHalf);
    const wingMid = corrHalf + wingLen / 2;
    const partZ = isAcademy ? 0.85 : 0.15;

    const list = [
      { x: -wingMid, z: partZ, len: wingLen, rotY: 0 },
      { x: wingMid, z: partZ, len: wingLen, rotY: 0 },
    ];
    if (!isAcademy) {
      // Compact cross-pod glass dividers separating work clusters
      list.push({ x: -3.2, z: -2.05, len: 2.0, rotY: Math.PI / 2 });
      list.push({ x: 3.2, z: -2.05, len: 2.0, rotY: Math.PI / 2 });
    }
    return list;
  }, [width, isAcademy]);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const h = 1.72;
    segments.forEach((seg, i) => {
      dummy.rotation.set(0, seg.rotY, 0);
      dummy.position.set(seg.x, 0.18 + h / 2, seg.z);
      dummy.scale.set(seg.len - 0.08, h - 0.1, 0.04);
      dummy.updateMatrix();
      paneRef.current?.setMatrixAt(i, dummy.matrix);

      // Top rail, bottom plinth, left & right mullions (4 frame parts per segment)
      const baseIdx = i * 4;
      dummy.position.set(seg.x, 0.22, seg.z);
      dummy.scale.set(seg.len, 0.08, 0.08);
      dummy.updateMatrix();
      frameRef.current?.setMatrixAt(baseIdx, dummy.matrix);

      dummy.position.set(seg.x, 0.18 + h, seg.z);
      dummy.scale.set(seg.len, 0.07, 0.08);
      dummy.updateMatrix();
      frameRef.current?.setMatrixAt(baseIdx + 1, dummy.matrix);

      const cos = Math.cos(seg.rotY);
      const sin = Math.sin(seg.rotY);
      const half = seg.len / 2 - 0.03;

      dummy.position.set(seg.x - cos * half, 0.18 + h / 2, seg.z + sin * half);
      dummy.scale.set(0.06, h, 0.08);
      dummy.updateMatrix();
      frameRef.current?.setMatrixAt(baseIdx + 2, dummy.matrix);

      dummy.position.set(seg.x + cos * half, 0.18 + h / 2, seg.z - sin * half);
      dummy.scale.set(0.06, h, 0.08);
      dummy.updateMatrix();
      frameRef.current?.setMatrixAt(baseIdx + 3, dummy.matrix);
    });
    if (paneRef.current) paneRef.current.instanceMatrix.needsUpdate = true;
    if (frameRef.current) frameRef.current.instanceMatrix.needsUpdate = true;
  }, [segments]);

  return (
    <group>
      <instancedMesh ref={paneRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.loftGlassPartition, segments.length]} />
      <instancedMesh ref={frameRef} args={[SHARED_GEOMETRIES.unitBox, SHARED_MATERIALS.blackMetalFrame, segments.length * 4]} />
    </group>
  );
}

/**
 * Suspended linear loft pendant light fixtures with warm linear diffusers.
 */
function InstancedLoftPendants({ isCafe = false }) {
  const houseRef = useRef();
  const glowRef = useRef();

  const spots = useMemo(
    () =>
      isCafe
        ? [
            [-3.8, -1.8],
            [0.0, -1.8],
            [3.8, -1.8],
            [-3.8, 1.8],
            [0.0, 2.8],
            [3.8, 1.8],
          ]
        : [
            [-4.2, -2.0],
            [0.0, -2.0],
            [4.2, -2.0],
            [-4.2, 2.0],
            [4.2, 2.0],
          ],
    [isCafe]
  );

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    spots.forEach(([px, pz], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(px, 2.38, pz);
      dummy.updateMatrix();
      houseRef.current?.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 2.32, pz);
      dummy.updateMatrix();
      glowRef.current?.setMatrixAt(i, dummy.matrix);
    });
    if (houseRef.current) houseRef.current.instanceMatrix.needsUpdate = true;
    if (glowRef.current) glowRef.current.instanceMatrix.needsUpdate = true;
  }, [spots]);

  return (
    <group>
      <instancedMesh ref={houseRef} args={[SHARED_GEOMETRIES.pendantHousing, SHARED_MATERIALS.blackMetalFrame, spots.length]} />
      <instancedMesh ref={glowRef} args={[SHARED_GEOMETRIES.pendantDiffuser, SHARED_MATERIALS.pendantGlow, spots.length]} />
    </group>
  );
}

const SHELF_BOOK_COLORS = ["#38bdf8", "#f59e0b", "#10b981", "#ec4899", "#a855f7", "#e2e8f0"];

/**
 * Loft wall bookshelves with colorful instanced books positioned cleanly along side walls.
 */
function InstancedBookshelves({ width }) {
  const frameRef = useRef();
  const bookRef = useRef();

  const shelves = useMemo(
    () => [
      { x: -(width / 2 - 0.65), z: 1.5, rotY: Math.PI / 2 },
      { x: width / 2 - 0.65, z: 1.5, rotY: -Math.PI / 2 },
    ],
    [width]
  );

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const root = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const out = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const idQuat = new THREE.Quaternion();
    const unitScl = new THREE.Vector3(1, 1, 1);
    const col = new THREE.Color();

    let bIdx = 0;
    shelves.forEach((sh, i) => {
      dummy.position.set(sh.x, 1.15, sh.z);
      dummy.rotation.set(0, sh.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      frameRef.current?.setMatrixAt(i, dummy.matrix);

      quat.setFromEuler(dummy.rotation);
      root.compose(pos.set(sh.x, 1.15, sh.z), quat, unitScl);
      for (let row = 0; row < 3; row += 1) {
        for (let k = 0; k < 5; k += 1) {
          const lx = -0.58 + k * 0.29;
          const ly = -0.55 + row * 0.56;
          local.compose(pos.set(lx, ly, 0.08), idQuat, unitScl);
          out.copy(root).multiply(local);
          bookRef.current?.setMatrixAt(bIdx, out);
          bookRef.current?.setColorAt(bIdx, col.set(SHELF_BOOK_COLORS[(bIdx * 5 + row) % SHELF_BOOK_COLORS.length]));
          bIdx += 1;
        }
      }
    });
    if (frameRef.current) frameRef.current.instanceMatrix.needsUpdate = true;
    if (bookRef.current) {
      bookRef.current.instanceMatrix.needsUpdate = true;
      if (bookRef.current.instanceColor) bookRef.current.instanceColor.needsUpdate = true;
    }
  }, [shelves]);

  return (
    <group>
      <instancedMesh ref={frameRef} args={[SHARED_GEOMETRIES.bookshelfFrame, SHARED_MATERIALS.bookshelfWood, shelves.length]} />
      <instancedMesh ref={bookRef} args={[SHARED_GEOMETRIES.bookItem, SHARED_MATERIALS.ledWhite, shelves.length * 15]} />
    </group>
  );
}

const RACK_X = [-4.6, 4.6];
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
            z: backZ + doorSign * 0.36,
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
      dummy.position.set(rx, 1.1, backZ + doorSign * 0.15);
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
  }, [backZ, doorSign, ledMeta]);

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
      <instancedMesh ref={rackRef} args={[SHARED_GEOMETRIES.serverRack, SHARED_MATERIALS.darkServer, RACK_X.length]} />
      <instancedMesh ref={ledRef} args={[SHARED_GEOMETRIES.serverLed, SHARED_MATERIALS.ledWhite, ledMeta.length]} />
    </group>
  );
}

/**
 * Animated miniature robot vacuum cruising smoothly around Кафе «Нейро» lounge aisle.
 */
function RobotVacuum() {
  const botRef = useRef();

  useFrame((state) => {
    const bot = botRef.current;
    if (!bot) return;
    const t = state.clock.elapsedTime * 0.55;
    const x = Math.sin(t) * 1.95;
    const z = -0.35 + Math.cos(t * 2) * 1.15;
    const vx = 1.95 * Math.cos(t);
    const vz = -2.3 * Math.sin(t * 2);
    bot.position.set(x, 0.22, z);
    bot.rotation.y = Math.atan2(vx, vz);
  });

  return (
    <group ref={botRef} position={[0, 0.22, -0.35]}>
      <mesh>
        <cylinderGeometry args={[0.28, 0.3, 0.08, 16]} />
        <meshStandardMaterial color="#0f172a" roughness={0.28} metalness={0.72} />
      </mesh>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.17, 0.22, 18]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} />
      </mesh>
    </group>
  );
}

const BALL_COLORS = ["#f8fafc", "#eab308", "#2563eb", "#dc2626", "#7c3aed", "#ea580c", "#16a34a", "#0f172a"];

function BilliardTable({ position = [4.0, 0.18, -0.4] }) {
  const ballsRef = useRef();

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const coords = [
      [-0.55, 0],
      [0.32, 0],
      [0.42, -0.06],
      [0.42, 0.06],
      [0.52, -0.12],
      [0.52, 0],
      [0.52, 0.12],
    ];
    coords.forEach(([bx, bz], i) => {
      dummy.position.set(bx, 0.72, bz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ballsRef.current?.setMatrixAt(i, dummy.matrix);
      ballsRef.current?.setColorAt(i, col.set(BALL_COLORS[i % BALL_COLORS.length]));
    });
    if (ballsRef.current) {
      ballsRef.current.instanceMatrix.needsUpdate = true;
      if (ballsRef.current.instanceColor) ballsRef.current.instanceColor.needsUpdate = true;
    }
  }, []);

  return (
    <group position={position}>
      {/* Walnut frame legs */}
      {[
        [-0.95, -0.45],
        [0.95, -0.45],
        [-0.95, 0.45],
        [0.95, 0.45],
      ].map(([lx, lz], i) => (
        <mesh key={i} position={[lx, 0.32, lz]} material={SHARED_MATERIALS.bookshelfWood}>
          <boxGeometry args={[0.1, 0.64, 0.1]} />
        </mesh>
      ))}
      {/* Walnut body & rails */}
      <mesh position={[0, 0.62, 0]} material={SHARED_MATERIALS.bookshelfWood} castShadow>
        <boxGeometry args={[2.25, 0.14, 1.25]} />
      </mesh>
      {/* Emerald tournament felt */}
      <mesh position={[0, 0.695, 0]} material={SHARED_MATERIALS.billiardFelt}>
        <boxGeometry args={[2.02, 0.02, 1.02]} />
      </mesh>
      {/*Cue stick resting diagonally */}
      <mesh position={[-0.25, 0.72, 0.46]} rotation={[0, 0.08, Math.PI / 2]} material={SHARED_MATERIALS.deskWood}>
        <cylinderGeometry args={[0.015, 0.024, 1.35, 6]} />
      </mesh>
      <instancedMesh ref={ballsRef} args={[null, null, 7]}>
        <sphereGeometry args={[0.042, 8, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.2} metalness={0.1} />
      </instancedMesh>
    </group>
  );
}

function CafeLoungeInterior({ meta, backZ, doorSign, rugMat }) {
  return (
    <group>
      {/* Warm lounge accent rug */}
      <mesh position={[0, 0.19, -0.35]} rotation={[-Math.PI / 2, 0, 0]} material={rugMat} receiveShadow>
        <planeGeometry args={[meta.width - 2.6, 5.8]} />
      </mesh>

      {/* Industrial brick back wall & illuminated menu screen behind coffee bar */}
      <mesh position={[0, 1.24, backZ - doorSign * 0.08]} material={SHARED_MATERIALS.loftBrickWall}>
        <boxGeometry args={[meta.width - 1.0, 2.1, 0.16]} />
      </mesh>
      <mesh position={[0, 1.72, backZ + doorSign * 0.02]} rotation={[0, doorSign > 0 ? 0 : Math.PI, 0]} material={getDashboardMaterial("Кафе", "#f59e0b")}>
        <planeGeometry args={[3.4, 0.95]} />
      </mesh>

      {/* Mini-kitchen / Coffee bar counter (barista stands behind at z=+4.45) */}
      <mesh position={[0, 0.58, 3.45]} material={SHARED_MATERIALS.bookshelfWood} castShadow>
        <boxGeometry args={[5.8, 0.92, 0.85]} />
      </mesh>
      <mesh position={[0, 1.06, 3.45]} material={SHARED_MATERIALS.marbleTable}>
        <boxGeometry args={[5.95, 0.08, 0.96]} />
      </mesh>
      <mesh position={[-1.4, 1.32, 3.45]} material={SHARED_MATERIALS.brassMetal}>
        <boxGeometry args={[1.05, 0.44, 0.5]} />
      </mesh>
      <mesh position={[1.4, 1.28, 3.45]}>
        <boxGeometry args={[1.4, 0.38, 0.55]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.55} />
      </mesh>

      {/* Left Lounge Zone: plush L-sofa, coffee table, accent armchairs */}
      <group position={[-4.0, 0.18, -0.4]}>
        <mesh position={[-1.05, 0.24, 0]} material={SHARED_MATERIALS.loungeSofa} castShadow>
          <boxGeometry args={[0.72, 0.44, 2.0]} />
        </mesh>
        <mesh position={[-1.34, 0.54, 0]} material={SHARED_MATERIALS.loungeSofa}>
          <boxGeometry args={[0.16, 0.48, 2.0]} />
        </mesh>
        <mesh position={[0.05, 0.24, 0]} material={SHARED_MATERIALS.deskWood}>
          <boxGeometry args={[0.75, 0.36, 1.1]} />
        </mesh>
        <mesh position={[1.0, 0.24, -0.45]} material={SHARED_MATERIALS.loungeSofa}>
          <boxGeometry args={[0.58, 0.42, 0.58]} />
        </mesh>
        <mesh position={[1.0, 0.24, 0.45]} material={SHARED_MATERIALS.loungeSofa}>
          <boxGeometry args={[0.58, 0.42, 0.58]} />
        </mesh>
      </group>

      {/* Billiard Table on right lounge flank */}
      <BilliardTable position={[4.0, 0.18, -0.4]} />

      {/* Autonomous gliding robot vacuum */}
      <RobotVacuum />

      <InstancedLoftPlants width={meta.width} depth={meta.depth} isAcademy={false} />
      <InstancedLoftPendants isCafe />
      <InstancedCafeTables stations={meta.stations.slice(1)} />
    </group>
  );
}

function WallDashboard({ name, color, backZ, doorSign, width }) {
  const dashMat = useMemo(() => getDashboardMaterial(name, color), [name, color]);
  const w = name === "Академия" ? 3.8 : 4.6;
  const h = name === "Академия" ? 1.35 : 1.75;
  const x = name === "Академия" ? -(width / 2 - 2.6) : 0;
  const y = 1.52;
  const z = backZ + doorSign * 0.14;

  return (
    <group position={[x, y, z]} rotation={[0, doorSign > 0 ? 0 : Math.PI, 0]}>
      <mesh material={SHARED_MATERIALS.blackMetalFrame}>
        <boxGeometry args={[w + 0.18, h + 0.18, 0.08]} />
      </mesh>
      <mesh position={[0, 0, 0.05]} material={dashMat}>
        <planeGeometry args={[w, h]} />
      </mesh>
    </group>
  );
}

function DepartmentInterior({ name, color, doorSign, academy }) {
  const monitorMat = useMemo(() => getMonitorMaterial(color), [color]);
  const rugMat = useMemo(() => getRugMaterial(color), [color]);
  const meta = PARIS_BUILDINGS[name] || PARIS_BUILDINGS["Академия"];
  const backZ = -doorSign * (meta.depth / 2 - 0.52);

  if (name === "Кафе") {
    return <CafeLoungeInterior meta={meta} backZ={backZ} doorSign={doorSign} rugMat={rugMat} />;
  }

  const useBrick = name === "Разработка" || name === "Контент-Завод";
  const accentWallMat = useBrick ? SHARED_MATERIALS.loftBrickWall : SHARED_MATERIALS.loftPlasterWall;

  if (name === "Академия") {
    return (
      <group>
        <mesh position={[0, 0.19, 2.8]} rotation={[-Math.PI / 2, 0, 0]} material={rugMat} receiveShadow>
          <planeGeometry args={[meta.width - 2.6, 2.8]} />
        </mesh>
        {/* Accent loft wall behind Academy stands */}
        <mesh position={[0, 1.24, backZ - doorSign * 0.08]} material={accentWallMat}>
          <boxGeometry args={[meta.width - 1.0, 2.1, 0.16]} />
        </mesh>
        <WallDashboard name={name} color={color} backZ={backZ} doorSign={doorSign} width={meta.width} />
        <LoftGlassPartitions width={meta.width} isAcademy />
        <InstancedLoftPlants width={meta.width} depth={meta.depth} isAcademy />
        <InstancedLoftPendants />
        <InstancedBookshelves width={meta.width} />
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
      {/* Exposed industrial brick or textured loft plaster accent wall */}
      <mesh position={[0, 1.28, backZ - doorSign * 0.08]} material={accentWallMat}>
        <boxGeometry args={[meta.width - 1.0, 2.2, 0.16]} />
      </mesh>
      <WallDashboard name={name} color={color} backZ={backZ} doorSign={doorSign} width={meta.width} />
      <LoftGlassPartitions width={meta.width} isAcademy={false} />
      <InstancedLoftPlants width={meta.width} depth={meta.depth} isAcademy={false} />
      <InstancedLoftPendants />
      <InstancedBookshelves width={meta.width} />
      {name === "Разработка" && <DevServerRacks backZ={backZ} doorSign={doorSign} />}
      <InstancedDesks stations={meta.stations} monitorMat={monitorMat} />
    </group>
  );
}

/**
 * High-rise glass-and-steel district office skyscraper with permanent cutaway working floor
 * and smooth animated upper-tower cutaway reveal.
 */
export default function HaussmannBuilding({
  building,
  isCutaway = false,
  academy = null,
  onSelectBuilding,
}) {
  const meta = PARIS_BUILDINGS[building.name] || PARIS_BUILDINGS["Академия"];
  const profile = TOWER_PROFILES[building.name] || TOWER_PROFILES["Академия"];
  const width = meta.width;
  const depth = meta.depth;
  const doorSign = meta.bank === "north" ? 1 : -1;
  const wallWingWidth = (width - 3.6) / 2;
  const neonColor = getCyberAccent(building.name, building.color);
  const accentMat = useMemo(() => getNeonMaterial(profile.accent), [profile.accent]);

  const baseY = 1.42;
  const upperSpan = profile.totalH - baseY;
  const shaftH = upperSpan * 0.64;
  const tier2H = upperSpan * 0.23;
  const crownH = upperSpan * 0.13;
  const shaftTop = baseY + shaftH;
  const tier2Top = shaftTop + tier2H;
  const crownTop = tier2Top + crownH;

  const t2W = width * profile.tier2Scale[0];
  const t2D = depth * profile.tier2Scale[1];
  const [t2X, t2Z] = profile.tier2Offset;

  const cW = width * profile.crownScale[0];
  const cD = depth * profile.crownScale[1];
  const [cX, cZ] = profile.crownOffset;

  const upperRef = useRef();

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const grp = upperRef.current;
    if (!grp) return;

    const targetY = isCutaway ? 18 : 0;
    const targetScale = isCutaway ? 0.01 : 1;
    if (!isCutaway && !grp.visible) {
      grp.visible = true;
    }

    grp.position.y = THREE.MathUtils.lerp(grp.position.y, targetY, dt * 7.5);
    const s = THREE.MathUtils.lerp(grp.scale.y, targetScale, dt * 7.5);
    grp.scale.set(1, Math.max(0.01, s), 1);

    if (isCutaway && s < 0.06) {
      grp.visible = false;
    }
  });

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
      {/* Basalt corporate plaza plinth */}
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[width + 1.4, 0.16, depth + 1.4]} />
        <meshStandardMaterial color="#273449" roughness={0.52} metalness={0.4} />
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

      {/* Tinted corporate ground-floor lobby glass & transom light strips */}
      {[-1, 1].map((side) => (
        <group
          key={`shop-${side}`}
          position={[side * (width / 2 - wallWingWidth / 2), 0.82, doorSign * (depth / 2 + 0.02)]}
        >
          <mesh material={SHARED_MATERIALS.windowGlass}>
            <boxGeometry args={[Math.max(1.2, wallWingWidth - 1.1), 0.72, 0.08]} />
          </mesh>
          <mesh position={[0, 0.41, doorSign * 0.02]} material={accentMat}>
            <boxGeometry args={[Math.max(1.2, wallWingWidth - 1.0), 0.06, 0.06]} />
          </mesh>
        </group>
      ))}

      <DepartmentInterior
        name={building.name}
        color={neonColor}
        doorSign={doorSign}
        academy={building.name === "Академия" ? academy : null}
      />

      {building.name === "Кафе" && <CafeTerrace />}

      <group ref={upperRef}>
        {/* Main multi-story glass curtain-wall shaft */}
        <mesh
          position={[0, baseY + shaftH / 2, 0]}
          material={SHARED_MATERIALS.skyscraperFacade}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[width, shaftH, depth]} />
        </mesh>

        {/* Vertical dark-steel structural corner piers */}
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz], idx) => (
          <mesh
            key={`col-${idx}`}
            position={[sx * (width / 2 - 0.12), baseY + shaftH / 2, sz * (depth / 2 - 0.12)]}
            material={SHARED_MATERIALS.steelDark}
          >
            <boxGeometry args={[0.38, shaftH + 0.08, 0.38]} />
          </mesh>
        ))}

        {/* Horizontal steel spandrel belt courses */}
        <mesh position={[0, baseY + 0.04, 0]} material={SHARED_MATERIALS.steelTrim}>
          <boxGeometry args={[width + 0.32, 0.24, depth + 0.32]} />
        </mesh>
        <mesh position={[0, baseY + shaftH * 0.5, 0]} material={SHARED_MATERIALS.steelTrim}>
          <boxGeometry args={[width + 0.18, 0.18, depth + 0.18]} />
        </mesh>
        <mesh position={[0, shaftTop, 0]} material={SHARED_MATERIALS.steelTrim}>
          <boxGeometry args={[width + 0.34, 0.3, depth + 0.34]} />
        </mesh>
        <mesh position={[0, shaftTop + 0.16, 0]} material={accentMat}>
          <boxGeometry args={[width + 0.42, 0.11, depth + 0.42]} />
        </mesh>

        {/* Restrained thin vertical architectural edge light lines */}
        {[-1, 1].map((sx) => (
          <mesh
            key={`edge-${sx}`}
            position={[sx * (width / 2 + 0.03), baseY + shaftH / 2, doorSign * (depth / 2 + 0.03)]}
            material={accentMat}
          >
            <boxGeometry args={[0.09, shaftH - 0.35, 0.09]} />
          </mesh>
        ))}

        {/* Corporate steel-and-glass entrance portal & canopy */}
        <group position={[0, 1.15, doorSign * (depth / 2 + 0.08)]}>
          <mesh position={[-1.85, 0, 0]} material={SHARED_MATERIALS.steelDark}>
            <boxGeometry args={[0.32, 2.1, 0.24]} />
          </mesh>
          <mesh position={[1.85, 0, 0]} material={SHARED_MATERIALS.steelDark}>
            <boxGeometry args={[0.32, 2.1, 0.24]} />
          </mesh>
          <mesh position={[0, 1.08, doorSign * 0.65]} material={SHARED_MATERIALS.steelDark} castShadow>
            <boxGeometry args={[4.6, 0.14, 1.7]} />
          </mesh>
          <mesh position={[0, 1.12, doorSign * 0.65]} material={SHARED_MATERIALS.windowGlass}>
            <boxGeometry args={[4.2, 0.08, 1.4]} />
          </mesh>
          <mesh position={[0, 1.12, doorSign * 1.5]} material={accentMat}>
            <boxGeometry args={[4.6, 0.05, 0.05]} />
          </mesh>
        </group>

        {/* Stepped setback tier 2 */}
        <mesh
          position={[t2X, shaftTop + tier2H / 2, t2Z]}
          material={SHARED_MATERIALS.skyscraperFacade}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[t2W, tier2H, t2D]} />
        </mesh>
        <mesh position={[t2X, tier2Top, t2Z]} material={SHARED_MATERIALS.steelTrim}>
          <boxGeometry args={[t2W + 0.28, 0.24, t2D + 0.28]} />
        </mesh>
        <mesh position={[t2X, tier2Top + 0.14, t2Z]} material={accentMat}>
          <boxGeometry args={[t2W + 0.34, 0.11, t2D + 0.34]} />
        </mesh>

        {/* Mechanical penthouse / architectural crown tier 3 */}
        <mesh
          position={[cX, tier2Top + crownH / 2, cZ]}
          material={SHARED_MATERIALS.steelDark}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[cW, crownH, cD]} />
        </mesh>
        <mesh position={[cX, crownTop - 0.18, cZ]} material={accentMat}>
          <boxGeometry args={[cW + 0.14, 0.12, cD + 0.14]} />
        </mesh>

        {/* Rooftop spire antennas & aviation beacons */}
        {profile.antennas.map((ant, idx) => (
          <group key={`ant-${idx}`} position={[cX + ant.x, crownTop, cZ + ant.z]}>
            <mesh position={[0, 0.22, 0]} material={SHARED_MATERIALS.steelTrim}>
              <boxGeometry args={[0.32, 0.44, 0.32]} />
            </mesh>
            <mesh position={[0, ant.h / 2, 0]} material={SHARED_MATERIALS.steelTrim}>
              <cylinderGeometry args={[0.04, 0.1, ant.h, 8]} />
            </mesh>
            <mesh position={[0, ant.h, 0]} material={ant.mat}>
              <sphereGeometry args={[0.11, 8, 8]} />
            </mesh>
          </group>
        ))}
      </group>

      <ParisSign3D
        position={[0, profile.totalH + 2.2, 0]}
        title={signTitle}
        subtitle={`Агентов: ${building.total_agents ?? 7} (${building.active_agents ?? 0} акт.)`}
        color={neonColor}
        hidden={isCutaway}
      />
    </group>
  );
}
