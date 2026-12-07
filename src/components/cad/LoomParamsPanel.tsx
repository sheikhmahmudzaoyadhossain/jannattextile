'use client';

import React, { useState, useEffect } from 'react';
import { useWeaveStore, computeCalculatedGSM } from '@/store/useWeaveStore';
import {
  Sliders,
  Pencil,
  Eraser,
  Paintbrush,
  Palette,
  Grid,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { ActiveTool } from '@/types/weave';

export const LoomParamsPanel: React.FC = () => {
  const {
    warpEnds,
    weftPicks,
    shafts,
    treadles,
    yarnSettings,
    loomParams,
    colorwaySlots,
    activeColorSlot,
    activeTool,
    selectedColor,
    setActiveTool,
    setSelectedColor,
    setYarnSettings,
    setLoomParams,
    setColorwaySlot,
    setActiveColorSlot,
    resizeGrid,
  } = useWeaveStore();

  const [inputWarpEnds, setInputWarpEnds] = useState(warpEnds);
  const [inputWeftPicks, setInputWeftPicks] = useState(weftPicks);
  const [inputShafts, setInputShafts] = useState(shafts);
  const [inputTreadles, setInputTreadles] = useState(treadles);
  const [loomSectionOpen, setLoomSectionOpen] = useState(true);

  useEffect(() => {
    setInputWarpEnds(warpEnds);
    setInputWeftPicks(weftPicks);
    setInputShafts(shafts);
    setInputTreadles(treadles);
  }, [warpEnds, weftPicks, shafts, treadles]);

  // Keyboard shortcuts 1-9 for colorway slots
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= 9) {
        setActiveColorSlot(num - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveColorSlot]);

  const calculatedGSM = computeCalculatedGSM(
    yarnSettings.warpEPI,
    yarnSettings.weftPPI,
    loomParams.warpCount,
    loomParams.weftCount,
    loomParams.unitType
  );

  const tools: { id: ActiveTool; label: string; icon: React.ReactNode }[] = [
    { id: 'pencil', label: 'Draw', icon: <Pencil className="w-3.5 h-3.5" /> },
    { id: 'eraser', label: 'Erase', icon: <Eraser className="w-3.5 h-3.5" /> },
    { id: 'colorWarp', label: 'Warp', icon: <Paintbrush className="w-3.5 h-3.5 text-cyan-400" /> },
    { id: 'colorWeft', label: 'Weft', icon: <Paintbrush className="w-3.5 h-3.5 text-amber-400" /> },
  ];

  const handleApplyGrid = () => {
    resizeGrid(
      Math.max(4, Math.min(256, inputWarpEnds)),
      Math.max(4, Math.min(256, inputWeftPicks)),
      Math.max(4, Math.min(256, inputShafts)),
      Math.max(4, Math.min(256, inputTreadles))
    );
  };

  return (
    <aside className="w-64 border-r border-cad-border bg-cad-surface flex flex-col h-full overflow-y-auto select-none shrink-0 text-xs">
      {/* 1. CAD Tools */}
      <div className="p-3 border-b border-cad-border space-y-2">
        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
          CAD Tools
        </div>
        <div className="grid grid-cols-4 gap-1">
          {tools.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 rounded border text-[10px] font-medium transition-colors ${
                activeTool === t.id
                  ? 'bg-cad-accent/20 border-cad-accent text-cad-accent'
                  : 'bg-cad-panel border-cad-border text-slate-400 hover:text-white'
              }`}
              title={t.label}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Warp/Weft Numeric Colorway Slots (1-9) */}
      <div className="p-3 border-b border-cad-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <Palette className="w-3 h-3 text-cyan-400" />
            Colorway Slots (1–9)
          </span>
          <span className="font-mono text-[10px] text-slate-400 uppercase">{selectedColor}</span>
        </div>

        <div className="grid grid-cols-9 gap-1">
          {colorwaySlots.map((hex, idx) => (
            <button
              key={idx}
              onClick={() => setActiveColorSlot(idx)}
              style={{ backgroundColor: hex }}
              className={`relative h-6 rounded border transition-transform ${
                activeColorSlot === idx
                  ? 'border-cyan-400 ring-1 ring-cyan-400 scale-105 z-10'
                  : 'border-cad-border hover:border-slate-400'
              }`}
              title={`Slot ${idx + 1}: ${hex} (Press ${idx + 1})`}
            >
              <span className="absolute bottom-0 right-0.5 text-[8px] font-mono font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                {idx + 1}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 bg-cad-panel p-1.5 rounded border border-cad-border">
          <input
            type="color"
            value={selectedColor}
            onChange={(e) => setColorwaySlot(activeColorSlot, e.target.value)}
            className="w-6 h-6 rounded cursor-pointer bg-transparent border-0 p-0"
            title="Edit active colorway slot"
          />
          <input
            type="text"
            value={selectedColor}
            onChange={(e) => setSelectedColor(e.target.value)}
            className="flex-1 bg-cad-surface border border-cad-border rounded px-2 py-1 text-[11px] font-mono text-slate-200 uppercase outline-none focus:border-cad-accent"
          />
        </div>
      </div>

      {/* 3. Editable Loom Parameters Panel */}
      <div className="p-3 border-b border-cad-border space-y-2.5">
        <button
          onClick={() => setLoomSectionOpen(!loomSectionOpen)}
          className="w-full flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wider hover:text-white"
        >
          <span className="flex items-center gap-1">
            <Sliders className="w-3 h-3 text-amber-400" />
            Loom & Spec Parameters
          </span>
          {loomSectionOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {loomSectionOpen && (
          <div className="space-y-2.5 pt-1">
            {/* Unit & GSM Badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex rounded border border-cad-border bg-cad-panel p-0.5 text-[10px]">
                {(['inch', 'cm'] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => setLoomParams({ unitType: u })}
                    className={`px-2 py-0.5 rounded uppercase font-mono ${
                      loomParams.unitType === u
                        ? 'bg-cad-accent text-black font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
              <div className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 font-mono text-[11px] font-semibold">
                {calculatedGSM} GSM
              </div>
            </div>

            {/* Reed / Dents / Ends per dent */}
            <div className="grid grid-cols-3 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-400 block">Reed</label>
                <input
                  type="number"
                  value={loomParams.reed}
                  onChange={(e) => setLoomParams({ reed: parseInt(e.target.value, 10) || 40 })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block">Dents/{loomParams.unitType}</label>
                <input
                  type="number"
                  value={loomParams.dentsPerUnit}
                  onChange={(e) => setLoomParams({ dentsPerUnit: parseInt(e.target.value, 10) || 30 })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block">Ends/Dent</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={loomParams.endsPerDent}
                  onChange={(e) => setLoomParams({ endsPerDent: parseInt(e.target.value, 10) || 2 })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
                />
              </div>
            </div>

            {/* EPI / PPI */}
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-400 block">Avg EPI ({loomParams.unitType})</label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={yarnSettings.warpEPI}
                  onChange={(e) => setYarnSettings({ warpEPI: parseInt(e.target.value, 10) || 60 })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-cyan-400 outline-none focus:border-cad-accent"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block">Avg PPI ({loomParams.unitType})</label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={yarnSettings.weftPPI}
                  onChange={(e) => setYarnSettings({ weftPPI: parseInt(e.target.value, 10) || 60 })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-amber-400 outline-none focus:border-cad-accent"
                />
              </div>
            </div>

            {/* Warp / Weft Counts */}
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-400 block">Warp Count</label>
                <input
                  type="text"
                  value={loomParams.warpCount}
                  onChange={(e) => setLoomParams({ warpCount: e.target.value })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block">Weft Count</label>
                <input
                  type="text"
                  value={loomParams.weftCount}
                  onChange={(e) => setLoomParams({ weftCount: e.target.value })}
                  className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
                />
              </div>
            </div>

            {/* Actual / Finish Width & Height */}
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-400 block">Act / Fin Width</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    value={loomParams.actualWidth}
                    onChange={(e) => setLoomParams({ actualWidth: parseFloat(e.target.value) || 60 })}
                    className="w-1/2 bg-cad-panel border border-cad-border rounded px-1 py-1 text-[11px] font-mono text-slate-200 outline-none"
                  />
                  <input
                    type="number"
                    value={loomParams.finishWidth}
                    onChange={(e) => setLoomParams({ finishWidth: parseFloat(e.target.value) || 58 })}
                    className="w-1/2 bg-cad-panel border border-cad-border rounded px-1 py-1 text-[11px] font-mono text-slate-200 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-slate-400 block">Act / Fin Height</label>
                <div className="flex gap-1">
                  <input
                    type="number"
                    value={loomParams.actualHeight}
                    onChange={(e) => setLoomParams({ actualHeight: parseFloat(e.target.value) || 100 })}
                    className="w-1/2 bg-cad-panel border border-cad-border rounded px-1 py-1 text-[11px] font-mono text-slate-200 outline-none"
                  />
                  <input
                    type="number"
                    value={loomParams.finishHeight}
                    onChange={(e) => setLoomParams({ finishHeight: parseFloat(e.target.value) || 98 })}
                    className="w-1/2 bg-cad-panel border border-cad-border rounded px-1 py-1 text-[11px] font-mono text-slate-200 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Composition */}
            <div>
              <label className="text-[10px] text-slate-400 block">Composition</label>
              <input
                type="text"
                value={loomParams.composition}
                onChange={(e) => setLoomParams({ composition: e.target.value })}
                className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-cad-accent"
              />
            </div>
          </div>
        )}
      </div>

      {/* 4. Shafts, Treadles & PegPlan Scale */}
      <div className="p-3 space-y-2.5">
        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1">
          <Grid className="w-3 h-3 text-cyan-400" />
          Shafts & PegPlan (4–256)
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="text-[10px] text-slate-400 block">Shafts</label>
            <input
              type="number"
              min={4}
              max={256}
              value={inputShafts}
              onChange={(e) => setInputShafts(parseInt(e.target.value, 10) || 4)}
              className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block">Treadles</label>
            <input
              type="number"
              min={4}
              max={256}
              value={inputTreadles}
              onChange={(e) => setInputTreadles(parseInt(e.target.value, 10) || 4)}
              className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block">Warp Ends</label>
            <input
              type="number"
              min={4}
              max={256}
              value={inputWarpEnds}
              onChange={(e) => setInputWarpEnds(parseInt(e.target.value, 10) || 16)}
              className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block">Weft Picks</label>
            <input
              type="number"
              min={4}
              max={256}
              value={inputWeftPicks}
              onChange={(e) => setInputWeftPicks(parseInt(e.target.value, 10) || 16)}
              className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none focus:border-cad-accent"
            />
          </div>
        </div>

        {/* PegPlan Scale X/Y */}
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="text-[10px] text-slate-400 block">PegPlan Scale X</label>
            <input
              type="number"
              min={1}
              max={4}
              value={loomParams.pegPlanScaleX}
              onChange={(e) => setLoomParams({ pegPlanScaleX: Math.max(1, Math.min(4, parseInt(e.target.value, 10) || 1)) })}
              className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block">PegPlan Scale Y</label>
            <input
              type="number"
              min={1}
              max={4}
              value={loomParams.pegPlanScaleY}
              onChange={(e) => setLoomParams({ pegPlanScaleY: Math.max(1, Math.min(4, parseInt(e.target.value, 10) || 1)) })}
              className="w-full bg-cad-panel border border-cad-border rounded px-1.5 py-1 text-[11px] font-mono text-slate-200 outline-none"
            />
          </div>
        </div>

        <button
          onClick={handleApplyGrid}
          className="w-full py-1.5 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border hover:border-cad-accent text-slate-200 text-[11px] font-medium transition-colors"
        >
          Apply Grid & Shafts
        </button>
      </div>
    </aside>
  );
};
