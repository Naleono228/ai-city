import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { buildParisRoute, getAgentTarget } from "../scene/pathfinding";
import {
  AGENT_HAIR_COLORS,
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
} from "../scene/sharedAssets";

const MAX_AGENTS = 48;

function shortestAngleDiff(current, target) {
  let diff = (target - current + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/**
 * Instanced 3D crowd renderer for 35+ Parisian AI City agents at 60+ FPS.
 */
export default function AgentFigures({
  agents = [],
  speed = 1,
  paused = false,
  selectedAgentId,
  onSelectAgent,
  agentPositionsRef,
}) {
  const agentsRef = useRef(agents);
  agentsRef.current = agents;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const selectedRef = useRef(selectedAgentId);
  selectedRef.current = selectedAgentId;

  const navMapRef = useRef(new Map());

  const shadowRef = useRef();
  const haloRef = useRef();
  const legsRef = useRef();
  const torsoRef = useRef();
  const collarRef = useRef();
  const armsRef = useRef();
  const headRef = useRef();
  const hairRef = useRef();
  const badgeRef = useRef();
  const hitRef = useRef();

  const materials = useMemo(() => {
    return {
      halo: new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      }),
      jacket: new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.58,
        metalness: 0.08,
      }),
      hair: new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.75,
        metalness: 0.05,
      }),
      badge: new THREE.MeshBasicMaterial({
        color: "#ffffff",
        toneMapped: false,
      }),
      hit: new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
      }),
    };
  }, []);

  const hitBoxGeo = useMemo(() => new THREE.BoxGeometry(0.7, 1.8, 0.7), []);

  const tmps = useMemo(
    () => ({
      root: new THREE.Matrix4(),
      local: new THREE.Matrix4(),
      out: new THREE.Matrix4(),
      pivot: new THREE.Matrix4(),
      rotX: new THREE.Matrix4(),
      off: new THREE.Matrix4(),
      quat: new THREE.Quaternion(),
      euler: new THREE.Euler(),
      pos: new THREE.Vector3(),
      scale: new THREE.Vector3(1, 1, 1),
      color: new THREE.Color(),
    }),
    []
  );

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
      hitBoxGeo.dispose();
    };
  }, [materials, hitBoxGeo]);

  useLayoutEffect(() => {
    if (hitRef.current) {
      hitRef.current.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);
      hitRef.current.computeBoundingSphere = () => {};
    }
  }, []);

  const colorKey = useMemo(
    () =>
      agents
        .map((a) => `${a.id}:${a.status}:${a.color || ""}:${a.id === selectedAgentId ? 1 : 0}`)
        .join("|"),
    [agents, selectedAgentId]
  );

  useLayoutEffect(() => {
    const count = Math.min(agents.length, MAX_AGENTS);
    const meshes = [
      shadowRef.current,
      haloRef.current,
      torsoRef.current,
      collarRef.current,
      headRef.current,
      hairRef.current,
      badgeRef.current,
      hitRef.current,
    ];
    meshes.forEach((m) => {
      if (m) m.count = count;
    });
    if (legsRef.current) legsRef.current.count = count * 2;
    if (armsRef.current) armsRef.current.count = count * 2;

    const c = tmps.color;
    for (let i = 0; i < count; i += 1) {
      const ag = agents[i];
      const baseColor = ag.color || "#2563eb";
      const statusColor =
        ag.status === "learning"
          ? "#0ea5e9"
          : ag.status === "working"
            ? "#f59e0b"
            : baseColor;
      const haloColor = ag.id === selectedAgentId ? "#0f172a" : statusColor;

      if (torsoRef.current) {
        c.set(baseColor);
        torsoRef.current.setColorAt(i, c);
      }
      if (armsRef.current) {
        c.set(baseColor);
        armsRef.current.setColorAt(i * 2, c);
        armsRef.current.setColorAt(i * 2 + 1, c);
      }
      if (hairRef.current) {
        c.set(AGENT_HAIR_COLORS[ag.id % AGENT_HAIR_COLORS.length]);
        hairRef.current.setColorAt(i, c);
      }
      if (haloRef.current) {
        c.set(haloColor);
        haloRef.current.setColorAt(i, c);
      }
      if (badgeRef.current) {
        c.set(statusColor);
        badgeRef.current.setColorAt(i, c);
      }
    }
    [torsoRef.current, armsRef.current, hairRef.current, haloRef.current, badgeRef.current].forEach(
      (m) => {
        if (m && m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    );
  }, [agents, colorKey, selectedAgentId, tmps]);

  useFrame((state, delta) => {
    const list = agentsRef.current;
    const count = Math.min(list.length, MAX_AGENTS);
    if (count === 0) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const spd = speedRef.current;
    const isPaused = pausedRef.current;
    const selId = selectedRef.current;
    const navMap = navMapRef.current;
    const { root, local, out, pivot, rotX, off, quat, euler, pos, scale } = tmps;

    for (let i = 0; i < count; i += 1) {
      const agent = list[i];
      const target = getAgentTarget(agent);
      let nav = navMap.get(agent.id);
      if (!nav) {
        nav = {
          x: target.x,
          z: target.z,
          rotY: 0,
          walkPhase: agent.id * 0.65,
          seated: Boolean(target.seated),
          seatBlend: target.seated ? 1 : 0,
          currentBuildingName: target.buildingName,
          lastTargetKey: target.key,
          route: [],
          routeIndex: 0,
          lookAtX: target.lookAtX,
          lookAtZ: target.lookAtZ,
        };
        navMap.set(agent.id, nav);
      }

      if (target.key !== nav.lastTargetKey) {
        nav.route = buildParisRoute(
          { x: nav.x, z: nav.z },
          nav.currentBuildingName,
          target.buildingName,
          target
        );
        nav.routeIndex = 0;
        nav.lastTargetKey = target.key;
        nav.currentBuildingName = target.buildingName;
        nav.seated = Boolean(target.seated);
        nav.lookAtX = target.lookAtX;
        nav.lookAtZ = target.lookAtZ;
      }

      let moving = false;
      if (!isPaused && nav.routeIndex < nav.route.length) {
        const wp = nav.route[nav.routeIndex];
        const dx = wp.x - nav.x;
        const dz = wp.z - nav.z;
        const dist = Math.hypot(dx, dz);

        if (dist <= 0.12) {
          nav.x = wp.x;
          nav.z = wp.z;
          nav.routeIndex += 1;
        } else {
          const moveSpeed = 12.5 * Math.max(1, spd);
          const step = Math.min(dist, moveSpeed * dt);
          nav.x += (dx / dist) * step;
          nav.z += (dz / dist) * step;

          const desiredRot = Math.atan2(dx, dz);
          nav.rotY += shortestAngleDiff(nav.rotY, desiredRot) * Math.min(1, dt * 14);
          moving = true;
          nav.walkPhase += dt * (13 * Math.min(2.2, Math.max(1, spd * 0.65)));
        }
      } else {
        const lookDx = nav.lookAtX - nav.x;
        const lookDz = nav.lookAtZ - nav.z;
        if (Math.hypot(lookDx, lookDz) > 0.1) {
          const desiredRot = Math.atan2(lookDx, lookDz);
          nav.rotY += shortestAngleDiff(nav.rotY, desiredRot) * Math.min(1, dt * 6);
        }
      }

      const shouldSit = !moving && nav.seated;
      nav.seatBlend = THREE.MathUtils.lerp(nav.seatBlend, shouldSit ? 1 : 0, Math.min(1, dt * 8));
      const seatDrop = nav.seatBlend * 0.16;

      if (agentPositionsRef?.current) {
        agentPositionsRef.current.set(agent.id, {
          x: nav.x,
          y: 0.2 - seatDrop,
          z: nav.z,
          buildingId: agent.target_building_id || agent.building_id,
        });
      }

      // Compose root matrix (stays on floor Y=0.18 so ground shadow/halo never sink)
      euler.set(0, nav.rotY, 0);
      quat.setFromEuler(euler);
      root.compose(pos.set(nav.x, 0.18, nav.z), quat, scale.set(1, 1, 1));

      const bobY = moving
        ? Math.abs(Math.sin(nav.walkPhase)) * 0.09
        : Math.sin(t * 2.2 + agent.id) * 0.02 * (1 - nav.seatBlend * 0.6);

      // Contact shadow disc
      euler.set(-Math.PI / 2, 0, 0);
      quat.setFromEuler(euler);
      local.compose(pos.set(0, 0.02, 0), quat, scale.set(1, 1, 1));
      out.copy(root).multiply(local);
      shadowRef.current?.setMatrixAt(i, out);

      // Ground halo
      const haloScale = agent.id === selId ? 1.25 : 1.0;
      local.compose(pos.set(0, 0.03, 0), quat, scale.set(haloScale, haloScale, 1));
      out.copy(root).multiply(local);
      haloRef.current?.setMatrixAt(i, out);

      // Torso, collar, head, hair, hit proxy (lowered to chair seat when seated)
      quat.identity();
      local.compose(pos.set(0, 0.68 + bobY - seatDrop, 0), quat, scale.set(1, 1, 1));
      out.copy(root).multiply(local);
      torsoRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.93 + bobY - seatDrop, 0), quat, scale);
      out.copy(root).multiply(local);
      collarRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 1.12 + bobY - seatDrop, 0), quat, scale);
      out.copy(root).multiply(local);
      headRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 1.14 + bobY - seatDrop, -0.02), quat, scale);
      out.copy(root).multiply(local);
      hairRef.current?.setMatrixAt(i, out);

      local.compose(pos.set(0, 0.9 - seatDrop, 0), quat, scale);
      out.copy(root).multiply(local);
      hitRef.current?.setMatrixAt(i, out);

      // Legs (bent forward onto chair when seated, swinging when walking)
      const legSwing = moving ? Math.sin(nav.walkPhase) * 0.58 : 0;
      const leftLegRot = THREE.MathUtils.lerp(legSwing, -1.25, nav.seatBlend);
      const rightLegRot = THREE.MathUtils.lerp(-legSwing, -1.25, nav.seatBlend);
      off.makeTranslation(0, -0.18, 0);

      pivot.makeTranslation(-0.1, 0.38 + bobY - seatDrop, 0);
      rotX.makeRotationX(leftLegRot);
      out.copy(root).multiply(pivot).multiply(rotX).multiply(off);
      legsRef.current?.setMatrixAt(i * 2, out);

      pivot.makeTranslation(0.1, 0.38 + bobY - seatDrop, 0);
      rotX.makeRotationX(rightLegRot);
      out.copy(root).multiply(pivot).multiply(rotX).multiply(off);
      legsRef.current?.setMatrixAt(i * 2 + 1, out);

      // Arms (left, right): swing along body when walking, relax at sides when idle standing,
      // reach forward to keyboard level with subtle typing motion when seated at desk
      const walkArm = moving ? Math.sin(nav.walkPhase) * 0.48 : 0;
      const typeSpeed = agent.status === "working" ? 14 : 5;
      const typeAmp = agent.status === "working" ? 0.12 : 0.05;
      const typeWave = Math.sin(t * typeSpeed + agent.id) * typeAmp;
      const leftArmRot = THREE.MathUtils.lerp(-walkArm, -1.26 + typeWave, nav.seatBlend);
      const rightArmRot = THREE.MathUtils.lerp(walkArm, -1.26 - typeWave, nav.seatBlend);
      const armReachZ = 0.05 * nav.seatBlend;
      off.makeTranslation(0, -0.16, 0);

      pivot.makeTranslation(-0.27, 0.88 + bobY - seatDrop, armReachZ);
      rotX.makeRotationX(leftArmRot);
      out.copy(root).multiply(pivot).multiply(rotX).multiply(off);
      armsRef.current?.setMatrixAt(i * 2, out);

      pivot.makeTranslation(0.27, 0.88 + bobY - seatDrop, armReachZ);
      rotX.makeRotationX(rightArmRot);
      out.copy(root).multiply(pivot).multiply(rotX).multiply(off);
      armsRef.current?.setMatrixAt(i * 2 + 1, out);

      // Active badge
      if (agent.status === "idle") {
        local.compose(pos.set(0, 1.66 - seatDrop, 0), quat, scale.set(0, 0, 0));
      } else {
        euler.set(0, t * 2.0 + agent.id, 0);
        quat.setFromEuler(euler);
        local.compose(
          pos.set(0, 1.66 - seatDrop + Math.sin(t * 3 + agent.id) * 0.05, 0),
          quat,
          scale.set(1, 1, 1)
        );
      }
      out.copy(root).multiply(local);
      badgeRef.current?.setMatrixAt(i, out);
    }

    [
      shadowRef.current,
      haloRef.current,
      legsRef.current,
      torsoRef.current,
      collarRef.current,
      armsRef.current,
      headRef.current,
      hairRef.current,
      badgeRef.current,
      hitRef.current,
    ].forEach((m) => {
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <group>
      <instancedMesh
        ref={shadowRef}
        args={[SHARED_GEOMETRIES.agentShadowDisc, SHARED_MATERIALS.contactShadow, MAX_AGENTS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={haloRef}
        args={[SHARED_GEOMETRIES.agentHalo, materials.halo, MAX_AGENTS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={legsRef}
        args={[SHARED_GEOMETRIES.agentLeg, SHARED_MATERIALS.agentPants, MAX_AGENTS * 2]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={torsoRef}
        args={[SHARED_GEOMETRIES.agentTorso, materials.jacket, MAX_AGENTS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={collarRef}
        args={[SHARED_GEOMETRIES.agentCollar, SHARED_MATERIALS.agentCollar, MAX_AGENTS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={armsRef}
        args={[SHARED_GEOMETRIES.agentArm, materials.jacket, MAX_AGENTS * 2]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={headRef}
        args={[SHARED_GEOMETRIES.agentHead, SHARED_MATERIALS.agentSkin, MAX_AGENTS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={hairRef}
        args={[SHARED_GEOMETRIES.agentHairCap, materials.hair, MAX_AGENTS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={badgeRef}
        args={[SHARED_GEOMETRIES.agentBadge, materials.badge, MAX_AGENTS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={hitRef}
        args={[hitBoxGeo, materials.hit, MAX_AGENTS]}
        frustumCulled={false}
        onClick={(e) => {
          if (e.delta > 5) return;
          e.stopPropagation();
          const ag = agentsRef.current[e.instanceId];
          if (ag) onSelectAgent?.(ag);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      />
    </group>
  );
}
