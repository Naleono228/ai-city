import { useEffect, useMemo } from "react";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";

/**
 * Chic Parisian enamel-and-brass 3D building plaque rendered via CanvasTexture.
 */
export default function ParisSign3D({
  position = [0, 10, 0],
  title,
  subtitle = "",
  color = "#2563eb",
  width = 5.6,
  height = 1.9,
  hidden = false,
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const pad = 12;
    const w = canvas.width - pad * 2;
    const h = canvas.height - pad * 2;
    const radius = 20;

    // Subtle soft shadow
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.25)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 5;
    ctx.beginPath();
    ctx.roundRect(pad, pad, w, h, radius);
    ctx.fillStyle = "rgba(255, 253, 248, 0.96)";
    ctx.fill();
    ctx.restore();

    // Brass-and-department border
    ctx.beginPath();
    ctx.roundRect(pad, pad, w, h, radius);
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.stroke();

    // Colored header ribbon
    ctx.beginPath();
    ctx.roundRect(pad + 24, pad + 12, w - 48, 8, 4);
    ctx.fillStyle = color;
    ctx.fill();

    // Cyrillic title
    ctx.fillStyle = "#0f172a";
    ctx.font = '800 42px "Segoe UI", system-ui, -apple-system, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(title, canvas.width / 2, subtitle ? 82 : 95, w - 40);

    if (subtitle) {
      ctx.fillStyle = color;
      ctx.font = '700 22px "Segoe UI", system-ui, -apple-system, sans-serif';
      ctx.fillText(subtitle, canvas.width / 2, 132, w - 40);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }, [title, subtitle, color]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  if (hidden) return null;

  return (
    <group position={position}>
      <mesh position={[0, -height / 2 - 0.55, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 1.1, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.65} />
      </mesh>
      <Billboard follow lockX={false} lockY={false} lockZ={false}>
        <mesh>
          <planeGeometry args={[width, height]} />
          <meshBasicMaterial map={texture} transparent depthWrite={false} />
        </mesh>
      </Billboard>
    </group>
  );
}
