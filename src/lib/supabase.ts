import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://kxnpwwgaantsrdxlelqh.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt4bnB3d2dhYW50c3JkeGxlbHFoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQzMjY2NjMsImV4cCI6MjEwOTkwMjY2M30.4GdL47KAKtiDWoObr9xhK0FiDHrExUuiNMF16at4n1Q';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface CloudProject {
  id: string;
  name: string;
  weave_data: Record<string, unknown>;
  thumbnail_url: string | null;
  updated_at: string;
}

export interface CloudGarmentModel {
  id: string;
  name: string;
  category: string;
  glb_url: string;
  is_default: boolean;
}

export async function checkSupabaseConnection(): Promise<boolean> {
  try {
    const { error } = await supabase.from('projects').select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function listCloudProjects(): Promise<{ data: CloudProject[]; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, weave_data, thumbnail_url, updated_at')
      .order('updated_at', { ascending: false });

    if (error) return { data: [], error: error.message };
    return { data: (data as CloudProject[]) || [], error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch projects' };
  }
}

export async function saveCloudProject(params: {
  id?: string | null;
  name: string;
  weaveData: Record<string, unknown>;
  thumbnailDataUrl?: string | null;
}): Promise<{ project: CloudProject | null; error: string | null }> {
  try {
    let thumbnailUrl: string | null = null;

    if (params.thumbnailDataUrl) {
      const res = await fetch(params.thumbnailDataUrl);
      const blob = await res.blob();
      const fileName = `thumb_${Date.now()}.png`;
      const { error: uploadError } = await supabase.storage
        .from('fabric-scans')
        .upload(fileName, blob, { contentType: 'image/png', upsert: true });

      if (!uploadError) {
        const { data: pubData } = supabase.storage.from('fabric-scans').getPublicUrl(fileName);
        thumbnailUrl = pubData.publicUrl;
      }
    }

    const payload: Record<string, unknown> = {
      name: params.name,
      weave_data: params.weaveData,
      updated_at: new Date().toISOString(),
    };
    if (thumbnailUrl) {
      payload.thumbnail_url = thumbnailUrl;
    }

    if (params.id) {
      const { data, error } = await supabase
        .from('projects')
        .update(payload)
        .eq('id', params.id)
        .select()
        .single();
      if (error) return { project: null, error: error.message };
      return { project: data as CloudProject, error: null };
    } else {
      const { data, error } = await supabase
        .from('projects')
        .insert(payload)
        .select()
        .single();
      if (error) return { project: null, error: error.message };
      return { project: data as CloudProject, error: null };
    }
  } catch (err: unknown) {
    return { project: null, error: err instanceof Error ? err.message : 'Failed to save project' };
  }
}

export async function deleteCloudProject(id: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('projects').delete().eq('id', id);
    return { error: error ? error.message : null };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Delete failed' };
  }
}

export async function uploadGarmentModelToCloud(
  file: File,
  category = 'Custom'
): Promise<{ model: CloudGarmentModel | null; publicUrl: string | null; error: string | null }> {
  try {
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${Date.now()}_${cleanName}`;

    const { error: uploadError } = await supabase.storage
      .from('garment-models')
      .upload(storagePath, file, {
        contentType: 'model/gltf-binary',
        upsert: true,
      });

    if (uploadError) {
      return { model: null, publicUrl: null, error: uploadError.message };
    }

    const { data: pubData } = supabase.storage.from('garment-models').getPublicUrl(storagePath);
    const publicUrl = pubData.publicUrl;

    const { data, error: dbError } = await supabase
      .from('garment_models')
      .insert({
        name: file.name.replace(/\.(glb|gltf)$/i, ''),
        category,
        glb_url: publicUrl,
        is_default: false,
      })
      .select()
      .single();

    if (dbError) {
      return { model: null, publicUrl, error: dbError.message };
    }

    return { model: data as CloudGarmentModel, publicUrl, error: null };
  } catch (err: unknown) {
    return {
      model: null,
      publicUrl: null,
      error: err instanceof Error ? err.message : 'Upload failed',
    };
  }
}

export async function listCloudGarmentModels(): Promise<{ data: CloudGarmentModel[]; error: string | null }> {
  try {
    const { data, error } = await supabase
      .from('garment_models')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return { data: [], error: error.message };
    // Deduplicate by glb_url / normalized name
    const seen = new Set<string>();
    const unique: CloudGarmentModel[] = [];
    for (const item of (data as CloudGarmentModel[]) || []) {
      const key = (item.glb_url || item.name).toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }
    return { data: unique, error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Failed to list garment models' };
  }
}

export async function deleteCloudGarmentModel(id: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.from('garment_models').delete().eq('id', id);
    return { error: error ? error.message : null };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : 'Failed to delete garment model' };
  }
}

export async function uploadFabricScanToCloud(
  blob: Blob,
  fileName: string
): Promise<{ publicUrl: string | null; error: string | null }> {
  try {
    const path = `scan_${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error } = await supabase.storage
      .from('fabric-scans')
      .upload(path, blob, { contentType: 'image/png', upsert: true });

    if (error) return { publicUrl: null, error: error.message };
    const { data } = supabase.storage.from('fabric-scans').getPublicUrl(path);
    return { publicUrl: data.publicUrl, error: null };
  } catch (err: unknown) {
    return { publicUrl: null, error: err instanceof Error ? err.message : 'Scan upload failed' };
  }
}
