import { MetroEngine } from './engine';
import { buildOctilinearPolyline, samplePolyline } from './routing';
import {
  CONGESTION_LIMIT_SEC,
  Point,
  Station,
  StationType,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

export interface ViewportTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

export function computeViewportTransform(
  canvasCssWidth: number,
  canvasCssHeight: number
): ViewportTransform {
  const padTop = 64;
  const padBottom = 94;
  const padX = 28;
  const availW = Math.max(320, canvasCssWidth - padX * 2);
  const availH = Math.max(240, canvasCssHeight - padTop - padBottom);
  const scale = Math.min(availW / WORLD_WIDTH, availH / WORLD_HEIGHT);

  const offsetX = (canvasCssWidth - WORLD_WIDTH * scale) / 2;
  const offsetY = padTop + (availH - WORLD_HEIGHT * scale) / 2;

  return { scale, offsetX, offsetY, width: canvasCssWidth, height: canvasCssHeight };
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  vp: ViewportTransform
): Point {
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  return {
    x: (sx - vp.offsetX) / vp.scale,
    y: (sy - vp.offsetY) / vp.scale,
  };
}

interface PaletteTheme {
  bg: string;
  land: string;
  park: string;
  parkStroke: string;
  road: string;
  zoneRing: string;
  zoneText: string;
  water: string;
  waterShallow: string;
  waterStroke: string;
  waterSheen: string;
  gridMinor: string;
  gridMajor: string;
  stationFill: string;
  stationStroke: string;
  stationText: string;
  stationTextHalo: string;
  stationSubtleText: string;
  casing: string;
  trackShadow: string;
  bridgeDeck: string;
  bridgeGirder: string;
  bridgePier: string;
  pauseFrame: string;
}

const LIGHT_THEME: PaletteTheme = {
  bg: '#F6F4EE',
  land: '#F6F4EE',
  park: '#E7EFE3',
  parkStroke: 'rgba(130, 162, 130, 0.28)',
  road: 'rgba(26, 36, 48, 0.045)',
  zoneRing: 'rgba(30, 41, 59, 0.08)',
  zoneText: 'rgba(71, 85, 105, 0.45)',
  water: '#C6DFEC',
  waterShallow: '#D7E9F2',
  waterStroke: '#9EBFCF',
  waterSheen: 'rgba(255, 255, 255, 0.28)',
  gridMinor: 'rgba(26, 36, 48, 0.028)',
  gridMajor: 'rgba(26, 36, 48, 0.062)',
  stationFill: '#FFFFFF',
  stationStroke: '#192028',
  stationText: '#161C24',
  stationTextHalo: 'rgba(246, 244, 238, 0.92)',
  stationSubtleText: '#4F5B68',
  casing: '#F6F4EE',
  trackShadow: 'rgba(15, 23, 42, 0.13)',
  bridgeDeck: '#DFDCD2',
  bridgeGirder: '#526071',
  bridgePier: '#334155',
  pauseFrame: 'rgba(31, 111, 235, 0.30)',
};

const DARK_THEME: PaletteTheme = {
  bg: '#0E1621',
  land: '#121E2D',
  park: '#13272B',
  parkStroke: 'rgba(56, 132, 128, 0.22)',
  road: 'rgba(148, 184, 218, 0.055)',
  zoneRing: 'rgba(148, 184, 218, 0.11)',
  zoneText: 'rgba(148, 184, 218, 0.38)',
  water: '#162B42',
  waterShallow: '#1D3754',
  waterStroke: '#2E4E73',
  waterSheen: 'rgba(148, 197, 255, 0.06)',
  gridMinor: 'rgba(148, 184, 218, 0.038)',
  gridMajor: 'rgba(148, 184, 218, 0.085)',
  stationFill: '#0F1722',
  stationStroke: '#EDF2F8',
  stationText: '#EDF2F8',
  stationTextHalo: 'rgba(14, 22, 33, 0.92)',
  stationSubtleText: '#94A3B8',
  casing: '#0E1621',
  trackShadow: 'rgba(0, 0, 0, 0.45)',
  bridgeDeck: '#24354A',
  bridgeGirder: '#8FAEC9',
  bridgePier: '#B6CDE0',
  pauseFrame: 'rgba(77, 150, 255, 0.38)',
};

// Subtle urban parks per scenario (strictly on land) to make the canvas feel like a real city map
const SCENARIO_PARKS: Record<string, Point[][]> = {
  riverdale: [
    [
      { x: 255, y: 175 },
      { x: 375, y: 165 },
      { x: 405, y: 235 },
      { x: 280, y: 255 },
    ],
    [
      { x: 925, y: 170 },
      { x: 1085, y: 155 },
      { x: 1110, y: 245 },
      { x: 950, y: 255 },
    ],
    [
      { x: 540, y: 530 },
      { x: 675, y: 515 },
      { x: 700, y: 615 },
      { x: 555, y: 620 },
    ],
  ],
  archipelago: [
    [
      { x: 145, y: 260 },
      { x: 245, y: 245 },
      { x: 265, y: 335 },
      { x: 155, y: 365 },
    ],
    [
      { x: 585, y: 245 },
      { x: 700, y: 235 },
      { x: 715, y: 325 },
      { x: 595, y: 335 },
    ],
    [
      { x: 985, y: 280 },
      { x: 1105, y: 270 },
      { x: 1120, y: 375 },
      { x: 995, y: 380 },
    ],
  ],
  rush_hour: [
    [
      { x: 220, y: 130 },
      { x: 360, y: 120 },
      { x: 385, y: 205 },
      { x: 235, y: 215 },
    ],
    [
      { x: 840, y: 470 },
      { x: 990, y: 465 },
      { x: 1005, y: 565 },
      { x: 855, y: 570 },
    ],
  ],
  twin_canals: [
    [
      { x: 150, y: 120 },
      { x: 280, y: 115 },
      { x: 300, y: 195 },
      { x: 160, y: 205 },
    ],
    [
      { x: 540, y: 270 },
      { x: 740, y: 265 },
      { x: 750, y: 345 },
      { x: 550, y: 350 },
    ],
    [
      { x: 960, y: 480 },
      { x: 1120, y: 475 },
      { x: 1135, y: 555 },
      { x: 970, y: 565 },
    ],
  ],
  crescent_bay: [
    [
      { x: 355, y: 135 },
      { x: 475, y: 125 },
      { x: 495, y: 210 },
      { x: 370, y: 220 },
    ],
    [
      { x: 865, y: 125 },
      { x: 1015, y: 120 },
      { x: 1030, y: 205 },
      { x: 880, y: 215 },
    ],
    [
      { x: 125, y: 455 },
      { x: 225, y: 450 },
      { x: 240, y: 535 },
      { x: 135, y: 540 },
    ],
  ],
  metroplex: [
    [
      { x: 525, y: 115 },
      { x: 755, y: 115 },
      { x: 770, y: 185 },
      { x: 515, y: 185 },
    ],
    [
      { x: 185, y: 535 },
      { x: 335, y: 525 },
      { x: 355, y: 615 },
      { x: 200, y: 625 },
    ],
    [
      { x: 935, y: 530 },
      { x: 1085, y: 525 },
      { x: 1105, y: 615 },
      { x: 950, y: 625 },
    ],
  ],
};

// Offscreen static backdrop cache (eliminates 70% of per-frame GPU/Skia draw calls)
let geoCache: {
  key: string;
  canvas: HTMLCanvasElement;
} | null = null;

// Per-context cached locomotive headlight beam gradients (zero per-frame gradient allocations)
const headlightGradCache = new WeakMap<
  CanvasRenderingContext2D,
  { light: CanvasGradient; dark: CanvasGradient }
>();

function getHeadlightGradient(ctx: CanvasRenderingContext2D, isDark: boolean): CanvasGradient {
  let pair = headlightGradCache.get(ctx);
  if (!pair) {
    const light = ctx.createLinearGradient(14, 0, 39, 0);
    light.addColorStop(0, 'rgba(255, 245, 196, 0.25)');
    light.addColorStop(1, 'rgba(255, 246, 204, 0)');

    const dark = ctx.createLinearGradient(14, 0, 39, 0);
    dark.addColorStop(0, 'rgba(255, 246, 204, 0.34)');
    dark.addColorStop(1, 'rgba(255, 246, 204, 0)');

    pair = { light, dark };
    headlightGradCache.set(ctx, pair);
  }
  return isDark ? pair.dark : pair.light;
}

function getOrBuildStaticBackdrop(
  engine: MetroEngine,
  vp: ViewportTransform,
  theme: PaletteTheme,
  isDark: boolean,
  dpr: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || vp.width < 1 || vp.height < 1) return null;
  const safeDpr = Math.min(2, Math.max(1, dpr));
  const pixelW = Math.max(1, Math.floor(vp.width * safeDpr));
  const pixelH = Math.max(1, Math.floor(vp.height * safeDpr));
  const key = `${engine.scenarioId}|${isDark ? 1 : 0}|${pixelW}|${pixelH}|${safeDpr}`;

  if (geoCache && geoCache.key === key) {
    return geoCache.canvas;
  }

  const offscreen = geoCache ? geoCache.canvas : document.createElement('canvas');
  offscreen.width = pixelW;
  offscreen.height = pixelH;
  const octx = offscreen.getContext('2d');
  if (!octx) return null;

  octx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  octx.fillStyle = engine.scenario.waterMode === 'archipelago' ? theme.water : theme.bg;
  octx.fillRect(0, 0, vp.width, vp.height);

  drawArchitecturalGrid(octx, vp, theme);

  octx.save();
  octx.translate(vp.offsetX, vp.offsetY);
  octx.scale(vp.scale, vp.scale);
  drawGeographyAndUrbanContext(octx, engine, theme);
  octx.restore();

  geoCache = { key, canvas: offscreen };
  return offscreen;
}

export function renderMetroCanvas(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  vp: ViewportTransform,
  isDark: boolean,
  timeSec: number,
  dpr = 1
): void {
  const theme = isDark ? DARK_THEME : LIGHT_THEME;
  const { width, height, scale, offsetX, offsetY } = vp;
  if (!Number.isFinite(scale) || scale <= 0) return;

  // 1. Blit cached static transit paper, architectural grid, parks, roads & clipped rivers/islands
  const cachedBackdrop = getOrBuildStaticBackdrop(engine, vp, theme, isDark, dpr);
  if (cachedBackdrop) {
    ctx.drawImage(cachedBackdrop, 0, 0, width, height);
  } else {
    ctx.fillStyle = engine.scenario.waterMode === 'archipelago' ? theme.water : theme.bg;
    ctx.fillRect(0, 0, width, height);
    drawArchitecturalGrid(ctx, vp, theme);
  }

  ctx.save();
  try {
    // Transform into world map coordinates
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    if (!cachedBackdrop) {
      drawGeographyAndUrbanContext(ctx, engine, theme);
    }

    // 3. Bottleneck Heatmap Backdrop
    if (engine.heatmapEnabled && engine.screen !== 'TITLE_MENU') {
      drawHeatmapBackdrop(ctx, engine, isDark);
    }

    // 4. Real Metro Lines (Shadows, Casings, Bold Vignelli Rails, Bridges, Express Chevrons, Route Badges)
    drawMetroLines(ctx, engine, theme, isDark, timeSec);

    // 5. Interactive Drag & Drop Previews + Magnetic Target Halos
    drawDropZoneAffordances(ctx, engine, isDark, timeSec);
    drawDragPreview(ctx, engine, theme, isDark, timeSec);

    // 6. Stations (Multi-Line Interchange Capsules, Geometric Icons, Congestion Rings, Queues)
    drawStations(ctx, engine, theme, isDark, timeSec);

    // 7. Articulated Metro Trains with Couplers, Windshields, Headlights & Passenger Windows
    drawTrains(ctx, engine, isDark, timeSec);

    // 8. Delivery Ripples, Floating +1 Popups & Hub Inauguration Shockwaves
    for (const fx of engine.effects) {
      if (!Number.isFinite(fx.x) || !Number.isFinite(fx.y)) continue;
      ctx.save();
    if (fx.isHubPulse) {
      const r1 = 22 + (1 - fx.life) * 58;
      const r2 = 14 + (1 - fx.life) * 34;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r1, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? '#F59E0B' : '#D97706';
      ctx.globalAlpha = fx.life * 0.72;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r2, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? '#FCD34D' : '#F59E0B';
      ctx.globalAlpha = fx.life * 0.45;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      if (fx.label) {
        ctx.globalAlpha = Math.min(1, fx.life * 1.3);
        ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const ly = fx.y - 34 - (1 - fx.life) * 20;
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = theme.stationTextHalo;
        ctx.strokeText(fx.label, fx.x, ly);
        ctx.fillStyle = isDark ? '#FBBF24' : '#B45309';
        ctx.fillText(fx.label, fx.x, ly);
      }
    } else {
      const r = 15 + (1 - fx.life) * 20;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = fx.life * 0.44;
      ctx.lineWidth = 2;
      ctx.stroke();

      if (fx.label) {
        ctx.globalAlpha = Math.min(1, fx.life * 1.15);
        ctx.font = '700 10.5px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const ly = fx.y - 20 - (1 - fx.life) * 18;
        ctx.lineWidth = 3;
        ctx.strokeStyle = theme.stationTextHalo;
        ctx.strokeText(fx.label, fx.x, ly);
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.label, fx.x, ly);
      }
    }
    ctx.restore();
  }

    // 9. Heatmap Telemetry Readouts
    if (engine.heatmapEnabled && engine.screen !== 'TITLE_MENU') {
      drawHeatmapLabels(ctx, engine, isDark);
    }

    // 10. Quiet Architectural Map Scale Bar (bottom-left of world frame)
    if (engine.screen !== 'TITLE_MENU') {
      drawMapScaleLegend(ctx, theme);
    }
  } finally {
    ctx.restore();
  }

  // 11. Crisp Architectural Planning Border when Paused
  if (engine.screen === 'PLAYING' && engine.speed === 0) {
    ctx.save();
    ctx.strokeStyle = theme.pauseFrame;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(10, 62, width - 20, height - 72);
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function drawArchitecturalGrid(
  ctx: CanvasRenderingContext2D,
  vp: ViewportTransform,
  theme: PaletteTheme
): void {
  const minorStep = 32 * vp.scale;
  const majorStep = 128 * vp.scale;
  if (minorStep < 10) return;

  const startXMinor = ((vp.offsetX % minorStep) + minorStep) % minorStep;
  const startYMinor = ((vp.offsetY % minorStep) + minorStep) % minorStep;

  ctx.beginPath();
  ctx.strokeStyle = theme.gridMinor;
  ctx.lineWidth = 1;
  for (let x = startXMinor; x < vp.width; x += minorStep) {
    ctx.moveTo(Math.round(x) + 0.5, 0);
    ctx.lineTo(Math.round(x) + 0.5, vp.height);
  }
  for (let y = startYMinor; y < vp.height; y += minorStep) {
    ctx.moveTo(0, Math.round(y) + 0.5);
    ctx.lineTo(vp.width, Math.round(y) + 0.5);
  }
  ctx.stroke();

  const startXMajor = ((vp.offsetX % majorStep) + majorStep) % majorStep;
  const startYMajor = ((vp.offsetY % majorStep) + majorStep) % majorStep;

  ctx.beginPath();
  ctx.strokeStyle = theme.gridMajor;
  ctx.lineWidth = 1;
  for (let x = startXMajor; x < vp.width; x += majorStep) {
    ctx.moveTo(Math.round(x) + 0.5, 0);
    ctx.lineTo(Math.round(x) + 0.5, vp.height);
  }
  for (let y = startYMajor; y < vp.height; y += majorStep) {
    ctx.moveTo(0, Math.round(y) + 0.5);
    ctx.lineTo(vp.width, Math.round(y) + 0.5);
  }
  ctx.stroke();
}

function drawSmoothClosedPolygon(ctx: CanvasRenderingContext2D, pts: Point[]): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  const n = pts.length;
  const firstMidX = (pts[n - 1].x + pts[0].x) / 2;
  const firstMidY = (pts[n - 1].y + pts[0].y) / 2;
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < n; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  ctx.closePath();
}

function drawWaterSheenLines(ctx: CanvasRenderingContext2D, theme: PaletteTheme): void {
  ctx.strokeStyle = theme.waterSheen;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let y = 24; y < WORLD_HEIGHT; y += 30) {
    for (let x = (y % 60 === 24 ? 10 : 50); x < WORLD_WIDTH; x += 110) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 22, y - 4, x + 44, y);
    }
  }
  ctx.stroke();
}

function drawGeographyAndUrbanContext(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  theme: PaletteTheme
): void {
  const sc = engine.scenario;

  // Subtle concentric transit fare-zone rings (Zone 1 & Zone 2)
  ctx.save();
  ctx.strokeStyle = theme.zoneRing;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.ellipse(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.49, 250, 185, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.49, 495, 330, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = theme.zoneText;
  ctx.font = '600 9.5px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ZONE 1', WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.49 - 175);
  ctx.fillText('ZONE 2', WORLD_WIDTH * 0.5, WORLD_HEIGHT * 0.49 - 320);
  ctx.restore();

  if (sc.waterMode === 'rivers') {
    // Subtle urban arterial axes & parkland patches on land
    drawParks(ctx, engine.scenarioId, theme);
    drawSubtleArterialRoads(ctx, theme);

    // Multi-layered river rendering with coastal shoal + embankment + subtle water sheen
    for (const poly of sc.waterPolygons) {
      ctx.save();
      drawSmoothClosedPolygon(ctx, poly);
      ctx.strokeStyle = theme.waterShallow;
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.fillStyle = theme.water;
      ctx.fill();

      // Clip water sheen ripples strictly inside the river
      ctx.save();
      ctx.clip();
      drawWaterSheenLines(ctx, theme);
      ctx.restore();

      ctx.strokeStyle = theme.waterStroke;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Archipelago: subtle water sheen across open bay
    ctx.save();
    drawWaterSheenLines(ctx, theme);
    ctx.restore();

    // Draw 3 distinct islands with double bathymetric shoal rings + elevation contour
    for (const island of sc.landPolygons) {
      ctx.save();
      drawSmoothClosedPolygon(ctx, island);
      ctx.strokeStyle = theme.waterShallow;
      ctx.lineWidth = 22;
      ctx.stroke();
      ctx.strokeStyle = theme.waterStroke;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = theme.land;
      ctx.fill();

      // Subtle inner shoreline embankment
      ctx.strokeStyle = theme.waterStroke;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    drawParks(ctx, engine.scenarioId, theme);
  }
}

function drawParks(ctx: CanvasRenderingContext2D, scenarioId: string, theme: PaletteTheme): void {
  const parks = SCENARIO_PARKS[scenarioId] ?? [];
  for (const poly of parks) {
    ctx.save();
    drawSmoothClosedPolygon(ctx, poly);
    ctx.fillStyle = theme.park;
    ctx.fill();
    ctx.strokeStyle = theme.parkStroke;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSubtleArterialRoads(ctx: CanvasRenderingContext2D, theme: PaletteTheme): void {
  ctx.save();
  ctx.strokeStyle = theme.road;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // Soft orthogonal & 45-deg city avenues
  for (const x of [210, 470, 740, 1020]) {
    ctx.moveTo(x, 45);
    ctx.lineTo(x, WORLD_HEIGHT - 45);
  }
  for (const y of [175, 315, 555, 665]) {
    ctx.moveTo(45, y);
    ctx.lineTo(WORLD_WIDTH - 45, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawMapScaleLegend(ctx: CanvasRenderingContext2D, theme: PaletteTheme): void {
  ctx.save();
  const x = 22;
  const y = WORLD_HEIGHT - 16;
  const len = 84;
  ctx.strokeStyle = theme.zoneText;
  ctx.fillStyle = theme.zoneText;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.lineTo(x + len, y - 4);
  ctx.moveTo(x + len / 2, y - 3);
  ctx.lineTo(x + len / 2, y);
  ctx.stroke();

  ctx.font = '500 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', x, y - 5);
  ctx.textAlign = 'right';
  ctx.fillText('2.0 km', x + len, y - 5);
  ctx.restore();
}

function drawHeatmapBackdrop(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  isDark: boolean
): void {
  for (const st of engine.stations) {
    const loadRatio = st.waiting.length / st.capacity;
    const congRatio = st.congestionTimer / CONGESTION_LIMIT_SEC;
    const heat = Math.min(1, Math.max(loadRatio * 0.65, congRatio));
    if (heat < 0.15) continue;

    const radius = 38 + heat * 46;
    const grad = ctx.createRadialGradient(st.x, st.y, 8, st.x, st.y, radius);
    if (heat > 0.72) {
      grad.addColorStop(0, isDark ? 'rgba(242, 85, 85, 0.36)' : 'rgba(214, 48, 49, 0.28)');
      grad.addColorStop(1, 'rgba(214, 48, 49, 0)');
    } else if (heat > 0.42) {
      grad.addColorStop(0, isDark ? 'rgba(245, 158, 11, 0.30)' : 'rgba(217, 119, 6, 0.24)');
      grad.addColorStop(1, 'rgba(217, 119, 6, 0)');
    } else {
      grad.addColorStop(0, isDark ? 'rgba(38, 189, 133, 0.22)' : 'rgba(21, 128, 91, 0.16)');
      grad.addColorStop(1, 'rgba(21, 128, 91, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(st.x, st.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tracePolyline(ctx: CanvasRenderingContext2D, pts: Point[]): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
}

function drawMetroLines(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  theme: PaletteTheme,
  isDark: boolean,
  timeSec: number
): void {
  const hoveredSeg = engine.hoveredSegment;
  const draggingTrainOrCarriage =
    engine.drag.kind === 'move_train' ||
    engine.drag.kind === 'dock_train' ||
    engine.drag.kind === 'dock_carriage' ||
    engine.drag.kind === 'dock_express' ||
    engine.activeTool.kind === 'place_train' ||
    engine.activeTool.kind === 'place_express';

  for (const line of engine.lines) {
    if (line.segments.length === 0) continue;
    const color = isDark ? line.colorDark : line.colorLight;
    const isLineFocused =
      engine.activeTool.kind === 'line' && engine.activeTool.lineId === line.id;

    // Pass 1: Soft drop shadow & crisp Vignelli white/dark casing for entire line
    for (let sIdx = 0; sIdx < line.segments.length; sIdx++) {
      const seg = line.segments[sIdx];
      if (seg.points.length < 2) continue;

      const isHovered =
        (hoveredSeg?.lineId === line.id && hoveredSeg?.segmentIndex === sIdx) ||
        (engine.drag.hoveredLineId === line.id &&
          (engine.drag.hoveredSegmentIndex === null || engine.drag.hoveredSegmentIndex === sIdx));

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Subtle track elevation drop shadow
      ctx.save();
      ctx.translate(0, 2);
      tracePolyline(ctx, seg.points);
      ctx.strokeStyle = theme.trackShadow;
      ctx.lineWidth = isHovered ? 13 : 10.5;
      ctx.stroke();
      ctx.restore();

      // Drop-zone illumination pulse when dragging train/express onto tracks
      if (draggingTrainOrCarriage && engine.screen === 'PLAYING') {
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5);
        tracePolyline(ctx, seg.points);
        ctx.strokeStyle = color;
        ctx.globalAlpha = isHovered ? 0.36 : 0.14 + pulse * 0.08;
        ctx.lineWidth = isHovered ? 20 : 15;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Architectural bridge deck underneath the line over water
      for (const wc of seg.waterCrossings) {
        drawBridgeDeckUnderlay(ctx, wc.entry, wc.exit, wc.angle, theme);
      }

      // Crisp map casing so crossings look like genuine printed subway maps
      tracePolyline(ctx, seg.points);
      ctx.strokeStyle = theme.casing;
      ctx.lineWidth = isHovered ? 13.5 : 11;
      ctx.stroke();

      // Primary colored metro corridor stroke
      tracePolyline(ctx, seg.points);
      ctx.strokeStyle = color;
      ctx.lineWidth = isHovered ? 9 : seg.isExpress ? 8.2 : 7;
      ctx.stroke();

      // Subtle inner metallic rail sheen for depth
      tracePolyline(ctx, seg.points);
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Express Track: animated high-speed dual-rail dashes
      if (seg.isExpress) {
        tracePolyline(ctx, seg.points);
        ctx.strokeStyle = isDark ? '#0E1621' : '#FFFFFF';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([8, 7]);
        ctx.lineDashOffset = -(timeSec * 28);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Loop line subtle directional chevron at midpoint of long segments
      if (line.isLoop && seg.totalLength > 85) {
        const mid = samplePolyline(seg.points, seg.cumLengths, seg.totalLength, 0.5);
        ctx.save();
        ctx.translate(mid.x, mid.y);
        ctx.rotate(mid.angle);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-3.5, -3.2);
        ctx.lineTo(1.5, 0);
        ctx.lineTo(-3.5, 3.2);
        ctx.stroke();
        ctx.restore();
      }

      // Bridge girders & shoreline abutment piers over water crossings
      for (const wc of seg.waterCrossings) {
        drawBridgeGirdersOverlay(ctx, wc.entry, wc.exit, wc.angle, theme, color);
      }

      ctx.restore();
    }

    // Authentic Subway Terminal Route Number Badges (draggable endpoints!)
    if (!line.isLoop && line.segments.length > 0 && engine.screen === 'PLAYING') {
      const firstSeg = line.segments[0];
      const lastSeg = line.segments[line.segments.length - 1];
      const routeNum = String(line.index + 1);

      const startHovered =
        engine.hoveredEndpoint?.lineId === line.id && engine.hoveredEndpoint?.end === 'start';
      const endHovered =
        engine.hoveredEndpoint?.lineId === line.id && engine.hoveredEndpoint?.end === 'end';

      drawTerminalRouteBadge(
        ctx,
        firstSeg.points[0],
        firstSeg.points[1],
        color,
        routeNum,
        isLineFocused,
        startHovered,
        theme
      );
      drawTerminalRouteBadge(
        ctx,
        lastSeg.points[lastSeg.points.length - 1],
        lastSeg.points[lastSeg.points.length - 2],
        color,
        routeNum,
        isLineFocused,
        endHovered,
        theme
      );
    }
  }
}

function drawBridgeDeckUnderlay(
  ctx: CanvasRenderingContext2D,
  entry: Point,
  exit: Point,
  angle: number,
  theme: PaletteTheme
): void {
  const span = Math.hypot(exit.x - entry.x, exit.y - entry.y);
  if (span < 8) return;

  ctx.save();
  ctx.translate(entry.x, entry.y);
  ctx.rotate(angle);

  // Soft shadow cast on water
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.fillRect(0, -6, span, 16);

  // Concrete / steel deck bed
  ctx.fillStyle = theme.bridgeDeck;
  ctx.fillRect(0, -8.5, span, 17);

  // Subtle cross-ties along the span
  ctx.strokeStyle = theme.bridgeGirder;
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 8; x < span - 6; x += 10) {
    ctx.moveTo(x, -8);
    ctx.lineTo(x, 8);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBridgeGirdersOverlay(
  ctx: CanvasRenderingContext2D,
  entry: Point,
  exit: Point,
  angle: number,
  theme: PaletteTheme,
  lineColor: string
): void {
  const span = Math.hypot(exit.x - entry.x, exit.y - entry.y);
  if (span < 8) return;

  ctx.save();
  ctx.translate(entry.x, entry.y);
  ctx.rotate(angle);

  // Side structural truss girders
  ctx.strokeStyle = theme.bridgeGirder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -8.8);
  ctx.lineTo(span, -8.8);
  ctx.moveTo(0, 8.8);
  ctx.lineTo(span, 8.8);
  ctx.stroke();

  // Shoreline abutment piers
  for (const px of [0, span]) {
    ctx.fillStyle = theme.bridgePier;
    roundRectPath(ctx, px - 2.5, -11.5, 5, 23, 1.5);
    ctx.fill();

    ctx.fillStyle = lineColor;
    ctx.fillRect(px - 1, -7, 2, 14);
  }

  ctx.restore();
}

function drawTerminalRouteBadge(
  ctx: CanvasRenderingContext2D,
  tip: Point,
  inner: Point,
  color: string,
  routeNum: string,
  emphasized: boolean,
  isHovered: boolean,
  theme: PaletteTheme
): void {
  if (!tip || !inner) return;
  const angle = Math.atan2(tip.y - inner.y, tip.x - inner.x);
  const ext = 30;
  const cx = tip.x + Math.cos(angle) * ext;
  const cy = tip.y + Math.sin(angle) * ext;
  const r = isHovered ? 12.5 : emphasized ? 11 : 9.8;

  ctx.save();
  // Connector stem from terminal station to route badge
  ctx.strokeStyle = theme.casing;
  ctx.lineWidth = 9.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(cx, cy);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(cx, cy);
  ctx.stroke();

  // Hover grab halo
  if (isHovered) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.22;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Drop shadow behind emblem
  ctx.beginPath();
  ctx.arc(cx, cy + 1.5, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.fill();

  // Crisp circular Vignelli subway bullet emblem (e.g. NYC/Tokyo style)
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = theme.stationFill;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Route numeral
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isHovered ? 11.5 : 10.5}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeNum, cx, cy + 0.5);

  ctx.restore();
}

/** Highlights valid drop or click targets while dragging or arming upgrades, trains, or line segments */
function drawDropZoneAffordances(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  isDark: boolean,
  timeSec: number
): void {
  if (engine.screen !== 'PLAYING') return;
  const d = engine.drag;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.5);

  const hubPlacementActive = d.kind === 'dock_hub' || engine.activeTool.kind === 'place_hub';
  const carriagePlacementActive =
    d.kind === 'dock_carriage' || engine.activeTool.kind === 'place_carriage';

  if (hubPlacementActive) {
    for (const st of engine.stations) {
      if (st.isHub) continue;
      const focused = d.hoveredStationId === st.id || engine.hoveredStationId === st.id;
      ctx.save();
      // Warm golden architectural target halo so every upgradeable station is unmistakable
      ctx.beginPath();
      ctx.arc(st.x, st.y, focused ? 31 : 24 + pulse * 3, 0, Math.PI * 2);
      ctx.fillStyle = focused
        ? isDark
          ? 'rgba(245, 158, 11, 0.24)'
          : 'rgba(217, 119, 6, 0.16)'
        : isDark
          ? 'rgba(245, 158, 11, 0.08)'
          : 'rgba(217, 119, 6, 0.07)';
      ctx.fill();

      ctx.strokeStyle = focused
        ? isDark
          ? '#FBBF24'
          : '#B45309'
        : isDark
          ? '#F59E0B'
          : '#D97706';
      ctx.lineWidth = focused ? 3.2 : 2;
      ctx.setLineDash(focused ? [] : [5, 4]);
      ctx.stroke();

      if (focused) {
        ctx.setLineDash([]);
        const label = 'UPGRADE TO HUB';
        ctx.font = '700 9.5px "Plus Jakarta Sans", sans-serif';
        const bw = ctx.measureText(label).width + 12;
        const bh = 18;
        const bx = st.x - bw / 2;
        const by = st.y - 44;
        ctx.fillStyle = isDark ? '#B45309' : '#D97706';
        roundRectPath(ctx, bx, by, bw, bh, 4);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, st.x, by + bh / 2 + 0.5);
      }
      ctx.restore();
    }
  } else if (carriagePlacementActive) {
    for (const tr of engine.trains) {
      if (tr.carriages >= 3) continue;
      const focused = d.hoveredTrainId === tr.id || engine.hoveredTrainId === tr.id;
      ctx.save();
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, focused ? 26 : 21 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = focused ? '#16A34A' : isDark ? '#4D96FF' : '#1F6FEB';
      ctx.lineWidth = focused ? 3 : 1.8;
      ctx.setLineDash(focused ? [] : [4, 4]);
      ctx.stroke();
      ctx.restore();
    }
  } else if ((d.kind === 'draw_line' || d.kind === 'insert_segment') && d.hoveredStationId) {
    const st = engine.stationMap.get(d.hoveredStationId);
    if (st) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(st.x, st.y, 26 + pulse * 2, 0, Math.PI * 2);
      ctx.strokeStyle = d.previewValid ? '#16A34A' : '#DC2626';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawDragPreview(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  theme: PaletteTheme,
  isDark: boolean,
  timeSec: number
): void {
  const d = engine.drag;
  if (d.kind === 'none') return;

  if (d.kind === 'draw_line' && d.lineId && d.fromStationId) {
    const line = engine.lines.find((l) => l.id === d.lineId);
    const fromSt = engine.stationMap.get(d.fromStationId);
    if (!line || !fromSt) return;

    const toPt = d.hoveredStationId
      ? engine.stationMap.get(d.hoveredStationId) ?? d.pointerWorld
      : d.pointerWorld;

    const poly = buildOctilinearPolyline(fromSt, toPt, 0, false);
    const lineColor = isDark ? line.colorDark : line.colorLight;

    ctx.save();
    tracePolyline(ctx, poly.points);
    ctx.strokeStyle = theme.casing;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.7;
    ctx.stroke();

    tracePolyline(ctx, poly.points);
    ctx.strokeStyle = d.previewValid ? lineColor : '#DC2626';
    ctx.lineWidth = 6.5;
    ctx.setLineDash(d.previewValid ? [11, 7] : [5, 6]);
    ctx.lineDashOffset = -(timeSec * 36);
    ctx.globalAlpha = 0.92;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  } else if (d.kind === 'insert_segment' && d.lineId && d.segmentIndex !== undefined) {
    const line = engine.lines.find((l) => l.id === d.lineId);
    const seg = line?.segments[d.segmentIndex];
    if (!line || !seg) return;
    const sA = engine.stationMap.get(seg.fromId);
    const sB = engine.stationMap.get(seg.toId);
    if (!sA || !sB) return;

    const midPt = d.hoveredStationId
      ? engine.stationMap.get(d.hoveredStationId) ?? d.pointerWorld
      : d.pointerWorld;

    const poly1 = buildOctilinearPolyline(sA, midPt, 0, false);
    const poly2 = buildOctilinearPolyline(midPt, sB, 0, false);
    const color = d.previewValid ? (isDark ? line.colorDark : line.colorLight) : '#DC2626';

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.setLineDash([9, 6]);
    ctx.lineDashOffset = -(timeSec * 30);
    ctx.lineCap = 'round';
    for (const poly of [poly1, poly2]) {
      tracePolyline(ctx, poly.points);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  } else if (d.kind === 'move_train' || d.kind === 'dock_train') {
    // Magnetic ghost train snapped onto the rails (or following cursor cleanly)
    const snap = d.snapPoint;
    const targetLine = d.hoveredLineId
      ? engine.lines.find((l) => l.id === d.hoveredLineId)
      : undefined;
    const color = targetLine
      ? isDark
        ? targetLine.colorDark
        : targetLine.colorLight
      : isDark
        ? '#4D96FF'
        : '#1F6FEB';

    ctx.save();
    if (snap && !d.recallToDepot) {
      ctx.globalAlpha = 0.88;
      drawArticulatedCar(ctx, snap.x, snap.y, snap.angle, color, true, [], true, isDark);
    } else {
      ctx.globalAlpha = 0.78;
      drawArticulatedCar(
        ctx,
        d.pointerWorld.x,
        d.pointerWorld.y,
        0,
        d.recallToDepot ? '#DC2626' : color,
        true,
        [],
        true,
        isDark
      );
    }
    ctx.restore();
  } else if (d.kind === 'dock_carriage') {
    const snap = d.snapPoint;
    const px = snap ? snap.x - Math.cos(snap.angle) * 28 : d.pointerWorld.x;
    const py = snap ? snap.y - Math.sin(snap.angle) * 28 : d.pointerWorld.y;
    const ang = snap ? snap.angle : 0;
    ctx.save();
    ctx.globalAlpha = 0.82;
    drawArticulatedCar(
      ctx,
      px,
      py,
      ang,
      d.previewValid ? '#16A34A' : isDark ? '#4D96FF' : '#1F6FEB',
      false,
      [],
      true,
      isDark
    );
    ctx.restore();
  } else if (d.kind === 'dock_hub' || d.kind === 'dock_express') {
    const isHubToken = d.kind === 'dock_hub';
    const accent = isHubToken
      ? isDark
        ? '#F59E0B'
        : '#D97706'
      : isDark
        ? '#4D96FF'
        : '#1F6FEB';
    ctx.save();
    ctx.translate(d.pointerWorld.x, d.pointerWorld.y);
    ctx.fillStyle = d.previewValid
      ? isHubToken
        ? 'rgba(217, 119, 6, 0.24)'
        : 'rgba(22, 163, 74, 0.22)'
      : isDark
        ? 'rgba(148, 163, 184, 0.22)'
        : 'rgba(71, 85, 105, 0.15)';
    ctx.strokeStyle = d.previewValid ? (isHubToken ? accent : '#16A34A') : accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = d.previewValid ? (isHubToken ? accent : '#16A34A') : theme.stationText;
    ctx.font = '700 10.5px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isHubToken ? 'HUB' : '2×', 0, 0.5);
    ctx.restore();
  }

  // Crisp floating contextual tooltip near cursor
  if (d.previewMessage) {
    ctx.save();
    ctx.font = '500 11.5px "Plus Jakarta Sans", sans-serif';
    const metrics = ctx.measureText(d.previewMessage);
    const padX = 9;
    const boxW = metrics.width + padX * 2;
    const boxH = 24;
    const bx = Math.min(WORLD_WIDTH - boxW - 10, Math.max(10, d.pointerWorld.x + 18));
    const by = Math.max(10, d.pointerWorld.y - 34);

    ctx.fillStyle = isDark ? 'rgba(14, 22, 33, 0.96)' : 'rgba(255, 255, 255, 0.97)';
    ctx.strokeStyle = d.recallToDepot
      ? '#DC2626'
      : d.previewValid
        ? isDark
          ? 'rgba(77, 150, 255, 0.55)'
          : 'rgba(31, 111, 235, 0.45)'
        : '#DC2626';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = d.recallToDepot
      ? '#DC2626'
      : d.previewValid
        ? theme.stationText
        : '#DC2626';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.previewMessage, bx + padX, by + boxH / 2 + 0.5);
    ctx.restore();
  }
}

function drawStations(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  theme: PaletteTheme,
  isDark: boolean,
  timeSec: number
): void {
  // Precompute which active metro lines serve each station for authentic interchange collars
  const servingLinesMap = new Map<string, string[]>();
  for (const line of engine.lines) {
    if (line.segments.length === 0) continue;
    const c = isDark ? line.colorDark : line.colorLight;
    for (const sid of line.stationIds) {
      const arr = servingLinesMap.get(sid) ?? [];
      if (!arr.includes(c)) arr.push(c);
      servingLinesMap.set(sid, arr);
    }
  }

  for (const st of engine.stations) {
    if (!Number.isFinite(st.x) || !Number.isFinite(st.y)) continue;
    const isHovered =
      engine.hoveredStationId === st.id || engine.drag.hoveredStationId === st.id;
    const isSelected = engine.selectedStationId === st.id && engine.screen === 'PLAYING';
    const isEventTarget =
      engine.screen === 'PLAYING' && engine.activeEvent?.targetStationId === st.id;
    const scalePop = 0.55 + 0.45 * easeOutBack(st.spawnAnim);
    const baseR = st.isHub ? 19.5 : 14.5;
    const r = baseR * scalePop;
    const servingColors = servingLinesMap.get(st.id) ?? [];
    const isInterchange = servingColors.length >= 2 || st.isHub;

    // 0. Live City Event Spotlight Beacon (expanding architectural ring)
    if (isEventTarget && engine.activeEvent) {
      const wave = (timeSec * 0.7) % 1;
      ctx.save();
      ctx.beginPath();
      ctx.arc(st.x, st.y, r + 14 + wave * 28, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(245, 158, 11, 0.55)' : 'rgba(217, 119, 6, 0.48)';
      ctx.globalAlpha = 1 - wave;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Crisp floating event tag above station
      const tag = `SURGE · ${Math.ceil(engine.activeEvent.remainingSec)}s`;
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(tag).width + 12;
      const th = 17;
      const tx = st.x - tw / 2;
      const ty = st.y - (st.isHub ? 48 : 40);
      ctx.fillStyle = isDark ? '#92400E' : '#FEF3C7';
      ctx.strokeStyle = isDark ? '#F59E0B' : '#D97706';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, tx, ty, tw, th, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isDark ? '#FEF3C7' : '#92400E';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, st.x, ty + th / 2 + 0.5);
      ctx.restore();
    }

    // 1. Radial Congestion Ring (fills smoothly over 35s)
    if (st.congestionTimer > 0.05) {
      const ratio = Math.min(1, st.congestionTimer / CONGESTION_LIMIT_SEC);
      const ringR = r + (st.isHub ? 17 : isInterchange ? 13 : 11);

      if (ratio >= 0.8) {
        const pulse = 0.5 + 0.5 * Math.sin(timeSec * 7);
        ctx.beginPath();
        ctx.arc(st.x, st.y, ringR + 4 + pulse * 5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 38, 38, ${0.22 + pulse * 0.25})`;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(st.x, st.y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(30,36,43,0.12)';
      ctx.lineWidth = 4.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(st.x, st.y, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.strokeStyle = ratio >= 0.7 ? '#DC2626' : '#D97706';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // 2. Hub Upgrade Pulse (golden inaugural glow)
    if (st.hubAnim > 0) {
      ctx.beginPath();
      ctx.arc(st.x, st.y, r + 10 + (1 - st.hubAnim) * 34, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? '#FBBF24' : '#D97706';
      ctx.globalAlpha = st.hubAnim * 0.75;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Unmistakable Interchange Hub Plaza OR Standard Multi-Line Interchange Collar
    if (st.isHub) {
      ctx.save();
      ctx.translate(st.x, st.y);
      const hubOuterR = r + 10.5;
      const hubGold = isDark ? '#F59E0B' : '#D97706';
      const hubFill = isDark ? 'rgba(245, 158, 11, 0.14)' : 'rgba(217, 119, 6, 0.11)';

      // Warm ambient plaza aura
      ctx.beginPath();
      ctx.arc(0, 0, hubOuterR + 4.5, 0, Math.PI * 2);
      ctx.fillStyle = hubFill;
      ctx.fill();

      // Drop shadow beneath architectural hub disc
      ctx.beginPath();
      ctx.arc(0, 2, hubOuterR, 0, Math.PI * 2);
      ctx.fillStyle = theme.trackShadow;
      ctx.fill();

      // Solid white/dark hub plaza plate
      ctx.beginPath();
      ctx.arc(0, 0, hubOuterR, 0, Math.PI * 2);
      ctx.fillStyle = theme.stationFill;
      ctx.fill();

      // Crisp outer golden architectural rim
      ctx.strokeStyle = hubGold;
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // 4 cardinal architectural compass ticks on the hub ring
      ctx.strokeStyle = hubGold;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let a = 0; a < 4; a++) {
        const ang = (a * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (hubOuterR - 1), Math.sin(ang) * (hubOuterR - 1));
        ctx.lineTo(Math.cos(ang) * (hubOuterR + 4.5), Math.sin(ang) * (hubOuterR + 4.5));
        ctx.stroke();
      }

      // Inner colored line-transfer ring segments when 2+ lines serve the hub
      if (servingColors.length >= 2) {
        const innerRingR = r + 5.2;
        const arcSpan = (Math.PI * 2) / servingColors.length;
        for (let i = 0; i < servingColors.length; i++) {
          ctx.beginPath();
          ctx.arc(
            0,
            0,
            innerRingR,
            -Math.PI / 2 + i * arcSpan + 0.1,
            -Math.PI / 2 + (i + 1) * arcSpan - 0.1
          );
          ctx.strokeStyle = servingColors[i];
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (isInterchange) {
      ctx.save();
      ctx.translate(st.x, st.y);
      const outerR = r + 4.2;

      ctx.beginPath();
      ctx.arc(0, 1.5, outerR, 0, Math.PI * 2);
      ctx.fillStyle = theme.trackShadow;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fillStyle = theme.stationFill;
      ctx.fill();

      const arcSpan = (Math.PI * 2) / servingColors.length;
      for (let i = 0; i < servingColors.length; i++) {
        ctx.beginPath();
        ctx.arc(
          0,
          0,
          outerR,
          -Math.PI / 2 + i * arcSpan + 0.08,
          -Math.PI / 2 + (i + 1) * arcSpan - 0.08
        );
        ctx.strokeStyle = servingColors[i];
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3b. Selected Station Architectural Corner Brackets
    if (isSelected) {
      ctx.save();
      ctx.translate(st.x, st.y);
      const br = r + (st.isHub ? 17 : 11);
      const arm = 6.5;
      ctx.strokeStyle = isDark ? '#4D96FF' : '#1F6FEB';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx * br, sy * (br - arm));
          ctx.lineTo(sx * br, sy * br);
          ctx.lineTo(sx * (br - arm), sy * br);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 4. Primary Station Geometric Symbol
    ctx.save();
    ctx.translate(st.x, st.y);
    if (isHovered) {
      ctx.scale(1.12, 1.12);
    }

    // Subtle elevation shadow beneath station icon
    ctx.save();
    ctx.translate(0, 1.5);
    drawStationShapePath(ctx, st.type, r);
    ctx.fillStyle = theme.trackShadow;
    ctx.fill();
    ctx.restore();

    drawStationShapePath(ctx, st.type, r);
    ctx.fillStyle = theme.stationFill;
    ctx.fill();
    ctx.strokeStyle =
      st.congestionTimer / CONGESTION_LIMIT_SEC >= 0.75
        ? '#DC2626'
        : st.isHub
          ? isDark
            ? '#FBBF24'
            : '#B45309'
          : theme.stationStroke;
    ctx.lineWidth = st.isHub ? 3.8 : 3.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (st.highDensity) {
      ctx.beginPath();
      ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = st.isHub ? (isDark ? '#FBBF24' : '#B45309') : theme.stationStroke;
      ctx.fill();
    }
    ctx.restore();

    // 4b. Unmistakable Permanent "HUB" Badge anchored on upgraded Interchange Hubs
    if (st.isHub && engine.screen !== 'TITLE_MENU') {
      ctx.save();
      const hubText = `HUB · ${st.waiting.length}/${st.capacity}`;
      ctx.font = '700 9.5px "IBM Plex Mono", monospace';
      const bw = ctx.measureText(hubText).width + 11;
      const bh = 16;
      const bx = st.x - bw / 2;
      const by = st.y + r + (st.congestionTimer > 0.05 ? 20 : 12);

      ctx.fillStyle = isDark ? '#B45309' : '#D97706';
      roundRectPath(ctx, bx, by, bw, bh, 4);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hubText, st.x, by + bh / 2 + 0.5);
      ctx.restore();
    }

    // 5. Waiting Passenger Queue
    drawWaitingPassengers(ctx, st, theme, isDark);

    // 6. Crisp Station Nameplate with Map-Paper Halo (so text never clashes with tracks)
    const showName =
      isHovered ||
      isSelected ||
      isInterchange ||
      st.congestionTimer > 1 ||
      engine.heatmapEnabled ||
      engine.stations.length <= 7;

    if (showName && engine.screen !== 'TITLE_MENU') {
      ctx.save();
      ctx.font =
        st.isHub || isHovered || isSelected
          ? '600 11px "Plus Jakarta Sans", sans-serif'
          : '500 10.5px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const labelY = st.isHub
        ? st.y + r + (st.congestionTimer > 0.05 ? 39 : 31)
        : st.y + r + (st.congestionTimer > 0.05 ? 18 : isInterchange ? 11 : 8);

      ctx.lineWidth = 3.5;
      ctx.strokeStyle = theme.stationTextHalo;
      ctx.lineJoin = 'round';
      ctx.strokeText(st.name, st.x, labelY);

      ctx.fillStyle =
        st.congestionTimer / CONGESTION_LIMIT_SEC >= 0.75
          ? '#DC2626'
          : st.isHub
            ? isDark
              ? '#FDE68A'
              : '#92400E'
            : isHovered || isSelected
              ? theme.stationText
              : theme.stationSubtleText;
      ctx.fillText(st.name, st.x, labelY);
      ctx.restore();
    }
  }
}

function drawWaitingPassengers(
  ctx: CanvasRenderingContext2D,
  st: Station,
  theme: PaletteTheme,
  isDark: boolean
): void {
  if (st.waiting.length === 0) return;

  const cols = st.isHub ? 6 : 4;
  const spacing = 10.8;
  const startX = st.x + (st.isHub ? 30 : 23);
  const startY = st.y - 12;

  for (let i = 0; i < Math.min(18, st.waiting.length); i++) {
    const p = st.waiting[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const px = startX + col * spacing;
    const py = startY + row * spacing;

    const isOverflow = i >= st.capacity;
    ctx.save();
    ctx.translate(px, py);
    drawStationShapePath(ctx, p.destType, 3.9);
    ctx.fillStyle = isOverflow
      ? '#DC2626'
      : isDark
        ? '#DCE5F0'
        : theme.stationStroke;
    ctx.fill();
    ctx.restore();
  }
}

function drawTrains(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  isDark: boolean,
  timeSec: number
): void {
  for (const train of engine.trains) {
    if (!Number.isFinite(train.x) || !Number.isFinite(train.y) || !Number.isFinite(train.angle)) {
      continue;
    }
    const line = engine.lines.find((l) => l.id === train.lineId);
    if (!line || line.segments.length === 0) continue;

    // Dim original train smoothly while user is dragging it to another line
    const isBeingDragged =
      engine.drag.kind === 'move_train' && engine.drag.trainId === train.id;

    const color = isDark ? line.colorDark : line.colorLight;
    const isHovered =
      engine.hoveredTrainId === train.id || engine.drag.hoveredTrainId === train.id;

    const carSpacingSamples = 7;
    const totalCars = 1 + train.carriages;

    // Collect car positions so we can draw realistic metallic articulated coupler bellows between cars
    const carPos: { x: number; y: number; angle: number }[] = [];
    for (let carIdx = 0; carIdx < totalCars; carIdx++) {
      let cx = train.x;
      let cy = train.y;
      let cAngle = train.angle;

      if (carIdx > 0) {
        const sampleIdx = Math.min(train.trailPositions.length - 1, carIdx * carSpacingSamples);
        if (sampleIdx >= 0 && train.trailPositions[sampleIdx]) {
          cx = train.trailPositions[sampleIdx].x;
          cy = train.trailPositions[sampleIdx].y;
          cAngle = train.trailPositions[sampleIdx].angle;
        } else {
          cx = train.x - Math.cos(train.angle) * (carIdx * 28);
          cy = train.y - Math.sin(train.angle) * (carIdx * 28);
        }
      }
      carPos.push({ x: cx, y: cy, angle: cAngle });
    }

    ctx.save();
    if (isBeingDragged) {
      ctx.globalAlpha = 0.28;
    }

    // Draw articulated coupler bellows between consecutive cars
    for (let i = 0; i < carPos.length - 1; i++) {
      const a = carPos[i];
      const b = carPos[i + 1];
      ctx.save();
      ctx.strokeStyle = isDark ? '#334155' : '#475569';
      ctx.lineWidth = 7;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.strokeStyle = isDark ? '#1E293B' : '#94A3B8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    // Draw subtle grab ring when hovering an active train
    if (isHovered && !isBeingDragged && engine.screen === 'PLAYING') {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);
      ctx.save();
      ctx.beginPath();
      ctx.arc(train.x, train.y, 20 + pulse * 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? '#FFFFFF' : '#1E293B';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.restore();
    }

    // Draw cars back-to-front so locomotive sits cleanly at the head
    for (let carIdx = totalCars - 1; carIdx >= 0; carIdx--) {
      const pos = carPos[carIdx];
      const carPassengers = train.passengers.slice(carIdx * 6, (carIdx + 1) * 6);
      drawArticulatedCar(
        ctx,
        pos.x,
        pos.y,
        pos.angle,
        color,
        carIdx === 0,
        carPassengers,
        isHovered,
        isDark
      );
    }

    ctx.restore();
  }
}

function drawArticulatedCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
  isLocomotive: boolean,
  passengers: { destType: StationType }[],
  isHovered: boolean,
  isDark: boolean
): void {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(angle)) return;
  const w = isLocomotive ? 30 : 25;
  const h = 16;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Soft warm LED headlight cones projecting ahead of locomotive (cached gradient)
  if (isLocomotive) {
    ctx.fillStyle = getHeadlightGradient(ctx, isDark);
    ctx.beginPath();
    ctx.moveTo(w / 2 - 1, -4.5);
    ctx.lineTo(w / 2 + 24, -10.5);
    ctx.lineTo(w / 2 + 24, 10.5);
    ctx.lineTo(w / 2 - 1, 4.5);
    ctx.closePath();
    ctx.fill();
  }

  // Ground contact shadow
  ctx.fillStyle = isDark ? 'rgba(0,0,0,0.52)' : 'rgba(15,23,42,0.22)';
  roundRectPath(ctx, -w / 2 + 1, -h / 2 + 2, w, h, isLocomotive ? 5.5 : 4);
  ctx.fill();

  // Aerodynamic Metro Car Shell
  ctx.fillStyle = color;
  if (isLocomotive) {
    // Sleek tapered front nose
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 3.5, -h / 2);
    ctx.lineTo(w / 2 - 5.5, -h / 2);
    ctx.quadraticCurveTo(w / 2 + 1.5, -h / 2, w / 2 + 1.5, 0);
    ctx.quadraticCurveTo(w / 2 + 1.5, h / 2, w / 2 - 5.5, h / 2);
    ctx.lineTo(-w / 2 + 3.5, h / 2);
    ctx.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - 3.5);
    ctx.lineTo(-w / 2, -h / 2 + 3.5);
    ctx.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + 3.5, -h / 2);
    ctx.closePath();
    ctx.fill();
  } else {
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 3.8);
    ctx.fill();
  }

  // Crisp metallic roof highlight strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  roundRectPath(ctx, -w / 2 + 2.5, -h / 2 + 1.5, w - (isLocomotive ? 10 : 5), h - 3, 2);
  ctx.fill();

  // Tinted driver's cab windshield + twin LED headlights on locomotive
  if (isLocomotive) {
    ctx.fillStyle = isDark ? '#0B121D' : '#1E293B';
    ctx.beginPath();
    ctx.moveTo(w / 2 - 6.5, -5.2);
    ctx.quadraticCurveTo(w / 2 - 2.2, -5, w / 2 - 2.2, 0);
    ctx.quadraticCurveTo(w / 2 - 2.2, 5, w / 2 - 6.5, 5.2);
    ctx.closePath();
    ctx.fill();

    // Twin warm headlights
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(w / 2 - 0.8, -3.5, 1.3, 0, Math.PI * 2);
    ctx.arc(w / 2 - 0.8, 3.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hover outline highlight
  if (isHovered) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 5.5);
    ctx.stroke();
  }

  // Passenger cabin window slots (3x2 crisp micro destination symbols)
  const slotX = isLocomotive ? [-10.5, -4.5, 1.5] : [-7.5, -1.5, 4.5];
  const slotY = [-3.3, 3.3];
  for (let i = 0; i < Math.min(6, passengers.length); i++) {
    const px = slotX[i % 3];
    const py = slotY[Math.floor(i / 3)];
    ctx.save();
    ctx.translate(px, py);
    drawStationShapePath(ctx, passengers[i].destType, 2.45);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawHeatmapLabels(
  ctx: CanvasRenderingContext2D,
  engine: MetroEngine,
  isDark: boolean
): void {
  ctx.save();
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const st of engine.stations) {
    const avgWait =
      st.waitTimeCount > 0 ? Math.round(st.waitTimeSum / st.waitTimeCount) : 0;
    const label = `${st.waiting.length}/${st.capacity} · ${avgWait}s`;
    const bw = ctx.measureText(label).width + 10;
    const bh = 16;
    const bx = st.x - bw / 2;
    const by = st.y - (st.isHub ? 40 : 34);

    ctx.fillStyle = isDark ? 'rgba(14, 22, 33, 0.94)' : 'rgba(255, 255, 255, 0.96)';
    ctx.strokeStyle =
      st.waiting.length > st.capacity
        ? '#DC2626'
        : isDark
          ? 'rgba(148, 184, 218, 0.35)'
          : 'rgba(30, 36, 43, 0.2)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, bx, by, bw, bh, 3.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle =
      st.waiting.length > st.capacity ? '#DC2626' : isDark ? '#EDF2F8' : '#192028';
    ctx.fillText(label, st.x, by + bh / 2 + 0.5);
  }

  for (const line of engine.lines) {
    if (line.segments.length === 0) continue;
    const midSeg = line.segments[Math.floor(line.segments.length / 2)];
    const midPt = midSeg.points[Math.floor(midSeg.points.length / 2)];
    if (!midPt) continue;

    const utilPct = Math.round(line.utilization * 100);
    const text = `L${line.index + 1} · ${utilPct}%`;
    const bw = ctx.measureText(text).width + 10;
    const bh = 16;
    const color = isDark ? line.colorDark : line.colorLight;

    ctx.fillStyle = color;
    roundRectPath(ctx, midPt.x - bw / 2, midPt.y - bh / 2, bw, bh, 3.5);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(text, midPt.x, midPt.y + 0.5);
  }

  ctx.restore();
}

export function drawStationShapePath(
  ctx: CanvasRenderingContext2D,
  type: StationType,
  r: number
): void {
  ctx.beginPath();
  switch (type) {
    case 'circle':
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    case 'square': {
      const s = r * 0.88;
      ctx.rect(-s, -s, s * 2, s * 2);
      break;
    }
    case 'triangle': {
      const h = r * 1.15;
      ctx.moveTo(0, -h);
      ctx.lineTo(h * 0.94, h * 0.72);
      ctx.lineTo(-h * 0.94, h * 0.72);
      ctx.closePath();
      break;
    }
    case 'diamond': {
      const d = r * 1.15;
      ctx.moveTo(0, -d);
      ctx.lineTo(d, 0);
      ctx.lineTo(0, d);
      ctx.lineTo(-d, 0);
      ctx.closePath();
      break;
    }
    case 'star': {
      const outer = r * 1.2;
      const inner = r * 0.54;
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}
