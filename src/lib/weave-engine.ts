import { YarnSettings } from '@/types/weave';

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

export interface RenderFabricOptions {
  canvas: HTMLCanvasElement;
  draft: number[][];
  warpColors: string[];
  weftColors: string[];
  yarnSettings: YarnSettings;
  repeatsX?: number;
  repeatsY?: number;
  pixelScale?: number;
}

/**
 * High-fidelity 2D Fabric Simulation renderer.
 * Features:
 * - Cylindrical yarn shading with 3D highlight/shadow profile
 * - Under-yarn contact shadows at interlacing points
 * - Yarn twist micro-texture simulation
 * - Density aspect ratio (EPI vs PPI)
 */
export function renderFabricSimulation({
  canvas,
  draft,
  warpColors,
  weftColors,
  yarnSettings,
  repeatsX = 1,
  repeatsY = 1,
  pixelScale = 8,
}: RenderFabricOptions): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || !draft || draft.length === 0 || !draft[0] || draft[0].length === 0) return;

  const baseRows = draft.length;
  const baseCols = draft[0].length;
  const totalCols = baseCols * repeatsX;
  const totalRows = baseRows * repeatsY;

  // Aspect ratio based on EPI vs PPI
  const epi = Math.max(10, yarnSettings.warpEPI);
  const ppi = Math.max(10, yarnSettings.weftPPI);
  const densityRatio = ppi / epi;

  const cellW = Math.round(pixelScale * (yarnSettings.thickness / 5));
  const cellH = Math.round(pixelScale * densityRatio * (yarnSettings.thickness / 5));

  canvas.width = totalCols * cellW;
  canvas.height = totalRows * cellH;

  // Fill dark background for fabric porosity
  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Pre-calculate RGB colors for fast blending
  const warpRgbList = warpColors.map(hexToRgb);
  const weftRgbList = weftColors.map(hexToRgb);

  // Create an offscreen buffer for ultra-fast pixel rendering or draw directly
  const imgData = ctx.createImageData(canvas.width, canvas.height);
  const data = imgData.data;

  // Draw interlaced yarns
  for (let r = 0; r < totalRows; r++) {
    const draftR = r % baseRows;
    const weftRgb = weftRgbList[draftR] || { r: 240, g: 240, b: 240 };
    const yStart = r * cellH;

    for (let c = 0; c < totalCols; c++) {
      const draftC = c % baseCols;
      const isWarpUp = draft[draftR][draftC] === 1;
      const warpRgb = warpRgbList[draftC] || { r: 30, g: 58, b: 138 };
      const xStart = c * cellW;

      // Render each pixel of the interlacing cell
      for (let py = 0; py < cellH; py++) {
        const globalY = yStart + py;
        if (globalY >= canvas.height) continue;

        // Normalized y coordinate in cell (-1 to 1) for cylindrical curve
        const ny = (py / (cellH - 1 || 1)) * 2 - 1;
        const weftCylinderShade = Math.sqrt(Math.max(0, 1 - ny * ny)); // Arc profile

        for (let px = 0; px < cellW; px++) {
          const globalX = xStart + px;
          if (globalX >= canvas.width) continue;

          // Normalized x coordinate in cell (-1 to 1)
          const nx = (px / (cellW - 1 || 1)) * 2 - 1;
          const warpCylinderShade = Math.sqrt(Math.max(0, 1 - nx * nx));

          let rVal = 0;
          let gVal = 0;
          let bVal = 0;

          if (isWarpUp) {
            // Warp yarn is on top
            // Shadow on edges of warp yarn where it drops
            const edgeShadow = Math.min(1, Math.sin((px / cellW) * Math.PI) * 1.2);
            // Shadow at top and bottom where weft enters underneath
            const underShadow = 0.8 + 0.2 * Math.sin((py / cellH) * Math.PI);
            
            // Specular highlight in center
            const spec = Math.pow(warpCylinderShade, 4) * yarnSettings.specular * 60;
            const factor = (warpCylinderShade * 0.7 + 0.3) * edgeShadow * underShadow;

            rVal = warpRgb.r * factor + spec;
            gVal = warpRgb.g * factor + spec;
            bVal = warpRgb.b * factor + spec;
          } else {
            // Weft yarn is on top
            const edgeShadow = Math.min(1, Math.sin((py / cellH) * Math.PI) * 1.2);
            const underShadow = 0.8 + 0.2 * Math.sin((px / cellW) * Math.PI);

            const spec = Math.pow(weftCylinderShade, 4) * yarnSettings.specular * 60;
            const factor = (weftCylinderShade * 0.7 + 0.3) * edgeShadow * underShadow;

            rVal = weftRgb.r * factor + spec;
            gVal = weftRgb.g * factor + spec;
            bVal = weftRgb.b * factor + spec;
          }

          // Subtle yarn twist noise
          const twistFreq = yarnSettings.twist === 'S' ? (px + py) : (px - py);
          const twistNoise = 1 + Math.sin(twistFreq * 0.8) * (yarnSettings.roughness * 0.15);

          const idx = (globalY * canvas.width + globalX) * 4;
          data[idx] = Math.max(0, Math.min(255, rVal * twistNoise));
          data[idx + 1] = Math.max(0, Math.min(255, gVal * twistNoise));
          data[idx + 2] = Math.max(0, Math.min(255, bVal * twistNoise));
          data[idx + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Generates a realistic Normal Map (RGB encoding tangent-space vectors) from the 2D fabric heightfield.
 */
export function generateNormalMap(
  draft: number[][],
  yarnSettings: YarnSettings,
  repeatsX = 1,
  repeatsY = 1,
  pixelScale = 8
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const baseRows = draft.length;
  const baseCols = draft[0].length;
  const totalCols = baseCols * repeatsX;
  const totalRows = baseRows * repeatsY;

  const cellW = Math.round(pixelScale * (yarnSettings.thickness / 5));
  const cellH = Math.round(pixelScale * (yarnSettings.weftPPI / yarnSettings.warpEPI) * (yarnSettings.thickness / 5));

  canvas.width = totalCols * cellW;
  canvas.height = totalRows * cellH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imgData = ctx.createImageData(canvas.width, canvas.height);
  const data = imgData.data;

  // Height map helper: warp up gives height based on warp cylinder, weft up gives height based on weft cylinder
  for (let r = 0; r < totalRows; r++) {
    const draftR = r % baseRows;
    const yStart = r * cellH;

    for (let c = 0; c < totalCols; c++) {
      const draftC = c % baseCols;
      const isWarpUp = draft[draftR][draftC] === 1;
      const xStart = c * cellW;

      for (let py = 0; py < cellH; py++) {
        const globalY = yStart + py;
        if (globalY >= canvas.height) continue;
        const ny = (py / (cellH - 1 || 1)) * 2 - 1; // -1 to 1

        for (let px = 0; px < cellW; px++) {
          const globalX = xStart + px;
          if (globalX >= canvas.width) continue;
          const nx = (px / (cellW - 1 || 1)) * 2 - 1; // -1 to 1

          let dzdx = 0;
          let dzdy = 0;

          if (isWarpUp) {
            // Slope along x
            dzdx = -nx * 1.5;
            dzdy = -Math.sin(ny * Math.PI) * 0.3;
          } else {
            // Slope along y
            dzdx = -Math.sin(nx * Math.PI) * 0.3;
            dzdy = -ny * 1.5;
          }

          // Normal vector: (-dzdx, -dzdy, 1) normalized
          const len = Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1.0);
          const normX = -dzdx / len;
          const normY = -dzdy / len;
          const normZ = 1.0 / len;

          const idx = (globalY * canvas.width + globalX) * 4;
          data[idx] = Math.round((normX * 0.5 + 0.5) * 255);     // R (X)
          data[idx + 1] = Math.round((normY * 0.5 + 0.5) * 255); // G (Y)
          data[idx + 2] = Math.round((normZ * 0.5 + 0.5) * 255); // B (Z)
          data[idx + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
