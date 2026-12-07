'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { extractClientKMeans } from '@/lib/client-scanner';
import { hexToRgb, rgbToHex } from '@/lib/weave-engine';
import {
  Sparkles,
  Upload,
  ArrowRight,
  Layers,
  Palette,
  Eye,
  CheckCircle2,
  Sliders,
} from 'lucide-react';

interface WeaveTemplate {
  id: string;
  name: string;
  width: number;
  height: number;
  matrix: number[][];
}

const WEAVE_TEMPLATES: WeaveTemplate[] = [
  {
    id: 'plain',
    name: 'Plain 1/1',
    width: 2,
    height: 2,
    matrix: [
      [1, 0],
      [0, 1],
    ],
  },
  {
    id: 'twill-2-2',
    name: '2/2 Twill',
    width: 4,
    height: 4,
    matrix: [
      [1, 1, 0, 0],
      [0, 1, 1, 0],
      [0, 0, 1, 1],
      [1, 0, 0, 1],
    ],
  },
  {
    id: 'twill-3-1',
    name: '3/1 Warp Twill',
    width: 4,
    height: 4,
    matrix: [
      [1, 1, 1, 0],
      [0, 1, 1, 1],
      [1, 0, 1, 1],
      [1, 1, 0, 1],
    ],
  },
  {
    id: 'twill-1-3',
    name: '1/3 Weft Twill',
    width: 4,
    height: 4,
    matrix: [
      [0, 0, 0, 1],
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
    ],
  },
  {
    id: 'satin-5',
    name: '5-End Satin',
    width: 5,
    height: 5,
    matrix: [
      [1, 0, 0, 0, 0],
      [0, 0, 1, 0, 0],
      [0, 0, 0, 0, 1],
      [0, 1, 0, 0, 0],
      [0, 0, 0, 1, 0],
    ],
  },
  {
    id: 'sateen-5',
    name: '5-End Sateen (Weft-Faced)',
    width: 5,
    height: 5,
    matrix: [
      [0, 1, 1, 1, 1],
      [1, 1, 0, 1, 1],
      [1, 1, 1, 1, 0],
      [1, 0, 1, 1, 1],
      [1, 1, 1, 0, 1],
    ],
  },
  {
    id: 'basket-2-2',
    name: '2/2 Basket',
    width: 4,
    height: 4,
    matrix: [
      [1, 1, 0, 0],
      [1, 1, 0, 0],
      [0, 0, 1, 1],
      [0, 0, 1, 1],
    ],
  },
];

export const ArtworkJacquardView: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const hiddenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const { loadFullDraft, setActiveView } = useWeaveStore();

  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [targetWidth, setTargetWidth] = useState<number>(32);
  const [targetHeight, setTargetHeight] = useState<number>(32);
  const [numColors, setNumColors] = useState<number>(3);
  const [palette, setPalette] = useState<string[]>([]);
  const [colorBindings, setColorBindings] = useState<Record<number, string>>({});
  const [quantizedMatrix, setQuantizedMatrix] = useState<number[][] | null>(null);
  const [compiledDraft, setCompiledDraft] = useState<number[][] | null>(null);

  // Generate initial geometric motif sample artwork
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background color
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 160, 160);

    // Diamond motif
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.moveTo(80, 20);
    ctx.lineTo(140, 80);
    ctx.lineTo(80, 140);
    ctx.lineTo(20, 80);
    ctx.closePath();
    ctx.fill();

    // Inner circle motif
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(80, 80, 30, 0, Math.PI * 2);
    ctx.fill();

    setImageSrc(canvas.toDataURL('image/png'));
  }, []);

  // Process Artwork Image: Quantize to N colors and get index map
  const processArtwork = useCallback(() => {
    if (!imageSrc) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = hiddenCanvasRef.current || document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Draw and resample image to target draft dimensions
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight);
      const data = imgData.data;

      // Extract palette
      const extractedPalette = extractClientKMeans(data, numColors);
      setPalette(extractedPalette);

      // Convert palette to RGB array for distance matching
      const paletteRgb = extractedPalette.map(hexToRgb);

      // Quantize each pixel
      const matrix: number[][] = [];
      for (let y = 0; y < targetHeight; y++) {
        const row: number[] = [];
        for (let x = 0; x < targetWidth; x++) {
          const idx = (y * targetWidth + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];

          // Find closest color in palette
          let minDist = Infinity;
          let bestIdx = 0;
          for (let p = 0; p < paletteRgb.length; p++) {
            const pr = paletteRgb[p];
            const dist = (r - pr.r) ** 2 + (g - pr.g) ** 2 + (b - pr.b) ** 2;
            if (dist < minDist) {
              minDist = dist;
              bestIdx = p;
            }
          }
          row.push(bestIdx);
        }
        matrix.push(row);
      }
      setQuantizedMatrix(matrix);

      // Default bindings
      const newBindings: Record<number, string> = {};
      extractedPalette.forEach((_, idx) => {
        const defaultTemplates = ['twill-3-1', 'sateen-5', 'plain', 'twill-2-2', 'basket-2-2'];
        newBindings[idx] = defaultTemplates[idx % defaultTemplates.length];
      });
      setColorBindings(newBindings);
    };
    img.src = imageSrc;
  }, [imageSrc, targetWidth, targetHeight, numColors]);

  useEffect(() => {
    processArtwork();
  }, [processArtwork]);

  // Compile Jacquard Draft from quantized matrix + structure bindings
  useEffect(() => {
    if (!quantizedMatrix) return;

    const draft: number[][] = [];
    const templateMap = new Map(WEAVE_TEMPLATES.map((t) => [t.id, t]));

    for (let r = 0; r < targetHeight; r++) {
      const row: number[] = [];
      for (let c = 0; c < targetWidth; c++) {
        const colorIdx = quantizedMatrix[r][c];
        const templateId = colorBindings[colorIdx] || 'plain';
        const template = templateMap.get(templateId) || WEAVE_TEMPLATES[0];

        const localR = r % template.height;
        const localC = c % template.width;
        row.push(template.matrix[localR][localC]);
      }
      draft.push(row);
    }

    setCompiledDraft(draft);

    // Draw preview canvas
    const canvas = previewCanvasRef.current;
    if (canvas) {
      canvas.width = targetWidth * 8;
      canvas.height = targetHeight * 8;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0f1117';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let r = 0; r < targetHeight; r++) {
          for (let c = 0; c < targetWidth; c++) {
            const isWarpUp = draft[r][c] === 1;
            ctx.fillStyle = isWarpUp ? '#38bdf8' : '#1e293b';
            ctx.fillRect(c * 8, r * 8, 7, 7);
          }
        }
      }
    }
  }, [quantizedMatrix, colorBindings, targetWidth, targetHeight]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setImageSrc(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyToMainEditor = () => {
    if (!compiledDraft) return;

    const shafts = Math.min(16, targetWidth);
    const treadles = Math.min(16, targetHeight);

    const threading = Array.from({ length: targetWidth }, (_, i) => i % shafts);
    const treadling = Array.from({ length: targetHeight }, (_, i) => i % treadles);
    const tieUp = Array.from({ length: shafts }, (_, s) =>
      Array.from({ length: treadles }, (_, t) => (s === t ? 1 : 0))
    );

    // Use primary palette colors for warp & weft
    const warpColor = palette[0] || '#38bdf8';
    const weftColor = palette[1] || '#ffffff';

    loadFullDraft({
      warpEnds: targetWidth,
      weftPicks: targetHeight,
      shafts,
      treadles,
      threading,
      tieUp,
      treadling,
      draft: compiledDraft,
      warpColors: Array(targetWidth).fill(warpColor),
      weftColors: Array(targetHeight).fill(weftColor),
      isDirectDraftMode: true,
    });

    setActiveView('editor');
  };

  return (
    <div className="flex h-full bg-cad-bg overflow-hidden">
      {/* Control Sidebar */}
      <div className="w-84 border-r border-cad-border bg-cad-surface p-4 flex flex-col gap-5 overflow-y-auto">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cad-accent" />
            Artwork-to-Weave (Jacquard / Dobby)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Segment artwork into distinct color zones and assign specialized weave structures to each zone.
          </p>
        </div>

        {/* Upload Artwork */}
        <div>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="image/*"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3 px-4 rounded-lg bg-cad-panel hover:bg-cad-hover border border-dashed border-cad-border hover:border-cad-accent text-slate-300 hover:text-white text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4 text-cad-accent" />
            Upload Artwork / Logo / Motif
          </button>
        </div>

        {/* Grid & Quantization Controls */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <h3 className="text-xs font-semibold text-slate-200">Resolution & Quantization</h3>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Target Draft Grid</span>
              <span className="font-mono text-cad-accent">{targetWidth} × {targetHeight}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 text-xs">
              {[24, 32, 48].map((size) => (
                <button
                  key={size}
                  onClick={() => {
                    setTargetWidth(size);
                    setTargetHeight(size);
                  }}
                  className={`py-1 rounded border ${
                    targetWidth === size
                      ? 'bg-cad-accent border-cad-accent text-white font-medium'
                      : 'border-cad-border text-slate-400 hover:text-white'
                  }`}
                >
                  {size}×{size}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Color Quantization Levels</span>
              <span className="font-mono text-purple-400">{numColors} colors</span>
            </div>
            <input
              type="range"
              min={2}
              max={6}
              value={numColors}
              onChange={(e) => setNumColors(parseInt(e.target.value, 10))}
              className="w-full accent-purple-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Color-to-Weave Binding Matrix */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-cad-accent" />
            Zone Structure Mapping
          </h3>

          <div className="space-y-2">
            {palette.map((colorHex, idx) => (
              <div
                key={idx}
                className="p-2 rounded bg-cad-surface border border-cad-border flex items-center gap-2"
              >
                <div
                  style={{ backgroundColor: colorHex }}
                  className="w-6 h-6 rounded border border-white/20 shrink-0"
                  title={`Color #${idx + 1}`}
                />
                <div className="flex-1">
                  <select
                    value={colorBindings[idx] || 'plain'}
                    onChange={(e) =>
                      setColorBindings((prev) => ({ ...prev, [idx]: e.target.value }))
                    }
                    className="w-full bg-cad-panel border border-cad-border text-slate-200 text-xs rounded px-2 py-1 outline-none"
                  >
                    {WEAVE_TEMPLATES.map((tmpl) => (
                      <option key={tmpl.id} value={tmpl.id}>
                        {tmpl.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Apply CTA */}
        <div className="mt-auto pt-2">
          <button
            onClick={handleApplyToMainEditor}
            disabled={!compiledDraft}
            className="w-full py-3 px-4 rounded-lg bg-cad-accent hover:bg-cad-accentHover text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            Apply to Main Weave Draft
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Preview Area */}
      <div className="flex-1 p-6 overflow-auto flex items-center justify-center gap-8">
        <canvas ref={hiddenCanvasRef} className="hidden" />

        {/* Artwork Input */}
        <div className="flex flex-col items-center gap-2">
          <div className="text-xs text-slate-400 font-mono flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            Quantized Color Zones
          </div>
          <div className="rounded-xl overflow-hidden border border-cad-border shadow-2xl bg-black">
            {imageSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageSrc}
                alt="Source Artwork"
                className="max-h-[50vh] max-w-[340px] object-contain block"
              />
            )}
          </div>
        </div>

        {/* Generated Jacquard Draft Preview */}
        <div className="flex flex-col items-center gap-2">
          <div className="text-xs text-cad-accent font-mono flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-cad-accent" />
            Generated Multi-Structure Weave Draft ({targetWidth}×{targetHeight})
          </div>
          <div className="rounded-xl overflow-hidden border border-cad-accent/30 shadow-2xl bg-black p-2">
            <canvas ref={previewCanvasRef} className="block rounded" />
          </div>
        </div>
      </div>
    </div>
  );
};
