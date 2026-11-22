import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { buildParisRoute, getStationPosition } from "../scene/pathfinding";
import {
  AGENT_HAIR_MATERIALS,
  SHARED_GEOMETRIES,
  SHARED_MATERIALS,
  getAgentJacketMaterial,
} from "../scene/sharedAssets";

function shortestAngleDiff(current, target) {
  let diff = (target - current + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

function AgentFigure({
  agent,
  speed = 1,
  paused = false,
  isSelected,
  onSelect,
  agentPositionsRef,
}) {
  const groupRef = useRef();
  const bodyRef = useRef();
  const leftLegRef = useRef();
  const rightLegRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const badgeRef = useRef();

  const initialStation = getStationPosition(
    agent.target_building_name || agent.building_name,
    agent.station_index ?? 0
  );

  const navRef = useRef({
    x: initialStation.x,
    z: initialStation.z,
    rotY: 0,
    walkPhase: agent.id * 0.65,
    currentBuildingName: agent.target_building_name || agent.building_name,
    lastTargetKey: `${agent.target_building_name}:${agent.station_index}`,
    route: [],
    routeIndex: 0,
    lookAtX: initialStation.lookAtX,
    lookAtZ: initialStation.lookAtZ,
  });

  const jacketMat = getAgentJacketMaterial(agent.color || "#2563eb");
  const hairMat = AGENT_HAIR_MATERIALS[agent.id % AGENT_HAIR_MATERIALS.length];
  const statusColor =
    agent.status === "learning"
      ? "#0ea5e9"
      : agent.status === "working"
        ? "#f59e0b"
        : agent.color || "#2563eb";

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const nav = navRef.current;

    const targetBuildingName = agent.target_building_name || agent.building_name;
    const stationIdx = agent.station_index ?? 0;
    const targetKey = `${targetBuildingName}:${stationIdx}`;

    if (targetKey !== nav.lastTargetKey) {
      const station = getStationPosition(targetBuildingName, stationIdx);
      nav.route = buildParisRoute(
        { x: nav.x, z: nav.z },
        nav.currentBuildingName,
        targetBuildingName,
        stationIdx
      );
      nav.routeIndex = 0;
      nav.lastTargetKey = targetKey;
      nav.currentBuildingName = targetBuildingName;
      nav.lookAtX = station.lookAtX;
      nav.lookAtZ = station.lookAtZ;
    }

    let moving = false;
    if (!paused && nav.routeIndex < nav.route.length) {
      const wp = nav.route[nav.routeIndex];
      const dx = wp.x - nav.x;
      const dz = wp.z - nav.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= 0.12) {
        nav.x = wp.x;
        nav.z = wp.z;
        nav.routeIndex += 1;
      } else {
        const moveSpeed = 12.5 * Math.max(1, speed);
        const step = Math.min(dist, moveSpeed * dt);
        nav.x += (dx / dist) * step;
        nav.z += (dz / dist) * step;

        const desiredRot = Math.atan2(dx, dz);
        nav.rotY += shortestAngleDiff(nav.rotY, desiredRot) * Math.min(1, dt * 14);
        moving = true;
        nav.walkPhase += dt * (13 * Math.min(2.2, Math.max(1, speed * 0.65)));
      }
    } else {
      // Smoothly face station desk/hologram/table when stationed inside
      const lookDx = nav.lookAtX - nav.x;
      const lookDz = nav.lookAtZ - nav.z;
      if (Math.hypot(lookDx, lookDz) > 0.1) {
        const desiredRot = Math.atan2(lookDx, lookDz);
        nav.rotY += shortestAngleDiff(nav.rotY, desiredRot) * Math.min(1, dt * 6);
      }
    }

    if (groupRef.current) {
      groupRef.current.position.x = nav.x;
      groupRef.current.position.z = nav.z;
      groupRef.current.rotation.y = nav.rotY;
    }

    if (bodyRef.current) {
      bodyRef.current.position.y = moving
        ? Math.abs(Math.sin(nav.walkPhase)) * 0.09
        : Math.sin(t * 2.2 + agent.id) * 0.02;
    }

    if (leftLegRef.current && rightLegRef.current) {
      const swing = moving ? Math.sin(nav.walkPhase) * 0.58 : 0;
      leftLegRef.current.rotation.x = swing;
      rightLegRef.current.rotation.x = -swing;
    }

    if (leftArmRef.current && rightArmRef.current) {
      const armSwing = moving
        ? Math.sin(nav.walkPhase) * 0.45
        : agent.status === "working"
          ? -0.45 + Math.sin(t * 8 + agent.id) * 0.08
          : 0;
      leftArmRef.current.rotation.x = -armSwing;
      rightArmRef.current.rotation.x = moving ? armSwing : armSwing;
    }

    if (badgeRef.current) {
      badgeRef.current.rotation.y += dt * 2.0;
      badgeRef.current.position.y = 1.66 + Math.sin(t * 3 + agent.id) * 0.05;
    }

    if (agentPositionsRef?.current) {
      agentPositionsRef.current.set(agent.id, {
        x: nav.x,
        y: 0.2,
        z: nav.z,
        buildingId: agent.target_building_id || agent.building_id,
      });
    }
  });

  return (
    <group
      ref={groupRef}
      position={[navRef.current.x, 0.18, navRef.current.z]}
      onClick={(e) => {
        if (e.delta > 5) return;
        e.stopPropagation();
        onSelect?.(agent);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "auto";
      }}
    >
      {/* Contact shadow disc */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.02, 0]}
        geometry={SHARED_GEOMETRIES.agentShadowDisc}
        material={SHARED_MATERIALS.contactShadow}
      />

      {/* Ground selection / status halo */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.03, 0]}
        geometry={SHARED_GEOMETRIES.agentHalo}
      >
        <meshBasicMaterial
          color={isSelected ? "#0f172a" : statusColor}
          transparent
          opacity={isSelected ? 0.9 : agent.status === "idle" ? 0.35 : 0.85}
        />
      </mesh>

      <group ref={bodyRef}>
        {/* Legs */}
        <group ref={leftLegRef} position={[-0.1, 0.38, 0]}>
          <mesh
            geometry={SHARED_GEOMETRIES.agentLeg}
            material={SHARED_MATERIALS.agentPants}
            position={[0, -0.18, 0]}
            castShadow
          />
        </group>
        <group ref={rightLegRef} position={[0.1, 0.38, 0]}>
          <mesh
            geometry={SHARED_GEOMETRIES.agentLeg}
            material={SHARED_MATERIALS.agentPants}
            position={[0, -0.18, 0]}
            castShadow
          />
        </group>

        {/* Torso (department jacket color) + crisp collar */}
        <mesh
          geometry={SHARED_GEOMETRIES.agentTorso}
          material={jacketMat}
          position={[0, 0.68, 0]}
          castShadow
        />
        <mesh
          geometry={SHARED_GEOMETRIES.agentCollar}
          material={SHARED_MATERIALS.agentCollar}
          position={[0, 0.93, 0]}
        />

        {/* Arms */}
        <group ref={leftArmRef} position={[-0.27, 0.88, 0]}>
          <mesh
            geometry={SHARED_GEOMETRIES.agentArm}
            material={jacketMat}
            position={[0, -0.16, 0]}
          />
        </group>
        <group ref={rightArmRef} position={[0.27, 0.88, 0]}>
          <mesh
            geometry={SHARED_GEOMETRIES.agentArm}
            material={jacketMat}
            position={[0, -0.16, 0]}
          />
        </group>

        {/* Head & varied natural hair */}
        <mesh
          geometry={SHARED_GEOMETRIES.agentHead}
          material={SHARED_MATERIALS.agentSkin}
          position={[0, 1.12, 0]}
          castShadow
        />
        <mesh
          geometry={SHARED_GEOMETRIES.agentHairCap}
          material={hairMat}
          position={[0, 1.14, -0.02]}
        />
      </group>

      {/* Active work/learning floating indicator */}
      {agent.status !== "idle" && (
        <mesh ref={badgeRef} geometry={SHARED_GEOMETRIES.agentBadge} position={[0, 1.66, 0]}>
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={1.2}
          />
        </mesh>
      )}
    </group>
  );
}

/**
 * Renders all 20 agents navigating Parisian streets, bridges, and interior stations at 60 FPS.
 */
export default function AgentFigures({
  agents = [],
  speed = 1,
  paused = false,
  selectedAgentId,
  onSelectAgent,
  agentPositionsRef,
}) {
  return (
    <group>
      {agents.map((agent) => (
        <AgentFigure
          key={agent.id}
          agent={agent}
          speed={speed}
          paused={paused}
          isSelected={agent.id === selectedAgentId}
          onSelect={onSelectAgent}
          agentPositionsRef={agentPositionsRef}
        />
      ))}
    </group>
  );
}
