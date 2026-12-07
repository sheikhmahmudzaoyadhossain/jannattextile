'use client';

import React, { useRef, useState, useEffect } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { ViewTab } from '@/types/weave';
import { exportToWIF, importFromWIF } from '@/lib/wif-parser';
import { exportPDFTechpack } from '@/lib/pdf-techpack';
import { checkSupabaseConnection } from '@/lib/supabase';
import {
  Grid,
  Scan,
  Sparkles,
  Cloud,
  Undo2,
  Redo2,
  Save,
  FolderOpen,
  Download,
  Upload,
  FileText,
  CheckCircle2,
} from 'lucide-react';

export const HeaderToolbar: React.FC = () => {
  const fileInputJsonRef = useRef<HTMLInputElement | null>(null);
  const fileInputWifRef = useRef<HTMLInputElement | null>(null);
  const [dbOnline, setDbOnline] = useState<boolean>(true);

  const store = useWeaveStore();
  const {
    projectName,
    setProjectName,
    activeView,
    setActiveView,
    canUndo,
    canRedo,
    undo,
    redo,
    draft,
    warpEnds,
    weftPicks,
    shafts,
    treadles,
    threading,
    tieUp,
    treadling,
    warpColors,
    weftColors,
    yarnSettings,
    loomParams,
    isDirectDraftMode,
    loadFullDraft,
  } = store;

  useEffect(() => {
    checkSupabaseConnection().then((ok) => setDbOnline(ok));
  }, []);

  const tabs: { id: ViewTab; label: string; icon: React.ReactNode }[] = [
    { id: 'editor', label: 'Weave Editor', icon: <Grid className="w-3.5 h-3.5" /> },
    { id: 'scanner', label: 'Microscope Scanner', icon: <Scan className="w-3.5 h-3.5" /> },
    { id: 'artwork', label: 'Artwork Jacquard', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'projects', label: 'Cloud Projects', icon: <Cloud className="w-3.5 h-3.5" /> },
  ];

  const handleSaveJSON = () => {
    const projectData = {
      version: '2.0',
      projectName,
      timestamp: new Date().toISOString(),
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
      yarnSettings,
      loomParams,
      isDirectDraftMode,
    };

    const blob = new Blob([JSON.stringify(projectData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}.wsp.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        loadFullDraft(data);
        if (data.projectName) setProjectName(data.projectName);
      } catch {
        alert('Invalid .wsp.json file format');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportWIF = () => {
    const wifContent = exportToWIF({
      title: projectName,
      warpEnds,
      weftPicks,
      shafts,
      treadles,
      threading,
      tieUp,
      treadling,
      warpColors,
      weftColors,
    });

    const blob = new Blob([wifContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${projectName.toLowerCase().replace(/\s+/g, '_')}.wif`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportWIF = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const wifData = importFromWIF(text);
        loadFullDraft(wifData);
        if (wifData.title) setProjectName(wifData.title);
      } catch {
        alert('Failed to parse WIF file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <header className="h-12 border-b border-cad-border bg-cad-surface flex items-center justify-between px-3 select-none shrink-0 z-30 gap-2">
      {/* Brand, Sync Badge & Project Name */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 rounded-md bg-gradient-to-tr from-cyan-500 to-amber-500 flex items-center justify-center shadow">
            <Grid className="w-4 h-4 text-black" />
          </div>
          <h1 className="text-xs font-bold tracking-tight text-white flex items-center gap-1">
            WeaveStudio
            <span className="text-[9px] uppercase font-mono px-1 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
              Pro
            </span>
          </h1>
        </div>

        <span
          className={`hidden xl:flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono border shrink-0 ${
            dbOnline
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
              : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
          }`}
          title="Supabase Cloud & GitHub Repository Synced"
        >
          <CheckCircle2 className="w-3 h-3" />
          <span>Supabase & GitHub Synced</span>
        </span>

        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="bg-cad-panel/60 hover:bg-cad-panel focus:bg-cad-panel px-2 py-1 rounded text-xs font-medium text-slate-200 border border-cad-border focus:border-cad-accent outline-none transition-colors w-36 truncate"
          title="Project Name"
        />

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 bg-cad-panel rounded border border-cad-border p-0.5 shrink-0">
          <button
            onClick={undo}
            disabled={!canUndo}
            className={`p-1 rounded ${
              canUndo ? 'text-slate-300 hover:text-white hover:bg-cad-hover' : 'text-slate-600 cursor-not-allowed'
            }`}
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            className={`p-1 rounded ${
              canRedo ? 'text-slate-300 hover:text-white hover:bg-cad-hover' : 'text-slate-600 cursor-not-allowed'
            }`}
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <nav className="flex items-center bg-cad-panel p-0.5 rounded-lg border border-cad-border shrink-0">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveView(tab.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-all ${
              activeView === tab.id
                ? 'bg-cad-accent text-black font-semibold shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-cad-surface'
            }`}
          >
            {tab.icon}
            <span className="hidden md:inline">{tab.label}</span>
          </button>
        ))}
      </nav>

      {/* File Operations & Techpack Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="file"
          ref={fileInputJsonRef}
          onChange={handleLoadJSON}
          accept=".json,.wsp.json"
          className="hidden"
        />
        <input
          type="file"
          ref={fileInputWifRef}
          onChange={handleImportWIF}
          accept=".wif"
          className="hidden"
        />

        <button
          onClick={handleSaveJSON}
          className="flex items-center gap-1 px-2 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-200 text-[11px] font-medium"
          title="Save .wsp.json"
        >
          <Save className="w-3 h-3 text-cyan-400" />
          <span className="hidden lg:inline">JSON</span>
        </button>

        <button
          onClick={() => fileInputJsonRef.current?.click()}
          className="flex items-center gap-1 px-2 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-200 text-[11px] font-medium"
          title="Load .wsp.json"
        >
          <FolderOpen className="w-3 h-3 text-amber-400" />
          <span className="hidden lg:inline">Load</span>
        </button>

        <button
          onClick={handleExportWIF}
          className="flex items-center gap-1 px-2 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-200 text-[11px] font-medium"
          title="Export .wif"
        >
          <Download className="w-3 h-3 text-emerald-400" />
          <span className="hidden lg:inline">WIF</span>
        </button>

        <button
          onClick={() => fileInputWifRef.current?.click()}
          className="flex items-center gap-1 px-2 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-200 text-[11px] font-medium"
          title="Import .wif"
        >
          <Upload className="w-3 h-3 text-purple-400" />
          <span className="hidden lg:inline">Import</span>
        </button>

        <button
          onClick={() => exportPDFTechpack(store)}
          className="flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-semibold shadow-sm"
          title="Export PDF Techpack"
        >
          <FileText className="w-3.5 h-3.5" />
          <span>PDF Techpack</span>
        </button>
      </div>
    </header>
  );
};
