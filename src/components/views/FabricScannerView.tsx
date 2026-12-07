'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { scanFabricHybrid, ScanResult } from '@/lib/client-scanner';
import { uploadFabricScanToCloud } from '@/lib/supabase';
import {
  Upload,
  Scan,
  ArrowRight,
  Palette,
  RefreshCw,
  Cpu,
  Camera,
  Video,
  VideoOff,
  Crop,
  ZoomIn,
  CloudUpload,
  CheckCircle2,
  Pause,
  Play,
} from 'lucide-react';

export const FabricScannerView: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const { loadFullDraft, setActiveView, setSelectedColor } = useWeaveStore();

  // Input Mode: Live USB Microscope vs Photo Upload
  const [inputMode, setInputMode] = useState<'upload' | 'microscope'>('upload');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraFrozen, setCameraFrozen] = useState<boolean>(false);
  const [cameraZoom, setCameraZoom] = useState<number>(1.5);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Image & Crop State (percentages 0-100)
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cropBox, setCropBox] = useState({ x: 10, y: 10, w: 80, h: 80 });
  const [enableCrop, setEnableCrop] = useState<boolean>(false);

  // Analysis Params
  const [gridW, setGridW] = useState<number>(16);
  const [gridH, setGridH] = useState<number>(16);
  const [sensitivity, setSensitivity] = useState<number>(1.0);
  const [numColors] = useState<number>(4);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [paletteColors, setPaletteColors] = useState<string[]>([]);
  const [showGridOverlay, setShowGridOverlay] = useState<boolean>(true);
  const [cloudSavedUrl, setCloudSavedUrl] = useState<string | null>(null);
  const [isUploadingCloud, setIsUploadingCloud] = useState<boolean>(false);

  // Generate default sample fabric image on mount
  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, 400, 400);

    const step = 25;
    for (let y = 0; y < 400; y += step) {
      for (let x = 0; x < 400; x += step) {
        const isUp = (x / step + y / step) % 4 < 2;
        ctx.fillStyle = isUp ? '#0F4C81' : '#F4F5F0';
        ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      }
    }

    const dataUrl = canvas.toDataURL('image/png');
    setImageSrc(dataUrl);
    fetch(dataUrl)
      .then((res) => res.blob())
      .then((blob) => {
        setSelectedFile(new File([blob], 'sample_twill_fabric.png', { type: 'image/png' }));
      });
  }, []);

  // Enumerate USB cameras / digital microscopes
  const refreshCameraDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) return;
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
      setDevices(videoInputs);
      if (videoInputs.length > 0 && !selectedDeviceId) {
        setSelectedDeviceId(videoInputs[0].deviceId);
      }
    } catch {
      // Ignore permission errors before getUserMedia
    }
  }, [selectedDeviceId]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraFrozen(false);
  }, []);

  const startCamera = useCallback(async (deviceId?: string) => {
    stopCamera();
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API not supported in this browser.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } },
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      await refreshCameraDevices();
    } catch (err: unknown) {
      setCameraError(
        err instanceof Error ? err.message : 'Unable to access USB Microscope / Camera.'
      );
    }
  }, [stopCamera, refreshCameraDevices]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleToggleFreeze = () => {
    if (!videoRef.current) return;
    if (cameraFrozen) {
      videoRef.current.play();
      setCameraFrozen(false);
    } else {
      videoRef.current.pause();
      setCameraFrozen(true);
    }
  };

  // Capture Frame from USB Microscope with digital zoom applied
  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video) return;

    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 480;
    const cropW = vw / cameraZoom;
    const cropH = vh / cameraZoom;
    const sx = (vw - cropW) / 2;
    const sy = (vh - cropH) / 2;

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const side = Math.min(cropW, cropH);
    const cx = (vw - side) / 2;
    const cy = (vh - side) / 2;
    ctx.drawImage(video, cx, cy, side, side, 0, 0, 640, 640);

    const dataUrl = canvas.toDataURL('image/png');
    setImageSrc(dataUrl);
    canvas.toBlob((blob) => {
      if (blob) {
        setSelectedFile(new File([blob], `microscope_${Date.now()}.png`, { type: 'image/png' }));
      }
    }, 'image/png');
    setInputMode('upload');
    stopCamera();
  };

  // Run Scan (with optional Crop Box)
  const handleScan = useCallback(async () => {
    if (!imageRef.current || !imageRef.current.complete) return;
    setIsScanning(true);

    try {
      const img = imageRef.current;

      // If crop is enabled, render cropped region into a temporary image
      if (enableCrop) {
        const tempCanvas = document.createElement('canvas');
        const nw = img.naturalWidth || img.width;
        const nh = img.naturalHeight || img.height;
        const sx = (cropBox.x / 100) * nw;
        const sy = (cropBox.y / 100) * nh;
        const sw = Math.max(16, (cropBox.w / 100) * nw);
        const sh = Math.max(16, (cropBox.h / 100) * nh);

        tempCanvas.width = sw;
        tempCanvas.height = sh;
        const tCtx = tempCanvas.getContext('2d');
        if (tCtx) {
          tCtx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
          const croppedImg = new Image();
          croppedImg.src = tempCanvas.toDataURL('image/png');
          await new Promise<void>((res) => {
            croppedImg.onload = () => res();
          });
          const blob = await new Promise<Blob | null>((res) => tempCanvas.toBlob(res, 'image/png'));
          const file = blob ? new File([blob], 'cropped_scan.png', { type: 'image/png' }) : new File([], 'temp.png');
          const result = await scanFabricHybrid(file, croppedImg, gridW, gridH, numColors, sensitivity);
          setScanResult(result);
          setPaletteColors(result.palette);
          setIsScanning(false);
          return;
        }
      }

      const file = selectedFile || new File([], 'temp.png');
      const result = await scanFabricHybrid(file, img, gridW, gridH, numColors, sensitivity);
      setScanResult(result);
      setPaletteColors(result.palette);
    } catch (err) {
      console.error('Scan error:', err);
    } finally {
      setIsScanning(false);
    }
  }, [selectedFile, gridW, gridH, numColors, sensitivity, enableCrop, cropBox]);

  // Draw Grid & Crop Overlay
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = img.clientWidth || 300;
    canvas.height = img.clientHeight || 300;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const rx = enableCrop ? (cropBox.x / 100) * canvas.width : 0;
    const ry = enableCrop ? (cropBox.y / 100) * canvas.height : 0;
    const rw = enableCrop ? (cropBox.w / 100) * canvas.width : canvas.width;
    const rh = enableCrop ? (cropBox.h / 100) * canvas.height : canvas.height;

    if (enableCrop) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(0, 0, canvas.width, ry);
      ctx.fillRect(0, ry + rh, canvas.width, canvas.height - (ry + rh));
      ctx.fillRect(0, ry, rx, rh);
      ctx.fillRect(rx + rw, ry, canvas.width - (rx + rw), rh);

      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
    }

    if (showGridOverlay) {
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.45)';
      ctx.lineWidth = 1;
      const cellW = rw / gridW;
      const cellH = rh / gridH;

      for (let c = 0; c <= gridW; c++) {
        ctx.beginPath();
        ctx.moveTo(rx + c * cellW, ry);
        ctx.lineTo(rx + c * cellW, ry + rh);
        ctx.stroke();
      }

      for (let r = 0; r <= gridH; r++) {
        ctx.beginPath();
        ctx.moveTo(rx, ry + r * cellH);
        ctx.lineTo(rx + rw, ry + r * cellH);
        ctx.stroke();
      }
    }
  }, [imageSrc, gridW, gridH, showGridOverlay, enableCrop, cropBox]);

  useEffect(() => {
    if (imageSrc && imageRef.current && inputMode === 'upload') {
      const timer = setTimeout(() => handleScan(), 250);
      return () => clearTimeout(timer);
    }
  }, [imageSrc, gridW, gridH, sensitivity, enableCrop, cropBox, inputMode, handleScan]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setCloudSavedUrl(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setImageSrc(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLoadIntoEditor = () => {
    if (!scanResult) return;

    const shafts = Math.min(32, Math.max(4, gridW));
    const treadles = Math.min(32, Math.max(4, gridH));

    const threading = Array.from({ length: gridW }, (_, i) => i % shafts);
    const treadling = Array.from({ length: gridH }, (_, i) => i % treadles);
    const tieUp = Array.from({ length: shafts }, (_, s) =>
      Array.from({ length: treadles }, (_, t) => (s === t ? 1 : 0))
    );

    loadFullDraft({
      warpEnds: gridW,
      weftPicks: gridH,
      shafts,
      treadles,
      threading,
      tieUp,
      treadling,
      draft: scanResult.draft,
      warpColors: scanResult.warpColors,
      weftColors: scanResult.weftColors,
      isDirectDraftMode: true,
    });

    setActiveView('editor');
  };

  const handleSaveScanCloud = async () => {
    if (!selectedFile) return;
    setIsUploadingCloud(true);
    const { publicUrl } = await uploadFabricScanToCloud(selectedFile, selectedFile.name);
    if (publicUrl) setCloudSavedUrl(publicUrl);
    setIsUploadingCloud(false);
  };

  return (
    <div className="flex h-full bg-cad-bg overflow-hidden">
      {/* Scanner Controls */}
      <div className="w-72 border-r border-cad-border bg-cad-surface p-3 flex flex-col gap-3 overflow-y-auto text-xs shrink-0">
        <div>
          <h2 className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Scan className="w-4 h-4 text-cad-accent" />
            USB Microscope & Fabric Scanner
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Live digital microscope feed or photo analysis with repeat isolation.
          </p>
        </div>

        {/* Input Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-cad-panel rounded border border-cad-border">
          <button
            onClick={() => {
              setInputMode('upload');
              stopCamera();
            }}
            className={`py-1.5 rounded font-medium flex items-center justify-center gap-1 ${
              inputMode === 'upload'
                ? 'bg-cad-accent text-black font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> Photo
          </button>
          <button
            onClick={() => {
              setInputMode('microscope');
              refreshCameraDevices();
            }}
            className={`py-1.5 rounded font-medium flex items-center justify-center gap-1 ${
              inputMode === 'microscope'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5" /> USB Scope
          </button>
        </div>

        {inputMode === 'microscope' ? (
          <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
            <label className="text-[10px] font-semibold text-slate-400 uppercase">
              Camera / Microscope Device
            </label>
            <select
              value={selectedDeviceId}
              onChange={(e) => {
                setSelectedDeviceId(e.target.value);
                if (cameraActive) startCamera(e.target.value);
              }}
              className="w-full bg-cad-surface border border-cad-border rounded px-2 py-1 text-[11px] text-slate-200 outline-none"
            >
              {devices.length === 0 && <option value="">Default Video Input</option>}
              {devices.map((d, idx) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `USB Microscope / Camera ${idx + 1}`}
                </option>
              ))}
            </select>

            <div className="flex gap-1.5">
              {!cameraActive ? (
                <button
                  onClick={() => startCamera(selectedDeviceId)}
                  className="flex-1 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center justify-center gap-1"
                >
                  <Video className="w-3.5 h-3.5" /> Start Feed
                </button>
              ) : (
                <>
                  <button
                    onClick={handleToggleFreeze}
                    className="flex-1 py-1.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-medium flex items-center justify-center gap-1"
                  >
                    {cameraFrozen ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {cameraFrozen ? 'Resume' : 'Freeze'}
                  </button>
                  <button
                    onClick={stopCamera}
                    className="px-2.5 py-1.5 rounded bg-red-500/20 border border-red-500/40 text-red-400"
                    title="Stop Camera"
                  >
                    <VideoOff className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>

            {cameraActive && (
              <>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400 flex items-center gap-1">
                      <ZoomIn className="w-3 h-3" /> Digital Zoom
                    </span>
                    <span className="font-mono text-cyan-400">{cameraZoom.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={4}
                    step={0.1}
                    value={cameraZoom}
                    onChange={(e) => setCameraZoom(parseFloat(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <button
                  onClick={handleCaptureFrame}
                  className="w-full py-2 rounded bg-cad-accent hover:bg-cad-accentHover text-black font-semibold flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-4 h-4" /> Capture Frame & Analyze
                </button>
              </>
            )}

            {cameraError && (
              <div className="text-[11px] text-red-400 bg-red-500/10 p-2 rounded border border-red-500/20">
                {cameraError}
              </div>
            )}
          </div>
        ) : (
          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept="image/*"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 px-3 rounded bg-cad-panel hover:bg-cad-hover border border-dashed border-cad-border hover:border-cad-accent text-slate-300 hover:text-white font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-cad-accent" />
              Upload Fabric Photo
            </button>
          </div>
        )}

        {/* Repeat Crop Box */}
        <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Crop className="w-3.5 h-3.5 text-amber-400" /> Isolate Repeat Crop
            </span>
            <input
              type="checkbox"
              checked={enableCrop}
              onChange={(e) => setEnableCrop(e.target.checked)}
              className="accent-amber-500 cursor-pointer"
            />
          </div>
          {enableCrop && (
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div>
                <span className="text-slate-400">X: {cropBox.x}%</span>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={cropBox.x}
                  onChange={(e) => setCropBox((p) => ({ ...p, x: parseInt(e.target.value, 10) }))}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <span className="text-slate-400">Y: {cropBox.y}%</span>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={cropBox.y}
                  onChange={(e) => setCropBox((p) => ({ ...p, y: parseInt(e.target.value, 10) }))}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <span className="text-slate-400">Width: {cropBox.w}%</span>
                <input
                  type="range"
                  min={20}
                  max={100 - cropBox.x}
                  value={cropBox.w}
                  onChange={(e) => setCropBox((p) => ({ ...p, w: parseInt(e.target.value, 10) }))}
                  className="w-full accent-amber-400"
                />
              </div>
              <div>
                <span className="text-slate-400">Height: {cropBox.h}%</span>
                <input
                  type="range"
                  min={20}
                  max={100 - cropBox.y}
                  value={cropBox.h}
                  onChange={(e) => setCropBox((p) => ({ ...p, h: parseInt(e.target.value, 10) }))}
                  className="w-full accent-amber-400"
                />
              </div>
            </div>
          )}
        </div>

        {/* Grid Sampling */}
        <div className="space-y-2 p-2.5 bg-cad-panel rounded border border-cad-border">
          <div className="flex justify-between">
            <span className="text-slate-400">Warp Ends</span>
            <span className="font-mono text-cad-accent">{gridW}</span>
          </div>
          <input
            type="range"
            min={8}
            max={32}
            step={2}
            value={gridW}
            onChange={(e) => setGridW(parseInt(e.target.value, 10))}
            className="w-full accent-cyan-400"
          />

          <div className="flex justify-between">
            <span className="text-slate-400">Weft Picks</span>
            <span className="font-mono text-cad-accent">{gridH}</span>
          </div>
          <input
            type="range"
            min={8}
            max={32}
            step={2}
            value={gridH}
            onChange={(e) => setGridH(parseInt(e.target.value, 10))}
            className="w-full accent-cyan-400"
          />

          <div className="flex justify-between">
            <span className="text-slate-400">Sensitivity</span>
            <span className="font-mono text-amber-400">{sensitivity.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={sensitivity}
            onChange={(e) => setSensitivity(parseFloat(e.target.value))}
            className="w-full accent-amber-400"
          />

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-400">Grid Overlay</span>
            <input
              type="checkbox"
              checked={showGridOverlay}
              onChange={(e) => setShowGridOverlay(e.target.checked)}
              className="accent-cyan-400"
            />
          </div>
        </div>

        {/* Extracted Palette */}
        {paletteColors.length > 0 && (
          <div className="p-2.5 bg-cad-panel rounded border border-cad-border space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Palette className="w-3.5 h-3.5 text-cyan-400" /> K-Means Palette
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {paletteColors.map((hex, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedColor(hex)}
                  style={{ backgroundColor: hex }}
                  className="w-6 h-6 rounded border border-cad-border hover:border-white"
                  title={hex}
                />
              ))}
            </div>
          </div>
        )}

        {scanResult && (
          <div className="p-2 rounded bg-cad-panel border border-cad-border flex items-center gap-2 text-[11px]">
            <Cpu className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="font-mono text-emerald-400 truncate">
              {scanResult.engineUsed === 'python-microservice' ? 'OpenCV API' : 'Canvas Engine'}
            </span>
          </div>
        )}

        <div className="mt-auto space-y-1.5">
          <button
            onClick={handleSaveScanCloud}
            disabled={!selectedFile || isUploadingCloud}
            className="w-full py-2 px-3 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1.5"
          >
            {cloudSavedUrl ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <CloudUpload className="w-3.5 h-3.5 text-cyan-400" />}
            {cloudSavedUrl ? 'Saved to Supabase' : isUploadingCloud ? 'Uploading...' : 'Save Scan to Cloud'}
          </button>

          <button
            onClick={handleLoadIntoEditor}
            disabled={!scanResult}
            className="w-full py-2.5 px-3 rounded bg-cad-accent hover:bg-cad-accentHover text-black font-semibold flex items-center justify-center gap-1.5"
          >
            Load into Weave Editor
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Comparison Stage */}
      <div className="flex-1 p-4 overflow-auto flex flex-col items-center justify-center gap-4">
        {inputMode === 'microscope' ? (
          <div className="flex flex-col items-center gap-2 w-full">
            <div className="text-xs font-mono text-amber-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              Live USB Microscope Feed ({cameraZoom.toFixed(1)}× Digital Zoom)
            </div>
            <div className="relative rounded-xl overflow-hidden border border-amber-500/40 bg-black w-full max-w-[460px] aspect-square flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ transform: `scale(${cameraZoom})` }}
                className="w-full h-full object-cover transition-transform"
              />
              {!cameraActive && (
                <div className="absolute inset-0 flex items-center justify-center text-slate-500 text-xs">
                  Click &quot;Start Feed&quot; to connect USB Microscope
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-6">
            <div className="flex flex-col items-center gap-1.5">
              <div className="text-[11px] font-mono text-cyan-400">Source Image & Grid</div>
              <div className="relative rounded-lg overflow-hidden border border-cad-border bg-black">
                {imageSrc && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={imageRef}
                      src={imageSrc}
                      alt="Source"
                      className="max-h-[45vh] max-w-[260px] object-contain block"
                      onLoad={handleScan}
                    />
                    <canvas
                      ref={overlayCanvasRef}
                      className="absolute inset-0 pointer-events-none"
                    />
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <div className="text-[11px] font-mono text-emerald-400">
                Extracted Matrix ({gridW}×{gridH})
              </div>
              <div className="rounded-lg overflow-hidden border border-emerald-500/30 bg-black p-2">
                {scanResult ? (
                  <div
                    className="grid gap-[1px] bg-cad-border"
                    style={{
                      gridTemplateColumns: `repeat(${gridW}, minmax(0, 1fr))`,
                      width: Math.min(260, gridW * 14),
                      height: Math.min(260, gridH * 14),
                    }}
                  >
                    {scanResult.draft.map((row, r) =>
                      row.map((val, c) => (
                        <div
                          key={`${r}-${c}`}
                          style={{
                            backgroundColor:
                              val === 1
                                ? scanResult.warpColors[c] || '#0F4C81'
                                : scanResult.weftColors[r] || '#F4F5F0',
                          }}
                        />
                      ))
                    )}
                  </div>
                ) : (
                  <div className="w-[240px] h-[240px] flex items-center justify-center text-xs text-slate-500">
                    {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Ready'}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
