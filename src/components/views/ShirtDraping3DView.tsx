'use client';

import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, ContactShadows } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useWeaveStore } from '@/store/useWeaveStore';
import { BUILTIN_GARMENT_MODELS } from '@/data/textileResources';
import {
  renderFabricSimulation,
  generateNormalMap,
  renderSeamlessBaseTile,
  generateSeamlessNormalTile,
} from '@/lib/weave-engine';
import { uploadGarmentModelToCloud, listCloudGarmentModels, CloudGarmentModel } from '@/lib/supabase';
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
 * Procedural Tailored Garment Silhouettes (Fallback when .glb is not yet uploaded to /public/models/)
 * Includes arms-down tailored mannequin posture for Blazer & Jacket, Dress Shirt, Polo, and T-Shirt.
 */
const ProceduralGarment: React.FC<{
  garmentId: string;
  clothMaterial: THREE.MeshPhysicalMaterial;
  buttonMaterial: THREE.MeshStandardMaterial;
  selectedParts: Record<string, boolean>;
  autoRotate: boolean;
}> = ({ garmentId, clothMaterial, buttonMaterial, selectedParts, autoRotate }) => {
  const groupRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.35;
    }
  });

  const isTorso = selectedParts['proc-torso'] ?? true;
  const isCollar = selectedParts['proc-collar'] ?? true;
  const isSleeveL = selectedParts['proc-sleeve-left'] ?? true;
  const isSleeveR = selectedParts['proc-sleeve-right'] ?? true;
  const isPlacket = selectedParts['proc-placket'] ?? true;
  const isButtons = selectedParts['proc-buttons'] ?? false;

  const isTailoredArmsDown = garmentId === 'blazer' || garmentId === 'jacket';
  const isShortSleeve = garmentId === 't_shirt' || garmentId === 'polo_shirt';
  const hasCollar = garmentId !== 't_shirt';

  const sleeveLength = isShortSleeve ? 0.68 : 1.65;
  const sleeveAngle = isTailoredArmsDown ? 0.14 : isShortSleeve ? 0.55 : 0.35;
  const sleeveY = isTailoredArmsDown ? 0.35 : isShortSleeve ? 0.72 : 0.38;
  const sleeveX = isTailoredArmsDown ? 0.72 : isShortSleeve ? 0.78 : 0.78;

  return (
    <group ref={groupRef} position={[0, -0.35, 0]}>
      {/* 1. Torso Body */}
      <mesh
        material={isTorso ? clothMaterial : buttonMaterial}
        castShadow
        receiveShadow
        position={[0, 0.25, 0]}
      >
        <cylinderGeometry args={[0.62, isTailoredArmsDown ? 0.68 : 0.65, 1.75, 36, 16, false]} />
      </mesh>

      {/* Shoulders */}
      <mesh
        material={isTorso ? clothMaterial : buttonMaterial}
        castShadow
        receiveShadow
        position={[0, 1.15, 0]}
      >
        <cylinderGeometry args={[0.32, 0.64, 0.28, 36]} />
      </mesh>

      {/* 2. Collar / Lapels */}
      {hasCollar && (
        <mesh
          material={isCollar ? clothMaterial : buttonMaterial}
          castShadow
          receiveShadow
          position={[0, 1.28, 0]}
          rotation={[0.15, 0, 0]}
        >
          <torusGeometry args={[0.29, isTailoredArmsDown ? 0.08 : 0.065, 16, 32, Math.PI * 1.82]} />
        </mesh>
      )}

      {/* 3. Left Sleeve */}
      <mesh
        material={isSleeveL ? clothMaterial : buttonMaterial}
        castShadow
        receiveShadow
        position={[-sleeveX, sleeveY, 0]}
        rotation={[0, 0, sleeveAngle]}
      >
        <cylinderGeometry args={[0.22, isShortSleeve ? 0.2 : 0.17, sleeveLength, 24]} />
      </mesh>

      {/* 4. Right Sleeve */}
      <mesh
        material={isSleeveR ? clothMaterial : buttonMaterial}
        castShadow
        receiveShadow
        position={[sleeveX, sleeveY, 0]}
        rotation={[0, 0, -sleeveAngle]}
      >
        <cylinderGeometry args={[0.22, isShortSleeve ? 0.2 : 0.17, sleeveLength, 24]} />
      </mesh>

      {/* 5. Front Placket */}
      {garmentId !== 't_shirt' && (
        <mesh
          material={isPlacket ? clothMaterial : buttonMaterial}
          castShadow
          receiveShadow
          position={[0, garmentId === 'polo_shirt' ? 0.72 : 0.25, 0.63]}
        >
          <boxGeometry args={[0.14, garmentId === 'polo_shirt' ? 0.85 : 1.65, 0.035]} />
        </mesh>
      )}

      {/* 6. Buttons (Excluded from fabric by default) */}
      {garmentId !== 't_shirt' &&
        (garmentId === 'polo_shirt' ? [0.95, 0.72, 0.49] : [0.85, 0.5, 0.15, -0.2, -0.55]).map(
          (yPos, i) => (
            <mesh
              key={i}
              material={isButtons ? clothMaterial : buttonMaterial}
              castShadow
              position={[0, yPos, 0.66]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.028, 0.028, 0.015, 16]} />
            </mesh>
          )
        )}
    </group>
  );
};

export const ShirtDraping3DView: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const {
    draft,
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
  const [modelStatusMsg, setModelStatusMsg] = useState<string | null>(null);
  const [cloudModels, setCloudModels] = useState<CloudGarmentModel[]>([]);
  const [isUploadingCloud, setIsUploadingCloud] = useState<boolean>(false);
  const [controlsOpen, setControlsOpen] = useState<boolean>(true);

  // UV Mapping Controls
  const [repeatX, setRepeatX] = useState<number>(12);
  const [repeatY, setRepeatY] = useState<number>(12);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);

  // PBR Cloth Controls (Synced with Yarn Library settings)
  const [bumpScale, setBumpScale] = useState<number>(0.85);
  const [clothRoughness, setClothRoughness] = useState<number>(yarnSettings.roughness);
  const [fabricSheen, setFabricSheen] = useState<number>(yarnSettings.sheen);
  const [sheenRoughness] = useState<number>(0.35);

  useEffect(() => {
    setClothRoughness(yarnSettings.roughness);
    setFabricSheen(yarnSettings.sheen);
  }, [yarnSettings.roughness, yarnSettings.sheen]);

  // Scene Controls
  const [lightingPreset, setLightingPreset] = useState<'studio' | 'daylight' | 'warm'>('studio');
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [isExportingShot, setIsExportingShot] = useState<boolean>(false);

  const proceduralParts: MeshPartInfo[] = useMemo(
    () => [
      { uuid: 'proc-torso', name: 'Torso / Body', isHardware: false },
      { uuid: 'proc-collar', name: 'Collar / Lapels', isHardware: false },
      { uuid: 'proc-sleeve-left', name: 'Left Sleeve', isHardware: false },
      { uuid: 'proc-sleeve-right', name: 'Right Sleeve', isHardware: false },
      { uuid: 'proc-placket', name: 'Front Placket', isHardware: false },
      { uuid: 'proc-buttons', name: 'Buttons / Hardware', isHardware: true },
    ],
    []
  );

  const activePartsList = loadedGLB ? meshParts : proceduralParts;

  const cleanupCurrentBlobUrl = useCallback(() => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => cleanupCurrentBlobUrl();
  }, [cleanupCurrentBlobUrl]);

  useEffect(() => {
    listCloudGarmentModels().then(({ data }) => {
      if (data.length > 0) setCloudModels(data);
    });
  }, []);

  const loadGLBFromUrl = useCallback(async (url: string, label: string, silentIfMissing = false) => {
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
    } catch {
      setLoadedGLB(null);
      if (!silentIfMissing) {
        setModelStatusMsg(`Using procedural ${label} (place ${url} in /public/models/ for custom mesh).`);
      }
    } finally {
      setIsLoadingModel(false);
    }
  }, []);

  // Automatically attempt loading built-in GLB when selectedGarmentId changes
  useEffect(() => {
    if (selectedGarmentId === 'custom' && customGarmentUrl) {
      loadGLBFromUrl(customGarmentUrl, customGarmentName || 'Custom GLB', false);
      return;
    }

    const builtIn = BUILTIN_GARMENT_MODELS.find((m) => m.id === selectedGarmentId);
    if (builtIn) {
      fetch(builtIn.glbUrl, { method: 'HEAD' })
        .then((res) => {
          if (res.ok) {
            loadGLBFromUrl(builtIn.glbUrl, builtIn.name, true);
          } else {
            setLoadedGLB(null);
            setSelectedParts({});
          }
        })
        .catch(() => {
          setLoadedGLB(null);
          setSelectedParts({});
        });
      return;
    }

    const cloudModel = cloudModels.find((m) => m.id === selectedGarmentId);
    if (cloudModel) {
      loadGLBFromUrl(cloudModel.glb_url, cloudModel.name, false);
    }
  }, [selectedGarmentId, customGarmentUrl, customGarmentName, cloudModels, loadGLBFromUrl]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    cleanupCurrentBlobUrl();
    const localUrl = URL.createObjectURL(file);
    activeBlobUrlRef.current = localUrl;
    setSelectedGarment('custom', localUrl, file.name);

    // Also auto-save to Supabase Storage garment-models bucket
    setIsUploadingCloud(true);
    const { model, error } = await uploadGarmentModelToCloud(file, 'Custom');
    if (model && !error) {
      setCloudModels((prev) => [model, ...prev]);
      setModelStatusMsg(`Uploaded "${file.name}" to Cloud Storage.`);
    }
    setIsUploadingCloud(false);
    e.target.value = '';
  };

  // Live 2048x2048 Ultra-Sharp Canvas Texture + Normal Map
  const { fabricTexture, normalTexture } = useMemo(() => {
    if (typeof window === 'undefined' || !draft.length) {
      return { fabricTexture: null, normalTexture: null };
    }

    const baseCols = draft[0]?.length || 16;
    const epi = Math.max(10, yarnSettings.warpEPI);
    const ppi = Math.max(10, yarnSettings.weftPPI);
    const densityRatio = Math.max(0.55, Math.min(1.8, ppi / epi));

    // High-res base tile (~512px) tiled into 2048x2048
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

    const fTex = new THREE.CanvasTexture(simCanvas);
    fTex.wrapS = THREE.RepeatWrapping;
    fTex.wrapT = THREE.RepeatWrapping;
    fTex.anisotropy = 16;
    fTex.colorSpace = THREE.SRGBColorSpace;
    fTex.center.set(0.5, 0.5);
    fTex.repeat.set(Math.max(1, repeatX / 4), Math.max(1, repeatY / 4));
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
    nTex.anisotropy = 16;
    nTex.center.set(0.5, 0.5);
    nTex.repeat.set(Math.max(1, repeatX / 4), Math.max(1, repeatY / 4));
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
      side: THREE.DoubleSide,
    });
  }, [fabricTexture, normalTexture, bumpScale, clothRoughness, fabricSheen, sheenRoughness]);

  const buttonMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.25,
      metalness: 0.4,
    });
  }, []);

  const handleRepeatXChange = (val: number) => {
    setRepeatX(val);
    if (lockAspect) setRepeatY(val);
  };

  const handleRepeatYChange = (val: number) => {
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

  return (
    <div className="flex flex-col h-full bg-[#07090E] overflow-hidden relative">
      {/* Top Garment Switcher & Quick Actions Bar */}
      <div className="h-10 px-3 border-b border-cad-border bg-cad-surface flex items-center justify-between gap-2 shrink-0 text-xs">
        <div className="flex items-center gap-2">
          <select
            value={selectedGarmentId}
            onChange={(e) => setSelectedGarment(e.target.value)}
            className="bg-cad-panel border border-cad-border rounded px-2.5 py-1 text-xs font-medium text-white outline-none focus:border-cad-accent"
          >
            <optgroup label="Built-in Garment Studio">
              {BUILTIN_GARMENT_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.category})
                </option>
              ))}
            </optgroup>
            {cloudModels.length > 0 && (
              <optgroup label="Cloud Models">
                {cloudModels.map((cm) => (
                  <option key={cm.id} value={cm.id}>
                    {cm.name} (Cloud)
                  </option>
                ))}
              </optgroup>
            )}
            {customGarmentUrl && (
              <option value="custom">{customGarmentName || 'Custom Uploaded GLB'}</option>
            )}
          </select>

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
            className="px-2.5 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-cyan-400 flex items-center gap-1.5"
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

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setControlsOpen(!controlsOpen)}
            className={`px-2 py-1 rounded border text-[11px] flex items-center gap-1 ${
              controlsOpen
                ? 'bg-cad-accent/20 border-cad-accent text-cyan-300'
                : 'bg-cad-panel border-cad-border text-slate-400'
            }`}
          >
            <Sliders className="w-3 h-3" /> Controls
          </button>
          <button
            onClick={() => controlsRef.current?.reset()}
            className="p-1.5 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300"
            title="Reset Camera"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleTakeScreenshot}
            className="px-2.5 py-1 rounded bg-cad-accent hover:bg-cad-accentHover text-black font-semibold flex items-center gap-1"
          >
            {isExportingShot ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
            <span>Snapshot</span>
          </button>
        </div>
      </div>

      {/* Main 3D Stage + Collapsible Overlay Inspector */}
      <div className="flex-1 flex overflow-hidden relative">
        {controlsOpen && (
          <div className="w-64 border-r border-cad-border bg-cad-surface/95 p-3 flex flex-col gap-3 overflow-y-auto text-[11px] z-10">
            {modelStatusMsg && (
              <div className="p-2 rounded bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-[10px] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{modelStatusMsg}</span>
              </div>
            )}

            {/* Mesh Parts Targeting */}
            <div className="space-y-1.5 p-2.5 bg-cad-panel rounded border border-cad-border">
              <div className="flex items-center justify-between font-semibold text-slate-200">
                <span className="flex items-center gap-1">
                  <Scissors className="w-3 h-3 text-amber-400" /> Mesh Parts
                </span>
                <button
                  onClick={() => {
                    const next: Record<string, boolean> = {};
                    activePartsList.forEach((p) => (next[p.uuid] = !p.isHardware));
                    setSelectedParts(next);
                  }}
                  className="text-[10px] text-cyan-400 hover:underline"
                >
                  Cloth Only
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {activePartsList.map((part) => {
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

            {/* UV Mapping */}
            <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
              <div className="flex items-center justify-between font-semibold text-slate-200">
                <span className="flex items-center gap-1">
                  <Layers className="w-3 h-3 text-cyan-400" /> UV Mapping
                </span>
                <button
                  onClick={() => setLockAspect(!lockAspect)}
                  className="p-0.5 rounded text-cyan-400"
                  title="Lock Aspect Ratio"
                >
                  {lockAspect ? <Link2 className="w-3 h-3" /> : <Unlink2 className="w-3 h-3 text-slate-500" />}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between text-[10px] text-slate-400">
                    <span>Scale X</span>
                    <span className="font-mono text-cyan-400">{repeatX}×</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={40}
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
                    min={2}
                    max={40}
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

            {/* PBR Cloth Finish */}
            <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
              <div className="font-semibold text-slate-200">PBR Cloth Finish</div>
              <div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Bump Depth</span>
                  <span className="font-mono">{bumpScale.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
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
                  min={0.1}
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
            <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
              <div className="flex items-center justify-between font-semibold text-slate-200">
                <span className="flex items-center gap-1">
                  <Sun className="w-3 h-3 text-amber-400" /> Lighting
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

        {/* 3D Canvas */}
        <div id="shirt-canvas-container" className="flex-1 h-full relative">
          {isLoadingModel && (
            <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center z-20 gap-2 text-xs font-mono text-cyan-400">
              <RefreshCw className="w-5 h-5 animate-spin" />
              <span>Loading & Auto-Centering 3D Garment...</span>
            </div>
          )}

          <Canvas shadows gl={{ preserveDrawingBuffer: true, antialias: true }} camera={{ position: [0, 0.9, 3.8], fov: 40 }}>
            <color attach="background" args={['#07090E']} />

            {lightingPreset === 'studio' && (
              <>
                <ambientLight intensity={0.9} />
                <directionalLight position={[6, 9, 6]} intensity={1.6} castShadow />
                <directionalLight position={[-6, 4, -4]} intensity={0.6} />
              </>
            )}
            {lightingPreset === 'daylight' && (
              <>
                <ambientLight intensity={1.1} />
                <directionalLight position={[8, 12, 7]} intensity={2.2} color="#fffcf5" castShadow />
                <directionalLight position={[-7, 5, -5]} intensity={0.9} color="#e0f2fe" />
              </>
            )}
            {lightingPreset === 'warm' && (
              <>
                <ambientLight intensity={0.75} color="#fef3c7" />
                <directionalLight position={[7, 9, 5]} intensity={2.0} color="#fbbf24" castShadow />
                <directionalLight position={[-7, 3, -5]} intensity={0.7} color="#b45309" />
              </>
            )}

            {loadedGLB ? (
              <LoadedGLBModel
                rootGroup={loadedGLB}
                clothMaterial={pbrClothMaterial}
                originalMaterials={originalMaterials}
                selectedParts={selectedParts}
                autoRotate={autoRotate}
              />
            ) : (
              <ProceduralGarment
                garmentId={selectedGarmentId}
                clothMaterial={pbrClothMaterial}
                buttonMaterial={buttonMaterial}
                selectedParts={selectedParts}
                autoRotate={autoRotate}
              />
            )}

            <ContactShadows position={[0, -1.35, 0]} opacity={0.65} scale={8} blur={2.2} far={4} />
            <OrbitControls ref={controlsRef} makeDefault minDistance={1.8} maxDistance={10} enableDamping />
          </Canvas>
        </div>
      </div>
    </div>
  );
};
