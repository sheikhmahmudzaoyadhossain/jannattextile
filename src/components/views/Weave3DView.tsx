'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Center, Float } from '@react-three/drei';
import * as THREE from 'three';
import { useWeaveStore } from '@/store/useWeaveStore';
import { Box, Layers, RotateCcw, Sliders, Eye } from 'lucide-react';

interface YarnProps {
  points: THREE.Vector3[];
  color: string;
  radius: number;
  roughness: number;
}

const YarnTube: React.FC<YarnProps> = ({ points, color, radius, roughness }) => {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(points), [points]);
  const geometry = useMemo(() => new THREE.TubeGeometry(curve, points.length * 8, radius, 12, false), [curve, points.length, radius]);

  return (
    <mesh geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={0.05}
      />
    </mesh>
  );
};

const Weave3DScene: React.FC<{
  yarnRadius: number;
  yarnRoughness: number;
  yarnHeight: number;
}> = ({ yarnRadius, yarnRoughness, yarnHeight }) => {
  const { draft, warpColors, weftColors, warpEnds, weftPicks } = useWeaveStore();

  const SPACING = 1.0;

  // Generate 3D Warp Yarns (running along Z axis)
  const warpYarns = useMemo(() => {
    const yarns: { id: string; points: THREE.Vector3[]; color: string }[] = [];
    const rows = draft.length;
    const cols = warpEnds;

    for (let c = 0; c < cols; c++) {
      const pts: THREE.Vector3[] = [];
      const x = (c - cols / 2) * SPACING;

      // Add start lead
      pts.push(new THREE.Vector3(x, 0, (-rows / 2 - 0.5) * SPACING));

      for (let r = 0; r < rows; r++) {
        const z = (r - rows / 2) * SPACING;
        const isWarpUp = draft[r]?.[c] === 1;
        const y = isWarpUp ? yarnHeight : -yarnHeight;
        pts.push(new THREE.Vector3(x, y, z));
      }

      // Add end lead
      pts.push(new THREE.Vector3(x, 0, (rows / 2 + 0.5) * SPACING));

      yarns.push({
        id: `warp-${c}`,
        points: pts,
        color: warpColors[c] || '#1e3a8a',
      });
    }
    return yarns;
  }, [draft, warpColors, warpEnds, yarnHeight]);

  // Generate 3D Weft Yarns (running along X axis)
  const weftYarns = useMemo(() => {
    const yarns: { id: string; points: THREE.Vector3[]; color: string }[] = [];
    const rows = weftPicks;
    const cols = draft[0]?.length || warpEnds;

    for (let r = 0; r < rows; r++) {
      const pts: THREE.Vector3[] = [];
      const z = (r - rows / 2) * SPACING;

      // Add start lead
      pts.push(new THREE.Vector3((-cols / 2 - 0.5) * SPACING, 0, z));

      for (let c = 0; c < cols; c++) {
        const x = (c - cols / 2) * SPACING;
        const isWarpUp = draft[r]?.[c] === 1;
        // When warp is down, weft is up
        const y = isWarpUp ? -yarnHeight : yarnHeight;
        pts.push(new THREE.Vector3(x, y, z));
      }

      // Add end lead
      pts.push(new THREE.Vector3((cols / 2 + 0.5) * SPACING, 0, z));

      yarns.push({
        id: `weft-${r}`,
        points: pts,
        color: weftColors[r] || '#f8fafc',
      });
    }
    return yarns;
  }, [draft, weftColors, weftPicks, warpEnds, yarnHeight]);

  return (
    <group>
      <Center>
        {warpYarns.map((y) => (
          <YarnTube
            key={y.id}
            points={y.points}
            color={y.color}
            radius={yarnRadius}
            roughness={yarnRoughness}
          />
        ))}
        {weftYarns.map((y) => (
          <YarnTube
            key={y.id}
            points={y.points}
            color={y.color}
            radius={yarnRadius}
            roughness={yarnRoughness}
          />
        ))}
      </Center>
    </group>
  );
};

export const Weave3DView: React.FC = () => {
  const { warpEnds, weftPicks, yarnSettings, setYarnSettings } = useWeaveStore();

  const [yarnRadius, setYarnRadius] = useState<number>(0.22);
  const [yarnHeight, setYarnHeight] = useState<number>(0.28);
  const [showWireframe, setShowWireframe] = useState<boolean>(false);

  return (
    <div className="flex h-full bg-cad-bg overflow-hidden relative">
      {/* 3D Visualizer Control Sidebar */}
      <div className="w-60 border-r border-cad-border bg-cad-surface p-3 flex flex-col gap-3 overflow-y-auto z-10 shrink-0">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Box className="w-4 h-4 text-cad-accent" />
            3D Interlaced Yarn Visualizer
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Physical 3D trajectory simulation of warp & weft yarns interlacing in real space.
          </p>
        </div>

        {/* 3D Geometry Sliders */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <h3 className="text-xs font-semibold text-slate-200">Yarn Geometry</h3>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Yarn Caliber / Radius</span>
              <span className="font-mono text-cad-accent">{yarnRadius.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.12}
              max={0.38}
              step={0.01}
              value={yarnRadius}
              onChange={(e) => setYarnRadius(parseFloat(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Crimp / Interlacing Amplitude</span>
              <span className="font-mono text-amber-400">{yarnHeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.15}
              max={0.5}
              step={0.02}
              value={yarnHeight}
              onChange={(e) => setYarnHeight(parseFloat(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Yarn Material Parameters */}
        <div className="space-y-3 p-3 bg-cad-panel rounded border border-cad-border">
          <h3 className="text-xs font-semibold text-slate-200">Yarn Material & Fiber</h3>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400">Surface Roughness</span>
              <span className="font-mono text-slate-200">{Math.round(yarnSettings.roughness * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.9}
              step={0.05}
              value={yarnSettings.roughness}
              onChange={(e) => setYarnSettings({ roughness: parseFloat(e.target.value) })}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Info stats */}
        <div className="p-3 bg-cad-panel rounded border border-cad-border text-xs space-y-1.5 text-slate-400">
          <div className="flex justify-between">
            <span>Rendered Warp Yarns:</span>
            <span className="font-mono text-slate-200">{warpEnds}</span>
          </div>
          <div className="flex justify-between">
            <span>Rendered Weft Yarns:</span>
            <span className="font-mono text-slate-200">{weftPicks}</span>
          </div>
          <div className="flex justify-between">
            <span>Interlacing Crossover Nodes:</span>
            <span className="font-mono text-cad-accent">{warpEnds * weftPicks}</span>
          </div>
        </div>

        <div className="mt-auto text-xs text-slate-500">
          <p>• Left-click + drag: Rotate orbit</p>
          <p>• Right-click + drag: Pan camera</p>
          <p>• Scroll: Zoom in / out</p>
        </div>
      </div>

      {/* Main 3D Canvas Stage */}
      <div className="flex-1 h-full bg-[#07090e] relative">
        <Canvas
          shadows
          camera={{ position: [0, 14, 18], fov: 45 }}
          className="w-full h-full"
        >
          <color attach="background" args={['#07090e']} />
          <ambientLight intensity={0.7} />
          <directionalLight
            position={[10, 20, 15]}
            intensity={1.4}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <directionalLight position={[-10, -10, -10]} intensity={0.3} />

          <Weave3DScene
            yarnRadius={yarnRadius}
            yarnRoughness={yarnSettings.roughness}
            yarnHeight={yarnHeight}
          />

          <OrbitControls
            makeDefault
            minDistance={4}
            maxDistance={50}
            enableDamping
            dampingFactor={0.05}
          />
        </Canvas>
      </div>
    </div>
  );
};
