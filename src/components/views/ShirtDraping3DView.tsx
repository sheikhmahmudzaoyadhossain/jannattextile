'use client';

import React, { useRef, useState, useMemo, useEffect, useCallback, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Environment } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useWeaveStore } from '@/store/useWeaveStore';
import { renderSeamlessBaseTile, generateSeamlessNormalTile } from '@/lib/weave-engine';
import {
  uploadGarmentModelToCloud,
  listCloudGarmentModels,
  deleteCloudGarmentModel,
  CloudGarmentModel,
} from '@/lib/supabase';
import {
  Camera,
  RotateCw,
  Sun,
  Layers,
  Upload,
  Sliders,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Link2,
  Unlink2,
  RotateCcw,
  CheckSquare,
  Square,
  Scissors,
  CloudUpload,
  Trash2,
  ZoomIn,
  Maximize2,
  Shirt,
} from 'lucide-react';

interface MeshPartInfo {
  uuid: string;
  name: string;
  isHardware: boolean;
}

const LoadedGLBModel: React.FC<{
  rootGroup: THREE.Group;
  clothMaterial: THREE.MeshPhysicalMaterial;
  originalMaterials: Map<string, THREE.Material | THREE.Material[]>;
  selectedParts: Record<string, boolean>;
  autoRotate: boolean;
}> = ({ rootGroup, clothMaterial, originalMaterials, selectedParts, autoRotate }) => {
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.35;
    }
  });

  useEffect(() => {
    rootGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const isTargeted = selectedParts[mesh.uuid] ?? true;

        if (isTargeted) {
          mesh.material = clothMaterial;
        } else {
          const orig = originalMaterials.get(mesh.uuid);
          if (orig) mesh.material = orig;
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
  }, [rootGroup, clothMaterial, originalMaterials, selectedParts]);

  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      <primitive object={rootGroup} />
    </group>
  );
};

/**
 * Smoothly animates camera & OrbitControls target between Full Garment and Micro Zoom modes.
 */
const CameraRig: React.FC<{
  viewMode: 'full' | 'micro';
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}> = ({ viewMode, controlsRef }) => {
  const { camera } = useThree();
  const isTransitioning = useRef(false);
  const desiredPos = useRef(new THREE.Vector3(0, 0.35, 3.6));
  const desiredTarget = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    if (viewMode === 'micro') {
      desiredPos.current.set(0.12, 0.32, 0.52);
      desiredTarget.current.set(0.06, 0.25, 0.14);
    } else {
      desiredPos.current.set(0, 0.35, 3.6);
      desiredTarget.current.set(0, 0, 0);
    }
    isTransitioning.current = true;
  }, [viewMode]);

  useFrame((_, delta) => {
    if (!isTransitioning.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 5.5);
    camera.position.lerp(desiredPos.current, t);
    controlsRef.current.target.lerp(desiredTarget.current, t);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(desiredPos.current) < 0.01 &&
      controlsRef.current.target.distanceTo(desiredTarget.current) < 0.01
    ) {
      isTransitioning.current = false;
    }
  });

  return null;
};

export const ShirtDraping3DView: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const {
    draft,
    warpEnds,
    weftPicks,
    warpColors,
    weftColors,
    yarnSettings,
    projectName,
    selectedGarmentId,
    customGarmentUrl,
    customGarmentName,
    setSelectedGarment,
  } = useWeaveStore();

  const [loadedGLB, setLoadedGLB] = useState<THREE.Group | null>(null);
  const [originalMaterials, setOriginalMaterials] = useState<
    Map<string, THREE.Material | THREE.Material[]>
  >(new Map());
  const [meshParts, setMeshParts] = useState<MeshPartInfo[]>([]);
  const [selectedParts, setSelectedParts] = useState<Record<string, boolean>>({});
  const [isLoadingModel, setIsLoadingModel] = useState<boolean>(false);
  const [isFetchingCloudList, setIsFetchingCloudList] = useState<boolean>(true);
  const [modelStatusMsg, setModelStatusMsg] = useState<string | null>(null);
  const [cloudModels, setCloudModels] = useState<CloudGarmentModel[]>([]);
  const [isUploadingCloud, setIsUploadingCloud] = useState<boolean>(false);
  const [controlsOpen, setControlsOpen] = useState<boolean>(true);

  // View Mode: Full Garment (Real Cloth) vs Micro Zoom (Inspect Weave)
  const [garmentViewMode, setGarmentViewMode] = useState<'full' | 'micro'>('full');

  // Auto Real-World Scale (Default ON) & UV Mapping Controls (10x - 250x)
  const [autoRealWorldScale, setAutoRealWorldScale] = useState<boolean>(true);
  const [repeatX, setRepeatX] = useState<number>(110);
  const [repeatY, setRepeatY] = useState<number>(110);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);

  // Subtle Realistic Cloth PBR Controls
  const [bumpScale, setBumpScale] = useState<number>(0.25);
  const [clothRoughness, setClothRoughness] = useState<number>(0.85);
  const [fabricSheen, setFabricSheen] = useState<number>(0.30);
  const [sheenRoughness] = useState<number>(0.45);

  // Scene Controls
  const [lightingPreset, setLightingPreset] = useState<'studio' | 'daylight' | 'warm'>('studio');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [isExportingShot, setIsExportingShot] = useState<boolean>(false);

  // Auto-compute real-world fine cloth scale from EPI/PPI & draft repeat
  useEffect(() => {
    if (!autoRealWorldScale) return;
    // 42" garment width factor (~20 effective UV span) * EPI / draftEnds -> ~80x-140x for 68-120 EPI at 16 ends
    const calcX = Math.round(
      Math.max(10, Math.min(250, (20 * yarnSettings.warpEPI) / Math.max(4, warpEnds)))
    );
    const calcY = Math.round(
      Math.max(10, Math.min(250, (20 * yarnSettings.weftPPI) / Math.max(4, weftPicks)))
    );
    setRepeatX(calcX);
    setRepeatY(lockAspect ? calcX : calcY);
  }, [autoRealWorldScale, yarnSettings.warpEPI, yarnSettings.weftPPI, warpEnds, weftPicks, lockAspect]);

  // Sync yarn roughness/sheen gently within realistic cloth bounds
  useEffect(() => {
    setClothRoughness(Math.max(0.7, Math.min(0.95, yarnSettings.roughness)));
    setFabricSheen(Math.max(0.15, Math.min(0.5, yarnSettings.sheen)));
  }, [yarnSettings.roughness, yarnSettings.sheen]);

  const cleanupCurrentBlobUrl = useCallback(() => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cleanupCurrentBlobUrl();
  }, [cleanupCurrentBlobUrl]);

  // Fetch Cloud Models on mount and auto-select first available model
  const fetchCloudModels = useCallback(
    async (preferSelectFirst = false) => {
      setIsFetchingCloudList(true);
      const { data } = await listCloudGarmentModels();
      setCloudModels(data);
      setIsFetchingCloudList(false);

      if (data.length > 0 && (preferSelectFirst || !data.some((m) => m.id === selectedGarmentId))) {
        const preferred =
          data.find((m) => m.name.toLowerCase().includes('blazer')) || data[0];
        setSelectedGarment(preferred.id, null, preferred.name);
      }
    },
    [selectedGarmentId, setSelectedGarment]
  );

  useEffect(() => {
    fetchCloudModels(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadGLBFromUrl = useCallback(async (url: string, label: string) => {
    setIsLoadingModel(true);
    setModelStatusMsg(null);

    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      const sceneGroup = gltf.scene;
      const box = new THREE.Box3().setFromObject(sceneGroup);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.001);
      const targetScale = 2.2 / maxDim;

      sceneGroup.position.set(-center.x, -center.y, -center.z);
      const wrapper = new THREE.Group();
      wrapper.add(sceneGroup);
      wrapper.scale.setScalar(targetScale);

      const parts: MeshPartInfo[] = [];
      const origMap = new Map<string, THREE.Material | THREE.Material[]>();
      const initialSelection: Record<string, boolean> = {};

      wrapper.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const name = mesh.name || `Mesh_${parts.length + 1}`;
          const isHardware = /button|zip|hardware|stitch|thread|label|rivet|snap|buckle|eyelet/i.test(
            name
          );
          parts.push({ uuid: mesh.uuid, name, isHardware });
          origMap.set(mesh.uuid, mesh.material);
          initialSelection[mesh.uuid] = !isHardware;
        }
      });

      if (parts.length === 0) throw new Error('No 3D mesh nodes found.');

      setLoadedGLB(wrapper);
      setOriginalMaterials(origMap);
      setMeshParts(parts);
      setSelectedParts(initialSelection);
      setModelStatusMsg(`Loaded ${label}`);
    } catch (err: unknown) {
      setLoadedGLB(null);
      setModelStatusMsg(err instanceof Error ? err.message : `Failed to load ${label}`);
    } finally {
      setIsLoadingModel(false);
    }
  }, []);

  // Load selected Cloud Model or Custom GLB
  useEffect(() => {
    if (selectedGarmentId === 'custom' && customGarmentUrl) {
      loadGLBFromUrl(customGarmentUrl, customGarmentName || 'Custom GLB');
      return;
    }

    const cloudModel = cloudModels.find((m) => m.id === selectedGarmentId);
    if (cloudModel) {
      loadGLBFromUrl(cloudModel.glb_url, cloudModel.name);
    } else if (!isFetchingCloudList && cloudModels.length === 0 && !customGarmentUrl) {
      setLoadedGLB(null);
      setMeshParts([]);
    }
  }, [selectedGarmentId, customGarmentUrl, customGarmentName, cloudModels, isFetchingCloudList, loadGLBFromUrl]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    cleanupCurrentBlobUrl();
    const localUrl = URL.createObjectURL(file);
    activeBlobUrlRef.current = localUrl;
    setSelectedGarment('custom', localUrl, file.name);

    // Auto-save to Cloud Storage
    setIsUploadingCloud(true);
    const { model, error } = await uploadGarmentModelToCloud(file, 'Garment');
    if (model && !error) {
      setCloudModels((prev) => {
        const exists = prev.some((p) => p.glb_url === model.glb_url);
        return exists ? prev : [model, ...prev];
      });
      setSelectedGarment(model.id, null, model.name);
      setModelStatusMsg(`Uploaded "${file.name}" to Cloud Storage.`);
    }
    setIsUploadingCloud(false);
    e.target.value = '';
  };

  const handleDeleteCloudModel = async () => {
    const current = cloudModels.find((m) => m.id === selectedGarmentId);
    if (!current) return;

    const { error } = await deleteCloudGarmentModel(current.id);
    if (!error) {
      const remaining = cloudModels.filter((m) => m.id !== current.id);
      setCloudModels(remaining);
      if (remaining.length > 0) {
        setSelectedGarment(remaining[0].id, null, remaining[0].name);
      } else {
        setSelectedGarment('', null, null);
        setLoadedGLB(null);
      }
      setModelStatusMsg(`Deleted "${current.name}".`);
    }
  };

  // Live 2048x2048 Mipmapped CanvasTexture + Normal Map
  const { fabricTexture, normalTexture } = useMemo(() => {
    if (typeof window === 'undefined' || !draft.length) {
      return { fabricTexture: null, normalTexture: null };
    }

    const baseCols = draft[0]?.length || 16;
    const epi = Math.max(10, yarnSettings.warpEPI);
    const ppi = Math.max(10, yarnSettings.weftPPI);
    const densityRatio = Math.max(0.55, Math.min(1.8, ppi / epi));

    const cellW = Math.max(12, Math.round(512 / baseCols));
    const cellH = Math.max(12, Math.round(cellW * densityRatio));

    const baseDiffuse = renderSeamlessBaseTile(draft, warpColors, weftColors, yarnSettings, cellW, cellH);
    const simCanvas = document.createElement('canvas');
    simCanvas.width = 2048;
    simCanvas.height = 2048;
    const sCtx = simCanvas.getContext('2d');
    if (sCtx) {
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      const pat = sCtx.createPattern(baseDiffuse, 'repeat');
      if (pat) {
        sCtx.fillStyle = pat;
        sCtx.fillRect(0, 0, 2048, 2048);
      }
    }

    // 4 repeats across the 2048px tile -> divide repeatX/Y by 4
    const tileRepeats = Math.max(1, Math.round(2048 / Math.max(1, baseDiffuse.width)));

    const fTex = new THREE.CanvasTexture(simCanvas);
    fTex.wrapS = THREE.RepeatWrapping;
    fTex.wrapT = THREE.RepeatWrapping;
    fTex.generateMipmaps = true;
    fTex.minFilter = THREE.LinearMipmapLinearFilter;
    fTex.magFilter = THREE.LinearFilter;
    fTex.anisotropy = 16;
    fTex.colorSpace = THREE.SRGBColorSpace;
    fTex.center.set(0.5, 0.5);
    fTex.repeat.set(Math.max(1, repeatX / tileRepeats), Math.max(1, repeatY / tileRepeats));
    fTex.offset.set(offsetX, offsetY);
    fTex.rotation = (rotationDeg * Math.PI) / 180;
    fTex.needsUpdate = true;

    const baseNormal = generateSeamlessNormalTile(draft, yarnSettings, cellW, cellH);
    const nCanvas = document.createElement('canvas');
    nCanvas.width = 2048;
    nCanvas.height = 2048;
    const nCtx = nCanvas.getContext('2d');
    if (nCtx) {
      nCtx.imageSmoothingEnabled = true;
      nCtx.imageSmoothingQuality = 'high';
      const nPat = nCtx.createPattern(baseNormal, 'repeat');
      if (nPat) {
        nCtx.fillStyle = nPat;
        nCtx.fillRect(0, 0, 2048, 2048);
      }
    }

    const nTex = new THREE.CanvasTexture(nCanvas);
    nTex.wrapS = THREE.RepeatWrapping;
    nTex.wrapT = THREE.RepeatWrapping;
    nTex.generateMipmaps = true;
    nTex.minFilter = THREE.LinearMipmapLinearFilter;
    nTex.magFilter = THREE.LinearFilter;
    nTex.anisotropy = 16;
    nTex.center.set(0.5, 0.5);
    nTex.repeat.set(Math.max(1, repeatX / tileRepeats), Math.max(1, repeatY / tileRepeats));
    nTex.offset.set(offsetX, offsetY);
    nTex.rotation = (rotationDeg * Math.PI) / 180;
    nTex.needsUpdate = true;

    return { fabricTexture: fTex, normalTexture: nTex };
  }, [draft, warpColors, weftColors, yarnSettings, repeatX, repeatY, rotationDeg, offsetX, offsetY]);

  const pbrClothMaterial = useMemo(() => {
    return new THREE.MeshPhysicalMaterial({
      map: fabricTexture || undefined,
      normalMap: normalTexture || undefined,
      normalScale: new THREE.Vector2(bumpScale, bumpScale),
      roughness: clothRoughness,
      metalness: 0.02,
      sheen: fabricSheen,
      sheenRoughness,
      sheenColor: new THREE.Color('#ffffff'),
      envMapIntensity: 0.35,
      side: THREE.DoubleSide,
    });
  }, [fabricTexture, normalTexture, bumpScale, clothRoughness, fabricSheen, sheenRoughness]);

  const handleRepeatXChange = (val: number) => {
    setAutoRealWorldScale(false);
    setRepeatX(val);
    if (lockAspect) setRepeatY(val);
  };

  const handleRepeatYChange = (val: number) => {
    setAutoRealWorldScale(false);
    setRepeatY(val);
    if (lockAspect) setRepeatX(val);
  };

  const handleTakeScreenshot = () => {
    const canvas = document.querySelector('#shirt-canvas-container canvas') as HTMLCanvasElement;
    if (!canvas) return;
    setIsExportingShot(true);
    const link = document.createElement('a');
    link.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}_garment_3d.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    setTimeout(() => setIsExportingShot(false), 800);
  };

  const isSelectedCloudModel = cloudModels.some((m) => m.id === selectedGarmentId);

  return (
    <div className="flex flex-col h-full bg-[#07090E] overflow-hidden relative">
      {/* Top Garment Switcher, View Mode & Quick Actions Bar */}
      <div className="h-10 px-3 border-b border-cad-border bg-cad-surface flex items-center justify-between gap-2 shrink-0 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <select
            value={selectedGarmentId}
            onChange={(e) => setSelectedGarment(e.target.value)}
            className="bg-cad-panel border border-cad-border rounded px-2 py-1 text-xs font-medium text-white outline-none focus:border-cad-accent max-w-[190px] truncate"
            disabled={cloudModels.length === 0 && !customGarmentUrl}
          >
            {cloudModels.length === 0 && !customGarmentUrl && (
              <option value="">No Cloud Models Yet</option>
            )}
            {cloudModels.length > 0 && (
              <optgroup label="Cloud Models">
                {cloudModels.map((cm) => (
                  <option key={cm.id} value={cm.id}>
                    {cm.name}
                  </option>
                ))}
              </optgroup>
            )}
            {customGarmentUrl && (
              <option value="custom">{customGarmentName || 'Custom Uploaded GLB'}</option>
            )}
          </select>

          {isSelectedCloudModel && (
            <button
              onClick={handleDeleteCloudModel}
              className="p-1.5 rounded bg-cad-panel hover:bg-red-500/20 border border-cad-border text-slate-400 hover:text-red-400 transition-colors"
              title="Delete selected Cloud Model"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".glb,.gltf"
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploadingCloud}
            className="px-2 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-cyan-400 flex items-center gap-1 shrink-0"
            title="Upload .glb / .gltf (auto-saved to Cloud Storage)"
          >
            {isUploadingCloud ? (
              <CloudUpload className="w-3.5 h-3.5 animate-pulse" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>Upload .GLB</span>
          </button>
        </div>

        {/* Full Garment vs Micro Zoom Toggle */}
        <div className="flex items-center bg-cad-panel p-0.5 rounded border border-cad-border shrink-0">
          <button
            onClick={() => setGarmentViewMode('full')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
              garmentViewMode === 'full'
                ? 'bg-cad-accent text-black font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Maximize2 className="w-3 h-3" /> Full Garment
          </button>
          <button
            onClick={() => setGarmentViewMode('micro')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
              garmentViewMode === 'micro'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <ZoomIn className="w-3 h-3" /> Micro Zoom
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => setControlsOpen(!controlsOpen)}
            className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 ${
              controlsOpen
                ? 'bg-cad-accent/20 border-cad-accent text-cyan-300'
                : 'bg-cad-panel border-cad-border text-slate-400'
            }`}
          >
            <Sliders className="w-3 h-3" />
          </button>
          <button
            onClick={() => {
              setGarmentViewMode('full');
              controlsRef.current?.reset();
            }}
            className="p-1.5 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300"
            title="Reset Camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleTakeScreenshot}
            className="px-2 py-1 rounded bg-cad-accent hover:bg-cad-accentHover text-black font-semibold flex items-center gap-1"
            title="Capture 3D Snapshot"
          >
            {isExportingShot ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Main 3D Stage + Collapsible Overlay Inspector */}
      <div className="flex-1 flex overflow-hidden relative">
        {controlsOpen && (
          <div className="w-60 border-r border-cad-border bg-cad-surface/95 p-3 flex flex-col gap-2.5 overflow-y-auto text-[11px] z-10 shrink-0">
            {modelStatusMsg && (
              <div className="p-2 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-[10px] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{modelStatusMsg}</span>
              </div>
            )}

            {/* Mesh Parts Targeting */}
            {meshParts.length > 0 && (
              <div className="space-y-1.5 p-2 bg-cad-panel rounded border border-cad-border">
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span className="flex items-center gap-1">
                    <Scissors className="w-3 h-3 text-amber-400" /> Mesh Parts
                  </span>
                  <button
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      meshParts.forEach((p) => (next[p.uuid] = !p.isHardware));
                      setSelectedParts(next);
                    }}
                    className="text-[10px] text-cyan-400 hover:underline"
                  >
                    Cloth Only
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {meshParts.map((part) => {
                    const checked = selectedParts[part.uuid] ?? !part.isHardware;
                    return (
                      <div
                        key={part.uuid}
                        onClick={() => setSelectedParts((p) => ({ ...p, [part.uuid]: !checked }))}
                        className="flex items-center justify-between p-1 rounded hover:bg-cad-surface cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 truncate text-slate-300">
                          {checked ? (
                            <CheckSquare className="w-3 h-3 text-cad-accent shrink-0" />
                          ) : (
                            <Square className="w-3 h-3 text-slate-500 shrink-0" />
                          )}
                          <span className="truncate">{part.name}</span>
                        </span>
                        <span
                          className={`text-[9px] font-mono px-1 rounded ${
                            part.isHardware ? 'text-amber-400' : 'text-emerald-400'
                          }`}
                        >
                          {part.isHardware ? 'HW' : 'Cloth'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* UV Mapping (10x - 250x + Auto Real-World Scale) */}
            <div className="space-y-2 p-2 bg-cad-panel rounded border border-cad-border">
              <div className="flex items-center justify-between font-semibold text-slate-200">
                <span className="flex items-center gap-1">
                  <Layers className="w-3 h-3 text-cyan-400" /> UV Cloth Scale
                </span>
                <button
                  onClick={() => setLockAspect(!lockAspect)}
                  className="p-0.5 rounded text-cyan-400"
                  title="Lock Aspect Ratio"
                >
                  {lockAspect ? <Link2 className="w-3 h-3" /> : <Unlink2 className="w-3 h-3 text-slate-500" />}
                </button>
              </div>

              <label className="flex items-center justify-between text-[10px] text-slate-300 cursor-pointer bg-cad-surface px-2 py-1 rounded border border-cad-border">
                <span>Auto Real-World Scale</span>
                <input
                  type="checkbox"
                  checked={autoRealWorldScale}
                  onChange={(e) => setAutoRealWorldScale(e.target.checked)}
                  className="accent-cyan-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Scale X</span>
                    <span className="font-mono text-cyan-400">{repeatX}×</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={250}
                    value={repeatX}
                    onChange={(e) => handleRepeatXChange(parseInt(e.target.value, 10))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Scale Y</span>
                    <span className="font-mono text-cyan-400">{repeatY}×</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={250}
                    value={repeatY}
                    onChange={(e) => handleRepeatYChange(parseInt(e.target.value, 10))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Bias Angle</span>
                  <span className="font-mono text-amber-400">{rotationDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  step={5}
                  value={rotationDeg}
                  onChange={(e) => setRotationDeg(parseInt(e.target.value, 10))}
                  className="w-full accent-amber-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Offset X</span>
                    <span>{offsetX.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={offsetX}
                    onChange={(e) => setOffsetX(parseFloat(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Offset Y</span>
                    <span>{offsetY.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={offsetY}
                    onChange={(e) => setOffsetY(parseFloat(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>
            </div>

            {/* Subtle Realistic Cloth Finish */}
            <div className="space-y-2 p-2 bg-cad-panel rounded border border-cad-border">
              <div className="font-semibold text-slate-200">PBR Cloth Finish</div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Bump Depth</span>
                  <span className="font-mono">{bumpScale.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={bumpScale}
                  onChange={(e) => setBumpScale(parseFloat(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Roughness</span>
                  <span className="font-mono">{Math.round(clothRoughness * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={clothRoughness}
                  onChange={(e) => setClothRoughness(parseFloat(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Sheen</span>
                  <span className="font-mono">{Math.round(fabricSheen * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={fabricSheen}
                  onChange={(e) => setFabricSheen(parseFloat(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </div>
            </div>

            {/* Lighting & Spin */}
            <div className="space-y-2 p-2 bg-cad-panel rounded border border-cad-border">
              <div className="flex items-center justify-between font-semibold text-slate-200">
                <span className="flex items-center gap-1">
                  <Sun className="w-3 h-3 text-amber-400" /> Studio Lighting
                </span>
                <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
                  <RotateCw className="w-3 h-3" />
                  <input
                    type="checkbox"
                    checked={autoRotate}
                    onChange={(e) => setAutoRotate(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Spin
                </label>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['studio', 'daylight', 'warm'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setLightingPreset(m)}
                    className={`py-1 rounded capitalize ${
                      lightingPreset === m
                        ? 'bg-cad-accent text-black font-semibold'
                        : 'bg-cad-surface text-slate-400 border border-cad-border'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 3D Canvas or Cloud Empty State */}
        <div id="shirt-canvas-container" className="flex-1 h-full relative">
          {(isLoadingModel || isFetchingCloudList) && (
            <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-20 gap-2 text-xs font-mono text-cyan-400">
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span>
                {isFetchingCloudList ? 'Syncing Cloud Models...' : 'Loading & Auto-Centering 3D Garment...'}
              </span>
            </div>
          )}

          {!isLoadingModel && !isFetchingCloudList && !loadedGLB ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-[#07090E]">
              <div className="w-14 h-14 rounded-2xl bg-cad-panel border border-cad-border flex items-center justify-center">
                <Shirt className="w-7 h-7 text-cyan-400" />
              </div>
              <div className="max-w-xs space-y-1">
                <h3 className="text-sm font-semibold text-white">No Cloud 3D Garments Found</h3>
                <p className="text-xs text-slate-400">
                  Upload a tailored `.glb` or `.gltf` garment model to drape your live weave fabric in 3D.
                </p>
              </div>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-cad-accent hover:bg-cad-accentHover text-black text-xs font-semibold flex items-center gap-2 shadow-lg"
              >
                <Upload className="w-4 h-4" /> Upload .GLB Model
              </button>
            </div>
          ) : (
            <Canvas
              shadows
              gl={{ preserveDrawingBuffer: true, antialias: true }}
              camera={{ position: [0, 0.35, 3.6], fov: 38 }}
              className="w-full h-full"
            >
              <color attach="background" args={['#090B10']} />

              <Suspense fallback={null}>
                <Environment preset="studio" />
              </Suspense>

              {/* 3-Point Fashion Studio Lighting Rig */}
              {lightingPreset === 'studio' && (
                <>
                  <ambientLight intensity={0.45} />
                  {/* Soft Key Light */}
                  <directionalLight position={[4, 7, 5]} intensity={1.35} castShadow shadow-mapSize={[1024, 1024]} />
                  {/* Fill Light */}
                  <directionalLight position={[-5, 3, 4]} intensity={0.65} color="#e2e8f0" />
                  {/* Shoulder / Lapel Rim Light */}
                  <directionalLight position={[0, 4, -5]} intensity={0.9} color="#f8fafc" />
                </>
              )}
              {lightingPreset === 'daylight' && (
                <>
                  <ambientLight intensity={0.55} />
                  <directionalLight position={[6, 10, 6]} intensity={1.65} color="#fffcf5" castShadow />
                  <directionalLight position={[-6, 4, 3]} intensity={0.7} color="#e0f2fe" />
                  <directionalLight position={[0, 5, -5]} intensity={0.85} color="#ffffff" />
                </>
              )}
              {lightingPreset === 'warm' && (
                <>
                  <ambientLight intensity={0.45} color="#fef3c7" />
                  <directionalLight position={[5, 8, 5]} intensity={1.5} color="#fde68a" castShadow />
                  <directionalLight position={[-5, 3, 3]} intensity={0.6} color="#fcd34d" />
                  <directionalLight position={[0, 4, -5]} intensity={0.8} color="#fbbf24" />
                </>
              )}

              {loadedGLB && (
                <LoadedGLBModel
                  rootGroup={loadedGLB}
                  clothMaterial={pbrClothMaterial}
                  originalMaterials={originalMaterials}
                  selectedParts={selectedParts}
                  autoRotate={autoRotate}
                />
              )}

              <CameraRig viewMode={garmentViewMode} controlsRef={controlsRef} />

              <ContactShadows position={[0, -1.2, 0]} opacity={0.6} scale={8} blur={2.4} far={4} />
              <OrbitControls
                ref={controlsRef}
                makeDefault
                minDistance={garmentViewMode === 'micro' ? 0.15 : 1.4}
                maxDistance={8}
                enableDamping
                dampingFactor={0.06}
                zoomSpeed={garmentViewMode === 'micro' ? 0.65 : 1.0}
                panSpeed={garmentViewMode === 'micro' ? 0.65 : 1.0}
              />
            </Canvas>
          )}
        </div>
      </div>
    </div>
  );
};
