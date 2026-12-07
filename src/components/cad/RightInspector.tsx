'use client';

import React, { useRef, useEffect, useState } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { renderFabricSimulation } from '@/lib/weave-engine';
import {
  Sliders,
  Maximize2,
  Layers,
  Shirt,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';

export const RightInspector: React.FC = () => {
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const {
    warpEnds,
    weftPicks,
    shafts,
    treadles,
    draft,
    warpColors,
    weftColors,
    yarnSettings,
    setYarnSettings,
    resizeGrid,
    setPreviewMode,
  } = useWeaveStore();

  const [inputWarpEnds, setInputWarpEnds] = useState<number>(warpEnds);
  const [inputWeftPicks, setInputWeftPicks] = useState<number>(weftPicks);
  const [inputShafts, setInputShafts] = useState<number>(shafts);
  const [inputTreadles, setInputTreadles] = useState<number>(treadles);

  useEffect(() => {
    setInputWarpEnds(warpEnds);
    setInputWeftPicks(weftPicks);
    setInputShafts(shafts);
    setInputTreadles(treadles);
  }, [warpEnds, weftPicks, shafts, treadles]);

  // Render Mini Fabric Preview
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas || !draft.length) return;

    renderFabricSimulation({
      canvas,
      draft,
      warpColors,
      weftColors,
      yarnSettings,
      repeatsX: 2,
      repeatsY: 2,
      pixelScale: 4,
    });
  }, [draft, warpColors, weftColors, yarnSettings]);

  const handleApplyResize = () => {
    resizeGrid(
      Math.max(4, Math.min(64, inputWarpEnds)),
      Math.max(4, Math.min(64, inputWeftPicks)),
      Math.max(2, Math.min(32, inputShafts)),
      Math.max(2, Math.min(32, inputTreadles))
    );
  };

  return (
    <aside className="w-72 border-l border-cad-border bg-cad-surface flex flex-col h-full overflow-y-auto select-none shrink-0">
      {/* 1. Live Fabric Mini-Simulation */}
      <div className="p-3 border-b border-cad-border space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cad-accent" />
            Live Fabric Preview
          </h3>
          <button
            onClick={() => setPreviewMode('sim2d')}
            className="text-[11px] text-cad-accent hover:text-white flex items-center gap-0.5"
          >
            <span>Full 2D</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        </div>

        <div className="rounded-lg overflow-hidden border border-cad-border shadow-md bg-black flex items-center justify-center p-1">
          <canvas ref={miniCanvasRef} className="block w-full h-32 object-contain" />
        </div>

        <div className="flex gap-1.5 pt-1">
          <button
            onClick={() => setPreviewMode('weave3d')}
            className="flex-1 py-1.5 px-2 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
          >
            <Layers className="w-3 h-3 text-purple-400" />
            3D Weave
          </button>
          <button
            onClick={() => setPreviewMode('garment3d')}
            className="flex-1 py-1.5 px-2 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors"
          >
            <Shirt className="w-3 h-3 text-emerald-400" />
            3D Shirt
          </button>
        </div>
      </div>

      {/* 2. Loom Grid Configuration */}
      <div className="p-3 border-b border-cad-border space-y-3">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Sliders className="w-3.5 h-3.5 text-blue-400" />
          Loom & Grid Geometry
        </h3>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Shafts</label>
            <input
              type="number"
              min={2}
              max={32}
              value={inputShafts}
              onChange={(e) => setInputShafts(parseInt(e.target.value, 10) || 4)}
              className="w-full bg-cad-panel border border-cad-border rounded px-2 py-1 text-slate-200 font-mono outline-none focus:border-cad-accent"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Treadles</label>
            <input
              type="number"
              min={2}
              max={32}
              value={inputTreadles}
              onChange={(e) => setInputTreadles(parseInt(e.target.value, 10) || 4)}
              className="w-full bg-cad-panel border border-cad-border rounded px-2 py-1 text-slate-200 font-mono outline-none focus:border-cad-accent"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Warp Ends</label>
            <input
              type="number"
              min={4}
              max={64}
              value={inputWarpEnds}
              onChange={(e) => setInputWarpEnds(parseInt(e.target.value, 10) || 16)}
              className="w-full bg-cad-panel border border-cad-border rounded px-2 py-1 text-slate-200 font-mono outline-none focus:border-cad-accent"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Weft Picks</label>
            <input
              type="number"
              min={4}
              max={64}
              value={inputWeftPicks}
              onChange={(e) => setInputWeftPicks(parseInt(e.target.value, 10) || 16)}
              className="w-full bg-cad-panel border border-cad-border rounded px-2 py-1 text-slate-200 font-mono outline-none focus:border-cad-accent"
            />
          </div>
        </div>

        <button
          onClick={handleApplyResize}
          className="w-full py-2 rounded-lg bg-cad-panel hover:bg-cad-hover border border-cad-border hover:border-cad-accent text-slate-200 hover:text-white text-xs font-medium transition-colors"
        >
          Apply Loom Dimensions
        </button>
      </div>

      {/* 3. Physical Fabric Specifications */}
      <div className="p-3 space-y-3">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
          Yarn & Density Parameters
        </h3>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-400">Warp Density (EPI)</span>
            <span className="font-mono text-slate-200">{yarnSettings.warpEPI} ends/in</span>
          </div>
          <input
            type="range"
            min={15}
            max={70}
            value={yarnSettings.warpEPI}
            onChange={(e) => setYarnSettings({ warpEPI: parseInt(e.target.value, 10) })}
            className="w-full accent-blue-500 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-400">Weft Density (PPI)</span>
            <span className="font-mono text-slate-200">{yarnSettings.weftPPI} picks/in</span>
          </div>
          <input
            type="range"
            min={15}
            max={70}
            value={yarnSettings.weftPPI}
            onChange={(e) => setYarnSettings({ weftPPI: parseInt(e.target.value, 10) })}
            className="w-full accent-blue-500 cursor-pointer"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-400">Yarn Gauge / Thickness</span>
            <span className="font-mono text-slate-200">{yarnSettings.thickness}</span>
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
      </div>
    </aside>
  );
};
