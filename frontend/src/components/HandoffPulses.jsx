import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PARIS_BUILDINGS } from "../scene/pathfinding";
import { getCyberAccent } from "../scene/sharedAssets";
import { getTowerCrownY } from "./HaussmannBuilding";
import { MAYOR_CORE_POS } from "./MayorStatue";

const MAX_PULSES = 18;
const TRAIL_LEN = 6;
const TOTAL_INSTANCES = MAX_PULSES * TRAIL_LEN;
const PULSE_DURATION = 1.65;

function resolveAnchor(agentId, buildingName, agentPositionsRef) {
  if (agentId != null) {
    const pos = agentPositionsRef?.current?.get(agentId);
    if (pos) {
      return new THREE.Vector3(pos.x, 1.7, pos.z);
    }
  }
  if (buildingName === "Мэрия" || !buildingName) {
    return MAYOR_CORE_POS.clone();
  }
  const b = PARIS_BUILDINGS[buildingName];
  if (b) {
    return new THREE.Vector3(b.x, getTowerCrownY(buildingName), b.z);
  }
  return MAYOR_CORE_POS.clone();
}

function makeArcCtrl(from, to, lift = 5.5) {
  const dist = from.distanceTo(to);
  return from
    .clone()
    .add(to)
    .multiplyScalar(0.5)
    .add(new THREE.Vector3(0, lift + dist * 0.14, 0));
}

/**
 * Persistent semi-transparent energy arcs from the Mayor Core (0, 35.0, 0) to all 5 skyscraper crowns
 * plus animated glowing data packets for handoffs, tasks, rules, and ambient telemetry.
 */
export default function HandoffPulses({
  handoffs = [],
  tasks = [],
  lessons = [],
  agentPositionsRef,
}) {
  const meshRef = useRef();
  const seededRef = useRef(false);
  const seenHandoffsRef = useRef(new Set());
  const seenTasksRef = useRef(new Map());
  const seenLessonsRef = useRef(new Set());
  const activePulsesRef = useRef([]);
  const ambientTimerRef = useRef(0);
  const ambientIndexRef = useRef(0);

  const energyArcs = useMemo(() => {
    return Object.entries(PARIS_BUILDINGS).map(([name, meta]) => {
      const to = new THREE.Vector3(meta.x, getTowerCrownY(name), meta.z);
      const ctrl = makeArcCtrl(MAYOR_CORE_POS, to, 4.5);
      const curve = new THREE.QuadraticBezierCurve3(MAYOR_CORE_POS.clone(), ctrl, to);
      const geo = new THREE.TubeGeometry(curve, 26, 0.06, 6, false);
      const color = getCyberAccent(name, meta.color);
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      return { name, to, ctrl, color, geo, mat };
    });
  }, []);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(0.34, 8, 6), []);
  const pulseMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );

  const tmps = useMemo(
    () => ({
      mat: new THREE.Matrix4(),
      pos: new THREE.Vector3(),
      quat: new THREE.Quaternion(),
      scale: new THREE.Vector3(),
      p0: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
    }),
    []
  );

  useEffect(() => {
    return () => {
      sphereGeo.dispose();
      pulseMat.dispose();
      energyArcs.forEach((arc) => {
        arc.geo.dispose();
        arc.mat.dispose();
      });
    };
  }, [sphereGeo, pulseMat, energyArcs]);

  const pushPulse = (from, ctrl, to, colorHex) => {
    const pulses = activePulsesRef.current;
    if (pulses.length >= MAX_PULSES) {
      pulses.shift();
    }
    pulses.push({
      from,
      ctrl,
      to,
      color: new THREE.Color(colorHex || "#22d3ee"),
      age: 0,
    });
  };

  useEffect(() => {
    if (!seededRef.current) {
      seededRef.current = true;
      handoffs.forEach((h) => seenHandoffsRef.current.add(h.id));
      tasks.forEach((t) => seenTasksRef.current.set(t.id, t.status));
      lessons.forEach((l) => seenLessonsRef.current.add(l.id));
      return;
    }

    for (const h of handoffs) {
      if (seenHandoffsRef.current.has(h.id)) continue;
      seenHandoffsRef.current.add(h.id);
      if (seenHandoffsRef.current.size > 200) {
        const first = seenHandoffsRef.current.values().next().value;
        seenHandoffsRef.current.delete(first);
      }
      const from = resolveAnchor(h.from_agent_id, h.from_building, agentPositionsRef);
      const to = resolveAnchor(h.to_agent_id, h.to_building, agentPositionsRef);
      const lift = h.from_building === "Мэрия" || h.to_building === "Мэрия" ? 4.5 : 4.0;
      const accent = h.color || getCyberAccent(h.to_building || h.from_building, "#22d3ee");
      pushPulse(from, makeArcCtrl(from, to, lift), to, accent);
    }

    for (const t of tasks) {
      const prevStatus = seenTasksRef.current.get(t.id);
      if (prevStatus === t.status) continue;
      seenTasksRef.current.set(t.id, t.status);
      const bName = t.building_name || "Академия";
      const meta = PARIS_BUILDINGS[bName];
      if (!meta) continue;
      const deptPos = new THREE.Vector3(meta.x, getTowerCrownY(bName), meta.z);
      const accent = getCyberAccent(bName);
      if (t.status === "done") {
        // Report travels from district back up to Mayor Core
        pushPulse(deptPos, makeArcCtrl(deptPos, MAYOR_CORE_POS, 4.5), MAYOR_CORE_POS.clone(), accent);
      } else if (prevStatus === undefined) {
        // New task dispatched from Mayor Core to district
        pushPulse(MAYOR_CORE_POS.clone(), makeArcCtrl(MAYOR_CORE_POS, deptPos, 4.5), deptPos, accent);
      }
    }

    for (const l of lessons) {
      if (seenLessonsRef.current.has(l.id)) continue;
      seenLessonsRef.current.add(l.id);
      const bName = l.building_name || l.category || "Академия";
      const meta = PARIS_BUILDINGS[bName] || PARIS_BUILDINGS["Академия"];
      const deptPos = new THREE.Vector3(meta.x, getTowerCrownY(bName), meta.z);
      const acadMeta = PARIS_BUILDINGS["Академия"];
      const acadPos = new THREE.Vector3(acadMeta.x, getTowerCrownY("Академия"), acadMeta.z);
      pushPulse(deptPos, makeArcCtrl(deptPos, acadPos, 4.5), acadPos, "#22d3ee");
    }
  }, [handoffs, tasks, lessons, agentPositionsRef]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);
    const pulses = activePulsesRef.current;

    // Gentle ambient neural pulse along one of the 5 Mayor arcs every ~4.2s
    ambientTimerRef.current += dt;
    if (ambientTimerRef.current >= 4.2 && energyArcs.length > 0) {
      ambientTimerRef.current = 0;
      const arc = energyArcs[ambientIndexRef.current % energyArcs.length];
      ambientIndexRef.current += 1;
      if (pulses.length < MAX_PULSES - 2) {
        pushPulse(MAYOR_CORE_POS.clone(), arc.ctrl.clone(), arc.to.clone(), arc.color);
      }
    }

    for (let i = pulses.length - 1; i >= 0; i -= 1) {
      pulses[i].age += dt;
      if (pulses[i].age >= PULSE_DURATION + TRAIL_LEN * 0.04) {
        pulses.splice(i, 1);
      }
    }

    const { mat, pos, quat, scale, p0, p1, p2 } = tmps;
    let needsColor = false;

    for (let pIdx = 0; pIdx < MAX_PULSES; pIdx += 1) {
      const pulse = pulses[pIdx];
      for (let j = 0; j < TRAIL_LEN; j += 1) {
        const instIdx = pIdx * TRAIL_LEN + j;
        if (!pulse) {
          mat.compose(pos.set(0, -50, 0), quat, scale.set(0, 0, 0));
          mesh.setMatrixAt(instIdx, mat);
          continue;
        }

        const k = pulse.age / PULSE_DURATION - j * 0.035;
        if (k <= 0 || k >= 1) {
          mat.compose(pos.set(0, -50, 0), quat, scale.set(0, 0, 0));
          mesh.setMatrixAt(instIdx, mat);
          continue;
        }

        const inv = 1 - k;
        p0.copy(pulse.from).multiplyScalar(inv * inv);
        p1.copy(pulse.ctrl).multiplyScalar(2 * inv * k);
        p2.copy(pulse.to).multiplyScalar(k * k);
        pos.copy(p0).add(p1).add(p2);

        const s = (1 - j / TRAIL_LEN) * (0.65 + 0.4 * Math.sin(Math.PI * k));
        mat.compose(pos, quat, scale.set(s, s, s));
        mesh.setMatrixAt(instIdx, mat);
        mesh.setColorAt(instIdx, pulse.color);
        needsColor = true;
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (needsColor && mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group>
      {energyArcs.map((arc) => (
        <mesh key={arc.name} geometry={arc.geo} material={arc.mat} />
      ))}
      <instancedMesh
        ref={meshRef}
        args={[sphereGeo, pulseMat, TOTAL_INSTANCES]}
        frustumCulled={false}
      />
    </group>
  );
}
