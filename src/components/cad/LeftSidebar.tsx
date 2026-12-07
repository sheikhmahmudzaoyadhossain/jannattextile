'use client';

import React from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { WEAVE_PRESETS } from '@/lib/presets';
import { ActiveTool } from '@/types/weave';
import {
  Pencil,
  Eraser,
  Paintbrush,
  Palette,
  Bookmark,
  Sparkles,
} from 'lucide-react';

export const LeftSidebar: React.FC = () => {
  const {
    activeTool,
    setActiveTool,
    selectedColor,
    setSelectedColor,
    colorPalette,
    applyPreset,
  } = useWeaveStore();

  const tools: { id: ActiveTool; label: string; icon: React.ReactNode }[] = [
    { id: 'pencil', label: 'Pencil (Warp Raised)', icon: <Pencil className="w-4 h-4" /> },
    { id: 'eraser', label: 'Eraser (Weft Raised)', icon: <Eraser className="w-4 h-4" /> },
    { id: 'colorWarp', label: 'Paint Warp Color', icon: <Paintbrush className="w-4 h-4 text-blue-400" /> },
    { id: 'colorWeft', label: 'Paint Weft Color', icon: <Paintbrush className="w-4 h-4 text-emerald-400" /> },
  ];

  return (
    <aside className="w-64 border-r border-cad-border bg-cad-surface flex flex-col h-full overflow-y-auto select-none shrink-0">
      {/* 1. Tools Palette */}
      <div className="p-3 border-b border-cad-border">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          CAD Tools
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {tools.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              className={`flex items-center gap-2 p-2 rounded-lg text-xs font-medium transition-all ${
                activeTool === t.id
                  ? 'bg-cad-accent text-white shadow-sm'
                  : 'bg-cad-panel text-slate-300 hover:text-white hover:bg-cad-hover border border-cad-border'
              }`}
              title={t.label}
            >
              {t.icon}
              <span className="truncate">{t.id === 'pencil' ? 'Pencil' : t.id === 'eraser' ? 'Eraser' : t.id === 'colorWarp' ? 'Warp Col' : 'Weft Col'}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Color Palette Manager */}
      <div className="p-3 border-b border-cad-border space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-pink-400" />
            Yarn Colors
          </h3>
          <span className="text-[10px] font-mono text-slate-500 uppercase">{selectedColor}</span>
        </div>

        {/* Selected Color Showcase & Native Picker */}
        <div className="flex items-center gap-2 bg-cad-panel p-2 rounded-lg border border-cad-border">
          <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/20 shrink-0">
            <input
              type="color"
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <div
              className="w-full h-full"
              style={{ backgroundColor: selectedColor }}
            />
          </div>
          <div className="flex-1">
            <input
              type="text"
              value={selectedColor}
              onChange={(e) => setSelectedColor(e.target.value)}
              className="w-full bg-cad-surface text-slate-200 text-xs font-mono uppercase px-2 py-1 rounded border border-cad-border outline-none focus:border-cad-accent"
            />
          </div>
        </div>

        {/* Swatches Grid */}
        <div className="grid grid-cols-8 gap-1 pt-1">
          {colorPalette.map((hex, idx) => (
            <button
              key={idx}
              onClick={() => setSelectedColor(hex)}
              style={{ backgroundColor: hex }}
              className={`w-6 h-6 rounded border transition-transform hover:scale-110 ${
                selectedColor.toLowerCase() === hex.toLowerCase()
                  ? 'border-white scale-110 shadow-md ring-2 ring-blue-500/50'
                  : 'border-cad-border'
              }`}
              title={hex}
            />
          ))}
        </div>
      </div>

      {/* 3. Weave Presets Library */}
      <div className="p-3 flex-1 overflow-y-auto">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 mb-2">
          <Bookmark className="w-3.5 h-3.5 text-amber-400" />
          Weave Presets
        </h3>

        <div className="space-y-1">
          {WEAVE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => applyPreset(preset.id)}
              className="w-full text-left p-2.5 rounded-lg bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300 hover:text-white transition-all group"
            >
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-xs font-medium group-hover:text-cad-accent transition-colors">
                  {preset.name}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cad-surface border border-cad-border text-slate-400">
                  {preset.category}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 line-clamp-1 leading-snug">
                {preset.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
};
