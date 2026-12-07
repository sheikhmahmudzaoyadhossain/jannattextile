import { YarnSettings, FabricLighting } from '@/types/weave';

export function calculateDrawdown(
  threading: number[],
  tieUp: number[][],
  treadling: number[],
  warpEnds: number,
  weftPicks: number,
  shafts: number,
  treadles: number
): number[][] {
  const draft: number[][] = [];
  for (let r = 0; r < weftPicks; r++) {
    const row: number[] = [];
    const t = treadling[r];
    for (let c = 0; c < warpEnds; c++) {
      const s = threading[c];
      if (s >= 0 && s < shafts && t >= 0 && t < treadles && tieUp[s]) {
        row.push(tieUp[s][t] === 1 ? 1 : 0);
      } else {
        row.push(0);
      }
    }
    draft.push(row);
  }
  return draft;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean.split('').map((char) => char + char).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return { r: 50, g: 50, b: 50 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return '#' + [clamp(r), clamp(g), clamp(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 0.0001)));
  return t * t * (3 - 2 * t);
}

// Fast deterministic spatial hash in [0, 1]
function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function getLightingTint(lighting: FabricLighting = 'studio'): {
  r: number;
  g: number;
  b: number;
  ambient: number;
  dirIntensity: number;
} {
  if (lighting === 'daylight') {
    return { r: 0.98, g: 1.0, b: 1.03, ambient: 0.42, dirIntensity: 0.72 };
  }
  if (lighting === 'warm') {
    return { r: 1.06, g: 0.99, b: 0.89, ambient: 0.36, dirIntensity: 0.76 };
  }
  return { r: 1.0, g: 1.0, b: 1.0, ambient: 0.38, dirIntensity: 0.75 };
}

export interface RenderFabricOptions {
  canvas: HTMLCanvasElement;
  draft: number[][];
  warpColors: string[];
  weftColors: string[];
  yarnSettings: YarnSettings;
  repeatsX?: number;
  repeatsY?: number;
  pixelScale?: number;
  applyMacroLighting?: boolean;
}

/**
 * Renders a single seamless base repeat tile using continuous float-aware optical yarn shading,
 * spun-yarn twist striations, slub irregularity, and soft fiber fuzz (zero harsh grid lines).
 */
export function renderSeamlessBaseTile(
  draft: number[][],
  warpColors: string[],
  weftColors: string[],
  yarnSettings: YarnSettings,
  cellW: number,
  cellH: number
): HTMLCanvasElement {
  const tileCanvas = document.createElement('canvas');
  const baseRows = draft.length;
  const baseCols = draft[0]?.length || 1;
  const width = Math.max(1, Math.round(baseCols * cellW));
  const height = Math.max(1, Math.round(baseRows * cellH));

  tileCanvas.width = width;
  tileCanvas.height = height;
  const ctx = tileCanvas.getContext('2d');
  if (!ctx) return tileCanvas;

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  const warpRgbList = warpColors.map(hexToRgb);
  const weftRgbList = weftColors.map(hexToRgb);

  const slubAmt = yarnSettings.slub ?? 0.15;
  const hairiness = yarnSettings.hairiness ?? 0.25;
  const tightness = yarnSettings.tightness ?? 0.88;
  const roughness = yarnSettings.roughness ?? 0.75;
  const specular = yarnSettings.specular ?? 0.25;
  const twistSign = yarnSettings.twist === 'S' ? 1 : -1;
  const light = getLightingTint(yarnSettings.lighting);

  // Yarn half-width coverage in normalized cell space (0.5 = half cell)
  const baseHalfWidth = 0.36 + tightness * 0.14; // 0.44 to 0.50

  for (let gy = 0; gy < height; gy++) {
    const rFloat = (gy / height) * baseRows;
    const r = Math.floor(rFloat) % baseRows;
    const fy = rFloat - Math.floor(rFloat); // 0..1 within row
    const weftRgb = weftRgbList[r] || { r: 240, g: 240, b: 240 };

    // Periodic phase along row (for organic weft slub & waviness)
    const rowPhase = (gy / height) * Math.PI * 2;
    const weftSeed = (r * 1.73) % 10;

    for (let gx = 0; gx < width; gx++) {
      const cFloat = (gx / width) * baseCols;
      const c = Math.floor(cFloat) % baseCols;
      const fx = cFloat - Math.floor(cFloat); // 0..1 within col
      const warpRgb = warpRgbList[c] || { r: 30, g: 58, b: 138 };

      const colPhase = (gx / width) * Math.PI * 2;
      const warpSeed = (c * 2.19) % 10;

      const isWarpUp = draft[r]?.[c] === 1;
      const upWarp = draft[(r - 1 + baseRows) % baseRows]?.[c] === 1;
      const downWarp = draft[(r + 1) % baseRows]?.[c] === 1;
      const leftWeft = draft[r]?.[(c - 1 + baseCols) % baseCols] === 0;
      const rightWeft = draft[r]?.[(c + 1) % baseCols] === 0;

      // Organic centerline wander & slub thickness modulation (periodic)
      const warpWander = Math.sin(colPhase * 2 + warpSeed) * slubAmt * 0.06;
      const weftWander = Math.sin(rowPhase * 2 + weftSeed) * slubAmt * 0.06;
      const warpSlubMod = 1 + Math.sin(colPhase * 3 + warpSeed * 2) * slubAmt * 0.16;
      const weftSlubMod = 1 + Math.sin(rowPhase * 3 + weftSeed * 2) * slubAmt * 0.16;

      // Distance from yarn centerline in normalized [-1, 1] space
      const uWarp = ((fx - 0.5 - warpWander) / (baseHalfWidth * warpSlubMod));
      const uWeft = ((fy - 0.5 - weftWander) / (baseHalfWidth * weftSlubMod));

      const absWarp = Math.abs(uWarp);
      const absWeft = Math.abs(uWeft);

      // Soft yarn coverage alpha with fiber feathering (eliminates harsh black grid lines)
      const feather = 0.14 + hairiness * 0.22;
      const warpAlpha = 1 - smoothstep(1.0 - feather, 1.0 + feather * 0.6, absWarp);
      const weftAlpha = 1 - smoothstep(1.0 - feather, 1.0 + feather * 0.6, absWeft);

      // Cylindrical curvature shading
      const warpCyl = Math.sqrt(Math.max(0.02, 1 - Math.min(1, absWarp * absWarp)));
      const weftCyl = Math.sqrt(Math.max(0.02, 1 - Math.min(1, absWeft * absWeft)));

      // Float-aware interlacing ambient occlusion (only dip at 1<->0 transitions!)
      let warpAO = 1.0;
      if (isWarpUp) {
        const topDip = upWarp ? 1.0 : smoothstep(0.0, 0.38, fy);
        const botDip = downWarp ? 1.0 : smoothstep(0.0, 0.38, 1.0 - fy);
        warpAO = 0.72 + 0.28 * Math.min(topDip, botDip);
      } else {
        // Under-yarn shadow when warp is beneath weft
        warpAO = 0.42;
      }

      let weftAO = 1.0;
      if (!isWarpUp) {
        const leftDip = leftWeft ? 1.0 : smoothstep(0.0, 0.38, fx);
        const rightDip = rightWeft ? 1.0 : smoothstep(0.0, 0.38, 1.0 - fx);
        weftAO = 0.72 + 0.28 * Math.min(leftDip, rightDip);
      } else {
        weftAO = 0.42;
      }

      // Spun-yarn twist striations (diagonal S/Z strands + fine fiber noise)
      const fiberNoise = (hash2D(gx * 0.7, gy * 0.7) - 0.5) * (0.08 + hairiness * 0.16);
      const warpTwist =
        Math.sin((fx * 10 + twistSign * fy * 8) * Math.PI + warpSeed) * (0.06 + roughness * 0.08);
      const weftTwist =
        Math.sin((fy * 10 - twistSign * fx * 8) * Math.PI + weftSeed) * (0.06 + roughness * 0.08);

      // Directional studio shading + specular highlight
      const warpDir = light.ambient + light.dirIntensity * (warpCyl * 0.85 + 0.15 - uWarp * 0.12);
      const weftDir = light.ambient + light.dirIntensity * (weftCyl * 0.85 + 0.15 - uWeft * 0.12);

      const warpSpec = Math.pow(warpCyl, 6) * specular * 55 * warpAO;
      const weftSpec = Math.pow(weftCyl, 6) * specular * 55 * weftAO;

      const warpShade = Math.max(0.15, warpDir * warpAO + warpTwist + fiberNoise);
      const weftShade = Math.max(0.15, weftDir * weftAO + weftTwist + fiberNoise);

      const wr = warpRgb.r * warpShade * light.r + warpSpec;
      const wg = warpRgb.g * warpShade * light.g + warpSpec;
      const wb = warpRgb.b * warpShade * light.b + warpSpec;

      const fr = weftRgb.r * weftShade * light.r + weftSpec;
      const fg = weftRgb.g * weftShade * light.g + weftSpec;
      const fb = weftRgb.b * weftShade * light.b + weftSpec;

      // Deep shadowed interstice base (not harsh pitch black, blends with yarn shadow)
      const bgR = (warpRgb.r + weftRgb.r) * 0.09;
      const bgG = (warpRgb.g + weftRgb.g) * 0.09;
      const bgB = (warpRgb.b + weftRgb.b) * 0.09;

      // Composite overlying yarn over underlying yarn smoothly
      let outR = bgR;
      let outG = bgG;
      let outB = bgB;

      if (isWarpUp) {
        // Weft underneath, Warp on top
        outR = bgR * (1 - weftAlpha) + fr * weftAlpha;
        outG = bgG * (1 - weftAlpha) + fg * weftAlpha;
        outB = bgB * (1 - weftAlpha) + fb * weftAlpha;

        outR = outR * (1 - warpAlpha) + wr * warpAlpha;
        outG = outG * (1 - warpAlpha) + wg * warpAlpha;
        outB = outB * (1 - warpAlpha) + wb * warpAlpha;
      } else {
        // Warp underneath, Weft on top
        outR = bgR * (1 - warpAlpha) + wr * warpAlpha;
        outG = bgG * (1 - warpAlpha) + wg * warpAlpha;
        outB = bgB * (1 - warpAlpha) + wb * warpAlpha;

        outR = outR * (1 - weftAlpha) + fr * weftAlpha;
        outG = outG * (1 - weftAlpha) + fg * weftAlpha;
        outB = outB * (1 - weftAlpha) + fb * weftAlpha;
      }

      const idx = (gy * width + gx) * 4;
      data[idx] = Math.max(0, Math.min(255, outR));
      data[idx + 1] = Math.max(0, Math.min(255, outG));
      data[idx + 2] = Math.max(0, Math.min(255, outB));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return tileCanvas;
}

/**
 * High-performance Photorealistic 2D Fabric Simulation renderer.
 * Renders a seamless optical base tile and tiles it crisply onto the target canvas.
 */
export function renderFabricSimulation({
  canvas,
  draft,
  warpColors,
  weftColors,
  yarnSettings,
  repeatsX = 1,
  repeatsY = 1,
  pixelScale = 12,
  applyMacroLighting = true,
}: RenderFabricOptions): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || !draft || draft.length === 0 || !draft[0] || draft[0].length === 0) return;

  const epi = Math.max(10, yarnSettings.warpEPI);
  const ppi = Math.max(10, yarnSettings.weftPPI);
  const densityRatio = Math.max(0.55, Math.min(1.8, ppi / epi));

  const cellW = Math.max(6, Math.round(pixelScale * (yarnSettings.thickness / 5)));
  const cellH = Math.max(6, Math.round(pixelScale * densityRatio * (yarnSettings.thickness / 5)));

  const baseTile = renderSeamlessBaseTile(draft, warpColors, weftColors, yarnSettings, cellW, cellH);

  canvas.width = baseTile.width * repeatsX;
  canvas.height = baseTile.height * repeatsY;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const pattern = ctx.createPattern(baseTile, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    for (let ry = 0; ry < repeatsY; ry++) {
      for (let rx = 0; rx < repeatsX; rx++) {
        ctx.drawImage(baseTile, rx * baseTile.width, ry * baseTile.height);
      }
    }
  }

  // Subtle macro studio lighting vignette/gradient across the swatch
  if (applyMacroLighting) {
    const grad = ctx.createRadialGradient(
      canvas.width * 0.35,
      canvas.height * 0.3,
      canvas.width * 0.1,
      canvas.width * 0.5,
      canvas.height * 0.5,
      canvas.width * 0.85
    );
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
    grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

/**
 * Generates a smooth, float-aware Tangent-Space Normal Map from the fabric weave heightfield.
 */
export function generateSeamlessNormalTile(
  draft: number[][],
  yarnSettings: YarnSettings,
  cellW: number,
  cellH: number
): HTMLCanvasElement {
  const tileCanvas = document.createElement('canvas');
  const baseRows = draft.length;
  const baseCols = draft[0]?.length || 1;
  const width = Math.max(1, Math.round(baseCols * cellW));
  const height = Math.max(1, Math.round(baseRows * cellH));

  tileCanvas.width = width;
  tileCanvas.height = height;
  const ctx = tileCanvas.getContext('2d');
  if (!ctx) return tileCanvas;

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;
  const tightness = yarnSettings.tightness ?? 0.88;
  const baseHalfWidth = 0.36 + tightness * 0.14;
  const twistSign = yarnSettings.twist === 'S' ? 1 : -1;

  for (let gy = 0; gy < height; gy++) {
    const rFloat = (gy / height) * baseRows;
    const r = Math.floor(rFloat) % baseRows;
    const fy = rFloat - Math.floor(rFloat);

    for (let gx = 0; gx < width; gx++) {
      const cFloat = (gx / width) * baseCols;
      const c = Math.floor(cFloat) % baseCols;
      const fx = cFloat - Math.floor(cFloat);

      const isWarpUp = draft[r]?.[c] === 1;
      const upWarp = draft[(r - 1 + baseRows) % baseRows]?.[c] === 1;
      const downWarp = draft[(r + 1) % baseRows]?.[c] === 1;
      const leftWeft = draft[r]?.[(c - 1 + baseCols) % baseCols] === 0;
      const rightWeft = draft[r]?.[(c + 1) % baseCols] === 0;

      const uWarp = Math.max(-1, Math.min(1, (fx - 0.5) / baseHalfWidth));
      const uWeft = Math.max(-1, Math.min(1, (fy - 0.5) / baseHalfWidth));

      let dzdx = 0;
      let dzdy = 0;

      if (isWarpUp) {
        dzdx = -uWarp * 1.45;
        const topSlope = upWarp ? 0 : (1 - smoothstep(0, 0.35, fy)) * 0.65;
        const botSlope = downWarp ? 0 : -(1 - smoothstep(0, 0.35, 1 - fy)) * 0.65;
        dzdy = topSlope + botSlope;
        // Micro twist normal ripple
        dzdx += Math.cos((fx * 10 + twistSign * fy * 8) * Math.PI) * 0.12;
      } else {
        dzdy = -uWeft * 1.45;
        const leftSlope = leftWeft ? 0 : (1 - smoothstep(0, 0.35, fx)) * 0.65;
        const rightSlope = rightWeft ? 0 : -(1 - smoothstep(0, 0.35, 1 - fx)) * 0.65;
        dzdx = leftSlope + rightSlope;
        dzdy += Math.cos((fy * 10 - twistSign * fx * 8) * Math.PI) * 0.12;
      }

      const len = Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1.0);
      const normX = -dzdx / len;
      const normY = -dzdy / len;
      const normZ = 1.0 / len;

      const idx = (gy * width + gx) * 4;
      data[idx] = Math.round((normX * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((normY * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((normZ * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return tileCanvas;
}

export function generateNormalMap(
  draft: number[][],
  yarnSettings: YarnSettings,
  repeatsX = 1,
  repeatsY = 1,
  pixelScale = 12
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const epi = Math.max(10, yarnSettings.warpEPI);
  const ppi = Math.max(10, yarnSettings.weftPPI);
  const densityRatio = Math.max(0.55, Math.min(1.8, ppi / epi));

  const cellW = Math.max(6, Math.round(pixelScale * (yarnSettings.thickness / 5)));
  const cellH = Math.max(6, Math.round(pixelScale * densityRatio * (yarnSettings.thickness / 5)));

  const baseTile = generateSeamlessNormalTile(draft, yarnSettings, cellW, cellH);

  canvas.width = baseTile.width * repeatsX;
  canvas.height = baseTile.height * repeatsY;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const pattern = ctx.createPattern(baseTile, 'repeat');
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

/**
 * Asynchronous chunked 2K / 4K / 8K seamless PNG exporter.
 * Renders an ultra-sharp seamless base tile and tiles it across the target resolution
 * without blocking the browser UI thread.
 */
export async function exportUltraHDTextureAsync(params: {
  type: 'diffuse' | 'normal';
  targetResolution: 2048 | 4096 | 8192;
  draft: number[][];
  warpColors: string[];
  weftColors: string[];
  yarnSettings: YarnSettings;
  onProgress?: (pct: number) => void;
}): Promise<Blob | null> {
  const {
    type,
    targetResolution,
    draft,
    warpColors,
    weftColors,
    yarnSettings,
    onProgress,
  } = params;

  onProgress?.(10);
  await new Promise((r) => setTimeout(r, 16));

  const baseRows = draft.length;
  const baseCols = draft[0]?.length || 1;
  const epi = Math.max(10, yarnSettings.warpEPI);
  const ppi = Math.max(10, yarnSettings.weftPPI);
  const densityRatio = Math.max(0.55, Math.min(1.8, ppi / epi));

  // Determine tile repeats so each repeat is crisp (~512px - 1024px) and seamlessly fills targetResolution
  const approxRepeats = targetResolution >= 8192 ? 8 : targetResolution >= 4096 ? 6 : 4;
  const cellW = Math.max(16, Math.round(targetResolution / (approxRepeats * baseCols)));
  const cellH = Math.max(16, Math.round(cellW * densityRatio));

  onProgress?.(25);
  await new Promise((r) => setTimeout(r, 16));

  const baseTile =
    type === 'diffuse'
      ? renderSeamlessBaseTile(draft, warpColors, weftColors, yarnSettings, cellW, cellH)
      : generateSeamlessNormalTile(draft, yarnSettings, cellW, cellH);

  onProgress?.(60);
  await new Promise((r) => setTimeout(r, 16));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetResolution;
  outCanvas.height = targetResolution;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Tile in chunks so 8192x8192 never stalls the UI
  const colsNeeded = Math.ceil(targetResolution / baseTile.width);
  const rowsNeeded = Math.ceil(targetResolution / baseTile.height);

  for (let ry = 0; ry < rowsNeeded; ry++) {
    for (let rx = 0; rx < colsNeeded; rx++) {
      ctx.drawImage(baseTile, rx * baseTile.width, ry * baseTile.height);
    }
    if (ry % 2 === 0) {
      onProgress?.(60 + Math.round((ry / rowsNeeded) * 30));
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress?.(95);
  return await new Promise<Blob | null>((resolve) => {
    outCanvas.toBlob((blob) => {
      onProgress?.(100);
      resolve(blob);
    }, 'image/png');
  });
}
