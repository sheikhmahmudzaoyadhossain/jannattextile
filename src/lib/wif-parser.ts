import { WIFData } from '@/types/weave';
import { hexToRgb, rgbToHex } from './weave-engine';

/**
 * Serializes current loom state to standard WIF (Weaving Information File) 1.1 format.
 */
export function exportToWIF({
  title = 'WeaveStudio Pro Design',
  warpEnds,
  weftPicks,
  shafts,
  treadles,
  threading,
  tieUp,
  treadling,
  warpColors = [],
  weftColors = [],
}: WIFData): string {
  const lines: string[] = [];

  lines.push('[WIF]');
  lines.push('Version=1.1');
  lines.push('Date=' + new Date().toISOString().split('T')[0]);
  lines.push('Developers=WeaveStudio Pro');
  lines.push('Source Program=WeaveStudio Pro Textile CAD');

  lines.push('\n[TEXTILE]');
  lines.push(`Title=${title}`);

  lines.push('\n[WEAVING]');
  lines.push(`Shafts=${shafts}`);
  lines.push(`Treadles=${treadles}`);
  lines.push('Rising Shed=true');

  lines.push('\n[WARP]');
  lines.push(`Threads=${warpEnds}`);
  lines.push('Units=Decipoints');

  lines.push('\n[WEFT]');
  lines.push(`Threads=${weftPicks}`);
  lines.push('Units=Decipoints');

  // Palette building
  const uniqueColors = Array.from(new Set([...warpColors, ...weftColors].filter(Boolean)));
  if (uniqueColors.length > 0) {
    lines.push('\n[COLOR PALETTE]');
    lines.push(`Entries=${uniqueColors.length}`);
    lines.push('Range=0,255');

    lines.push('\n[COLOR TABLE]');
    uniqueColors.forEach((hex, idx) => {
      const rgb = hexToRgb(hex);
      lines.push(`${idx + 1}=${rgb.r},${rgb.g},${rgb.b}`);
    });

    lines.push('\n[WARP COLORS]');
    warpColors.forEach((hex, colIdx) => {
      const colorIdx = uniqueColors.indexOf(hex) + 1;
      lines.push(`${colIdx + 1}=${colorIdx > 0 ? colorIdx : 1}`);
    });

    lines.push('\n[WEFT COLORS]');
    weftColors.forEach((hex, rowIdx) => {
      const colorIdx = uniqueColors.indexOf(hex) + 1;
      lines.push(`${rowIdx + 1}=${colorIdx > 0 ? colorIdx : 1}`);
    });
  }

  // Threading: 1-indexed thread -> 1-indexed shaft
  lines.push('\n[THREADING]');
  threading.forEach((shaftIdx, colIdx) => {
    lines.push(`${colIdx + 1}=${(shaftIdx ?? 0) + 1}`);
  });

  // TieUp: 1-indexed treadle -> comma-separated 1-indexed shafts
  lines.push('\n[TIEUP]');
  for (let t = 0; t < treadles; t++) {
    const activeShafts: number[] = [];
    for (let s = 0; s < shafts; s++) {
      if (tieUp[s] && tieUp[s][t] === 1) {
        activeShafts.push(s + 1);
      }
    }
    if (activeShafts.length > 0) {
      lines.push(`${t + 1}=${activeShafts.join(',')}`);
    }
  }

  // Treadling: 1-indexed pick -> 1-indexed treadle
  lines.push('\n[TREADLING]');
  treadling.forEach((treadleIdx, rowIdx) => {
    lines.push(`${rowIdx + 1}=${(treadleIdx ?? 0) + 1}`);
  });

  return lines.join('\n');
}

/**
 * Parses WIF string into structured loom and drafting data.
 */
export function importFromWIF(wifText: string): Partial<WIFData> {
  const sections: Record<string, Record<string, string>> = {};
  let currentSection = '';

  const rawLines = wifText.split(/\r?\n/);
  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      currentSection = line.slice(1, -1).trim().toUpperCase();
      sections[currentSection] = sections[currentSection] || {};
      continue;
    }

    if (currentSection && line.includes('=')) {
      const [key, ...rest] = line.split('=');
      const val = rest.join('=').trim();
      sections[currentSection][key.trim()] = val;
    }
  }

  const weaving = sections['WEAVING'] || {};
  const warp = sections['WARP'] || {};
  const weft = sections['WEFT'] || {};
  const textile = sections['TEXTILE'] || {};

  const shafts = parseInt(weaving['Shafts'] || '4', 10);
  const treadles = parseInt(weaving['Treadles'] || '4', 10);
  const warpEnds = parseInt(warp['Threads'] || '16', 10);
  const weftPicks = parseInt(weft['Threads'] || '16', 10);

  // Palette colors
  const colorTable = sections['COLOR TABLE'] || {};
  const paletteMap: Record<number, string> = {};
  for (const [k, v] of Object.entries(colorTable)) {
    const parts = v.split(',').map((p) => parseInt(p.trim(), 10));
    if (parts.length >= 3) {
      paletteMap[parseInt(k, 10)] = rgbToHex(parts[0], parts[1], parts[2]);
    }
  }

  // Warp Colors
  const warpColorsSection = sections['WARP COLORS'] || {};
  const warpColors: string[] = [];
  for (let c = 0; c < warpEnds; c++) {
    const colorId = parseInt(warpColorsSection[String(c + 1)] || '1', 10);
    warpColors.push(paletteMap[colorId] || '#1e3a8a');
  }

  // Weft Colors
  const weftColorsSection = sections['WEFT COLORS'] || {};
  const weftColors: string[] = [];
  for (let r = 0; r < weftPicks; r++) {
    const colorId = parseInt(weftColorsSection[String(r + 1)] || '1', 10);
    weftColors.push(paletteMap[colorId] || '#f8fafc');
  }

  // Threading
  const threadingSection = sections['THREADING'] || {};
  const threading: number[] = [];
  for (let c = 0; c < warpEnds; c++) {
    const s = parseInt(threadingSection[String(c + 1)] || '1', 10) - 1;
    threading.push(Math.max(0, Math.min(shafts - 1, s)));
  }

  // TieUp
  const tieUpSection = sections['TIEUP'] || {};
  const tieUp: number[][] = Array.from({ length: shafts }, () => Array(treadles).fill(0));
  for (let t = 0; t < treadles; t++) {
    const activeShaftsStr = tieUpSection[String(t + 1)];
    if (activeShaftsStr) {
      const shaftList = activeShaftsStr.split(',').map((s) => parseInt(s.trim(), 10) - 1);
      shaftList.forEach((s) => {
        if (s >= 0 && s < shafts) {
          tieUp[s][t] = 1;
        }
      });
    }
  }

  // Treadling
  const treadlingSection = sections['TREADLING'] || {};
  const treadling: number[] = [];
  for (let r = 0; r < weftPicks; r++) {
    const t = parseInt(treadlingSection[String(r + 1)] || '1', 10) - 1;
    treadling.push(Math.max(0, Math.min(treadles - 1, t)));
  }

  return {
    title: textile['Title'] || 'Imported WIF Weave',
    shafts,
    treadles,
    warpEnds,
    weftPicks,
    threading,
    tieUp,
    treadling,
    warpColors,
    weftColors,
  };
}
