-- WeaveStudio Pro Supabase Database Schema & Storage Buckets
-- Run this in Supabase SQL Editor or via migration

-- 1. Projects Table
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  weave_data JSONB NOT NULL,
  thumbnail_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for faster sorting by updated_at
CREATE INDEX IF NOT EXISTS idx_projects_updated_at ON public.projects (updated_at DESC);

-- 2. Garment Models Table
CREATE TABLE IF NOT EXISTS public.garment_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Apparel',
  glb_url TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (RLS) with open access for CAD studio workspace (customize for auth if needed)
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.garment_models ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'projects' AND policyname = 'Allow public read/write on projects') THEN
    CREATE POLICY "Allow public read/write on projects" ON public.projects FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'garment_models' AND policyname = 'Allow public read/write on garment_models') THEN
    CREATE POLICY "Allow public read/write on garment_models" ON public.garment_models FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3. Storage Buckets
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('garment-models', 'garment-models', true),
  ('fabric-scans', 'fabric-scans', true)
ON CONFLICT (id) DO NOTHING;

-- Storage Policies for garment-models
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public Access garment-models') THEN
    CREATE POLICY "Public Access garment-models" ON storage.objects FOR ALL USING (bucket_id = 'garment-models') WITH CHECK (bucket_id = 'garment-models');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public Access fabric-scans') THEN
    CREATE POLICY "Public Access fabric-scans" ON storage.objects FOR ALL USING (bucket_id = 'fabric-scans') WITH CHECK (bucket_id = 'fabric-scans');
  END IF;
END $$;
