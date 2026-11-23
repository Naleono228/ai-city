import { useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ATMOSPHERE_STATE } from "../scene/sharedAssets";
import AtmosphereController from "./AtmosphereController";
import ParisEnvironment from "./ParisEnvironment";
import EiffelTower from "./EiffelTower";
import HaussmannBuilding from "./HaussmannBuilding";
import AgentFigures from "./AgentFigures";
import HandoffPulses from "./HandoffPulses";
import {
  BubbleProjector,
  CameraController,
  FpsCounterBridge,
  LabelProjector,
} from "./CameraController";

function CutawayInteriorLight({ cutawayBuilding }) {
  const lightRef = useRef();

  useFrame(() => {
    const l = lightRef.current;
    if (!l) return;
    if (cutawayBuilding) {
      l.position.set(cutawayBuilding.x, 4, cutawayBuilding.z);
      l.intensity = 6 + 24 * ATMOSPHERE_STATE.lampsK;
    } else {
      l.intensity = 0;
    }
  });

  return <pointLight ref={lightRef} color="#ffd9a0" distance={18} decay={2} intensity={0} />;
}

/**
 * Parisian 3D city scene with dynamic day/sunset/night atmosphere, instanced 35-agent crowd,
 * 5-stage Academy stands, Cafe terrace, and glowing handoff pulses tuned for 60+ FPS.
 */
export default function CityScene({
  buildings = [],
  agents = [],
  tasks = [],
  lessons = [],
  stats = {},
  academy = null,
  handoffs = [],
  atmosphere = "night",
  simulation = { speed: 1, paused: false },
  viewMode,
  selectedAgentId,
  activeBubbles = [],
  showBubbles = true,
  isMessengerOpen = true,
  agentPositionsRef,
  bubbleElsRef,
  labelElsRef,
  fpsElRef,
  onSelectBuilding,
  onSelectAgent,
  onSelectMayor,
}) {
  const hemiRef = useRef();
  const sunRef = useRef();
  const fillRef = useRef();

  useEffect(() => {
    return () => {
      document.body.style.cursor = "auto";
    };
  }, []);

  const cutawayBuildingId =
    viewMode?.type === "building"
      ? viewMode.buildingId
      : viewMode?.type === "agent"
        ? viewMode.buildingId
        : null;

  const cutawayBuilding =
    cutawayBuildingId != null
      ? buildings.find((b) => b.id === cutawayBuildingId) || null
      : null;

  const isNarrow = typeof window !== "undefined" && window.innerWidth <= 900;

  return (
    <div className="canvas-layer">
      <Canvas
        shadows
        dpr={isNarrow ? [1, 1.5] : [1, 2]}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        camera={{ position: [12, 58, 86], fov: 40, near: 0.5, far: 280 }}
      >
        <AtmosphereController
          atmosphere={atmosphere}
          hemiRef={hemiRef}
          sunRef={sunRef}
          fillRef={fillRef}
        />

        <hemisphereLight ref={hemiRef} args={["#eef7ff", "#cbb898", 1.0]} />
        <directionalLight
          ref={sunRef}
          position={[36, 54, 34]}
          intensity={1.72}
          color="#fff9eb"
          castShadow
          shadow-mapSize={isNarrow ? [1024, 1024] : [2048, 2048]}
          shadow-camera-near={10}
          shadow-camera-far={165}
          shadow-camera-left={-54}
          shadow-camera-right={54}
          shadow-camera-top={54}
          shadow-camera-bottom={-54}
          shadow-bias={-0.0004}
          shadow-normalBias={0.04}
        />
        <directionalLight ref={fillRef} position={[-30, 24, -25]} intensity={0.42} color="#cde7ff" />
        <CutawayInteriorLight cutawayBuilding={cutawayBuilding} />

        <ParisEnvironment />
        <EiffelTower stats={stats} onSelectMayor={onSelectMayor} />

        {buildings.map((building) => (
          <HaussmannBuilding
            key={building.id}
            building={building}
            isCutaway={cutawayBuildingId === building.id}
            academy={building.name === "Академия" ? academy : null}
            onSelectBuilding={onSelectBuilding}
          />
        ))}

        <AgentFigures
          agents={agents}
          speed={simulation?.speed ?? 1}
          paused={simulation?.paused ?? false}
          selectedAgentId={selectedAgentId}
          onSelectAgent={(ag) => onSelectAgent?.(ag, true)}
          agentPositionsRef={agentPositionsRef}
        />

        <HandoffPulses
          handoffs={handoffs}
          tasks={tasks}
          lessons={lessons}
          agentPositionsRef={agentPositionsRef}
        />

        <CameraController
          viewMode={viewMode}
          buildings={buildings}
          agentPositionsRef={agentPositionsRef}
        />
        <BubbleProjector
          activeBubbles={activeBubbles}
          showBubbles={showBubbles}
          isMessengerOpen={isMessengerOpen}
          agentPositionsRef={agentPositionsRef}
          bubbleElsRef={bubbleElsRef}
        />
        <LabelProjector
          agents={agents}
          selectedAgentId={selectedAgentId}
          agentPositionsRef={agentPositionsRef}
          labelElsRef={labelElsRef}
          isMessengerOpen={isMessengerOpen}
        />
        <FpsCounterBridge fpsElRef={fpsElRef} />
      </Canvas>
    </div>
  );
}
