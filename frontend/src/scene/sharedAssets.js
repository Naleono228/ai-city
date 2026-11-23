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
 * Dark Cyberpunk graphite/basalt ashlar stone texture for Haussmann facades.
 */
function createLimestoneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#232938";
  ctx.fillRect(0, 0, 256, 256);

  const tones = ["#232938", "#262e40", "#2c3447", "#1f2534"];
  const rowH = 32;
  const colW = 64;
  for (let r = 0; r < 8; r += 1) {
    const shift = (r % 2) * (colW / 2);
    for (let c = -1; c < 5; c += 1) {
      ctx.fillStyle = tones[(r * 3 + c + 4) % tones.length];
      ctx.fillRect(c * colW + shift + 1, r * rowH + 1, colW - 2, rowH - 2);
    }
    ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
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
 * Standing-seam dark cyber gunmetal mansard roof texture.
 */
function createMansardRoofTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#1c2230");
  grad.addColorStop(1, "#0d111a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = "rgba(2, 6, 23, 0.55)";
    ctx.fillRect(x, 0, 2, 256);
    ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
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
 * Dark graphite Haussmannian skyline facade with neon cyan/magenta/amber night window mask.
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

  ctx.fillStyle = "#191f2e";
  ctx.fillRect(0, 0, 256, 256);
  mctx.fillStyle = "#000000";
  mctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = "rgba(30, 41, 59, 0.55)";
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 8, 256);
  }

  const neonPal = ["#38bdf8", "#a855f7", "#f472b6", "#fbbf24"];
  for (let floor = 0; floor < 4; floor += 1) {
    const y = floor * 60 + 14;
    ctx.fillStyle = "#2b354b";
    ctx.fillRect(0, floor * 60 + 4, 256, 4);

    for (let col = 0; col < 4; col += 1) {
      const wx = col * 64 + 18;
      ctx.fillStyle = "#334155";
      ctx.fillRect(wx - 3, y - 3, 34, 44);
      const glassGrad = ctx.createLinearGradient(wx, y, wx, y + 38);
      glassGrad.addColorStop(0, "#1e3a5f");
      glassGrad.addColorStop(1, "#0f172a");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(wx, y, 28, 38);

      const isLit = (floor * 7 + col * 3) % 10 < 7;
      if (isLit) {
        mctx.fillStyle = neonPal[(floor + col) % neonPal.length];
        mctx.fillRect(wx, y, 28, 38);
        mctx.fillStyle = "#000000";
        mctx.fillRect(wx + 13, y, 2, 38);
        mctx.fillRect(wx, y + 18, 28, 2);
      }

      ctx.fillStyle = "#475569";
      ctx.fillRect(wx + 13, y, 2, 38);
      ctx.fillRect(wx, y + 18, 28, 2);
      ctx.fillStyle = "#0f172a";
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
 * Dark wet Parisian asphalt / cobblestone texture.
 */
function createCobblestoneTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#151923";
  ctx.fillRect(0, 0, 256, 256);

  const shades = ["#151923", "#1a202e", "#1e2536", "#171c28"];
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
 * Deep emerald cyberpunk garden lawn stripes texture.
 */
function createParkGrassTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? "#154c2d" : "#185a35";
    ctx.fillRect(x, 0, 32, 256);
  }
  ctx.fillStyle = "rgba(52, 211, 153, 0.08)";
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
 * Deep cyber-teal River Seine water texture.
 */
function createSeineWaterTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#082f49");
  grad.addColorStop(0.5, "#0e7490");
  grad.addColorStop(1, "#082f49");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = "rgba(34, 211, 238, 0.34)";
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
 * Additive turquoise-neon Seine water ripple streaks texture.
 */
function createSeineStreakTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 65; i += 1) {
    const rx = (i * 47) % 235;
    const ry = (i * 29) % 122;
    const len = 20 + (i % 4) * 10;
    ctx.fillStyle = i % 3 === 0 ? "rgba(34, 211, 238, 0.9)" : "rgba(103, 232, 249, 0.65)";
    ctx.fillRect(rx, ry, len, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Procedural holographic boulevard pylon telemetry texture (128x256).
 */
function createHoloPylonTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "rgba(34, 211, 238, 0.36)");
  grad.addColorStop(0.5, "rgba(168, 85, 247, 0.24)");
  grad.addColorStop(1, "rgba(34, 211, 238, 0.36)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 120, 248);

  ctx.fillStyle = "#67e8f9";
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("AI CITY", 64, 34);

  ctx.fillStyle = "#f472b6";
  ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("PARIS // OS", 64, 54);

  const barColors = ["#22d3ee", "#a855f7", "#10b981", "#f472b6", "#f59e0b"];
  for (let i = 0; i < 6; i += 1) {
    const y = 78 + i * 24;
    ctx.fillStyle = barColors[i % barColors.length];
    ctx.fillRect(16, y, 36 + ((i * 29) % 60), 10);
  }

  ctx.strokeStyle = "rgba(103, 232, 249, 0.45)";
  ctx.lineWidth = 1;
  for (let y = 12; y < 252; y += 8) {
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(120, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
export const holoPylonTexture = createHoloPylonTexture();

export const cloudMaterial = new THREE.MeshBasicMaterial({
  color: "#ffffff",
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
});

export const SHARED_MATERIALS = {
  limestoneWall: new THREE.MeshStandardMaterial({
    map: limestoneTexture,
    roughness: 0.68,
    metalness: 0.18,
  }),
  limestoneLower: new THREE.MeshStandardMaterial({
    color: "#262e40",
    roughness: 0.72,
    metalness: 0.16,
  }),
  limestoneTrim: new THREE.MeshStandardMaterial({
    color: "#3d4a63",
    roughness: 0.5,
    metalness: 0.35,
  }),
  mansardRoof: new THREE.MeshStandardMaterial({
    map: mansardRoofTexture,
    roughness: 0.42,
    metalness: 0.48,
  }),
  skylineFacade: new THREE.MeshStandardMaterial({
    map: skylineTextures.map,
    emissiveMap: skylineTextures.emissiveMap,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 0,
    roughness: 0.75,
    metalness: 0.18,
  }),
  cobblestone: new THREE.MeshStandardMaterial({
    map: cobblestoneTexture,
    roughness: 0.65,
    metalness: 0.18,
  }),
  parkGrass: new THREE.MeshStandardMaterial({
    map: parkGrassTexture,
    roughness: 0.88,
    metalness: 0.0,
  }),
  wroughtIron: new THREE.MeshStandardMaterial({
    color: "#1b2434",
    roughness: 0.35,
    metalness: 0.78,
  }),
  windowGlass: new THREE.MeshStandardMaterial({
    color: "#1b3554",
    emissive: new THREE.Color("#38bdf8"),
    emissiveIntensity: 0,
    roughness: 0.12,
    metalness: 0.55,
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

export const CYBER_DISTRICT_ACCENTS = {
  "Академия": "#22d3ee",
  "Аналитика": "#a855f7",
  "Контент-Завод": "#ec4899",
  "Разработка": "#10b981",
  "Кафе": "#f59e0b",
};

export function getCyberAccent(buildingName, fallback = "#22d3ee") {
  return CYBER_DISTRICT_ACCENTS[buildingName] || fallback;
}

const neonMaterialCache = new Map();
export function getNeonMaterial(color = "#22d3ee") {
  if (!neonMaterialCache.has(color)) {
    neonMaterialCache.set(
      color,
      new THREE.MeshBasicMaterial({
        color,
        toneMapped: false,
      })
    );
  }
  return neonMaterialCache.get(color);
}

const monitorTexCache = new Map();
function createMonitorScreenTexture(accent = "#22d3ee") {
  if (monitorTexCache.has(accent)) return monitorTexCache.get(accent);

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#060c18";
  ctx.fillRect(0, 0, 256, 160);

  // Outer frame + window header bar
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 156);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(4, 4, 248, 22);

  ["#ef4444", "#f59e0b", "#10b981"].forEach((dotCol, i) => {
    ctx.fillStyle = dotCol;
    ctx.beginPath();
    ctx.arc(16 + i * 12, 15, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = accent;
  ctx.fillRect(58, 12, 74, 6);

  // Left pane: syntax-colored code lines
  const codeCols = [accent, "#67e8f9", "#c084fc", "#4ade80", "#f472b6", "#e2e8f0"];
  for (let row = 0; row < 9; row += 1) {
    const y = 36 + row * 13;
    const indent = (row % 3) * 10;
    const w1 = 22 + ((row * 17) % 34);
    const w2 = 18 + ((row * 29) % 44);
    ctx.fillStyle = codeCols[row % codeCols.length];
    ctx.fillRect(14 + indent, y, w1, 6);
    if (14 + indent + w1 + 6 + w2 < 148) {
      ctx.fillStyle = codeCols[(row + 2) % codeCols.length];
      ctx.fillRect(14 + indent + w1 + 6, y, w2, 6);
    }
  }

  // Right pane: analytics bar chart & live telemetry wave
  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  ctx.fillRect(156, 34, 88, 114);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(156, 34, 88, 114);

  const barCols = [accent, "#38bdf8", "#a855f7", "#10b981", "#f472b6"];
  for (let b = 0; b < 5; b += 1) {
    const bh = 18 + ((b * 13 + 7) % 36);
    ctx.fillStyle = barCols[b];
    ctx.fillRect(164 + b * 15, 96 - bh, 10, bh);
  }

  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  [136, 124, 130, 112, 120, 108, 115].forEach((py, idx) => {
    const px = 162 + idx * 12;
    if (idx === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  monitorTexCache.set(accent, tex);
  return tex;
}

const monitorMaterialCache = new Map();
export function getMonitorMaterial(color = "#22d3ee") {
  if (!monitorMaterialCache.has(color)) {
    const tex = createMonitorScreenTexture(color);
    monitorMaterialCache.set(
      color,
      new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: 1.15,
        roughness: 0.22,
        metalness: 0.15,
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
  pylonBase: new THREE.BoxGeometry(0.95, 0.28, 0.55),
  pylonFrame: new THREE.BoxGeometry(0.84, 3.05, 0.14),
  pylonScreen: new THREE.PlaneGeometry(0.68, 2.35),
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
