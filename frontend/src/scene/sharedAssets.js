import * as THREE from "three";

/**
 * Procedural French Oak Herringbone Parquet texture for building interiors.
 */
function createParquetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#c99b68";
  ctx.fillRect(0, 0, 256, 256);

  const tones = ["#c89662", "#d4a674", "#bd8956", "#cfa06e"];
  const plankW = 32;
  const plankH = 16;

  for (let y = 0; y < 256; y += plankH) {
    for (let x = 0; x < 256; x += plankW) {
      const offset = ((y / plankH) % 2) * (plankW / 2);
      const tone = tones[((x / plankW + y / plankH) | 0) % tones.length];
      ctx.fillStyle = tone;
      ctx.fillRect((x + offset) % 256, y, plankW - 1, plankH - 1);
      ctx.strokeStyle = "rgba(110, 72, 36, 0.28)";
      ctx.lineWidth = 1;
      ctx.strokeRect((x + offset) % 256, y, plankW - 1, plankH - 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.anisotropy = 4;
  return tex;
}

const parquetTexture = createParquetTexture();

export const SHARED_MATERIALS = {
  limestoneWall: new THREE.MeshStandardMaterial({
    color: "#f3ead8",
    roughness: 0.84,
    metalness: 0.04,
  }),
  limestoneLower: new THREE.MeshStandardMaterial({
    color: "#eadec7",
    roughness: 0.86,
    metalness: 0.04,
  }),
  limestoneTrim: new THREE.MeshStandardMaterial({
    color: "#fcf7ec",
    roughness: 0.72,
    metalness: 0.05,
  }),
  mansardRoof: new THREE.MeshStandardMaterial({
    color: "#3b4554",
    roughness: 0.58,
    metalness: 0.22,
  }),
  wroughtIron: new THREE.MeshStandardMaterial({
    color: "#27303d",
    roughness: 0.45,
    metalness: 0.65,
  }),
  windowGlass: new THREE.MeshStandardMaterial({
    color: "#8cc4ea",
    roughness: 0.18,
    metalness: 0.35,
  }),
  parquetFloor: new THREE.MeshStandardMaterial({
    map: parquetTexture,
    roughness: 0.56,
    metalness: 0.06,
  }),
  deskWood: new THREE.MeshStandardMaterial({
    color: "#9a6c43",
    roughness: 0.65,
    metalness: 0.06,
  }),
  metalFrame: new THREE.MeshStandardMaterial({
    color: "#475569",
    roughness: 0.42,
    metalness: 0.6,
  }),
  chairSeat: new THREE.MeshStandardMaterial({
    color: "#334155",
    roughness: 0.72,
    metalness: 0.1,
  }),
  marbleTable: new THREE.MeshStandardMaterial({
    color: "#f8fafc",
    roughness: 0.3,
    metalness: 0.08,
  }),
  brassMetal: new THREE.MeshStandardMaterial({
    color: "#d4a64a",
    roughness: 0.32,
    metalness: 0.78,
  }),
  darkServer: new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.45,
    metalness: 0.5,
  }),
  bookshelfWood: new THREE.MeshStandardMaterial({
    color: "#7c4f2b",
    roughness: 0.75,
    metalness: 0.05,
  }),
  agentPants: new THREE.MeshStandardMaterial({
    color: "#334155",
    roughness: 0.7,
    metalness: 0.1,
  }),
  agentSkin: new THREE.MeshStandardMaterial({
    color: "#f5cba7",
    roughness: 0.65,
    metalness: 0.02,
  }),
  agentShoes: new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.6,
    metalness: 0.15,
  }),
  agentHair: new THREE.MeshStandardMaterial({
    color: "#2c1e16",
    roughness: 0.75,
    metalness: 0.05,
  }),
};

const monitorMaterialCache = new Map();
export function getMonitorMaterial(color) {
  if (!monitorMaterialCache.has(color)) {
    monitorMaterialCache.set(
      color,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.1,
      })
    );
  }
  return monitorMaterialCache.get(color);
}

const agentJacketCache = new Map();
export function getAgentJacketMaterial(color) {
  if (!agentJacketCache.has(color)) {
    agentJacketCache.set(
      color,
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.58,
        metalness: 0.08,
      })
    );
  }
  return agentJacketCache.get(color);
}

export const SHARED_GEOMETRIES = {
  // Furniture
  deskTop: new THREE.BoxGeometry(1.75, 0.08, 0.88),
  deskLeg: new THREE.BoxGeometry(0.08, 0.66, 0.08),
  monitorScreen: new THREE.BoxGeometry(0.84, 0.48, 0.05),
  monitorStand: new THREE.CylinderGeometry(0.05, 0.12, 0.22, 8),
  chairSeat: new THREE.BoxGeometry(0.48, 0.08, 0.48),
  chairBack: new THREE.BoxGeometry(0.48, 0.48, 0.07),
  cafeTableTop: new THREE.CylinderGeometry(0.65, 0.65, 0.07, 16),
  cafeTablePedestal: new THREE.CylinderGeometry(0.07, 0.24, 0.68, 10),
  coffeeCup: new THREE.CylinderGeometry(0.06, 0.045, 0.09, 10),
  // Agent parts
  agentTorso: new THREE.BoxGeometry(0.42, 0.54, 0.26),
  agentHead: new THREE.SphereGeometry(0.18, 12, 12),
  agentHairCap: new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  agentLeg: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
  agentArm: new THREE.CapsuleGeometry(0.055, 0.26, 4, 8),
  agentBadge: new THREE.OctahedronGeometry(0.11, 0),
  agentHalo: new THREE.RingGeometry(0.32, 0.42, 20),
};
