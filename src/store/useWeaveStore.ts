import { create } from 'zustand';
import {
  WeaveState,
  ActiveTool,
  ViewTab,
  PreviewMode,
  ResourceTab,
  YarnSettings,
  LoomParams,
} from '@/types/weave';
import { calculateDrawdown } from '@/lib/weave-engine';
import {
  WEAVE_PATTERN_LIBRARY,
  YARN_LIBRARY,
  FABRIC_LIBRARY,
} from '@/data/textileResources';

interface HistorySnapshot {
  draft: number[][];
  threading: number[];
  tieUp: number[][];
  treadling: number[];
  warpColors: string[];
  weftColors: string[];
  warpEnds: number;
  weftPicks: number;
  shafts: number;
  treadles: number;
  isDirectDraftMode: boolean;
}

interface WeaveStoreInternal extends WeaveState {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  _pushSnapshot: () => void;
}

/**
 * Computes approximate fabric GSM from EPI, PPI, and English Cotton Count (Ne).
 * Standard textile formula: GSM ≈ ((EPI / WarpNe) + (PPI / WeftNe)) * 23.2
 */
export function computeCalculatedGSM(
  epi: number,
  ppi: number,
  warpCount: string,
  weftCount: string,
  unitType: 'inch' | 'cm'
): number {
  const parseNe = (countStr: string): number => {
    const clean = countStr.trim().toLowerCase();
    // Handle plied counts like 40/2 -> effective Ne = 20
    const pliedMatch = clean.match(/^(\d+)\s*\/\s*(\d+)/);
    if (pliedMatch) {
      const base = parseFloat(pliedMatch[1]);
      const ply = parseFloat(pliedMatch[2]) || 1;
      return Math.max(1, base / ply);
    }
    const num = parseFloat(clean);
    return isNaN(num) || num <= 0 ? 40 : num;
  };

  const epiInch = unitType === 'cm' ? epi * 2.54 : epi;
  const ppiInch = unitType === 'cm' ? ppi * 2.54 : ppi;
  const wNe = parseNe(warpCount);
  const fNe = parseNe(weftCount);

  return Math.round((epiInch / wNe + ppiInch / fNe) * 23.5);
}

const DEFAULT_WEAVE = WEAVE_PATTERN_LIBRARY.find((p) => p.id === 'twill-2-2') || WEAVE_PATTERN_LIBRARY[0];

const initialThreading = [...DEFAULT_WEAVE.threading];
const initialTieUp = DEFAULT_WEAVE.tieUp.map((r) => [...r]);
const initialTreadling = [...DEFAULT_WEAVE.treadling];
const initialWarpEnds = DEFAULT_WEAVE.warpEnds;
const initialWeftPicks = DEFAULT_WEAVE.weftPicks;
const initialShafts = DEFAULT_WEAVE.shafts;
const initialTreadles = DEFAULT_WEAVE.treadles;

const initialDraft = calculateDrawdown(
  initialThreading,
  initialTieUp,
  initialTreadling,
  initialWarpEnds,
  initialWeftPicks,
  initialShafts,
  initialTreadles
);

const initialWarpColors = Array(initialWarpEnds).fill('#0F4C81');
const initialWeftColors = Array(initialWeftPicks).fill('#F4F5F0');

export const useWeaveStore = create<WeaveStoreInternal>((set, get) => ({
  projectName: 'Obsidian Twill Shirting',
  cloudProjectId: null,
  warpEnds: initialWarpEnds,
  weftPicks: initialWeftPicks,
  shafts: initialShafts,
  treadles: initialTreadles,
  threading: initialThreading,
  tieUp: initialTieUp,
  treadling: initialTreadling,
  draft: initialDraft,
  warpColors: initialWarpColors,
  weftColors: initialWeftColors,
  colorPalette: [
    '#0F4C81', '#1E3A8A', '#06B6D4', '#224136', '#D01C1F', '#F59E0B', '#F4F5F0', '#222223',
    '#2B3042', '#8B5A3C', '#9BB7D4', '#64313E', '#C5AE91', '#545A3E', '#CB3373', '#E7E9E7',
  ],
  colorwaySlots: [
    '#0F4C81',
    '#F4F5F0',
    '#222223',
    '#D01C1F',
    '#06B6D4',
    '#F59E0B',
    '#224136',
    '#8B5A3C',
    '#C5C6C7',
  ],
  activeColorSlot: 0,
  isDirectDraftMode: false,

  selectedYarnId: 'combed-cotton',
  selectedFabricId: 'oxford-cloth',

  yarnSettings: {
    thickness: 5,
    warpEPI: 96,
    weftPPI: 52,
    twist: 'Z',
    roughness: 0.75,
    hairiness: 0.25,
    specular: 0.25,
    sheen: 0.20,
    slub: 0.15,
    tightness: 0.88,
    lighting: 'studio',
  },

  loomParams: {
    unitType: 'inch',
    reed: 48,
    dentsPerUnit: 48,
    endsPerDent: 2,
    warpCount: '40s',
    weftCount: '40s',
    actualWidth: 60,
    finishWidth: 58,
    actualHeight: 100,
    finishHeight: 98,
    composition: '100% Combed Cotton',
    pegPlanScaleX: 1,
    pegPlanScaleY: 1,
  },

  selectedGarmentId: 'blazer',
  customGarmentUrl: null,
  customGarmentName: null,

  activeTool: 'pencil',
  activeView: 'editor',
  previewMode: 'sim2d',
  resourceDrawerOpen: true,
  activeResourceTab: 'fabrics',
  zoom: 1,
  selectedColor: '#0F4C81',
  canUndo: false,
  canRedo: false,
  past: [],
  future: [],

  _pushSnapshot: () => {
    const s = get();
    const snapshot: HistorySnapshot = {
      draft: s.draft.map((r) => [...r]),
      threading: [...s.threading],
      tieUp: s.tieUp.map((r) => [...r]),
      treadling: [...s.treadling],
      warpColors: [...s.warpColors],
      weftColors: [...s.weftColors],
      warpEnds: s.warpEnds,
      weftPicks: s.weftPicks,
      shafts: s.shafts,
      treadles: s.treadles,
      isDirectDraftMode: s.isDirectDraftMode,
    };
    set({
      past: [...s.past.slice(-25), snapshot],
      future: [],
      canUndo: true,
      canRedo: false,
    });
  },

  undo: () => {
    const { past, future } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    const newPast = past.slice(0, past.length - 1);

    const s = get();
    const currentSnapshot: HistorySnapshot = {
      draft: s.draft.map((r) => [...r]),
      threading: [...s.threading],
      tieUp: s.tieUp.map((r) => [...r]),
      treadling: [...s.treadling],
      warpColors: [...s.warpColors],
      weftColors: [...s.weftColors],
      warpEnds: s.warpEnds,
      weftPicks: s.weftPicks,
      shafts: s.shafts,
      treadles: s.treadles,
      isDirectDraftMode: s.isDirectDraftMode,
    };

    set({
      ...prev,
      past: newPast,
      future: [currentSnapshot, ...future],
      canUndo: newPast.length > 0,
      canRedo: true,
    });
  },

  redo: () => {
    const { past, future } = get();
    if (future.length === 0) return;
    const next = future[0];
    const newFuture = future.slice(1);

    const s = get();
    const currentSnapshot: HistorySnapshot = {
      draft: s.draft.map((r) => [...r]),
      threading: [...s.threading],
      tieUp: s.tieUp.map((r) => [...r]),
      treadling: [...s.treadling],
      warpColors: [...s.warpColors],
      weftColors: [...s.weftColors],
      warpEnds: s.warpEnds,
      weftPicks: s.weftPicks,
      shafts: s.shafts,
      treadles: s.treadles,
      isDirectDraftMode: s.isDirectDraftMode,
    };

    set({
      ...next,
      past: [...past, currentSnapshot],
      future: newFuture,
      canUndo: true,
      canRedo: newFuture.length > 0,
    });
  },

  setDraftPoint: (row, col, value) => {
    get()._pushSnapshot();
    const draft = get().draft.map((r, ri) =>
      ri === row ? r.map((c, ci) => (ci === col ? value : c)) : [...r]
    );
    set({ draft, isDirectDraftMode: true });
  },

  setThreadingPoint: (col, shaft) => {
    get()._pushSnapshot();
    const threading = [...get().threading];
    threading[col] = shaft;

    const { tieUp, treadling, warpEnds, weftPicks, shafts, treadles, isDirectDraftMode } = get();
    const newDraft = isDirectDraftMode
      ? get().draft
      : calculateDrawdown(threading, tieUp, treadling, warpEnds, weftPicks, shafts, treadles);

    set({ threading, draft: newDraft });
  },

  setTieUpPoint: (shaft, treadle, value) => {
    get()._pushSnapshot();
    const tieUp = get().tieUp.map((row, s) =>
      s === shaft ? row.map((v, t) => (t === treadle ? value : v)) : [...row]
    );

    const { threading, treadling, warpEnds, weftPicks, shafts, treadles, isDirectDraftMode } = get();
    const newDraft = isDirectDraftMode
      ? get().draft
      : calculateDrawdown(threading, tieUp, treadling, warpEnds, weftPicks, shafts, treadles);

    set({ tieUp, draft: newDraft });
  },

  setTreadlingPoint: (row, treadle) => {
    get()._pushSnapshot();
    const treadling = [...get().treadling];
    treadling[row] = treadle;

    const { threading, tieUp, warpEnds, weftPicks, shafts, treadles, isDirectDraftMode } = get();
    const newDraft = isDirectDraftMode
      ? get().draft
      : calculateDrawdown(threading, tieUp, treadling, warpEnds, weftPicks, shafts, treadles);

    set({ treadling, draft: newDraft });
  },

  setWarpColor: (col, color) => {
    get()._pushSnapshot();
    const warpColors = [...get().warpColors];
    warpColors[col] = color;
    set({ warpColors });
  },

  setWeftColor: (row, color) => {
    get()._pushSnapshot();
    const weftColors = [...get().weftColors];
    weftColors[row] = color;
    set({ weftColors });
  },

  setWarpColorsBulk: (colors) => {
    get()._pushSnapshot();
    set({ warpColors: colors });
  },

  setWeftColorsBulk: (colors) => {
    get()._pushSnapshot();
    set({ weftColors: colors });
  },

  applyPreset: (presetKey) => {
    const preset = WEAVE_PATTERN_LIBRARY.find((p) => p.id === presetKey);
    if (!preset) return;

    get()._pushSnapshot();
    const threading = [...preset.threading];
    const tieUp = preset.tieUp.map((r) => [...r]);
    const treadling = [...preset.treadling];
    const warpEnds = preset.warpEnds;
    const weftPicks = preset.weftPicks;
    const shafts = preset.shafts;
    const treadles = preset.treadles;

    const draft = calculateDrawdown(threading, tieUp, treadling, warpEnds, weftPicks, shafts, treadles);

    const currentWarp = get().warpColors;
    const currentWeft = get().weftColors;
    const warpColors = preset.warpColors
      ? [...preset.warpColors]
      : Array.from({ length: warpEnds }, (_, i) => currentWarp[i % currentWarp.length] || '#0F4C81');
    const weftColors = preset.weftColors
      ? [...preset.weftColors]
      : Array.from({ length: weftPicks }, (_, i) => currentWeft[i % currentWeft.length] || '#F4F5F0');

    set({
      warpEnds,
      weftPicks,
      shafts,
      treadles,
      threading,
      tieUp,
      treadling,
      draft,
      warpColors,
      weftColors,
      isDirectDraftMode: false,
    });
  },

  applyYarnPreset: (yarnId) => {
    const yarn = YARN_LIBRARY.find((y) => y.id === yarnId);
    if (!yarn) return;

    set((state) => ({
      selectedYarnId: yarn.id,
      yarnSettings: {
        ...state.yarnSettings,
        twist: yarn.twist,
        roughness: yarn.roughness,
        sheen: yarn.sheen,
        hairiness: yarn.hairiness,
        specular: yarn.specular,
        thickness: yarn.thickness,
        slub: yarn.slub ? 0.55 : 0.12,
      },
      loomParams: {
        ...state.loomParams,
        composition: yarn.composition,
      },
    }));
  },

  applyFabricPreset: (fabricId) => {
    const fabric = FABRIC_LIBRARY.find((f) => f.id === fabricId);
    if (!fabric) return;

    const weave = WEAVE_PATTERN_LIBRARY.find((w) => w.id === fabric.weaveId) || WEAVE_PATTERN_LIBRARY[0];
    const yarn = YARN_LIBRARY.find((y) => y.id === fabric.yarnId) || YARN_LIBRARY[0];

    get()._pushSnapshot();

    const threading = [...weave.threading];
    const tieUp = weave.tieUp.map((r) => [...r]);
    const treadling = [...weave.treadling];
    const warpEnds = weave.warpEnds;
    const weftPicks = weave.weftPicks;
    const shafts = weave.shafts;
    const treadles = weave.treadles;

    const draft = calculateDrawdown(threading, tieUp, treadling, warpEnds, weftPicks, shafts, treadles);

    const warpColors = Array.from({ length: warpEnds }, (_, i) => fabric.warpColors[i % fabric.warpColors.length]);
    const weftColors = Array.from({ length: weftPicks }, (_, i) => fabric.weftColors[i % fabric.weftColors.length]);

    set((state) => ({
      selectedFabricId: fabric.id,
      selectedYarnId: yarn.id,
      projectName: fabric.name,
      warpEnds,
      weftPicks,
      shafts,
      treadles,
      threading,
      tieUp,
      treadling,
      draft,
      warpColors,
      weftColors,
      isDirectDraftMode: false,
      yarnSettings: {
        ...state.yarnSettings,
        warpEPI: fabric.epi,
        weftPPI: fabric.ppi,
        twist: yarn.twist,
        roughness: yarn.roughness,
        sheen: yarn.sheen,
        hairiness: yarn.hairiness,
        specular: yarn.specular,
        thickness: yarn.thickness,
      },
      loomParams: {
        ...state.loomParams,
        unitType: 'inch',
        dentsPerUnit: Math.round(fabric.epi / 2),
        endsPerDent: 2,
        reed: Math.round(fabric.epi / 2),
        warpCount: fabric.warpCount,
        weftCount: fabric.weftCount,
        composition: fabric.composition,
      },
    }));
  },

  resizeGrid: (newWarpEnds, newWeftPicks, newShafts, newTreadles) => {
    get()._pushSnapshot();
    const s = get();
    const shafts = Math.max(4, Math.min(256, newShafts ?? s.shafts));
    const treadles = Math.max(4, Math.min(256, newTreadles ?? s.treadles));

    const threading: number[] = Array.from({ length: newWarpEnds }, (_, i) =>
      i < s.threading.length ? Math.min(shafts - 1, s.threading[i]) : i % shafts
    );

    const tieUp: number[][] = Array.from({ length: shafts }, (_, sh) =>
      Array.from({ length: treadles }, (_, tr) =>
        sh < s.shafts && tr < s.treadles ? s.tieUp[sh][tr] : sh === tr ? 1 : 0
      )
    );

    const treadling: number[] = Array.from({ length: newWeftPicks }, (_, i) =>
      i < s.treadling.length ? Math.min(treadles - 1, s.treadling[i]) : i % treadles
    );

    const warpColors = Array.from({ length: newWarpEnds }, (_, i) =>
      s.warpColors[i % s.warpColors.length] || '#0F4C81'
    );
    const weftColors = Array.from({ length: newWeftPicks }, (_, i) =>
      s.weftColors[i % s.weftColors.length] || '#F4F5F0'
    );

    const draft = calculateDrawdown(threading, tieUp, treadling, newWarpEnds, newWeftPicks, shafts, treadles);

    set({
      warpEnds: newWarpEnds,
      weftPicks: newWeftPicks,
      shafts,
      treadles,
      threading,
      tieUp,
      treadling,
      draft,
      warpColors,
      weftColors,
    });
  },

  setDirectDraftMode: (enabled) => set({ isDirectDraftMode: enabled }),
  setYarnSettings: (settings) => set({ yarnSettings: { ...get().yarnSettings, ...settings } }),
  setLoomParams: (params) => {
    const next = { ...get().loomParams, ...params };
    // Sync EPI if dents or endsPerDent changed
    if (params.dentsPerUnit !== undefined || params.endsPerDent !== undefined) {
      const calculatedEpi = next.dentsPerUnit * next.endsPerDent;
      set((state) => ({
        loomParams: next,
        yarnSettings: { ...state.yarnSettings, warpEPI: calculatedEpi },
      }));
      return;
    }
    set({ loomParams: next });
  },

  setColorwaySlot: (index, color) => {
    const slots = [...get().colorwaySlots];
    slots[index] = color;
    set({ colorwaySlots: slots, selectedColor: color, activeColorSlot: index });
  },
  setActiveColorSlot: (index) => {
    const color = get().colorwaySlots[index] || get().selectedColor;
    set({ activeColorSlot: index, selectedColor: color });
  },

  setSelectedGarment: (id, customUrl, customName) =>
    set((state) => ({
      selectedGarmentId: id,
      customGarmentUrl: customUrl !== undefined ? customUrl : state.customGarmentUrl,
      customGarmentName: customName !== undefined ? customName : state.customGarmentName,
    })),

  setCloudProjectId: (id) => set({ cloudProjectId: id }),
  setActiveTool: (tool: ActiveTool) => set({ activeTool: tool }),
  setActiveView: (view: ViewTab) => set({ activeView: view }),
  setPreviewMode: (mode: PreviewMode) => set({ previewMode: mode }),
  setResourceDrawerOpen: (open: boolean) => set({ resourceDrawerOpen: open }),
  setActiveResourceTab: (tab: ResourceTab) => set({ activeResourceTab: tab }),
  setSelectedColor: (color) => set({ selectedColor: color }),
  setZoom: (zoom) => set({ zoom: Math.max(0.2, Math.min(4, zoom)) }),
  setProjectName: (name) => set({ projectName: name }),

  loadFullDraft: (data) => {
    get()._pushSnapshot();
    set((state) => {
      const merged = { ...state, ...data };
      if (!data.draft && merged.threading && merged.tieUp && merged.treadling) {
        merged.draft = calculateDrawdown(
          merged.threading,
          merged.tieUp,
          merged.treadling,
          merged.warpEnds,
          merged.weftPicks,
          merged.shafts,
          merged.treadles
        );
      }
      return merged;
    });
  },

  invertDraft: () => {
    get()._pushSnapshot();
    const draft = get().draft.map((row) => row.map((v) => (v === 1 ? 0 : 1)));
    set({ draft, isDirectDraftMode: true });
  },

  flipHorizontal: () => {
    get()._pushSnapshot();
    const draft = get().draft.map((row) => [...row].reverse());
    const warpColors = [...get().warpColors].reverse();
    const threading = [...get().threading].reverse();
    set({ draft, warpColors, threading });
  },

  flipVertical: () => {
    get()._pushSnapshot();
    const draft = [...get().draft].reverse();
    const weftColors = [...get().weftColors].reverse();
    const treadling = [...get().treadling].reverse();
    set({ draft, weftColors, treadling });
  },

  applySymmetry: () => {
    get()._pushSnapshot();
    const { draft, warpEnds, weftPicks } = get();
    const halfW = Math.floor(warpEnds / 2);
    const halfH = Math.floor(weftPicks / 2);
    const nextDraft = draft.map((row, r) => {
      const srcR = r < halfH ? r : weftPicks - 1 - r;
      return row.map((_, c) => {
        const srcC = c < halfW ? c : warpEnds - 1 - c;
        return draft[srcR]?.[srcC] ?? 0;
      });
    });
    set({ draft: nextDraft, isDirectDraftMode: true });
  },

  clearDraft: () => {
    get()._pushSnapshot();
    const { warpEnds, weftPicks } = get();
    const draft = Array.from({ length: weftPicks }, () => Array(warpEnds).fill(0));
    set({ draft, isDirectDraftMode: true });
  },
}));
