import { rgbToHex, hexToRgb } from './weave-engine';

export interface ScanResult {
  draft: number[][];
  warpColors: string[];
  weftColors: string[];
  palette: string[];
  gridW: number;
  gridH: number;
  engineUsed: 'python-microservice' | 'client-canvas-fallback';
}

/**
 * Fast client-side K-Means clustering for color palette extraction.
 */
export function extractClientKMeans(pixels: Uint8ClampedArray, k = 4): string[] {
  const pixelCount = pixels.length / 4;
  if (pixelCount === 0) return ['#1e3a8a', '#f8fafc'];

  // Subsample up to 2000 random pixels for speed
  const sampleCount = Math.min(2000, pixelCount);
  const step = Math.max(1, Math.floor(pixelCount / sampleCount));
  const samples: [number, number, number][] = [];

  for (let i = 0; i < pixelCount; i += step) {
    const idx = i * 4;
    samples.push([pixels[idx], pixels[idx + 1], pixels[idx + 2]]);
  }

  // Initialize centroids with k-means++ or spread
  const centroids: [number, number, number][] = [];
  centroids.push(samples[Math.floor(Math.random() * samples.length)]);

  while (centroids.length < k && centroids.length < samples.length) {
    let bestDist = -1;
    let bestSample = samples[0];

    for (let s = 0; s < Math.min(samples.length, 100); s++) {
      const sample = samples[s];
      let minDist = Infinity;
      for (const c of centroids) {
        const d =
          (sample[0] - c[0]) ** 2 +
          (sample[1] - c[1]) ** 2 +
          (sample[2] - c[2]) ** 2;
        if (d < minDist) minDist = d;
      }
      if (minDist > bestDist) {
        bestDist = minDist;
        bestSample = sample;
      }
    }
    centroids.push([...bestSample]);
  }

  // Run 6 iterations
  for (let iter = 0; iter < 6; iter++) {
    const clusters: [number, number, number][][] = Array.from({ length: centroids.length }, () => []);

    for (const [r, g, b] of samples) {
      let minDist = Infinity;
      let clusterIdx = 0;

      centroids.forEach(([cr, cg, cb], idx) => {
        const dist = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
        if (dist < minDist) {
          minDist = dist;
          clusterIdx = idx;
        }
      });

      clusters[clusterIdx].push([r, g, b]);
    }

    // Update centroids
    clusters.forEach((cluster, idx) => {
      if (cluster.length > 0) {
        const sumR = cluster.reduce((acc, c) => acc + c[0], 0);
        const sumG = cluster.reduce((acc, c) => acc + c[1], 0);
        const sumB = cluster.reduce((acc, c) => acc + c[2], 0);
        centroids[idx] = [
          Math.round(sumR / cluster.length),
          Math.round(sumG / cluster.length),
          Math.round(sumB / cluster.length),
        ];
      }
    });
  }

  return centroids.map(([r, g, b]) => rgbToHex(r, g, b));
}

/**
 * Client-side Fabric Image Analysis fallback using HTML5 Canvas & gradient filtering.
 */
export function analyzeFabricImageClient(
  img: HTMLImageElement,
  gridW = 16,
  gridH = 16,
  numColors = 4,
  sensitivity = 1.0
): ScanResult {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not obtain canvas 2D context');
  }

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;

  // Extract color palette
  const palette = extractClientKMeans(data, numColors);
  const primaryWarp = palette[0] || '#1e3a8a';
  const primaryWeft = palette[1] || '#f8fafc';

  // Compute grayscale luminance map
  const gray = new Float32Array(canvas.width * canvas.height);
  for (let i = 0; i < data.length; i += 4) {
    // Standard perceptual luminance
    gray[i / 4] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }

  // Interlacement Grid analysis
  const cellW = canvas.width / gridW;
  const cellH = canvas.height / gridH;

  const draft: number[][] = [];
  const warpColors: string[] = Array(gridW).fill(primaryWarp);
  const weftColors: string[] = Array(gridH).fill(primaryWeft);

  for (let r = 0; r < gridH; r++) {
    const row: number[] = [];
    const yStart = Math.floor(r * cellH);
    const yEnd = Math.floor((r + 1) * cellH);

    for (let c = 0; c < gridW; c++) {
      const xStart = Math.floor(c * cellW);
      const xEnd = Math.floor((c + 1) * cellW);

      let gradXSum = 0;
      let gradYSum = 0;
      let pixelCount = 0;
      let luminanceSum = 0;

      for (let y = yStart + 1; y < yEnd - 1; y++) {
        for (let x = xStart + 1; x < xEnd - 1; x++) {
          const idx = y * canvas.width + x;
          // Simple Sobel derivative
          const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
          const gy = Math.abs(gray[idx + canvas.width] - gray[idx - canvas.width]);
          gradXSum += gx;
          gradYSum += gy;
          luminanceSum += gray[idx];
          pixelCount++;
        }
      }

      const avgGx = pixelCount ? gradXSum / pixelCount : 1;
      const avgGy = pixelCount ? gradYSum / pixelCount : 1;
      const avgLum = pixelCount ? luminanceSum / pixelCount : 128;

      // Vertical yarn features create horizontal transitions (high Gx)
      // Horizontal yarn features create vertical transitions (high Gy)
      const ratio = (avgGx / (avgGy + 0.001)) * sensitivity;
      const isWarpRaised = ratio > 1.05 || (ratio >= 0.95 && avgLum > 115) ? 1 : 0;

      row.push(isWarpRaised);
    }
    draft.push(row);
  }

  return {
    draft,
    warpColors,
    weftColors,
    palette,
    gridW,
    gridH,
    engineUsed: 'client-canvas-fallback',
  };
}

/**
 * Dispatches scan to FastAPI backend microservice with fallback to client canvas.
 */
export async function scanFabricHybrid(
  file: File,
  imgElement: HTMLImageElement,
  gridW = 16,
  gridH = 16,
  numColors = 4,
  sensitivity = 1.0
): Promise<ScanResult> {
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('grid_w', String(gridW));
    formData.append('grid_h', String(gridH));
    formData.append('num_colors', String(numColors));

    const response = await fetch('http://localhost:8000/api/scan-fabric', {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(3000), // 3s timeout
    });

    if (response.ok) {
      const data = await response.json();
      return {
        draft: data.draft,
        warpColors: data.warp_colors,
        weftColors: data.weft_colors,
        palette: data.palette,
        gridW,
        gridH,
        engineUsed: 'python-microservice',
      };
    }
  } catch {
    // Backend offline or timeout -> use client-side canvas fallback
  }

  // Fallback
  return analyzeFabricImageClient(imgElement, gridW, gridH, numColors, sensitivity);
}
