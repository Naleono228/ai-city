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
 * Architectural panoramic glass-and-graphite curtain wall textures (512x512, 12 floors x 8 bays).
 * Emissive mask uses restrained cool white, icy cyan, and sparse warm amber office light strips.
 */
function createCurtainWallCanvases() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mctx = maskCanvas.getContext("2d");

  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, size, size);
  mctx.fillStyle = "#000000";
  mctx.fillRect(0, 0, size, size);

  const floors = 12;
  const cols = 8;
  const colW = size / cols;

  for (let floor = 0; floor < floors; floor += 1) {
    const y0 = Math.round((floor * size) / floors);
    const y1 = Math.round(((floor + 1) * size) / floors);
    const rowH = y1 - y0;
    const spandrelH = 10;
    const glassY = y0 + spandrelH;
    const glassH = Math.max(8, rowH - spandrelH - 2);

    // Structural floor slab & spandrel metallic band (blue-graphite steel)
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, y0, size, spandrelH);
    ctx.fillStyle = "#273449";
    ctx.fillRect(0, y0 + spandrelH - 3, size, 2);

    for (let col = 0; col < cols; col += 1) {
      const x0 = col * colW;
      const paneX = x0 + 3;
      const paneW = colW - 6;

      // Subtle steel mullion edge
      ctx.fillStyle = "#334155";
      ctx.fillRect(x0 + 2, glassY, 1, glassH);

      // Tinted reflective panoramic glass
      const glassGrad = ctx.createLinearGradient(paneX, glassY, paneX, glassY + glassH);
      glassGrad.addColorStop(0, "#17253a");
      glassGrad.addColorStop(0.55, "#243956");
      glassGrad.addColorStop(1, "#182942");
      ctx.fillStyle = glassGrad;
      ctx.fillRect(paneX, glassY, paneW, glassH);

      // Subtle horizontal reflection glint
      ctx.fillStyle = "rgba(186, 230, 253, 0.12)";
      ctx.fillRect(paneX, glassY + 3, paneW, 3);

      // Restrained office illumination (cool white, icy cyan, sparse warm amber)
      const hash = (floor * 37 + col * 53 + floor * col * 11 + 7) % 100;
      if (hash < 36) {
        const toneIdx = hash % 10;
        let stripCol;
        let paneCol;
        if (toneIdx < 5) {
          stripCol = "rgba(219, 234, 254, 0.80)";
          paneCol = "rgba(203, 213, 225, 0.22)";
        } else if (toneIdx < 8) {
          stripCol = "rgba(103, 232, 249, 0.72)";
          paneCol = "rgba(125, 211, 252, 0.17)";
        } else {
          stripCol = "rgba(245, 158, 11, 0.72)";
          paneCol = "rgba(217, 119, 6, 0.18)";
        }
        mctx.fillStyle = paneCol;
        mctx.fillRect(paneX + 1, glassY + 2, paneW - 2, glassH - 4);
        mctx.fillStyle = stripCol;
        mctx.fillRect(paneX + 2, glassY + 3, paneW - 4, 3);
      } else if (hash < 52) {
        // Ultra-subtle dim ceiling strip for continuous architectural horizon lines
        mctx.fillStyle = "rgba(186, 230, 253, 0.18)";
        mctx.fillRect(paneX + 2, glassY + 3, paneW - 4, 2);
      }
    }
  }

  return { canvas, maskCanvas };
}

function makeRepeatedCanvasTextures({ canvas, maskCanvas }, repeatX = 1, repeatY = 1) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(maskCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(repeatX, repeatY);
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

  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, 256, 256);

  const shades = ["#1e293b", "#243146", "#2c3a52", "#222e42"];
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
 * Muted deep forest-slate cyberpunk garden lawn stripes texture.
 */
function createParkGrassTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? "#16382d" : "#1c4538";
    ctx.fillRect(x, 0, 32, 256);
  }
  ctx.fillStyle = "rgba(45, 95, 76, 0.22)";
  for (let i = 0; i < 140; i += 1) {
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
 * Deep obsidian-violet & gold techno-magic canyon floor texture.
 */
function createSeineWaterTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "#070412");
  grad.addColorStop(0.5, "#170b33");
  grad.addColorStop(1, "#070412");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle geometric arcane grid conduits
  ctx.strokeStyle = "rgba(139, 92, 246, 0.28)";
  ctx.lineWidth = 1.5;
  for (let y = 16; y < 128; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 64);
    ctx.lineTo(x, 128);
    ctx.stroke();
  }

  // Luminous violet & warm gold circuit filaments
  for (let i = 0; i < 38; i += 1) {
    const rx = (i * 61) % 236;
    const ry = 8 + ((i * 37) % 112);
    const w = 18 + (i % 4) * 12;
    ctx.fillStyle =
      i % 3 === 0 ? "rgba(245, 158, 11, 0.55)" : "rgba(168, 85, 247, 0.45)";
    ctx.fillRect(rx, ry, w, 2);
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
 * Additive violet & gold techno-magic data-stream texture on black background.
 */
function createSeineStreakTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 256, 128);

  for (let i = 0; i < 72; i += 1) {
    const rx = (i * 47) % 232;
    const ry = 4 + ((i * 29) % 118);
    const len = 18 + (i % 5) * 11;
    const isGold = i % 3 === 0;
    ctx.fillStyle = isGold ? "rgba(251, 191, 36, 0.92)" : "rgba(192, 132, 252, 0.85)";
    ctx.fillRect(rx, ry, len, 2);
    // Bright leading data packet head
    ctx.fillStyle = isGold ? "#fef3c7" : "#f3e8ff";
    ctx.fillRect(rx + len - 3, ry - 0.5, 4, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 1);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Industrial loft exposed brick accent wall CanvasTexture (256x256).
 */
function createLoftBrickTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#2b211e";
  ctx.fillRect(0, 0, 256, 256);

  const brickTones = ["#7c3a27", "#8f4530", "#6e3222", "#9b4f38", "#5f2c20"];
  const rowH = 16;
  const colW = 36;
  for (let r = 0; r < 16; r += 1) {
    const shift = (r % 2) * (colW / 2);
    for (let c = -1; c < 8; c += 1) {
      const tone = brickTones[(r * 5 + c * 3 + 11) % brickTones.length];
      ctx.fillStyle = tone;
      ctx.fillRect(c * colW + shift + 1.5, r * rowH + 1.5, colW - 3, rowH - 3);
      ctx.fillStyle = "rgba(255, 224, 194, 0.08)";
      ctx.fillRect(c * colW + shift + 2, r * rowH + 2, colW - 4, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Architectural warm-slate textured micro-cement loft wall CanvasTexture (256x256).
 */
function createConcretePlasterTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#364152";
  ctx.fillRect(0, 0, 256, 256);

  const patches = ["#3c485c", "#2f3949", "#424f64", "#333d4e"];
  for (let i = 0; i < 160; i += 1) {
    ctx.fillStyle = patches[i % patches.length];
    ctx.fillRect((i * 53) % 240, (i * 97) % 240, 18 + (i % 14), 10 + (i % 8));
  }
  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  for (let y = 0; y < 256; y += 64) {
    ctx.fillRect(0, y, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.2);
  tex.anisotropy = 4;
  return tex;
}

/**
 * 512x512 glowing golden-violet geometric arcane sigil CanvasTexture.
 */
function createArcaneRuneCircleTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  const radial = ctx.createRadialGradient(cx, cy, 30, cx, cy, 248);
  radial.addColorStop(0, "rgba(168, 85, 247, 0.30)");
  radial.addColorStop(0.55, "rgba(124, 58, 237, 0.16)");
  radial.addColorStop(0.88, "rgba(245, 158, 11, 0.22)");
  radial.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = radial;
  ctx.beginPath();
  ctx.arc(cx, cy, 248, 0, Math.PI * 2);
  ctx.fill();

  const rings = [
    [240, "#f59e0b", 4],
    [224, "#a855f7", 2.5],
    [186, "#fbbf24", 3],
    [142, "#c084fc", 2],
    [94, "#f59e0b", 2.5],
  ];
  rings.forEach(([r, col, lw]) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Two rotated inscribed squares forming an arcane octagram
  [0, Math.PI / 4].forEach((rot, idx) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = idx === 0 ? "rgba(251, 191, 36, 0.85)" : "rgba(192, 132, 252, 0.85)";
    ctx.lineWidth = 2.5;
    const half = 132;
    ctx.strokeRect(-half, -half, half * 2, half * 2);
    ctx.restore();
  });

  // Radial rune ticks and glyph nodes
  for (let i = 0; i < 16; i += 1) {
    const ang = (i * Math.PI * 2) / 16;
    const x1 = cx + Math.cos(ang) * 190;
    const y1 = cy + Math.sin(ang) * 190;
    const x2 = cx + Math.cos(ang) * 222;
    const y2 = cy + Math.sin(ang) * 222;
    ctx.strokeStyle = i % 2 === 0 ? "#fde68a" : "#c084fc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Small diamond sigil between ticks
    const gx = cx + Math.cos(ang + Math.PI / 16) * 206;
    const gy = cy + Math.sin(ang + Math.PI / 16) * 206;
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 128x256 street info/coffee terminal screen CanvasTexture.
 */
function createKioskScreenTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#091122";
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 250);

  ctx.fillStyle = "#0ea5e9";
  ctx.fillRect(8, 10, 112, 32);
  ctx.fillStyle = "#ffffff";
  ctx.font = '800 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("CITY TERMINAL", 64, 31);

  // Mini boulevard map card
  ctx.fillStyle = "#132038";
  ctx.fillRect(10, 52, 108, 72);
  ctx.strokeStyle = "#a855f7";
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 52, 108, 72);
  ctx.fillStyle = "#fbbf24";
  ctx.fillRect(16, 86, 96, 6);
  ctx.fillStyle = "#22d3ee";
  [26, 64, 100].forEach((nx, i) => {
    ctx.beginPath();
    ctx.arc(nx, i % 2 === 0 ? 70 : 106, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Action buttons
  const btnColors = ["#10b981", "#f59e0b", "#a855f7", "#38bdf8"];
  for (let i = 0; i < 4; i += 1) {
    ctx.fillStyle = btnColors[i];
    ctx.fillRect(12, 138 + i * 26, 104, 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Gold-rimmed obsidian desk nameplate CanvasTexture (256x64).
 */
export function makeNameplateTexture(label = "МЭР") {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0b0f1c";
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = "#eab308";
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 250, 58);

  ctx.fillStyle = "#fde68a";
  ctx.font = '800 28px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
const curtainWallCanvases = createCurtainWallCanvases();
const skylineTextures = makeRepeatedCanvasTextures(curtainWallCanvases, 1, 2.8);
const skyscraperTextures = makeRepeatedCanvasTextures(curtainWallCanvases, 1.5, 2.2);
const cobblestoneTexture = createCobblestoneTexture();
const parkGrassTexture = createParkGrassTexture();
const loftBrickTexture = createLoftBrickTexture();
const loftPlasterTexture = createConcretePlasterTexture();
export const seineWaterTexture = createSeineWaterTexture();
export const seineStreakTexture = createSeineStreakTexture();
export const holoPylonTexture = createHoloPylonTexture();
export const arcaneRuneTexture = createArcaneRuneCircleTexture();
export const kioskScreenTexture = createKioskScreenTexture();

export const SHARED_MATERIALS = {
  limestoneWall: new THREE.MeshStandardMaterial({
    map: limestoneTexture,
    roughness: 0.68,
    metalness: 0.18,
  }),
  limestoneLower: new THREE.MeshStandardMaterial({
    color: "#273449",
    roughness: 0.58,
    metalness: 0.34,
  }),
  limestoneTrim: new THREE.MeshStandardMaterial({
    color: "#3d4a63",
    roughness: 0.5,
    metalness: 0.35,
  }),
  loftBrickWall: new THREE.MeshStandardMaterial({
    map: loftBrickTexture,
    roughness: 0.88,
    metalness: 0.04,
  }),
  loftPlasterWall: new THREE.MeshStandardMaterial({
    map: loftPlasterTexture,
    roughness: 0.82,
    metalness: 0.06,
  }),
  loftGlassPartition: new THREE.MeshStandardMaterial({
    color: "#bae6fd",
    transparent: true,
    opacity: 0.24,
    roughness: 0.08,
    metalness: 0.15,
    depthWrite: false,
  }),
  blackMetalFrame: new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.32,
    metalness: 0.72,
  }),
  whitePlanter: new THREE.MeshStandardMaterial({
    color: "#f1f5f9",
    roughness: 0.35,
    metalness: 0.05,
  }),
  ergoChairMesh: new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.65,
    metalness: 0.12,
  }),
  pendantGlow: new THREE.MeshStandardMaterial({
    color: "#fffbeb",
    emissive: new THREE.Color("#fde68a"),
    emissiveIntensity: 1.35,
    toneMapped: false,
  }),
  bridgeGlass: new THREE.MeshStandardMaterial({
    color: "#cbd5e1",
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
    metalness: 0.2,
    depthWrite: false,
  }),
  warmDeckGlow: new THREE.MeshBasicMaterial({
    color: "#fbbf24",
    toneMapped: false,
  }),
  obsidianStone: new THREE.MeshStandardMaterial({
    color: "#0c0f1a",
    roughness: 0.3,
    metalness: 0.72,
  }),
  arcaneGold: new THREE.MeshStandardMaterial({
    color: "#eab308",
    roughness: 0.24,
    metalness: 0.85,
  }),
  billiardFelt: new THREE.MeshStandardMaterial({
    color: "#0f766e",
    roughness: 0.85,
    metalness: 0.02,
  }),
  loungeSofa: new THREE.MeshStandardMaterial({
    color: "#334155",
    roughness: 0.82,
    metalness: 0.04,
  }),
  violetNeon: new THREE.MeshBasicMaterial({
    color: "#a855f7",
    toneMapped: false,
  }),
  mansardRoof: new THREE.MeshStandardMaterial({
    map: mansardRoofTexture,
    roughness: 0.42,
    metalness: 0.48,
  }),
  steelDark: new THREE.MeshStandardMaterial({
    color: "#1e293b",
    roughness: 0.38,
    metalness: 0.65,
  }),
  steelTrim: new THREE.MeshStandardMaterial({
    color: "#273449",
    roughness: 0.34,
    metalness: 0.62,
  }),
  skyscraperFacade: new THREE.MeshStandardMaterial({
    map: skyscraperTextures.map,
    emissiveMap: skyscraperTextures.emissiveMap,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 1.2,
    roughness: 0.22,
    metalness: 0.65,
  }),
  skylineFacade: new THREE.MeshStandardMaterial({
    map: skylineTextures.map,
    emissiveMap: skylineTextures.emissiveMap,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 1.05,
    roughness: 0.28,
    metalness: 0.55,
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
    color: "#1e3a5f",
    emissive: new THREE.Color("#7dd3fc"),
    emissiveIntensity: 1.1,
    roughness: 0.16,
    metalness: 0.5,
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
    color: "#214735",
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

const dashboardMaterialCache = new Map();

/**
 * Cached 512x256 procedural widescreen loft dashboard CanvasTexture per district.
 */
export function getDashboardMaterial(districtName = "Разработка", accent = "#22d3ee") {
  const key = `${districtName}:${accent}`;
  if (dashboardMaterialCache.has(key)) return dashboardMaterialCache.get(key);

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#070c18";
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 248);

  // Header strip
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(6, 6, 500, 38);
  ctx.fillStyle = accent;
  ctx.fillRect(6, 42, 500, 2);

  ctx.fillStyle = "#f8fafc";
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`${districtName.toUpperCase()} // LIVE DASHBOARD`, 18, 25);

  ctx.fillStyle = "#10b981";
  ctx.beginPath();
  ctx.arc(478, 25, 6, 0, Math.PI * 2);
  ctx.fill();

  if (districtName === "Разработка") {
    // CI/CD pipeline stages + code diff + throughput sparkline
    const stages = ["BUILD", "LINT", "TEST", "DEPLOY"];
    stages.forEach((st, i) => {
      const sx = 18 + i * 120;
      ctx.fillStyle = "#111c33";
      ctx.fillRect(sx, 54, 108, 34);
      ctx.strokeStyle = i < 3 ? "#10b981" : accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(sx, 54, 108, 34);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(st, sx + 54, 71);
    });

    // Left: Git diff / PR table
    ctx.fillStyle = "#0d1526";
    ctx.fillRect(18, 100, 250, 140);
    for (let r = 0; r < 7; r += 1) {
      const y = 110 + r * 18;
      ctx.fillStyle = r % 3 === 0 ? "#22c55e" : r % 3 === 1 ? "#ef4444" : "#38bdf8";
      ctx.fillRect(28, y, 8, 10);
      ctx.fillStyle = r % 2 === 0 ? "#cbd5e1" : "#64748b";
      ctx.fillRect(44, y + 2, 110 + ((r * 31) % 90), 6);
    }

    // Right: latency histogram
    ctx.fillStyle = "#0d1526";
    ctx.fillRect(280, 100, 214, 140);
    for (let b = 0; b < 8; b += 1) {
      const bh = 28 + ((b * 19 + 11) % 86);
      ctx.fillStyle = b % 2 === 0 ? "#10b981" : "#22d3ee";
      ctx.fillRect(294 + b * 24, 224 - bh, 14, bh);
    }
  } else if (districtName === "Аналитика") {
    // KPI cards + bar chart + trend + donut
    const kpis = [
      ["THROUGHPUT", "14.2K"],
      ["ACCURACY", "99.4%"],
      ["ANOMALIES", "0"],
    ];
    kpis.forEach(([k, v], i) => {
      const kx = 18 + i * 160;
      ctx.fillStyle = "#131b31";
      ctx.fillRect(kx, 54, 148, 52);
      ctx.fillStyle = "#94a3b8";
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.fillText(k, kx + 10, 70);
      ctx.fillStyle = accent;
      ctx.font = '800 20px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(v, kx + 10, 92);
    });

    // Trend curve card
    ctx.fillStyle = "#0d1526";
    ctx.fillRect(18, 118, 300, 122);
    ctx.strokeStyle = "#a855f7";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    [214, 198, 204, 170, 178, 148, 156, 134].forEach((py, idx) => {
      const px = 32 + idx * 38;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Donut gauge on right
    ctx.fillStyle = "#0d1526";
    ctx.fillRect(332, 118, 162, 122);
    ctx.lineWidth = 14;
    ctx.strokeStyle = "#1e293b";
    ctx.beginPath();
    ctx.arc(413, 179, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#22d3ee";
    ctx.beginPath();
    ctx.arc(413, 179, 38, -Math.PI / 2, Math.PI * 1.1);
    ctx.stroke();
  } else if (districtName === "Контент-Завод") {
    // 3 Kanban columns + viral metric bar
    const cols = [
      ["ИДЕИ", "#ec4899"],
      ["ПРОДАКШН", "#f59e0b"],
      ["РЕЛИЗ", "#10b981"],
    ];
    cols.forEach(([title, col], ci) => {
      const cx = 18 + ci * 160;
      ctx.fillStyle = "#11182c";
      ctx.fillRect(cx, 54, 148, 186);
      ctx.fillStyle = col;
      ctx.fillRect(cx, 54, 148, 24);
      ctx.fillStyle = "#0f172a";
      ctx.font = '800 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(title, cx + 74, 66);

      for (let card = 0; card < 3; card += 1) {
        const cy = 88 + card * 48;
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(cx + 10, cy, 128, 38);
        ctx.fillStyle = col;
        ctx.fillRect(cx + 10, cy, 5, 38);
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(cx + 22, cy + 10, 82, 6);
        ctx.fillStyle = "#64748b";
        ctx.fillRect(cx + 22, cy + 22, 54, 5);
      }
    });
  } else if (districtName === "Академия") {
    // Mastery bars & leaderboard
    const skills = ["Планирование", "Код", "Аналитика", "Критика", "Память"];
    ctx.fillStyle = "#0d1526";
    ctx.fillRect(18, 54, 290, 186);
    skills.forEach((sk, i) => {
      const y = 74 + i * 33;
      ctx.fillStyle = "#cbd5e1";
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.fillText(sk, 28, y);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(130, y - 6, 160, 12);
      ctx.fillStyle = i % 2 === 0 ? accent : "#38bdf8";
      ctx.fillRect(130, y - 6, 95 + ((i * 23) % 60), 12);
    });

    // Leaderboard on right
    ctx.fillStyle = "#0d1526";
    ctx.fillRect(322, 54, 172, 186);
    for (let r = 0; r < 5; r += 1) {
      const y = 72 + r * 32;
      ctx.fillStyle = r === 0 ? "#fbbf24" : "#22d3ee";
      ctx.fillRect(334, y, 22, 16);
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(366, y + 4, 108, 8);
    }
  } else {
    // Mayor executive 5-district command matrix
    const nodes = [
      ["Академия", "#22d3ee", 90, 95],
      ["Аналитика", "#a855f7", 256, 78],
      ["Контент", "#ec4899", 422, 95],
      ["Разработка", "#10b981", 150, 195],
      ["Кафе", "#f59e0b", 362, 195],
    ];
    nodes.forEach(([, col, nx, ny]) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(256, 145);
      ctx.lineTo(nx, ny);
      ctx.stroke();
    });
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(256, 145, 22, 0, Math.PI * 2);
    ctx.fill();
    nodes.forEach(([label, col, nx, ny]) => {
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(nx, ny, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(label, nx, ny + 32);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    emissiveMap: tex,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 1.05,
    roughness: 0.22,
    metalness: 0.12,
  });
  dashboardMaterialCache.set(key, mat);
  return mat;
}

export const SHARED_GEOMETRIES = {
  unitBox: new THREE.BoxGeometry(1, 1, 1),
  deskTop: new THREE.BoxGeometry(1.92, 0.08, 0.90),
  deskLeg: new THREE.BoxGeometry(0.06, 0.68, 0.06),
  monitorScreen: new THREE.BoxGeometry(0.72, 0.44, 0.045),
  monitorStand: new THREE.CylinderGeometry(0.045, 0.11, 0.24, 8),
  chairSeat: new THREE.BoxGeometry(0.48, 0.075, 0.48),
  chairBack: new THREE.BoxGeometry(0.44, 0.56, 0.065),
  chairHeadrest: new THREE.BoxGeometry(0.28, 0.14, 0.06),
  chairArmrest: new THREE.BoxGeometry(0.06, 0.2, 0.32),
  chairBase: new THREE.CylinderGeometry(0.04, 0.24, 0.38, 6),
  cafeTableTop: new THREE.CylinderGeometry(0.65, 0.65, 0.07, 16),
  cafeTablePedestal: new THREE.CylinderGeometry(0.07, 0.24, 0.68, 10),
  coffeeCup: new THREE.CylinderGeometry(0.06, 0.045, 0.09, 10),
  keyboard: new THREE.BoxGeometry(0.52, 0.025, 0.18),
  lampBase: new THREE.CylinderGeometry(0.08, 0.1, 0.03, 10),
  lampStem: new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6),
  lampShade: new THREE.ConeGeometry(0.11, 0.12, 10),
  planterPot: new THREE.CylinderGeometry(0.32, 0.25, 0.46, 12),
  plantFoliage: new THREE.DodecahedronGeometry(0.38, 1),
  plantFoliageTop: new THREE.DodecahedronGeometry(0.26, 1),
  pendantHousing: new THREE.BoxGeometry(1.4, 0.1, 0.22),
  pendantDiffuser: new THREE.BoxGeometry(1.32, 0.04, 0.16),
  bookshelfFrame: new THREE.BoxGeometry(1.8, 1.95, 0.42),
  bookItem: new THREE.BoxGeometry(0.11, 0.28, 0.32),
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
