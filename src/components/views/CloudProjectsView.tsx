'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import {
  CloudProject,
  listCloudProjects,
  saveCloudProject,
  deleteCloudProject,
} from '@/lib/supabase';
import { renderFabricSimulation } from '@/lib/weave-engine';
import {
  Cloud,
  Save,
  Trash2,
  FolderOpen,
  RefreshCw,
  Plus,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

export const CloudProjectsView: React.FC = () => {
  const store = useWeaveStore();
  const [projects, setProjects] = useState<CloudProject[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await listCloudProjects();
    if (err) {
      setError(err);
    } else {
      setProjects(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleSaveToCloud = async (asNew = false) => {
    setSaving(true);
    setError(null);
    setStatusMsg(null);

    // Generate swatch thumbnail
    const simCanvas = document.createElement('canvas');
    renderFabricSimulation({
      canvas: simCanvas,
      draft: store.draft,
      warpColors: store.warpColors,
      weftColors: store.weftColors,
      yarnSettings: store.yarnSettings,
      repeatsX: 2,
      repeatsY: 2,
      pixelScale: 4,
    });
    const thumbDataUrl = simCanvas.toDataURL('image/png');

    const weaveData = {
      warpEnds: store.warpEnds,
      weftPicks: store.weftPicks,
      shafts: store.shafts,
      treadles: store.treadles,
      threading: store.threading,
      tieUp: store.tieUp,
      treadling: store.treadling,
      draft: store.draft,
      warpColors: store.warpColors,
      weftColors: store.weftColors,
      yarnSettings: store.yarnSettings,
      loomParams: store.loomParams,
      isDirectDraftMode: store.isDirectDraftMode,
      selectedYarnId: store.selectedYarnId,
      selectedFabricId: store.selectedFabricId,
    };

    const { project, error: err } = await saveCloudProject({
      id: asNew ? null : store.cloudProjectId,
      name: store.projectName,
      weaveData,
      thumbnailDataUrl: thumbDataUrl,
    });

    if (err) {
      setError(err);
    } else if (project) {
      store.setCloudProjectId(project.id);
      setStatusMsg(`Saved "${project.name}" to Supabase Cloud.`);
      await fetchProjects();
    }
    setSaving(false);
  };

  const handleLoadProject = (proj: CloudProject) => {
    store.loadFullDraft(proj.weave_data as Partial<typeof store>);
    store.setProjectName(proj.name);
    store.setCloudProjectId(proj.id);
    store.setActiveView('editor');
  };

  const handleDeleteProject = async (id: string) => {
    const { error: err } = await deleteCloudProject(id);
    if (err) {
      setError(err);
    } else {
      if (store.cloudProjectId === id) store.setCloudProjectId(null);
      await fetchProjects();
    }
  };

  return (
    <div className="h-full bg-cad-bg p-5 overflow-y-auto flex flex-col gap-4 text-xs">
      <div className="flex items-center justify-between border-b border-cad-border pb-3">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-cad-accent" />
            Supabase Cloud Projects
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Sync weave drafts, loom specs, and fabric thumbnails directly to Supabase PostgreSQL & Storage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSaveToCloud(false)}
            disabled={saving}
            className="px-3 py-1.5 rounded bg-cad-accent hover:bg-cad-accentHover text-black font-semibold flex items-center gap-1.5"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {store.cloudProjectId ? 'Update Cloud Project' : 'Save to Cloud'}
          </button>

          {store.cloudProjectId && (
            <button
              onClick={() => handleSaveToCloud(true)}
              disabled={saving}
              className="px-3 py-1.5 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-200 flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              Save as New
            </button>
          )}

          <button
            onClick={fetchProjects}
            className="p-1.5 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300"
            title="Refresh Cloud Projects"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Supabase Sync Notice</div>
            <div className="text-[11px] text-amber-200/80 mt-0.5">{error}</div>
            <div className="text-[10px] text-slate-400 mt-1 font-mono">
              Run supabase/schema.sql in your Supabase SQL Editor to initialize the projects & garment_models tables and storage buckets.
            </div>
          </div>
        </div>
      )}

      {projects.length === 0 && !loading ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-2 py-12">
          <Cloud className="w-8 h-8 text-slate-600" />
          <div>No cloud projects found yet. Click &quot;Save to Cloud&quot; to sync your current design.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {projects.map((proj) => (
            <div
              key={proj.id}
              className={`rounded-lg border bg-cad-surface p-3 flex flex-col gap-2.5 transition-colors ${
                store.cloudProjectId === proj.id
                  ? 'border-cad-accent'
                  : 'border-cad-border hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded bg-black border border-cad-border overflow-hidden shrink-0 flex items-center justify-center">
                  {proj.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={proj.thumbnail_url} alt={proj.name} className="w-full h-full object-cover" />
                  ) : (
                    <Cloud className="w-5 h-5 text-slate-600" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-white truncate">{proj.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                    Updated: {new Date(proj.updated_at).toLocaleDateString()}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 pt-1">
                <button
                  onClick={() => handleLoadProject(proj)}
                  className="flex-1 py-1.5 rounded bg-cad-panel hover:bg-cad-accent hover:text-black border border-cad-border text-slate-200 font-medium flex items-center justify-center gap-1 transition-colors"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Open
                </button>
                <button
                  onClick={() => handleDeleteProject(proj.id)}
                  className="px-2.5 py-1.5 rounded bg-cad-panel hover:bg-red-500/20 border border-cad-border text-slate-400 hover:text-red-400 transition-colors"
                  title="Delete from Cloud"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
