'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { HeaderToolbar } from '@/components/cad/HeaderToolbar';
import { WeaveEditorView } from '@/components/views/WeaveEditorView';
import { RightPreviewViewport } from '@/components/cad/RightPreviewViewport';
import { ResourceDrawer } from '@/components/cad/ResourceDrawer';
import { useWeaveStore } from '@/store/useWeaveStore';

const FabricScannerView = dynamic(
  () => import('@/components/views/FabricScannerView').then((m) => m.FabricScannerView),
  { ssr: false }
);

const ArtworkJacquardView = dynamic(
  () => import('@/components/views/ArtworkJacquardView').then((m) => m.ArtworkJacquardView),
  { ssr: false }
);

const CloudProjectsView = dynamic(
  () => import('@/components/views/CloudProjectsView').then((m) => m.CloudProjectsView),
  { ssr: false }
);

export default function Home() {
  const activeView = useWeaveStore((s) => s.activeView);

  return (
    <div className="h-screen w-screen flex flex-col bg-cad-bg overflow-hidden text-slate-100 font-sans">
      {/* Top Bar */}
      <HeaderToolbar />

      {/* Main Split-Screen Workspace (50% Left / 50% Right) */}
      <main className="flex-1 flex overflow-hidden min-h-0">
        {/* Left Panel (50%) */}
        <section className="w-1/2 h-full border-r border-cad-border overflow-hidden relative">
          {activeView === 'editor' && <WeaveEditorView />}
          {activeView === 'scanner' && <FabricScannerView />}
          {activeView === 'artwork' && <ArtworkJacquardView />}
          {activeView === 'projects' && <CloudProjectsView />}
        </section>

        {/* Right Panel (50%) - Live Preview Viewport */}
        <section className="w-1/2 h-full overflow-hidden relative">
          <RightPreviewViewport />
        </section>
      </main>

      {/* Bottom Collapsible Resource Drawer */}
      <ResourceDrawer />
    </div>
  );
}
