'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useWeaveStore } from '@/store/useWeaveStore';
import { Layers, Eye, RefreshCw, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

export const WeaveCanvasDraft: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const {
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
    activeTool,
    selectedColor,
    isDirectDraftMode,
    setDraftPoint,
    setThreadingPoint,
    setTieUpPoint,
    setTreadlingPoint,
    setWarpColor,
    setWeftColor,
    invertDraft,
    flipHorizontal,
    flipVertical,
    applySymmetry,
    clearDraft,
    loomParams,
  } = useWeaveStore();

  const [cellSize, setCellSize] = useState<number>(18);
  const [showColorInDraft, setShowColorInDraft] = useState<boolean>(true);
  const [isMouseDown, setIsMouseDown] = useState<boolean>(false);
  const [dragSection, setDragSection] = useState<'draft' | 'warpColor' | 'weftColor' | 'threading' | 'treadling' | 'tieUp' | null>(null);
  const [hoverInfo, setHoverInfo] = useState<string | null>(null);

  // Layout metrics
  const COLOR_BAR_SIZE = 22;
  const HEADER_RULER = 20;
  const GAP = 12;

  // X offsets:
  // [Y-Ruler: 24px] -> [Draft & Threading: warpEnds * cellSize] -> [GAP] -> [Tie-up & Treadling: treadles * cellSize] -> [GAP] -> [Weft Color: COLOR_BAR_SIZE]
  const xDraftStart = 28;
  const draftWidth = warpEnds * cellSize;
  const xTieUpStart = xDraftStart + draftWidth + GAP;
  const tieUpWidth = treadles * cellSize;
  const xWeftColorStart = xTieUpStart + tieUpWidth + GAP;

  // Y offsets:
  // [X-Ruler: HEADER_RULER] -> [Warp Color: COLOR_BAR_SIZE] -> [GAP] -> [Threading & TieUp: shafts * cellSize] -> [GAP] -> [Draft & Treadling & Weft Color: weftPicks * cellSize]
  const yWarpColorStart = HEADER_RULER;
  const yThreadingStart = yWarpColorStart + COLOR_BAR_SIZE + 6;
  const threadingHeight = shafts * cellSize;
  const yDraftStart = yThreadingStart + threadingHeight + GAP;
  const draftHeight = weftPicks * cellSize;

  const totalCanvasWidth = xWeftColorStart + COLOR_BAR_SIZE + 32;
  const totalCanvasHeight = yDraftStart + draftHeight + 32;

  // Render CAD Canvas
  const drawCAD = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Retina display scaling
    const dpr = window.devicePixelRatio || 1;
    canvas.width = totalCanvasWidth * dpr;
    canvas.height = totalCanvasHeight * dpr;
    ctx.scale(dpr, dpr);

    // Dark CAD background (Obsidian Pro)
    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, totalCanvasWidth, totalCanvasHeight);

    ctx.font = '10px Inter, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 1. WARP COLOR BAR
    for (let c = 0; c < warpEnds; c++) {
      const x = xDraftStart + c * cellSize;
      ctx.fillStyle = warpColors[c] || '#1e3a8a';
      ctx.fillRect(x + 1, yWarpColorStart + 1, cellSize - 2, COLOR_BAR_SIZE - 2);

      ctx.strokeStyle = '#2a3042';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, yWarpColorStart + 0.5, cellSize, COLOR_BAR_SIZE);

      // Thread index at top
      if (c % 4 === 0 || c === warpEnds - 1) {
        ctx.fillStyle = '#64748b';
        ctx.fillText(String(c + 1), x + cellSize / 2, yWarpColorStart - 6);
      }
    }

    // Label Warp Colors
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.fillText('WARP', xDraftStart - 6, yWarpColorStart + COLOR_BAR_SIZE / 2);

    // 2. THREADING GRID (warpEnds x shafts)
    ctx.fillStyle = '#141721';
    ctx.fillRect(xDraftStart, yThreadingStart, draftWidth, threadingHeight);
    ctx.strokeStyle = '#232936';
    ctx.lineWidth = 1;

    for (let s = 0; s <= shafts; s++) {
      const y = yThreadingStart + s * cellSize;
      ctx.beginPath();
      ctx.moveTo(xDraftStart, y + 0.5);
      ctx.lineTo(xDraftStart + draftWidth, y + 0.5);
      ctx.stroke();

      // Shaft labels on left
      if (s < shafts) {
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'right';
        ctx.fillText(`S${shafts - s}`, xDraftStart - 6, y + cellSize / 2);
      }
    }

    for (let c = 0; c <= warpEnds; c++) {
      const x = xDraftStart + c * cellSize;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, yThreadingStart);
      ctx.lineTo(x + 0.5, yThreadingStart + threadingHeight);
      ctx.stroke();
    }

    // Threading points
    for (let c = 0; c < warpEnds; c++) {
      const s = threading[c];
      if (s !== undefined && s >= 0 && s < shafts) {
        const visualRow = shafts - 1 - s; // Top is shaft N, bottom is shaft 1
        const x = xDraftStart + c * cellSize;
        const y = yThreadingStart + visualRow * cellSize;

        ctx.fillStyle = '#38bdf8'; // Cyan accent for threading
        ctx.fillRect(x + 2, y + 2, cellSize - 3, cellSize - 3);
      }
    }

    // 3. TIE-UP GRID (treadles x shafts)
    ctx.fillStyle = '#161a26';
    ctx.fillRect(xTieUpStart, yThreadingStart, tieUpWidth, threadingHeight);

    // Tie-up borders & cells
    for (let s = 0; s <= shafts; s++) {
      const y = yThreadingStart + s * cellSize;
      ctx.strokeStyle = '#2a3144';
      ctx.beginPath();
      ctx.moveTo(xTieUpStart, y + 0.5);
      ctx.lineTo(xTieUpStart + tieUpWidth, y + 0.5);
      ctx.stroke();
    }
    for (let t = 0; t <= treadles; t++) {
      const x = xTieUpStart + t * cellSize;
      ctx.strokeStyle = '#2a3144';
      ctx.beginPath();
      ctx.moveTo(x + 0.5, yThreadingStart);
      ctx.lineTo(x + 0.5, yThreadingStart + threadingHeight);
      ctx.stroke();

      // Treadle labels at top
      if (t < treadles) {
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'center';
        ctx.fillText(`T${t + 1}`, x + cellSize / 2, yThreadingStart - 6);
      }
    }

    // Tie-up active points
    for (let s = 0; s < shafts; s++) {
      const visualRow = shafts - 1 - s;
      const y = yThreadingStart + visualRow * cellSize;
      for (let t = 0; t < treadles; t++) {
        if (tieUp[s] && tieUp[s][t] === 1) {
          const x = xTieUpStart + t * cellSize;
          ctx.fillStyle = '#f59e0b'; // Amber for tie-up
          ctx.fillRect(x + 2, y + 2, cellSize - 3, cellSize - 3);
        }
      }
    }

    // Label Tie-up
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.fillText('TIE-UP', xTieUpStart + tieUpWidth / 2, yThreadingStart - 18);

    // 4. MAIN WEAVE DRAFT (Drawdown)
    ctx.fillStyle = '#0a0d14';
    ctx.fillRect(xDraftStart, yDraftStart, draftWidth, draftHeight);

    for (let r = 0; r < weftPicks; r++) {
      const y = yDraftStart + r * cellSize;
      const weftColor = weftColors[r] || '#f8fafc';

      for (let c = 0; c < warpEnds; c++) {
        const x = xDraftStart + c * cellSize;
        const isWarpUp = draft[r] && draft[r][c] === 1;
        const warpColor = warpColors[c] || '#1e3a8a';

        if (showColorInDraft) {
          ctx.fillStyle = isWarpUp ? warpColor : weftColor;
        } else {
          // Classic CAD B&W binary view
          ctx.fillStyle = isWarpUp ? '#ffffff' : '#111827';
        }
        ctx.fillRect(x + 1, y + 1, cellSize - 1, cellSize - 1);
      }
    }

    // Main draft grid lines (thicker lines every 4 or 8 threads)
    for (let r = 0; r <= weftPicks; r++) {
      const y = yDraftStart + r * cellSize;
      ctx.strokeStyle = r % 8 === 0 ? '#384259' : '#1c2230';
      ctx.lineWidth = r % 8 === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(xDraftStart, y + 0.5);
      ctx.lineTo(xDraftStart + draftWidth, y + 0.5);
      ctx.stroke();

      // Pick labels on left
      if (r < weftPicks && (r % 4 === 0 || r === weftPicks - 1)) {
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'right';
        ctx.fillText(String(r + 1), xDraftStart - 6, y + cellSize / 2);
      }
    }

    for (let c = 0; c <= warpEnds; c++) {
      const x = xDraftStart + c * cellSize;
      ctx.strokeStyle = c % 8 === 0 ? '#384259' : '#1c2230';
      ctx.lineWidth = c % 8 === 0 ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, yDraftStart);
      ctx.lineTo(x + 0.5, yDraftStart + draftHeight);
      ctx.stroke();
    }

    // 5. TREADLING / LIFTING PLAN (weftPicks x treadles)
    ctx.fillStyle = '#141721';
    ctx.fillRect(xTieUpStart, yDraftStart, tieUpWidth, draftHeight);

    for (let r = 0; r <= weftPicks; r++) {
      const y = yDraftStart + r * cellSize;
      ctx.strokeStyle = '#232936';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xTieUpStart, y + 0.5);
      ctx.lineTo(xTieUpStart + tieUpWidth, y + 0.5);
      ctx.stroke();
    }
    for (let t = 0; t <= treadles; t++) {
      const x = xTieUpStart + t * cellSize;
      ctx.strokeStyle = '#232936';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, yDraftStart);
      ctx.lineTo(x + 0.5, yDraftStart + draftHeight);
      ctx.stroke();
    }

    // Treadling points
    for (let r = 0; r < weftPicks; r++) {
      const t = treadling[r];
      if (t !== undefined && t >= 0 && t < treadles) {
        const x = xTieUpStart + t * cellSize;
        const y = yDraftStart + r * cellSize;
        ctx.fillStyle = '#10b981'; // Emerald for treadling
        ctx.fillRect(x + 2, y + 2, cellSize - 3, cellSize - 3);
      }
    }

    // 6. WEFT COLOR BAR
    for (let r = 0; r < weftPicks; r++) {
      const y = yDraftStart + r * cellSize;
      ctx.fillStyle = weftColors[r] || '#f8fafc';
      ctx.fillRect(xWeftColorStart + 1, y + 1, COLOR_BAR_SIZE - 2, cellSize - 2);

      ctx.strokeStyle = '#2a3042';
      ctx.lineWidth = 1;
      ctx.strokeRect(xWeftColorStart + 0.5, y + 0.5, COLOR_BAR_SIZE, cellSize);
    }

    // Label Weft Colors
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'left';
    ctx.fillText('WEFT', xWeftColorStart + 2, yDraftStart - 8);
  }, [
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
    cellSize,
    showColorInDraft,
    totalCanvasWidth,
    totalCanvasHeight,
    xDraftStart,
    draftWidth,
    xTieUpStart,
    tieUpWidth,
    xWeftColorStart,
    yWarpColorStart,
    yThreadingStart,
    threadingHeight,
    yDraftStart,
    draftHeight,
  ]);

  useEffect(() => {
    drawCAD();
  }, [drawCAD]);

  // Mouse Interaction Handler
  const handlePointerAction = (e: React.PointerEvent<HTMLCanvasElement>, isDownEvent = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Detect Section
    // 1. Warp Color Bar
    if (x >= xDraftStart && x < xDraftStart + draftWidth && y >= yWarpColorStart && y <= yWarpColorStart + COLOR_BAR_SIZE) {
      const col = Math.floor((x - xDraftStart) / cellSize);
      if (col >= 0 && col < warpEnds) {
        setHoverInfo(`Warp End #${col + 1} | Color: ${warpColors[col]}`);
        if (isDownEvent || isMouseDown) {
          setWarpColor(col, selectedColor);
          setDragSection('warpColor');
        }
      }
      return;
    }

    // 2. Threading Grid
    if (x >= xDraftStart && x < xDraftStart + draftWidth && y >= yThreadingStart && y < yThreadingStart + threadingHeight) {
      const col = Math.floor((x - xDraftStart) / cellSize);
      const visualRow = Math.floor((y - yThreadingStart) / cellSize);
      const shaft = shafts - 1 - visualRow;
      if (col >= 0 && col < warpEnds && shaft >= 0 && shaft < shafts) {
        setHoverInfo(`Threading: Warp End #${col + 1} -> Shaft ${shaft + 1}`);
        if (isDownEvent || isMouseDown) {
          setThreadingPoint(col, shaft);
          setDragSection('threading');
        }
      }
      return;
    }

    // 3. Tie-Up Grid
    if (x >= xTieUpStart && x < xTieUpStart + tieUpWidth && y >= yThreadingStart && y < yThreadingStart + threadingHeight) {
      const treadle = Math.floor((x - xTieUpStart) / cellSize);
      const visualRow = Math.floor((y - yThreadingStart) / cellSize);
      const shaft = shafts - 1 - visualRow;
      if (treadle >= 0 && treadle < treadles && shaft >= 0 && shaft < shafts) {
        setHoverInfo(`Tie-up: Shaft ${shaft + 1} & Treadle ${treadle + 1}`);
        if (isDownEvent) {
          const currentVal = tieUp[shaft]?.[treadle] || 0;
          setTieUpPoint(shaft, treadle, currentVal === 1 ? 0 : 1);
          setDragSection('tieUp');
        }
      }
      return;
    }

    // 4. Main Draft (Drawdown)
    if (x >= xDraftStart && x < xDraftStart + draftWidth && y >= yDraftStart && y < yDraftStart + draftHeight) {
      const col = Math.floor((x - xDraftStart) / cellSize);
      const row = Math.floor((y - yDraftStart) / cellSize);
      if (col >= 0 && col < warpEnds && row >= 0 && row < weftPicks) {
        const point = draft[row]?.[col] === 1 ? 'Warp over Weft (Raised)' : 'Weft over Warp (Lowered)';
        setHoverInfo(`Drawdown: Pick #${row + 1}, End #${col + 1} [${point}]`);

        if (isDownEvent || isMouseDown) {
          const targetVal = activeTool === 'eraser' ? 0 : 1;
          setDraftPoint(row, col, targetVal);
          setDragSection('draft');
        }
      }
      return;
    }

    // 5. Treadling
    if (x >= xTieUpStart && x < xTieUpStart + tieUpWidth && y >= yDraftStart && y < yDraftStart + draftHeight) {
      const treadle = Math.floor((x - xTieUpStart) / cellSize);
      const row = Math.floor((y - yDraftStart) / cellSize);
      if (treadle >= 0 && treadle < treadles && row >= 0 && row < weftPicks) {
        setHoverInfo(`Treadling: Pick #${row + 1} -> Treadle ${treadle + 1}`);
        if (isDownEvent || isMouseDown) {
          setTreadlingPoint(row, treadle);
          setDragSection('treadling');
        }
      }
      return;
    }

    // 6. Weft Color Bar
    if (x >= xWeftColorStart && x < xWeftColorStart + COLOR_BAR_SIZE && y >= yDraftStart && y < yDraftStart + draftHeight) {
      const row = Math.floor((y - yDraftStart) / cellSize);
      if (row >= 0 && row < weftPicks) {
        setHoverInfo(`Weft Pick #${row + 1} | Color: ${weftColors[row]}`);
        if (isDownEvent || isMouseDown) {
          setWeftColor(row, selectedColor);
          setDragSection('weftColor');
        }
      }
      return;
    }

    setHoverInfo(null);
  };

  return (
    <div className="flex flex-col h-full bg-cad-bg select-none" ref={containerRef}>
      {/* Draft Sub-toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-cad-border bg-cad-surface text-xs text-slate-300">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-cad-panel border border-cad-border">
            <span className="text-slate-400 font-mono">Grid:</span>
            <span className="font-semibold text-cad-accent">{warpEnds} Ends × {weftPicks} Picks</span>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400 font-mono">Loom:</span>
            <span className="font-semibold text-amber-400">{shafts} Shafts, {treadles} Treadles</span>
          </div>

          {isDirectDraftMode && (
            <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[11px] font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
              Direct Drawdown Edit Active
            </span>
          )}
        </div>

        {/* Quick Draft Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowColorInDraft(!showColorInDraft)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded border transition-colors ${
              showColorInDraft
                ? 'bg-cad-accent/20 border-cad-accent text-cad-accent'
                : 'bg-cad-panel border-cad-border text-slate-400 hover:text-white'
            }`}
            title="Toggle Fabric Yarn Colors vs CAD B&W Matrix"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showColorInDraft ? 'Yarn Colors' : 'B&W Matrix'}</span>
          </button>

          <button
            onClick={applySymmetry}
            className="px-2.5 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-cyan-400 hover:text-white transition-colors"
            title="Mirror 4-Way Quadrant Symmetry"
          >
            Symmetry
          </button>

          <button
            onClick={invertDraft}
            className="px-2.5 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300 hover:text-white transition-colors"
            title="Invert Weave (Swap Warp / Weft Dominance)"
          >
            Invert
          </button>

          <button
            onClick={flipHorizontal}
            className="px-2.5 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300 hover:text-white transition-colors"
            title="Flip Horizontal (Mirror Warp)"
          >
            Flip H
          </button>

          <button
            onClick={flipVertical}
            className="px-2.5 py-1 rounded bg-cad-panel hover:bg-cad-hover border border-cad-border text-slate-300 hover:text-white transition-colors"
            title="Flip Vertical (Mirror Weft)"
          >
            Flip V
          </button>

          <button
            onClick={clearDraft}
            className="px-2.5 py-1 rounded bg-cad-panel hover:bg-red-500/20 border border-cad-border hover:border-red-500/40 text-slate-300 hover:text-red-400 transition-colors"
            title="Clear Drawdown"
          >
            Clear
          </button>

          {/* Zoom controls */}
          <div className="flex items-center gap-1 bg-cad-panel rounded border border-cad-border p-0.5">
            <button
              onClick={() => setCellSize((s) => Math.max(10, s - 2))}
              className="p-1 hover:bg-cad-hover rounded text-slate-400 hover:text-white"
              title="Zoom Out Grid"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono px-1 text-slate-400">{cellSize}px</span>
            <button
              onClick={() => setCellSize((s) => Math.min(36, s + 2))}
              className="p-1 hover:bg-cad-hover rounded text-slate-400 hover:text-white"
              title="Zoom In Grid"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Canvas Scroll Area */}
      <div className="flex-1 overflow-auto p-4 flex items-start justify-center">
        <div className="relative shadow-2xl rounded-lg overflow-hidden border border-cad-border">
          <canvas
            ref={canvasRef}
            style={{ width: totalCanvasWidth, height: totalCanvasHeight }}
            onPointerDown={(e) => {
              setIsMouseDown(true);
              handlePointerAction(e, true);
            }}
            onPointerMove={(e) => {
              handlePointerAction(e, false);
            }}
            onPointerUp={() => {
              setIsMouseDown(false);
              setDragSection(null);
            }}
            onPointerLeave={() => {
              setIsMouseDown(false);
              setDragSection(null);
              setHoverInfo(null);
            }}
            className="cursor-crosshair block"
          />
        </div>
      </div>

      {/* Bottom Status / Coordinate Bar */}
      <div className="px-4 py-1.5 bg-cad-panel border-t border-cad-border flex items-center justify-between text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="font-mono text-slate-300">{hoverInfo || 'Hover over canvas to inspect coordinates'}</span>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-sky-400 inline-block" /> Threading</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-amber-400 inline-block" /> Tie-Up</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Treadling</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" /> Warp</span>
          <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-slate-200 inline-block" /> Weft</span>
        </div>
      </div>
    </div>
  );
};
