import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import ParisEnvironment from "./ParisEnvironment";
import EiffelTower from "./EiffelTower";
import HaussmannBuilding from "./HaussmannBuilding";
import AgentFigures from "./AgentFigures";
import {
  BubbleProjector,
  CameraController,
  FpsCounterBridge,
} from "./CameraController";

/**
 * Bright sunlit Parisian 3D city scene tuned for 60 FPS.
 */
export default function CityScene({
  buildings = [],
  agents = [],
  simulation = { speed: 1, paused: false },
  viewMode,
  selectedAgentId,
  activeBubbles = [],
  showBubbles = true,
  isMessengerOpen = true,
  agentPositionsRef,
  bubbleElsRef,
  fpsElRef,
  onSelectBuilding,
  onSelectAgent,
}) {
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

  return (
    <div className="canvas-layer">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        camera={{ position: [12, 58, 86], fov: 40, near: 0.5, far: 280 }}
      >
        <color attach="background" args={["#c3e3fb"]} />
        <fog attach="fog" args={["#dceefb", 98, 230]} />

        {/* Bright Parisian daylight lighting */}
        <hemisphereLight args={["#eef7ff", "#cbb898", 1.0]} />
        <directionalLight
          position={[36, 54, 34]}
          intensity={1.72}
          color="#fff9eb"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-near={10}
          shadow-camera-far={165}
          shadow-camera-left={-54}
          shadow-camera-right={54}
          shadow-camera-top={54}
          shadow-camera-bottom={-54}
          shadow-bias={-0.0004}
          shadow-normalBias={0.04}
        />
        <directionalLight position={[-30, 24, -25]} intensity={0.42} color="#cde7ff" />

        <ParisEnvironment />
        <EiffelTower />

        {buildings.map((building) => (
          <HaussmannBuilding
            key={building.id}
            building={building}
            isCutaway={cutawayBuildingId === building.id}
            onSelectBuilding={onSelectBuilding}
          />
        ))}

        <AgentFigures
          agents={agents}
          speed={simulation?.speed ?? 1}
          paused={simulation?.paused ?? false}
          selectedAgentId={selectedAgentId}
          onSelectAgent={onSelectAgent}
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
        <FpsCounterBridge fpsElRef={fpsElRef} />
      </Canvas>
    </div>
  );
}
