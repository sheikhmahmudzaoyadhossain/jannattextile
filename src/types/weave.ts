export type ActiveTool = 'pencil' | 'eraser' | 'colorWarp' | 'colorWeft' | 'marquee' | 'fill';
export type ViewTab = 'editor' | 'scanner' | 'artwork' | 'projects';
export type PreviewMode = 'sim2d' | 'weave3d' | 'garment3d';
export type ResourceTab = 'yarns' | 'fabrics' | 'weaves' | 'pantone' | 'models';

export type FabricLighting = 'daylight' | 'studio' | 'warm';

export interface YarnSettings {
  thickness: number; // 1 to 10
  warpEPI: number;   // Ends Per Inch (or cm)
  weftPPI: number;   // Picks Per Inch (or cm)
  twist: 'S' | 'Z';
  roughness: number; // 0 to 1
  hairiness: number; // 0 to 1 (Fiber Fuzz)
  specular: number;  // 0 to 1
  sheen: number;     // 0 to 1
  slub: number;      // 0 to 1 (Yarn Slub / Irregularity)
  tightness: number; // 0.6 to 1.0 (Weave Tightness)
  lighting: FabricLighting;
}

export interface LoomParams {
  unitType: 'inch' | 'cm';
  reed: number;
  dentsPerUnit: number;
  endsPerDent: number;
  warpCount: string;
  weftCount: string;
  actualWidth: number;
  finishWidth: number;
  actualHeight: number;
  finishHeight: number;
  composition: string;
  pegPlanScaleX: number;
  pegPlanScaleY: number;
}

export interface WeaveState {
  // Dimensions
  warpEnds: number;   // Width (columns)
  weftPicks: number;  // Height (rows)
  shafts: number;     // 4 to 256
  treadles: number;   // 4 to 256

  // Drafting structures
  threading: number[];    // col -> shaft index (0 .. shafts-1)
  tieUp: number[][];      // [shaft][treadle] -> 0 or 1
  treadling: number[];    // row -> treadle index (0 .. treadles-1)
  draft: number[][];      // [row][col] -> 1 (warp over weft) or 0 (weft over warp)

  // Colors & Colorway Slots (1-9)
  warpColors: string[];
  weftColors: string[];
  colorPalette: string[];
  colorwaySlots: string[]; // 9 numeric slots
  activeColorSlot: number; // 0..8

  // Mode
  isDirectDraftMode: boolean;

  // Yarn & Loom parameters
  yarnSettings: YarnSettings;
  loomParams: LoomParams;
  selectedYarnId: string;
  selectedFabricId: string;

  // 3D Garment Selection
  selectedGarmentId: string;
  customGarmentUrl: string | null;
  customGarmentName: string | null;

  // Cloud & UI State
  cloudProjectId: string | null;
  activeTool: ActiveTool;
  activeView: ViewTab;
  previewMode: PreviewMode;
  resourceDrawerOpen: boolean;
  activeResourceTab: ResourceTab;
  zoom: number;
  selectedColor: string;
  projectName: string;

  // Actions
  setDraftPoint: (row: number, col: number, value: number) => void;
  setThreadingPoint: (col: number, shaft: number) => void;
  setTieUpPoint: (shaft: number, treadle: number, value: number) => void;
  setTreadlingPoint: (row: number, treadle: number) => void;
  setWarpColor: (col: number, color: string) => void;
  setWeftColor: (row: number, color: string) => void;
  setWarpColorsBulk: (colors: string[]) => void;
  setWeftColorsBulk: (colors: string[]) => void;
  applyPreset: (presetKey: string) => void;
  applyYarnPreset: (yarnId: string) => void;
  applyFabricPreset: (fabricId: string) => void;
  resizeGrid: (warpEnds: number, weftPicks: number, shafts?: number, treadles?: number) => void;
  setDirectDraftMode: (enabled: boolean) => void;
  setYarnSettings: (settings: Partial<YarnSettings>) => void;
  setLoomParams: (params: Partial<LoomParams>) => void;
  setColorwaySlot: (index: number, color: string) => void;
  setActiveColorSlot: (index: number) => void;
  setSelectedGarment: (id: string, customUrl?: string | null, customName?: string | null) => void;
  setCloudProjectId: (id: string | null) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setActiveView: (view: ViewTab) => void;
  setPreviewMode: (mode: PreviewMode) => void;
  setResourceDrawerOpen: (open: boolean) => void;
  setActiveResourceTab: (tab: ResourceTab) => void;
  setSelectedColor: (color: string) => void;
  setZoom: (zoom: number) => void;
  setProjectName: (name: string) => void;
  loadFullDraft: (data: Partial<WeaveState>) => void;

  // History
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;

  // Transforms
  invertDraft: () => void;
  flipHorizontal: () => void;
  flipVertical: () => void;
  applySymmetry: () => void;
  clearDraft: () => void;
}

export interface WIFData {
  title?: string;
  author?: string;
  warpEnds: number;
  weftPicks: number;
  shafts: number;
  treadles: number;
  threading: number[];
  tieUp: number[][];
  treadling: number[];
  warpColors?: string[];
  weftColors?: string[];
}
