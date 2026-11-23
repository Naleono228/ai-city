import * as THREE from "three";

export const ATMOSPHERE_STATE = {
  lampsK: 0,
  windowsK: 0,
  eiffelK: 0,
  starsK: 0,
};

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
      ctx.strokeStyle = "rgba(110, 72, 36, 0.25)";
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

/**
 * Warm Parisian ashlar limestone block texture.
 */
function createLimestoneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#f4ecdb";
  ctx.fillRect(0, 0, 256, 256);

  const tones = ["#f5eedf", "#efe5d2", "#f7f0e2", "#ebe0cb"];
  const rowH = 32;
  const colW = 64;
  for (let r = 0; r < 8; r += 1) {
    const shift = (r % 2) * (colW / 2);
    for (let c = -1; c < 5; c += 1) {
      ctx.fillStyle = tones[(r * 3 + c + 4) % tones.length];
      ctx.fillRect(c * colW + shift + 1, r * rowH + 1, colW - 2, rowH - 2);
    }
    ctx.fillStyle = "rgba(166, 149, 122, 0.28)";
    ctx.fillRect(0, r * rowH, 256, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.5);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Standing-seam dark Parisian zinc/slate mansard roof texture.
 */
function createMansardRoofTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#465264");
  grad.addColorStop(1, "#333d4b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fillRect(x, 0, 2, 256);
    ctx.fillStyle = "rgba(148, 163, 184, 0.16)";
    ctx.fillRect(x + 2, 0, 1, 256);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Detailed Haussmannian background skyline facade (windows, cornices, Juliet balconies)
 * plus matching night window emissive mask (~70% lit).
 */
function createSkylineFacadeTextures() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = 256;
  maskCanvas.height = 256;
  const mctx = maskCanvas.getContext("2d");

  ctx.fillStyle = "#f1e7d4";
  ctx.fillRect(0, 0, 256, 256);
  mctx.fillStyle = "#000000";
  mctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "rgba(255, 250, 240, 0.5)";
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 8, 256);
  }

  for (let floor = 0; floor < 4; floor += 1) {
    const y = floor * 60 + 14;
    ctx.fillStyle = "#dfd2b9";
    ctx.fillRect(0, floor * 60 + 4, 256, 4);

    for (let col = 0; col < 4; col += 1) {
      const wx = col * 64 + 18;
      ctx.fillStyle = "#fbf6ea";
      ctx.fillRect(wx - 3, y - 3, 34, 44);
      const glassGrad = ctx.createLinearGradient(wx, y, wx, y + 38);
      glassGrad.addColorStop(0, "#7ab8e3");
      glassGrad.addColorStop(1, "#4d7fa6");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, y, 28, 38);

      const isLit = (floor * 7 + col * 3) % 10 < 7;
      if (isLit) {
        mctx.fillStyle = "#ffd28a";
        mctx.fillRect(wx, y, 28, 38);
        mctx.fillStyle = "#000000";
        mctx.fillRect(wx + 13, y, 2, 38);
        mctx.fillRect(wx, y + 18, 28, 2);
      }

      ctx.fillStyle = "#f6efe0";
      ctx.fillRect(wx + 13, y, 2, 38);
      ctx.fillRect(wx, y + 18, 28, 2);
      ctx.fillStyle = "#2b3544";
      ctx.fillRect(wx - 3, y + 29, 34, 2);
      ctx.fillRect(wx - 3, y + 36, 34, 2);
      for (let bx = wx; bx < wx + 30; bx += 6) {
        ctx.fillRect(bx, y + 29, 2, 9);
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(maskCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;

  return { map, emissiveMap };
}

/**
 * Sunlit Parisian boulevard cobblestone / paving grain texture.
 */
function createCobblestoneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#cbc3b5";
  ctx.fillRect(0, 0, 256, 256);

  const shades = ["#c8c0b2", "#d3cbbd", "#c0b8aa", "#cec6b8"];
  for (let y = 0; y < 256; y += 16) {
    const shift = ((y / 16) % 2) * 12;
    for (let x = -16; x < 256; x += 24) {
      ctx.fillStyle = shades[((x + y) / 8 + 16) % shades.length | 0];
      ctx.fillRect(x + shift + 1, y + 1, 22, 14);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Manicured French garden lawn stripes texture.
 */
function createParkGrassTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? "#77be5d" : "#6db354";
    ctx.fillRect(x, 0, 32, 256);
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  for (let i = 0; i < 180; i += 1) {
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Shimmering River Seine water texture.
 */
function createSeineWaterTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#2f89ba");
  grad.addColorStop(0.5, "#42a4d5");
  grad.addColorStop(1, "#2f89ba");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = "rgba(224, 247, 255, 0.24)";
  for (let i = 0; i < 42; i += 1) {
    const rx = (i * 59) % 240;
    const ry = (i * 31) % 120;
    ctx.fillRect(rx, ry, 24 + (i % 3) * 10, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Additive Seine water ripple streaks texture (white streaks on black).
 */
function createSeineStreakTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 55; i += 1) {
    const rx = (i * 47) % 235;
    const ry = (i * 29) % 122;
    const len = 18 + (i % 4) * 10;
    ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.85)" : "rgba(200,235,255,0.5)";
    ctx.fillRect(rx, ry, len, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 1);
  tex.anisotropy = 4;
  return tex;
}

const parquetTexture = createParquetTexture();
const limestoneTexture = createLimestoneTexture();
const mansardRoofTexture = createMansardRoofTexture();
const skylineTextures = createSkylineFacadeTextures();
const cobblestoneTexture = createCobblestoneTexture();
const parkGrassTexture = createParkGrassTexture();
export const seineWaterTexture = createSeineWaterTexture();
export const seineStreakTexture = createSeineStreakTexture();

export const cloudMaterial = new THREE.MeshBasicMaterial({
  color: "#ffffff",
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
});

export const SHARED_MATERIALS = {
  limestoneWall: new THREE.MeshStandardMaterial({
    map: limestoneTexture,
    roughness: 0.82,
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
    map: mansardRoofTexture,
    roughness: 0.56,
    metalness: 0.24,
  }),
  skylineFacade: new THREE.MeshStandardMaterial({
    map: skylineTextures.map,
    emissiveMap: skylineTextures.emissiveMap,
    emissive: new THREE.Color("#ffd28a"),
    emissiveIntensity: 0,
    roughness: 0.84,
    metalness: 0.06,
  }),
  cobblestone: new THREE.MeshStandardMaterial({
    map: cobblestoneTexture,
    roughness: 0.9,
    metalness: 0.02,
  }),
  parkGrass: new THREE.MeshStandardMaterial({
    map: parkGrassTexture,
    roughness: 0.92,
    metalness: 0.0,
  }),
  wroughtIron: new THREE.MeshStandardMaterial({
    color: "#27303d",
    roughness: 0.45,
    metalness: 0.65,
  }),
  windowGlass: new THREE.MeshStandardMaterial({
    color: "#7ec0ee",
    emissive: new THREE.Color("#ffcc7a"),
    emissiveIntensity: 0,
    roughness: 0.14,
    metalness: 0.42,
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
  keyboardDark: new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.52,
    metalness: 0.2,
  }),
  coffeeCeramic: new THREE.MeshStandardMaterial({
    color: "#f8fafc",
    roughness: 0.32,
    metalness: 0.05,
  }),
  lampShadeGlow: new THREE.MeshStandardMaterial({
    color: "#fef3c7",
    emissive: new THREE.Color("#fbbf24"),
    emissiveIntensity: 0.9,
    roughness: 0.4,
  }),
  terracottaPot: new THREE.MeshStandardMaterial({
    color: "#b46945",
    roughness: 0.85,
    metalness: 0.04,
  }),
  indoorPlant: new THREE.MeshStandardMaterial({
    color: "#3f8f4e",
    roughness: 0.82,
    metalness: 0.02,
  }),
  ledGreen: new THREE.MeshBasicMaterial({
    color: "#22c55e",
    toneMapped: false,
  }),
  ledCyan: new THREE.MeshBasicMaterial({
    color: "#38bdf8",
    toneMapped: false,
  }),
  ledAmber: new THREE.MeshBasicMaterial({
    color: "#f59e0b",
    toneMapped: false,
  }),
  ledWhite: new THREE.MeshBasicMaterial({
    color: "#ffffff",
    toneMapped: false,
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
  agentCollar: new THREE.MeshStandardMaterial({
    color: "#f8fafc",
    roughness: 0.65,
  }),
  contactShadow: new THREE.MeshBasicMaterial({
    color: "#0f172a",
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  }),
};

export const AGENT_HAIR_COLORS = [
  "#2b1d14",
  "#5a3b26",
  "#a97942",
  "#1f2937",
  "#7c3f2c",
];

export const AGENT_HAIR_MATERIALS = AGENT_HAIR_COLORS.map(
  (color) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.75,
      metalness: 0.05,
    })
);

const awningMaterialCache = new Map();
export function getAwningMaterial(color) {
  if (!awningMaterialCache.has(color)) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    for (let x = 0; x < 128; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? color : "#fffaf0";
      ctx.fillRect(x, 0, 16, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    awningMaterialCache.set(
      color,
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.65,
      })
    );
  }
  return awningMaterialCache.get(color);
}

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

const rugMaterialCache = new Map();
export function getRugMaterial(color = "#2563eb") {
  if (!rugMaterialCache.has(color)) {
    const muted = new THREE.Color(color).lerp(new THREE.Color("#e8dfd1"), 0.72);
    rugMaterialCache.set(
      color,
      new THREE.MeshStandardMaterial({
        color: muted,
        roughness: 0.96,
        metalness: 0.0,
      })
    );
  }
  return rugMaterialCache.get(color);
}

/**
 * Render an Academy stand board or laptop screen texture (512x320) with wrapping.
 */
export function makeBoardTexture({
  title = "",
  lines = [],
  tag = "",
  accent = "#2563eb",
  bg = "#0f172a",
}) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 304);

  ctx.fillStyle = accent;
  ctx.fillRect(14, 14, 484, 48);

  ctx.fillStyle = "#ffffff";
  ctx.font = '800 24px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 26, 38, 340);

  if (tag) {
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath();
    ctx.roundRect(356, 22, 132, 32, 8);
    ctx.fill();
    ctx.fillStyle = "#fde68a";
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.fillText(tag, 422, 38, 122);
  }

  ctx.textAlign = "left";
  let y = 94;
  for (const item of lines.slice(0, 5)) {
    const txt = typeof item === "string" ? item : item?.text || "";
    const color = typeof item === "string" ? "#e2e8f0" : item?.color || "#e2e8f0";
    ctx.fillStyle = color;
    ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(txt.slice(0, 44), 26, y, 460);
    y += 42;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export const SHARED_GEOMETRIES = {
  deskTop: new THREE.BoxGeometry(1.75, 0.08, 0.88),
  deskLeg: new THREE.BoxGeometry(0.08, 0.66, 0.08),
  monitorScreen: new THREE.BoxGeometry(0.84, 0.48, 0.05),
  monitorStand: new THREE.CylinderGeometry(0.05, 0.12, 0.22, 8),
  chairSeat: new THREE.BoxGeometry(0.48, 0.08, 0.48),
  chairBack: new THREE.BoxGeometry(0.48, 0.48, 0.07),
  cafeTableTop: new THREE.CylinderGeometry(0.65, 0.65, 0.07, 16),
  cafeTablePedestal: new THREE.CylinderGeometry(0.07, 0.24, 0.68, 10),
  coffeeCup: new THREE.CylinderGeometry(0.06, 0.045, 0.09, 10),
  keyboard: new THREE.BoxGeometry(0.52, 0.025, 0.18),
  lampBase: new THREE.CylinderGeometry(0.08, 0.1, 0.03, 10),
  lampStem: new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6),
  lampShade: new THREE.ConeGeometry(0.11, 0.12, 10),
  planterPot: new THREE.CylinderGeometry(0.32, 0.24, 0.44, 10),
  plantFoliage: new THREE.DodecahedronGeometry(0.36, 1),
  serverRack: new THREE.BoxGeometry(0.85, 1.85, 0.65),
  serverLed: new THREE.BoxGeometry(0.09, 0.04, 0.03),
  agentTorso: new THREE.BoxGeometry(0.42, 0.54, 0.26),
  agentCollar: new THREE.BoxGeometry(0.24, 0.08, 0.28),
  agentHead: new THREE.SphereGeometry(0.18, 12, 12),
  agentHairCap: new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
  agentLeg: new THREE.CapsuleGeometry(0.075, 0.3, 4, 8),
  agentArm: new THREE.CapsuleGeometry(0.055, 0.26, 4, 8),
  agentBadge: new THREE.OctahedronGeometry(0.11, 0),
  agentHalo: new THREE.RingGeometry(0.32, 0.42, 20),
  agentShadowDisc: new THREE.CircleGeometry(0.28, 14),
};
