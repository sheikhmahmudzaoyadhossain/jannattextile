import { jsPDF } from 'jspdf';
import { WeaveState } from '@/types/weave';
import { renderFabricSimulation } from './weave-engine';
import { computeCalculatedGSM } from '@/store/useWeaveStore';

export function exportPDFTechpack(state: WeaveState): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header Banner
  doc.setFillColor(11, 13, 18);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(6, 182, 212);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('WeaveStudio Pro', 14, 13);

  doc.setTextColor(226, 232, 240);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('INDUSTRIAL TEXTILE SPECIFICATION & LOOM TECHPACK', 14, 20);

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toISOString().split('T')[0]}`, 155, 20);

  // Project Title
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`Fabric Style: ${state.projectName}`, 14, 40);

  const gsm = computeCalculatedGSM(
    state.yarnSettings.warpEPI,
    state.yarnSettings.weftPPI,
    state.loomParams.warpCount,
    state.loomParams.weftCount,
    state.loomParams.unitType
  );

  // Spec Table
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Loom & Construction Parameters', 14, 50);
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 52, 196, 52);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);

  const specs: [string, string][] = [
    ['Composition', state.loomParams.composition],
    ['Calculated Weight (GSM)', `${gsm} g/m²`],
    ['Unit System', state.loomParams.unitType === 'inch' ? 'Imperial (Inch)' : 'Metric (cm)'],
    ['Warp Density (EPI)', `${state.yarnSettings.warpEPI} ends/${state.loomParams.unitType}`],
    ['Weft Density (PPI)', `${state.yarnSettings.weftPPI} picks/${state.loomParams.unitType}`],
    ['Reed / Denting', `Reed ${state.loomParams.reed} (${state.loomParams.dentsPerUnit} dents × ${state.loomParams.endsPerDent} ends/dent)`],
    ['Warp / Weft Yarn Count', `${state.loomParams.warpCount} × ${state.loomParams.weftCount}`],
    ['Actual / Finish Width', `${state.loomParams.actualWidth} / ${state.loomParams.finishWidth} ${state.loomParams.unitType}`],
    ['Actual / Finish Height', `${state.loomParams.actualHeight} / ${state.loomParams.finishHeight} ${state.loomParams.unitType}`],
    ['Loom Capacity', `${state.shafts} Shafts × ${state.treadles} Treadles`],
    ['Repeat Size', `${state.warpEnds} Ends × ${state.weftPicks} Picks`],
    ['Yarn Twist & Roughness', `${state.yarnSettings.twist}-Twist | Roughness ${Math.round(state.yarnSettings.roughness * 100)}%`],
  ];

  let y = 59;
  specs.forEach(([label, val], idx) => {
    const colX = idx % 2 === 0 ? 14 : 108;
    if (idx % 2 === 0 && idx > 0) y += 7;
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, colX, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, colX + 42, y);
  });

  // Render Fabric Swatch onto hidden canvas
  const simCanvas = document.createElement('canvas');
  renderFabricSimulation({
    canvas: simCanvas,
    draft: state.draft,
    warpColors: state.warpColors,
    weftColors: state.weftColors,
    yarnSettings: state.yarnSettings,
    repeatsX: 3,
    repeatsY: 3,
    pixelScale: 6,
  });
  const swatchDataUrl = simCanvas.toDataURL('image/png');

  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Simulated 2D Fabric Swatch (3×3 Repeat)', 14, y);
  doc.addImage(swatchDataUrl, 'PNG', 14, y + 4, 78, 78);

  // Render Weave Matrix Preview onto hidden canvas
  const draftCanvas = document.createElement('canvas');
  const cell = 10;
  draftCanvas.width = state.warpEnds * cell;
  draftCanvas.height = state.weftPicks * cell;
  const dCtx = draftCanvas.getContext('2d');
  if (dCtx) {
    dCtx.fillStyle = '#0f172a';
    dCtx.fillRect(0, 0, draftCanvas.width, draftCanvas.height);
    for (let r = 0; r < state.weftPicks; r++) {
      for (let c = 0; c < state.warpEnds; c++) {
        dCtx.fillStyle = state.draft[r]?.[c] === 1 ? '#06B6D4' : '#1e293b';
        dCtx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2);
      }
    }
    const draftUrl = draftCanvas.toDataURL('image/png');
    doc.text('Weave Structure Matrix (Drawdown)', 108, y);
    doc.addImage(draftUrl, 'PNG', 108, y + 4, 78, 78);
  }

  // Colorway Swatches
  y += 92;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Active Colorway Palette (Warp & Weft)', 14, y);
  const uniqueColors = Array.from(new Set([...state.warpColors, ...state.weftColors])).slice(0, 12);
  uniqueColors.forEach((hex, idx) => {
    const x = 14 + idx * 15;
    doc.setFillColor(hex);
    doc.rect(x, y + 4, 11, 8, 'F');
    doc.setDrawColor(100, 116, 139);
    doc.rect(x, y + 4, 11, 8, 'S');
    doc.setFontSize(6);
    doc.setFont('helvetica', 'normal');
    doc.text(hex.toUpperCase(), x, y + 16);
  });

  doc.save(`${state.projectName.toLowerCase().replace(/\s+/g, '_')}_techpack.pdf`);
}
