import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";

const CITY_CAMERA_POS = new THREE.Vector3(12, 58, 86);
const CITY_TARGET = new THREE.Vector3(10, 1, 2);
const MOBILE_CITY_CAMERA_POS = new THREE.Vector3(0, 62, 94);
const MOBILE_CITY_TARGET = new THREE.Vector3(0, 1, 2);

/**
 * Smooth camera flight controller for City Overview, Building Cutaway, and Agent Focus.
 */
export function CameraController({
  viewMode,
  buildings = [],
  agentPositionsRef,
}) {
  const controlsRef = useRef();
  const { camera, gl, size } = useThree();
  const buildingsRef = useRef(buildings);
  buildingsRef.current = buildings;
  const isMobileRef = useRef(size.width <= 900);
  isMobileRef.current = size.width <= 900;

  const desiredPosRef = useRef(CITY_CAMERA_POS.clone());
  const desiredTargetRef = useRef(CITY_TARGET.clone());
  const transitioningRef = useRef(false);
  const userDraggingRef = useRef(false);
  const hasMountedRef = useRef(false);

  // Enforce touch-action: none and cancel any automated camera flight on mouse/touch/wheel
  useEffect(() => {
    const dom = gl.domElement;
    if (!dom) return undefined;
    dom.style.touchAction = "none";
    const cancelFlight = () => {
      transitioningRef.current = false;
    };
    dom.addEventListener("pointerdown", cancelFlight, { passive: true });
    dom.addEventListener("touchstart", cancelFlight, { passive: true });
    dom.addEventListener("wheel", cancelFlight, { passive: true });
    return () => {
      dom.removeEventListener("pointerdown", cancelFlight);
      dom.removeEventListener("touchstart", cancelFlight);
      dom.removeEventListener("wheel", cancelFlight);
    };
  }, [gl]);

  useEffect(() => {
    const nonce = viewMode?.nonce ?? 0;
    const cityPos = isMobileRef.current ? MOBILE_CITY_CAMERA_POS : CITY_CAMERA_POS;
    const cityTarget = isMobileRef.current ? MOBILE_CITY_TARGET : CITY_TARGET;

    if (!hasMountedRef.current && nonce === 0) {
      hasMountedRef.current = true;
      camera.position.copy(cityPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(cityTarget);
        controlsRef.current.update();
      }
      transitioningRef.current = false;
      return;
    }

    hasMountedRef.current = true;
    if (viewMode.type === "building") {
      const b = buildingsRef.current.find((item) => item.id === viewMode.buildingId);
      if (b) {
        desiredPosRef.current.set(b.x, 16.5, b.z + 15.5);
        desiredTargetRef.current.set(b.x, 0.8, b.z);
        transitioningRef.current = true;
      }
    } else if (viewMode.type === "agent") {
      const pos = agentPositionsRef.current?.get(viewMode.agentId);
      if (pos) {
        desiredPosRef.current.set(pos.x + 7.5, 9.5, pos.z + 10.5);
        desiredTargetRef.current.set(pos.x, 1.2, pos.z);
        transitioningRef.current = true;
      }
    } else {
      desiredPosRef.current.copy(cityPos);
      desiredTargetRef.current.copy(cityTarget);
      transitioningRef.current = true;
    }
  }, [viewMode.type, viewMode.buildingId, viewMode.agentId, viewMode.nonce, camera]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const controls = controlsRef.current;
    if (!controls) return;

    if (!transitioningRef.current || userDraggingRef.current) {
      return;
    }

    if (viewMode.type === "agent") {
      const pos = agentPositionsRef.current?.get(viewMode.agentId);
      if (pos) {
        desiredTargetRef.current.set(pos.x, 1.2, pos.z);
        desiredPosRef.current.set(pos.x + 7.5, 9.5, pos.z + 10.5);
      }
    }

    const factor = Math.min(1, dt * 4.8);
    camera.position.lerp(desiredPosRef.current, factor);
    controls.target.lerp(desiredTargetRef.current, factor);
    controls.update();

    if (
      camera.position.distanceTo(desiredPosRef.current) < 0.15 &&
      controls.target.distanceTo(desiredTargetRef.current) < 0.15
    ) {
      transitioningRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableRotate
      enableZoom
      enablePan
      screenSpacePanning
      enableDamping
      dampingFactor={0.08}
      minDistance={8}
      maxDistance={130}
      minPolarAngle={0.25}
      maxPolarAngle={Math.PI / 2.18}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      onStart={() => {
        userDraggingRef.current = true;
        transitioningRef.current = false;
      }}
      onEnd={() => {
        userDraggingRef.current = false;
      }}
    />
  );
}

/**
 * Projects 3D agent head coordinates to 2D screen positions for DOM speech bubbles at 60 FPS.
 */
export function BubbleProjector({
  activeBubbles = [],
  showBubbles = true,
  isMessengerOpen = true,
  agentPositionsRef,
  bubbleElsRef,
}) {
  const { camera, size } = useThree();
  const projVecRef = useRef(new THREE.Vector3());

  useFrame(() => {
    if (!showBubbles || activeBubbles.length === 0) return;
    const vec = projVecRef.current;

    for (const bubble of activeBubbles) {
      const el = bubbleElsRef.current?.[bubble.agentId];
      if (!el) continue;

      const pos = agentPositionsRef.current?.get(bubble.agentId);
      if (!pos) {
        el.style.opacity = "0";
        continue;
      }

      vec.set(pos.x, pos.y + 2.2, pos.z);
      vec.project(camera);

      if (vec.z >= 1 || vec.z <= -1) {
        el.style.opacity = "0";
        continue;
      }

      const sx = (vec.x * 0.5 + 0.5) * size.width;
      const sy = (-vec.y * 0.5 + 0.5) * size.height;

      const isMobile = size.width <= 900;
      const blockedByMessenger =
        isMessengerOpen &&
        (isMobile ? sy > size.height * 0.45 : sx > size.width - 475 && sy > 60);
      if (
        blockedByMessenger ||
        sx < -100 ||
        sx > size.width + 100 ||
        sy < 70 ||
        sy > size.height + 60
      ) {
        el.style.opacity = "0";
        continue;
      }

      el.style.opacity = "1";
      el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  });

  return null;
}

/**
 * Measures real render FPS inside useFrame and writes directly to the HUD badge without React re-renders.
 */
export function FpsCounterBridge({ fpsElRef }) {
  const statsRef = useRef({ frames: 0, elapsed: 0 });

  useFrame((_, delta) => {
    const s = statsRef.current;
    s.frames += 1;
    s.elapsed += delta;
    if (s.elapsed >= 0.5) {
      const fps = Math.round(s.frames / s.elapsed);
      if (fpsElRef?.current) {
        fpsElRef.current.textContent = `${fps} FPS`;
      }
      s.frames = 0;
      s.elapsed = 0;
    }
  });

  return null;
}
