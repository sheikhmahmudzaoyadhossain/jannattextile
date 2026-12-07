'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import {
  renderFabricSimulation,
  generateNormalMap,
  exportUltraHDTextureAsync,
} from '@/lib/weave-engine';
import { FabricLighting } from '@/types/weave';
import {
  Download,
  Repeat,
  Sliders,
  Sparkles,
  Layers,
  ZoomIn,
  Sun,
  Eye,
  Maximize2,
  RefreshCw,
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
    projectName,
  } = useWeaveStore();

  // Scale & View Modes
  const [scaleMode, setScaleMode] = useState<'real' | 'macro'>('real');
  const [repeats, setRepeats] = useState<number>(14);
  const [macroZoom, setMacroZoom] = useState<number>(2.5);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [viewMode, setViewMode] = useState<'fabric' | 'normal' | 'split'>('fabric');
  const [exportRes, setExportRes] = useState<2048 | 4096 | 8192>(4096);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportLabel, setExportLabel] = useState<string>('');

  // Render HiDPI Fabric Simulation
  const renderSim = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !draft.length) return;

    const dpr = typeof window !== 'undefined' ? Math.max(2, window.devicePixelRatio || 2) : 2;
    const activeRepeats = scaleMode === 'real' ? repeats : 3;
    const basePixelScale = scaleMode === 'real' ? Math.max(4, Math.round(6 * dpr)) : Math.round(14 * dpr);

    renderFabricSimulation({
      canvas,
      draft,
      warpColors,
      weftColors,
      yarnSettings,
      repeatsX: activeRepeats,
      repeatsY: activeRepeats,
      pixelScale: basePixelScale,
      applyMacroLighting: true,
    });

    if (normalCanvasRef.current && viewMode !== 'fabric') {
      const nCanvas = generateNormalMap(
        draft,
        yarnSettings,
        activeRepeats,
        activeRepeats,
        basePixelScale
      );
      const targetCtx = normalCanvasRef.current.getContext('2d');
      if (targetCtx) {
        normalCanvasRef.current.width = nCanvas.width;
        normalCanvasRef.current.height = nCanvas.height;
        targetCtx.imageSmoothingEnabled = true;
        targetCtx.imageSmoothingQuality = 'high';
        targetCtx.drawImage(nCanvas, 0, 0);
      }
    }
  }, [draft, warpColors, weftColors, yarnSettings, scaleMode, repeats, viewMode]);

  useEffect(() => {
    renderSim();
  }, [renderSim]);

  // 2K / 4K / 8K Async Export
  const handleUltraHDExport = async (type: 'diffuse' | 'normal') => {
    setExportProgress(1);
    setExportLabel(
      `Rendering ${exportRes === 8192 ? '8K' : exportRes === 4096 ? '4K' : '2K'} ${
        type === 'diffuse' ? 'Fabric RGB' : 'Normal Map'
      }...`
    );

    const blob = await exportUltraHDTextureAsync({
      type,
      targetResolution: exportRes,
      draft,
      warpColors,
      weftColors,
      yarnSettings,
      onProgress: (pct) => setExportProgress(pct),
    });

    if (blob) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const resTag = exportRes === 8192 ? '8K' : exportRes === 4096 ? '4K' : '2K';
      const suffix = type === 'diffuse' ? `fabric_${resTag}` : `normal_${resTag}`;
      link.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}_${suffix}.png`;
      link.href = url;
      link.click();
      URL.revokeObjectURL(url);
    }

    setTimeout(() => {
      setExportProgress(null);
      setExportLabel('');
    }, 800);
  };

  return (
    <div className="flex h-full bg-cad-bg overflow-hidden">
      {/* Compact Optical Controls Sidebar */}
      <div className="w-60 border-r border-cad-border bg-cad-surface p-3 flex flex-col gap-3 overflow-y-auto shrink-0 text-xs">
        <div>
          <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cad-accent" />
            Optical Fabric Engine
          </h2>
          <p className="text-[10px] text-slate-400 mt-0.5">
            HiDPI continuous spun-yarn simulation with organic slub &amp; fiber fuzz.
          </p>
        </div>

        {/* Scale Mode: Real-Scale 1:1 vs Macro Zoom */}
        <div className="space-y-1.5 p-2 bg-cad-panel rounded border border-cad-border">
          <div className="text-[10px] font-semibold text-slate-400 uppercase">Viewing Scale</div>
          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => {
                setScaleMode('real');
                setPan({ x: 0, y: 0 });
              }}
              className={`py-1 rounded text-[11px] font-medium flex items-center justify-center gap-1 ${
                scaleMode === 'real'
                  ? 'bg-cad-accent text-black font-semibold'
                  : 'bg-cad-surface text-slate-400 hover:text-white'
              }`}
            >
              <Maximize2 className="w-3 h-3" /> 1:1 Cloth
            </button>
            <button
              onClick={() => setScaleMode('macro')}
              className={`py-1 rounded text-[11px] font-medium flex items-center justify-center gap-1 ${
                scaleMode === 'macro'
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'bg-cad-surface text-slate-400 hover:text-white'
              }`}
            >
              <ZoomIn className="w-3 h-3" /> Macro
            </button>
          </div>

          {scaleMode === 'real' ? (
            <div className="pt-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Repeat className="w-3 h-3 text-cyan-400" /> Cloth Repeats
                </span>
                <span className="font-mono text-cyan-400">{repeats}×{repeats}</span>
              </div>
              <input
                type="range"
                min={6}
                max={24}
                step={2}
                value={repeats}
                onChange={(e) => setRepeats(parseInt(e.target.value, 10))}
                className="w-full accent-cyan-400"
              />
            </div>
          ) : (
            <div className="pt-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Macro Zoom</span>
                <span className="font-mono text-amber-400">{macroZoom.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                step={0.25}
                value={macroZoom}
                onChange={(e) => setMacroZoom(parseFloat(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
          )}
        </div>

        {/* Display Shader */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-cad-panel rounded border border-cad-border text-[10px]">
          {(['fabric', 'normal', 'split'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`py-1 rounded capitalize ${
                viewMode === m ? 'bg-cad-accent text-black font-semibold' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Organic Fiber & Yarn Controls */}
        <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
          <div className="text-[10px] font-semibold text-slate-300 uppercase flex items-center gap-1">
            <Sliders className="w-3 h-3 text-cyan-400" /> Spun-Yarn Optics
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Fiber Fuzz / Hairiness</span>
              <span className="font-mono text-cyan-400">{Math.round((yarnSettings.hairiness ?? 0.25) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={yarnSettings.hairiness ?? 0.25}
              onChange={(e) => setYarnSettings({ hairiness: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Yarn Slub / Irregularity</span>
              <span className="font-mono text-amber-400">{Math.round((yarnSettings.slub ?? 0.15) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={yarnSettings.slub ?? 0.15}
              onChange={(e) => setYarnSettings({ slub: parseFloat(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Weave Tightness</span>
              <span className="font-mono text-emerald-400">{Math.round((yarnSettings.tightness ?? 0.88) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.0}
              step={0.02}
              value={yarnSettings.tightness ?? 0.88}
              onChange={(e) => setYarnSettings({ tightness: parseFloat(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Yarn Roughness</span>
              <span className="font-mono text-slate-200">{Math.round(yarnSettings.roughness * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={yarnSettings.roughness}
              onChange={(e) => setYarnSettings({ roughness: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Luster / Specular</span>
              <span className="font-mono text-slate-200">{Math.round(yarnSettings.specular * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={yarnSettings.specular}
              onChange={(e) => setYarnSettings({ specular: parseFloat(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[10px] text-slate-400">Twist</span>
            <div className="flex gap-1">
              {(['S', 'Z'] as const).map((dir) => (
                <button
                  key={dir}
                  onClick={() => setYarnSettings({ twist: dir })}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    yarnSettings.twist === dir
                      ? 'bg-cad-accent text-black'
                      : 'bg-cad-surface text-slate-400 border border-cad-border'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Fabric Lighting */}
        <div className="p-2 bg-cad-panel rounded border border-cad-border space-y-1.5">
          <div className="text-[10px] font-semibold text-slate-300 flex items-center gap-1">
            <Sun className="w-3 h-3 text-amber-400" /> Fabric Lighting
          </div>
          <div className="grid grid-cols-3 gap-1 text-[10px]">
            {(['daylight', 'studio', 'warm'] as FabricLighting[]).map((l) => (
              <button
                key={l}
                onClick={() => setYarnSettings({ lighting: l })}
                className={`py-1 rounded capitalize ${
                  (yarnSettings.lighting || 'studio') === l
                    ? 'bg-amber-500 text-black font-semibold'
                    : 'bg-cad-surface text-slate-400 border border-cad-border'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* 2K / 4K / 8K Ultra-HD Export */}
        <div className="mt-auto space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-semibold text-slate-200 uppercase">Ultra-HD Export</span>
            <div className="flex gap-1">
              {([2048, 4096, 8192] as const).map((res) => (
                <button
                  key={res}
                  onClick={() => setExportRes(res)}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                    exportRes === res
                      ? 'bg-cad-accent text-black font-bold'
                      : 'bg-cad-surface text-slate-400 border border-cad-border'
                  }`}
                >
                  {res === 8192 ? '8K' : res === 4096 ? '4K' : '2K'}
                </button>
              ))}
            </div>
          </div>

          {exportProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-cyan-300 font-mono">
                <span className="truncate">{exportLabel}</span>
                <span>{exportProgress}%</span>
              </div>
              <div className="w-full h-1.5 bg-cad-bg rounded-full overflow-hidden">
                <div
                  className="h-full bg-cad-accent transition-all duration-150"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            </div>
          )}

          <button
            onClick={() => handleUltraHDExport('diffuse')}
            disabled={exportProgress !== null}
            className="w-full py-2 px-3 rounded bg-cad-accent hover:bg-cad-accentHover text-black text-[11px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {exportProgress !== null ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Export {exportRes === 8192 ? '8K' : exportRes === 4096 ? '4K' : '2K'} Fabric (.png)
          </button>

          <button
            onClick={() => handleUltraHDExport('normal')}
            disabled={exportProgress !== null}
            className="w-full py-1.5 px-3 rounded bg-cad-surface hover:bg-cad-hover text-slate-200 border border-cad-border text-[11px] font-medium flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Layers className="w-3.5 h-3.5 text-purple-400" />
            Export {exportRes === 8192 ? '8K' : exportRes === 4096 ? '4K' : '2K'} Normal (.png)
          </button>
        </div>
      </div>

      {/* Full-Bleed HiDPI Canvas Viewport */}
      <div
        className={`flex-1 bg-[#07090E] overflow-hidden flex items-center justify-center relative ${
          scaleMode === 'macro' ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        onPointerDown={(e) => {
          if (scaleMode !== 'macro') return;
          setIsDragging(true);
          dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onPointerMove={(e) => {
          if (!isDragging || scaleMode !== 'macro') return;
          setPan({ x: e.clientX - dragStartRef.current.x, y: e.clientY - dragStartRef.current.y });
        }}
        onPointerUp={() => setIsDragging(false)}
        onPointerLeave={() => setIsDragging(false)}
      >
        <div
          className="flex gap-4 items-center justify-center w-full h-full p-3"
          style={
            scaleMode === 'macro'
              ? {
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${macroZoom})`,
                  transition: isDragging ? 'none' : 'transform 0.12s ease-out',
                }
              : undefined
          }
        >
          {/* Diffuse Fabric Swatch */}
          <div
            className={`flex flex-col items-center justify-center ${
              viewMode === 'normal' ? 'hidden' : 'w-full h-full'
            }`}
          >
            <div className="rounded-lg overflow-hidden border border-cad-border shadow-2xl bg-black max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={canvasRef}
                className="block max-w-full max-h-[72vh] object-contain"
                style={{ imageRendering: 'auto' }}
              />
            </div>
          </div>

          {/* Normal Map */}
          <div
            className={`flex flex-col items-center justify-center ${
              viewMode === 'fabric' ? 'hidden' : 'w-full h-full'
            }`}
          >
            <div className="rounded-lg overflow-hidden border border-purple-500/30 shadow-2xl bg-black max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={normalCanvasRef}
                className="block max-w-full max-h-[72vh] object-contain"
                style={{ imageRendering: 'auto' }}
              />
            </div>
          </div>
        </div>

        {/* Viewport Overlay Pill */}
        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-cad-surface/90 border border-cad-border text-[10px] font-mono text-slate-300 flex items-center gap-1.5 pointer-events-none">
          <Eye className="w-3 h-3 text-cyan-400" />
          <span>
            {scaleMode === 'real' ? `1:1 Cloth (${repeats}×${repeats})` : `Macro ${macroZoom.toFixed(1)}× (Drag to Pan)`}
          </span>
        </div>
      </div>
    </div>
  );
};
