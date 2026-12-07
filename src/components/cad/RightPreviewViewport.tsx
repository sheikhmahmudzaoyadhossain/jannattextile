'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { useWeaveStore } from '@/store/useWeaveStore';
import { PreviewMode } from '@/types/weave';
import { Layers, Box, Shirt } from 'lucide-react';

const Fabric2DSimView = dynamic(
  () => import('@/components/views/Fabric2DSimView').then((m) => m.Fabric2DSimView),
  { ssr: false }
);

const Weave3DView = dynamic(
  () => import('@/components/views/Weave3DView').then((m) => m.Weave3DView),
  { ssr: false }
);

const ShirtDraping3DView = dynamic(
  () => import('@/components/views/ShirtDraping3DView').then((m) => m.ShirtDraping3DView),
  { ssr: false }
);

export const RightPreviewViewport: React.FC = () => {
  const { previewMode, setPreviewMode } = useWeaveStore();

  const modes: { id: PreviewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'sim2d', label: '2D Fabric Sim', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'weave3d', label: '3D Weave (Micro Yarn)', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'garment3d', label: '3D Garment Studio', icon: <Shirt className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex flex-col h-full w-full bg-cad-bg overflow-hidden">
      {/* Live Viewport Switcher Bar */}
      <div className="h-10 px-3 border-b border-cad-border bg-cad-surface flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 bg-cad-panel p-0.5 rounded-lg border border-cad-border">
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => setPreviewMode(m.id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-all ${
                previewMode === m.id
                  ? 'bg-cad-accent text-black font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[10px] font-mono text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          LIVE SYNC
        </div>
      </div>

      {/* Active Viewport */}
      <div className="flex-1 overflow-hidden relative">
        {previewMode === 'sim2d' && <Fabric2DSimView />}
        {previewMode === 'weave3d' && <Weave3DView />}
        {previewMode === 'garment3d' && <ShirtDraping3DView />}
      </div>
    </div>
  );
};
