import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PARIS_BUILDINGS } from "../scene/pathfinding";

const MAX_PULSES = 16;
const TRAIL_LEN = 6;
const TOTAL_INSTANCES = MAX_PULSES * TRAIL_LEN;
const PULSE_DURATION = 1.6;

function resolveAnchor(agentId, buildingName, agentPositionsRef) {
  if (agentId != null) {
    const pos = agentPositionsRef?.current?.get(agentId);
    if (pos) {
      return new THREE.Vector3(pos.x, 1.7, pos.z);
    }
  }
  if (buildingName === "Мэрия") {
    return new THREE.Vector3(0, 12.5, 0);
  }
  const b = PARIS_BUILDINGS[buildingName];
  if (b) {
    return new THREE.Vector3(b.x, 2.5, b.z);
  }
  return new THREE.Vector3(0, 4.0, 0);
}

/**
 * Renders smooth glowing quadratic-Bezier trail pulses between agents and buildings on handoffs.
 */
export default function HandoffPulses({ handoffs = [], agentPositionsRef }) {
  const meshRef = useRef();
  const seededRef = useRef(false);
  const seenIdsRef = useRef(new Set());
  const activePulsesRef = useRef([]);

  const sphereGeo = useMemo(() => new THREE.SphereGeometry(0.32, 8, 6), []);
  const pulseMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.95,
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
    };
  }, [sphereGeo, pulseMat]);

  useEffect(() => {
    if (!seededRef.current) {
      seededRef.current = true;
      handoffs.forEach((h) => seenIdsRef.current.add(h.id));
      return;
    }

    for (const h of handoffs) {
      if (seenIdsRef.current.has(h.id)) continue;
      seenIdsRef.current.add(h.id);
      if (seenIdsRef.current.size > 200) {
        const first = seenIdsRef.current.values().next().value;
        seenIdsRef.current.delete(first);
      }

      const from = resolveAnchor(h.from_agent_id, h.from_building, agentPositionsRef);
      const to = resolveAnchor(h.to_agent_id, h.to_building, agentPositionsRef);
      const dist = from.distanceTo(to);
      const ctrl = from
        .clone()
        .add(to)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(0, 4.0 + dist * 0.15, 0));

      const pulses = activePulsesRef.current;
      if (pulses.length >= MAX_PULSES) {
        pulses.shift();
      }
      pulses.push({
        from,
        ctrl,
        to,
        color: new THREE.Color(h.color || "#f5c542"),
        age: 0,
      });
    }
  }, [handoffs, agentPositionsRef]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const dt = Math.min(delta, 0.05);
    const pulses = activePulsesRef.current;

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

        const s = (1 - j / TRAIL_LEN) * (0.6 + 0.4 * Math.sin(Math.PI * k));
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
    <instancedMesh
      ref={meshRef}
      args={[sphereGeo, pulseMat, TOTAL_INSTANCES]}
      frustumCulled={false}
    />
  );
}
