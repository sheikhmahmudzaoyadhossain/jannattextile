'use client';

import React, { useState, useEffect } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import {
  YARN_LIBRARY,
  FABRIC_LIBRARY,
  WEAVE_PATTERN_LIBRARY,
  PANTONE_TCX_PALETTE,
} from '@/data/textileResources';
import { listCloudGarmentModels, CloudGarmentModel } from '@/lib/supabase';
import { ResourceTab } from '@/types/weave';
import {
  ChevronUp,
  ChevronDown,
  Search,
  Layers,
  Shirt,
  Palette,
  Sparkles,
  Grid,
} from 'lucide-react';

export const ResourceDrawer: React.FC = () => {
  const {
    resourceDrawerOpen,
    setResourceDrawerOpen,
    activeResourceTab,
    setActiveResourceTab,
    selectedYarnId,
    selectedFabricId,
    selectedGarmentId,
    selectedColor,
    applyYarnPreset,
    applyFabricPreset,
    applyPreset,
    setSelectedColor,
    setColorwaySlot,
    activeColorSlot,
    setSelectedGarment,
    setPreviewMode,
  } = useWeaveStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [cloudModels, setCloudModels] = useState<CloudGarmentModel[]>([]);

  useEffect(() => {
    listCloudGarmentModels().then(({ data }) => setCloudModels(data));
  }, []);

  const tabs: { id: ResourceTab; label: string; icon: React.ReactNode; count: number }[] = [
    { id: 'yarns', label: 'Yarns', icon: <Sparkles className="w-3 h-3" />, count: YARN_LIBRARY.length },
    { id: 'fabrics', label: 'Fabrics', icon: <Layers className="w-3 h-3" />, count: FABRIC_LIBRARY.length },
    { id: 'weaves', label: 'Weaves & Patterns', icon: <Grid className="w-3 h-3" />, count: WEAVE_PATTERN_LIBRARY.length },
    { id: 'pantone', label: 'Pantone TCX', icon: <Palette className="w-3 h-3" />, count: PANTONE_TCX_PALETTE.length },
    { id: 'models', label: '3D Models', icon: <Shirt className="w-3 h-3" />, count: cloudModels.length },
  ];

  const q = searchQuery.trim().toLowerCase();

  return (
    <div className="border-t border-cad-border bg-cad-surface select-none shrink-0 z-20 flex flex-col">
      {/* Drawer Header Bar */}
      <div className="h-9 px-3 flex items-center justify-between border-b border-cad-border bg-cad-panel">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setResourceDrawerOpen(!resourceDrawerOpen)}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 hover:text-cyan-400 mr-2"
          >
            {resourceDrawerOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            <span>Resource Library</span>
          </button>

          <div className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveResourceTab(tab.id);
                  if (!resourceDrawerOpen) setResourceDrawerOpen(true);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  activeResourceTab === tab.id && resourceDrawerOpen
                    ? 'bg-cad-accent/20 text-cyan-300 border border-cad-accent/40'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-cad-surface border border-transparent'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span className="text-[9px] font-mono opacity-60">({tab.count})</span>
              </button>
            ))}
          </div>
        </div>

        {/* Search Input */}
        <div className="relative w-56">
          <Search className="w-3 h-3 text-slate-500 absolute left-2 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${activeResourceTab}...`}
            className="w-full bg-cad-bg border border-cad-border rounded pl-7 pr-2 py-1 text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-cad-accent"
          />
        </div>
      </div>

      {/* Collapsible Content Area */}
      {resourceDrawerOpen && (
        <div className="h-36 overflow-x-auto overflow-y-hidden p-2.5 bg-cad-bg flex items-center gap-2.5">
          {/* 1. YARNS TAB */}
          {activeResourceTab === 'yarns' &&
            YARN_LIBRARY.filter(
              (y) =>
                !q ||
                y.name.toLowerCase().includes(q) ||
                y.countRange.toLowerCase().includes(q) ||
                y.composition.toLowerCase().includes(q)
            ).map((yarn) => {
              const active = selectedYarnId === yarn.id;
              return (
                <button
                  key={yarn.id}
                  onClick={() => applyYarnPreset(yarn.id)}
                  className={`w-48 h-full shrink-0 rounded-lg border p-2.5 text-left flex flex-col justify-between transition-all ${
                    active
                      ? 'bg-cyan-500/10 border-cad-accent'
                      : 'bg-cad-surface border-cad-border hover:border-slate-500'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-white truncate">{yarn.name}</span>
                      <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-cad-panel text-amber-400 border border-cad-border">
                        {yarn.twist}-Twist
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-cyan-400 mt-0.5">{yarn.countRange}</div>
                    <p className="text-[10px] text-slate-400 line-clamp-2 mt-1">{yarn.description}</p>
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 pt-1 border-t border-cad-border/60">
                    <span>Rough: {yarn.roughness.toFixed(2)}</span>
                    <span>Sheen: {yarn.sheen.toFixed(2)}</span>
                  </div>
                </button>
              );
            })}

          {/* 2. FABRICS TAB */}
          {activeResourceTab === 'fabrics' &&
            FABRIC_LIBRARY.filter(
              (f) =>
                !q ||
                f.name.toLowerCase().includes(q) ||
                f.weaveLabel.toLowerCase().includes(q) ||
                f.composition.toLowerCase().includes(q)
            ).map((fabric) => {
              const active = selectedFabricId === fabric.id;
              return (
                <button
                  key={fabric.id}
                  onClick={() => applyFabricPreset(fabric.id)}
                  className={`w-52 h-full shrink-0 rounded-lg border p-2.5 text-left flex flex-col justify-between transition-all ${
                    active
                      ? 'bg-cyan-500/10 border-cad-accent'
                      : 'bg-cad-surface border-cad-border hover:border-slate-500'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-white truncate">{fabric.name}</span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
                        {fabric.gsm} GSM
                      </span>
                    </div>
                    <div className="text-[10px] text-cyan-400 font-medium mt-0.5 truncate">
                      {fabric.weaveLabel}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      {fabric.epi}×{fabric.ppi} | {fabric.warpCount}×{fabric.weftCount}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-cad-border/60">
                    <div className="flex items-center gap-1">
                      <span
                        className="w-3 h-3 rounded-sm border border-white/20"
                        style={{ backgroundColor: fabric.warpColors[0] }}
                      />
                      <span
                        className="w-3 h-3 rounded-sm border border-white/20"
                        style={{ backgroundColor: fabric.weftColors[0] }}
                      />
                    </div>
                    <span className="text-[9px] text-slate-400 truncate max-w-[130px]">{fabric.composition}</span>
                  </div>
                </button>
              );
            })}

          {/* 3. WEAVES & PATTERNS TAB */}
          {activeResourceTab === 'weaves' &&
            WEAVE_PATTERN_LIBRARY.filter(
              (w) =>
                !q ||
                w.name.toLowerCase().includes(q) ||
                w.category.toLowerCase().includes(q) ||
                w.description.toLowerCase().includes(q)
            ).map((weave) => (
              <button
                key={weave.id}
                onClick={() => applyPreset(weave.id)}
                className="w-48 h-full shrink-0 rounded-lg border border-cad-border bg-cad-surface hover:border-cad-accent p-2.5 text-left flex flex-col justify-between transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-white truncate">{weave.name}</span>
                  </div>
                  <span
                    className={`inline-block text-[9px] font-mono px-1.5 py-0.5 rounded mt-1 ${
                      weave.category === 'Structural'
                        ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
                        : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                    }`}
                  >
                    {weave.category}
                  </span>
                  <p className="text-[10px] text-slate-400 line-clamp-2 mt-1">{weave.description}</p>
                </div>
                <div className="text-[9px] font-mono text-slate-500 pt-1 border-t border-cad-border/60">
                  {weave.shafts}S × {weave.treadles}T | {weave.warpEnds}×{weave.weftPicks}
                </div>
              </button>
            ))}

          {/* 4. PANTONE TCX TAB */}
          {activeResourceTab === 'pantone' &&
            PANTONE_TCX_PALETTE.filter(
              (c) =>
                !q ||
                c.name.toLowerCase().includes(q) ||
                c.code.toLowerCase().includes(q) ||
                c.family.toLowerCase().includes(q)
            ).map((color) => {
              const active = selectedColor.toLowerCase() === color.hex.toLowerCase();
              return (
                <button
                  key={color.code}
                  onClick={() => {
                    setSelectedColor(color.hex);
                    setColorwaySlot(activeColorSlot, color.hex);
                  }}
                  className={`w-32 h-full shrink-0 rounded-lg border overflow-hidden flex flex-col transition-all ${
                    active ? 'border-cyan-400 ring-1 ring-cyan-400' : 'border-cad-border hover:border-slate-400'
                  }`}
                >
                  <div className="flex-1 w-full" style={{ backgroundColor: color.hex }} />
                  <div className="p-1.5 bg-cad-surface text-left w-full">
                    <div className="text-[10px] font-semibold text-white truncate">{color.name}</div>
                    <div className="text-[9px] font-mono text-slate-400">{color.code}</div>
                  </div>
                </button>
              );
            })}

          {/* 5. 3D GARMENT MODELS TAB (Cloud Models Only) */}
          {activeResourceTab === 'models' &&
            (cloudModels.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                No Cloud 3D Models uploaded yet. Switch to 3D Garment Studio to upload a .GLB model.
              </div>
            ) : (
              cloudModels
                .filter(
                  (m) =>
                    !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
                )
                .map((model) => {
                  const active = selectedGarmentId === model.id;
                  return (
                    <button
                      key={model.id}
                      onClick={() => {
                        setSelectedGarment(model.id, null, model.name);
                        setPreviewMode('garment3d');
                      }}
                      className={`w-48 h-full shrink-0 rounded-lg border p-2.5 text-left flex flex-col justify-between transition-all ${
                        active
                          ? 'bg-cyan-500/10 border-cad-accent'
                          : 'bg-cad-surface border-cad-border hover:border-slate-500'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-white truncate">{model.name}</span>
                          <Shirt className="w-4 h-4 text-cyan-400 shrink-0" />
                        </div>
                        <span className="inline-block text-[9px] font-mono px-1.5 py-0.5 rounded bg-cad-panel text-amber-400 border border-cad-border mt-1">
                          {model.category}
                        </span>
                      </div>
                      <div className="text-[9px] font-mono text-slate-500 truncate pt-1 border-t border-cad-border/60">
                        Cloud GLB Model
                      </div>
                    </button>
                  );
                })
            ))}
        </div>
      )}
    </div>
  );
};
