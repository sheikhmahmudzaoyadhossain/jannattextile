'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { renderFabricSimulation, generateNormalMap } from '@/lib/weave-engine';
import {
  Download,
  Repeat,
  Sliders,
  Sparkles,
  Layers,
  ZoomIn,
  ZoomOut,
  Image as ImageIcon,
  CheckCircle2,
} from 'lucide-react';

export const Fabric2DSimView: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const normalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const {
    draft,
    warpColors,
    weftColors,
    yarnSettings,
    setYarnSettings,
    warpEnds,
    weftPicks,
    projectName,
  } = useWeaveStore();

  const [repeats, setRepeats] = useState<number>(3);
  const [pixelScale, setPixelScale] = useState<number>(8);
  const [viewMode, setViewMode] = useState<'fabric' | 'normal' | 'split'>('fabric');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Render Fabric Simulation
  const renderSim = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !draft.length) return;

    renderFabricSimulation({
      canvas,
      draft,
      warpColors,
      weftColors,
      yarnSettings,
      repeatsX: repeats,
      repeatsY: repeats,
      pixelScale,
    });

    // Also update normal map preview
    if (normalCanvasRef.current) {
      const nCanvas = generateNormalMap(draft, yarnSettings, repeats, repeats, pixelScale);
      const targetCtx = normalCanvasRef.current.getContext('2d');
      if (targetCtx) {
        normalCanvasRef.current.width = nCanvas.width;
        normalCanvasRef.current.height = nCanvas.height;
        targetCtx.drawImage(nCanvas, 0, 0);
      }
    }
  }, [draft, warpColors, weftColors, yarnSettings, repeats, pixelScale]);

  useEffect(() => {
    renderSim();
  }, [renderSim]);

  // Export Texture PNG
  const handleExportTexture = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsExporting(true);
    const link = document.createElement('a');
    link.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}_fabric_texture.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setTimeout(() => setIsExporting(false), 800);
  };

  // Export Normal Map PNG
  const handleExportNormalMap = () => {
    const nCanvas = generateNormalMap(draft, yarnSettings, repeats, repeats, pixelScale);
    const link = document.createElement('a');
    link.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}_normal_map.png`;
    link.href = nCanvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="flex h-full bg-cad-bg overflow-hidden">
      {/* Simulation Controls Panel (Left) */}
      <div className="w-60 border-r border-cad-border bg-cad-surface p-3 flex flex-col gap-3 overflow-y-auto shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cad-accent" />
            2D Fabric Realism Engine
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Physical optical simulation with cylindrical yarn curvature, contact shadows, and interlacing depth.
          </p>
        </div>

        {/* View Mode Switcher */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-300">Display Shader</label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-cad-panel rounded border border-cad-border text-xs">
            <button
              onClick={() => setViewMode('fabric')}
              className={`py-1.5 rounded text-center transition-colors ${
                viewMode === 'fabric' ? 'bg-cad-accent text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              Fabric RGB
            </button>
            <button
              onClick={() => setViewMode('normal')}
              className={`py-1.5 rounded text-center transition-colors ${
                viewMode === 'normal' ? 'bg-cad-accent text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              Normal Map
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`py-1.5 rounded text-center transition-colors ${
                viewMode === 'split' ? 'bg-cad-accent text-white font-medium' : 'text-slate-400 hover:text-white'
              }`}
            >
              Side-by-Side
            </button>
          </div>
        </div>

        {/* Repeat & Zoom */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 flex items-center gap-1.5">
              <Repeat className="w-3.5 h-3.5 text-blue-400" /> Pattern Repeat Tiling
            </span>
            <span className="font-mono text-cad-accent">{repeats}×{repeats}</span>
          </div>
          <input
            type="range"
            min={1}
            max={6}
            step={1}
            value={repeats}
            onChange={(e) => setRepeats(parseInt(e.target.value, 10))}
            className="w-full accent-blue-500 cursor-pointer"
          />

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-amber-400" /> Yarn Pixel Detail
            </span>
            <span className="font-mono text-amber-400">{pixelScale}px</span>
          </div>
          <input
            type="range"
            min={4}
            max={14}
            step={1}
            value={pixelScale}
            onChange={(e) => setPixelScale(parseInt(e.target.value, 10))}
            className="w-full accent-amber-500 cursor-pointer"
          />
        </div>

        {/* Physical Yarn Density & Structure */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <h3 className="text-xs font-semibold text-slate-200">Fabric Construction</h3>

          {/* Warp EPI */}
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Warp Density (EPI)</span>
              <span className="font-mono text-slate-200">{yarnSettings.warpEPI} ends/in</span>
            </div>
            <input
              type="range"
              min={15}
              max={80}
              value={yarnSettings.warpEPI}
              onChange={(e) => setYarnSettings({ warpEPI: parseInt(e.target.value, 10) })}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Weft PPI */}
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Weft Density (PPI)</span>
              <span className="font-mono text-slate-200">{yarnSettings.weftPPI} picks/in</span>
            </div>
            <input
              type="range"
              min={15}
              max={80}
              value={yarnSettings.weftPPI}
              onChange={(e) => setYarnSettings({ weftPPI: parseInt(e.target.value, 10) })}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Yarn Thickness */}
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Yarn Thickness / Gauge</span>
              <span className="font-mono text-slate-200">{yarnSettings.thickness} / 10</span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              value={yarnSettings.thickness}
              onChange={(e) => setYarnSettings({ thickness: parseInt(e.target.value, 10) })}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>

          {/* Twist Direction */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-400">Yarn Twist Direction</span>
            <div className="flex gap-1">
              {(['S', 'Z'] as const).map((dir) => (
                <button
                  key={dir}
                  onClick={() => setYarnSettings({ twist: dir })}
                  className={`px-3 py-1 rounded text-xs font-mono font-bold ${
                    yarnSettings.twist === dir
                      ? 'bg-cad-accent text-white'
                      : 'bg-cad-surface text-slate-400 hover:text-white border border-cad-border'
                  }`}
                >
                  {dir}-Twist
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Optical Shading & Specular */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <h3 className="text-xs font-semibold text-slate-200">Optical & Surface Finish</h3>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Luster / Specular Highlight</span>
              <span className="font-mono text-slate-200">{Math.round(yarnSettings.specular * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={yarnSettings.specular}
              onChange={(e) => setYarnSettings({ specular: parseFloat(e.target.value) })}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Yarn Roughness & Texture</span>
              <span className="font-mono text-slate-200">{Math.round(yarnSettings.roughness * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={yarnSettings.roughness}
              onChange={(e) => setYarnSettings({ roughness: parseFloat(e.target.value) })}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Export Buttons */}
        <div className="mt-auto pt-2 flex flex-col gap-2">
          <button
            onClick={handleExportTexture}
            disabled={isExporting}
            className="w-full py-2.5 px-4 rounded-lg bg-cad-accent hover:bg-cad-accentHover text-white text-xs font-medium flex items-center justify-center gap-2 shadow-lg transition-colors"
          >
            {isExporting ? <CheckCircle2 className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            Export Seamless Fabric Texture (.png)
          </button>

          <button
            onClick={handleExportNormalMap}
            className="w-full py-2.5 px-4 rounded-lg bg-cad-panel hover:bg-cad-hover text-slate-200 border border-cad-border text-xs font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Layers className="w-4 h-4 text-purple-400" />
            Export Normal / Bump Map (.png)
          </button>
        </div>
      </div>

      {/* Main Canvas Simulation Stage (Center) */}
      <div className="flex-1 bg-cad-bg p-6 overflow-auto flex items-center justify-center relative">
        <div className="flex gap-6 items-center justify-center">
          {/* Main Fabric Simulation Canvas */}
          <div
            className={`flex flex-col items-center gap-2 ${
              viewMode === 'normal' ? 'hidden' : 'block'
            }`}
          >
            <div className="text-xs text-slate-400 font-mono flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Seamless Interlaced Fabric Simulation
            </div>
            <div className="rounded-xl overflow-hidden border border-cad-border shadow-2xl bg-black">
              <canvas ref={canvasRef} className="block max-w-full max-h-[75vh]" />
            </div>
          </div>

          {/* Normal Map Canvas */}
          <div
            className={`flex flex-col items-center gap-2 ${
              viewMode === 'fabric' ? 'hidden' : 'block'
            }`}
          >
            <div className="text-xs text-purple-400 font-mono flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-400" />
              Tangent-Space Normal Map (PBR Bump)
            </div>
            <div className="rounded-xl overflow-hidden border border-purple-500/30 shadow-2xl bg-black">
              <canvas ref={normalCanvasRef} className="block max-w-full max-h-[75vh]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
