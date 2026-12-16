import { Point, ScenarioDefinition, ScenarioId } from './types';

function buildRiverRibbon(centerline: Point[], halfWidths: number[]): Point[] {
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < centerline.length; i++) {
    const prev = centerline[Math.max(0, i - 1)];
    const next = centerline[Math.min(centerline.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const hw = halfWidths[i] ?? halfWidths[halfWidths.length - 1];
    left.push({ x: centerline[i].x + nx * hw, y: centerline[i].y + ny * hw });
    right.push({ x: centerline[i].x - nx * hw, y: centerline[i].y - ny * hw });
  }
  return [...left, ...right.reverse()];
}

// 1. Riverdale Crossing (Dual-branch river)
const riverdaleMain = buildRiverRibbon(
  [
    { x: -60, y: 450 },
    { x: 140, y: 465 },
    { x: 310, y: 430 },
    { x: 470, y: 385 },
    { x: 640, y: 390 },
    { x: 810, y: 435 },
    { x: 990, y: 455 },
    { x: 1160, y: 420 },
    { x: 1340, y: 405 },
  ],
  [36, 38, 35, 34, 40, 38, 36, 40, 44]
);

const riverdaleBranch = buildRiverRibbon(
  [
    { x: 635, y: 392 },
    { x: 670, y: 300 },
    { x: 725, y: 215 },
    { x: 790, y: 120 },
    { x: 830, y: -50 },
  ],
  [32, 29, 27, 26, 28]
);

// 2. The Archipelago (Three distinct islands)
const westIsland: Point[] = [
  { x: 75, y: 175 },
  { x: 190, y: 115 },
  { x: 345, y: 130 },
  { x: 410, y: 225 },
  { x: 425, y: 390 },
  { x: 385, y: 555 },
  { x: 280, y: 655 },
  { x: 135, y: 635 },
  { x: 65, y: 505 },
  { x: 55, y: 325 },
];

const centralIsland: Point[] = [
  { x: 515, y: 145 },
  { x: 660, y: 110 },
  { x: 785, y: 170 },
  { x: 805, y: 315 },
  { x: 775, y: 495 },
  { x: 685, y: 625 },
  { x: 545, y: 610 },
  { x: 490, y: 470 },
  { x: 485, y: 290 },
];

const eastIsland: Point[] = [
  { x: 900, y: 155 },
  { x: 1055, y: 120 },
  { x: 1195, y: 195 },
  { x: 1225, y: 365 },
  { x: 1190, y: 555 },
  { x: 1065, y: 655 },
  { x: 930, y: 615 },
  { x: 880, y: 465 },
  { x: 875, y: 295 },
];

// 3. Rush Hour Surge (S-curve urban river)
const rushRiver = buildRiverRibbon(
  [
    { x: -60, y: 310 },
    { x: 180, y: 330 },
    { x: 390, y: 390 },
    { x: 570, y: 455 },
    { x: 750, y: 440 },
    { x: 920, y: 350 },
    { x: 1110, y: 310 },
    { x: 1340, y: 330 },
  ],
  [36, 36, 38, 40, 38, 36, 38, 40]
);

// 4. Twin Canals (Two north-south canals + one central cross-canal forming 6 architectural quarters)
const westCanal = buildRiverRibbon(
  [
    { x: 395, y: -50 },
    { x: 405, y: 180 },
    { x: 385, y: 390 },
    { x: 410, y: 590 },
    { x: 395, y: 830 },
  ],
  [25, 25, 26, 25, 25]
);

const eastCanal = buildRiverRibbon(
  [
    { x: 885, y: -50 },
    { x: 875, y: 190 },
    { x: 895, y: 395 },
    { x: 870, y: 600 },
    { x: 885, y: 830 },
  ],
  [25, 25, 26, 25, 25]
);

const crossCanal = buildRiverRibbon(
  [
    { x: -60, y: 405 },
    { x: 240, y: 395 },
    { x: 640, y: 410 },
    { x: 1020, y: 395 },
    { x: 1340, y: 405 },
  ],
  [24, 24, 26, 24, 24]
);

// 5. Crescent Bay (Sweeping coastal harbor carving deep into the southern shoreline)
const crescentBayWater: Point[] = [
  { x: 340, y: 820 },
  { x: 365, y: 620 },
  { x: 455, y: 465 },
  { x: 585, y: 385 },
  { x: 740, y: 380 },
  { x: 885, y: 455 },
  { x: 965, y: 600 },
  { x: 1015, y: 820 },
];

const crescentNorthCreek = buildRiverRibbon(
  [
    { x: 660, y: 395 },
    { x: 650, y: 280 },
    { x: 675, y: 150 },
    { x: 660, y: -50 },
  ],
  [24, 22, 20, 22]
);

// 6. Metroplex Confluence (Three rivers converging into a central grand basin)
const metroWestArm = buildRiverRibbon(
  [
    { x: -60, y: 220 },
    { x: 210, y: 255 },
    { x: 430, y: 340 },
    { x: 640, y: 400 },
  ],
  [30, 30, 32, 40]
);

const metroEastArm = buildRiverRibbon(
  [
    { x: 1340, y: 215 },
    { x: 1060, y: 255 },
    { x: 845, y: 340 },
    { x: 640, y: 400 },
  ],
  [30, 30, 32, 40]
);

const metroSouthEstuary = buildRiverRibbon(
  [
    { x: 640, y: 395 },
    { x: 635, y: 520 },
    { x: 655, y: 660 },
    { x: 640, y: 840 },
  ],
  [44, 42, 46, 52]
);

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  riverdale: {
    id: 'riverdale',
    name: 'Riverdale Crossing',
    subtitle: 'Balanced Network Topology',
    difficultyLabel: 'Balanced',
    description:
      'A dual-branch river divides three growing boroughs. Allocate scarce bridges cleanly across the confluence.',
    startingBridges: 3,
    startingTrains: 3,
    startingLines: 3,
    waterMode: 'rivers',
    waterPolygons: [riverdaleMain, riverdaleBranch],
    landPolygons: [],
    starterStations: [
      { name: 'Alder Park', type: 'circle', x: 350, y: 265 },
      { name: 'Mercer Plaza', type: 'triangle', x: 560, y: 245 },
      { name: 'South Foundry', type: 'square', x: 470, y: 545 },
    ],
    candidateSpawns: [
      { name: 'Northgate', x: 205, y: 205, preferredTypes: ['circle'] },
      { name: 'Delta Exchange', x: 890, y: 265, preferredTypes: ['diamond', 'triangle'] },
      { name: 'Cedar Terrace', x: 175, y: 345, preferredTypes: ['circle'] },
      { name: 'Harbor Works', x: 720, y: 565, preferredTypes: ['square', 'triangle'] },
      { name: 'Kensington Row', x: 1055, y: 205, preferredTypes: ['circle', 'star'] },
      { name: 'Oakridge', x: 265, y: 585, preferredTypes: ['circle'] },
      { name: 'Midtown Clearing', x: 510, y: 145, preferredTypes: ['diamond', 'circle'] },
      { name: 'East Basin', x: 980, y: 585, preferredTypes: ['square', 'circle'] },
      { name: 'Civic Conservatory', x: 845, y: 335, preferredTypes: ['star', 'triangle'] },
      { name: 'West Quay', x: 115, y: 565, preferredTypes: ['circle', 'square'] },
      { name: 'Highland Crest', x: 385, y: 135, preferredTypes: ['circle'] },
      { name: 'Terminal East', x: 1155, y: 315, preferredTypes: ['star', 'diamond'] },
      { name: 'Bayside Commons', x: 1140, y: 565, preferredTypes: ['circle', 'triangle'] },
      { name: 'Foundry Heights', x: 580, y: 650, preferredTypes: ['circle', 'square'] },
      { name: 'St. Jude Market', x: 360, y: 650, preferredTypes: ['triangle', 'circle'] },
      { name: 'Beacon Point', x: 950, y: 125, preferredTypes: ['circle'] },
      { name: 'Riverbend', x: 850, y: 545, preferredTypes: ['circle', 'diamond'] },
    ],
  },

  archipelago: {
    id: 'archipelago',
    name: 'The Archipelago',
    subtitle: 'Bridge-Scarce Spatial Puzzle',
    difficultyLabel: 'Spatial Puzzle',
    description:
      'Three distinct islands separated by wide channels. High bridge scarcity rewards disciplined hub-and-spoke transfers.',
    startingBridges: 3,
    startingTrains: 3,
    startingLines: 3,
    waterMode: 'archipelago',
    waterPolygons: [],
    landPolygons: [westIsland, centralIsland, eastIsland],
    starterStations: [
      { name: 'West Haven', type: 'circle', x: 260, y: 340 },
      { name: 'Central Spire', type: 'triangle', x: 645, y: 345 },
      { name: 'East Docklands', type: 'square', x: 1030, y: 350 },
    ],
    candidateSpawns: [
      { name: 'Crown Isle', x: 655, y: 205, preferredTypes: ['diamond', 'circle'] },
      { name: 'Beacon West', x: 215, y: 210, preferredTypes: ['circle'] },
      { name: 'South Pier', x: 625, y: 520, preferredTypes: ['square', 'circle'] },
      { name: 'Harbor Heights', x: 1035, y: 215, preferredTypes: ['circle', 'triangle'] },
      { name: 'Old Lighthouse', x: 195, y: 515, preferredTypes: ['circle', 'square'] },
      { name: 'East Conservatory', x: 1055, y: 530, preferredTypes: ['star', 'circle'] },
      { name: 'West Quay', x: 345, y: 455, preferredTypes: ['triangle', 'circle'] },
      { name: 'Exchange Point', x: 730, y: 395, preferredTypes: ['diamond', 'star'] },
      { name: 'North Cove', x: 315, y: 215, preferredTypes: ['circle'] },
      { name: 'Tidewater Park', x: 550, y: 395, preferredTypes: ['circle'] },
      { name: 'Port Meridian', x: 945, y: 455, preferredTypes: ['square', 'diamond'] },
      { name: 'Saltmarsh', x: 1135, y: 390, preferredTypes: ['circle'] },
      { name: 'Cliffside', x: 135, y: 375, preferredTypes: ['circle'] },
      { name: 'Soundview', x: 960, y: 270, preferredTypes: ['triangle', 'circle'] },
    ],
  },

  rush_hour: {
    id: 'rush_hour',
    name: 'Rush Hour Surge',
    subtitle: 'Cyclical Demand Waves',
    difficultyLabel: 'Intensity',
    description:
      'Predictable morning and evening commuter surges sweep between residential neighborhoods and the financial core.',
    startingBridges: 3,
    startingTrains: 3,
    startingLines: 3,
    waterMode: 'rivers',
    waterPolygons: [rushRiver],
    landPolygons: [],
    starterStations: [
      { name: 'Linden Gardens', type: 'circle', x: 325, y: 210 },
      { name: 'Exchange Square', type: 'diamond', x: 650, y: 265 },
      { name: 'South Market', type: 'triangle', x: 565, y: 575 },
    ],
    candidateSpawns: [
      { name: 'Maple Grove', x: 170, y: 175, preferredTypes: ['circle'] },
      { name: 'Tech Corridor', x: 875, y: 215, preferredTypes: ['square', 'triangle'] },
      { name: 'South Commons', x: 265, y: 545, preferredTypes: ['circle'] },
      { name: 'Civic Grand', x: 1035, y: 520, preferredTypes: ['star', 'circle'] },
      { name: 'Bourse Tower', x: 765, y: 575, preferredTypes: ['diamond', 'square'] },
      { name: 'North Meadow', x: 525, y: 145, preferredTypes: ['circle'] },
      { name: 'East Ridge', x: 1095, y: 185, preferredTypes: ['circle'] },
      { name: 'West Terrace', x: 145, y: 450, preferredTypes: ['circle'] },
      { name: 'Foundry Row', x: 425, y: 635, preferredTypes: ['square', 'circle'] },
      { name: 'Midtown Spire', x: 685, y: 140, preferredTypes: ['triangle', 'diamond'] },
      { name: 'Harbor Terminal', x: 1155, y: 430, preferredTypes: ['star', 'triangle'] },
      { name: 'Oakwood', x: 895, y: 615, preferredTypes: ['circle'] },
      { name: 'Westgate', x: 235, y: 645, preferredTypes: ['circle'] },
      { name: 'Eastside Plaza', x: 960, y: 445, preferredTypes: ['triangle', 'circle'] },
    ],
  },

  twin_canals: {
    id: 'twin_canals',
    name: 'Twin Canals',
    subtitle: 'Six-Quarter Canal Grid',
    difficultyLabel: 'Tactical',
    description:
      'Intersecting historic canals divide the metropolis into six quarters. Master clean north-south and east-west transfers.',
    startingPerk: 'Starts with 4 Bridges',
    startingBridges: 4,
    startingTrains: 3,
    startingLines: 3,
    waterMode: 'rivers',
    waterPolygons: [westCanal, eastCanal, crossCanal],
    landPolygons: [],
    starterStations: [
      { name: 'Old Quarter', type: 'triangle', x: 640, y: 255 },
      { name: 'West Guild', type: 'circle', x: 235, y: 240 },
      { name: 'South Wharf', type: 'square', x: 645, y: 560 },
    ],
    candidateSpawns: [
      { name: 'East Bourse', x: 1055, y: 240, preferredTypes: ['diamond', 'triangle'] },
      { name: 'Canal Gardens', x: 230, y: 560, preferredTypes: ['circle'] },
      { name: 'Opera Quay', x: 1065, y: 565, preferredTypes: ['star', 'circle'] },
      { name: 'North Lock', x: 525, y: 140, preferredTypes: ['circle', 'square'] },
      { name: 'Merchant Row', x: 755, y: 155, preferredTypes: ['triangle', 'diamond'] },
      { name: 'West Mill', x: 130, y: 315, preferredTypes: ['square', 'circle'] },
      { name: 'Bridgehead South', x: 530, y: 650, preferredTypes: ['circle'] },
      { name: 'Lantern Plaza', x: 760, y: 645, preferredTypes: ['diamond', 'star'] },
      { name: 'Harbor Gate', x: 1155, y: 310, preferredTypes: ['circle', 'triangle'] },
      { name: 'West Cloister', x: 300, y: 135, preferredTypes: ['circle'] },
      { name: 'South Basin', x: 310, y: 650, preferredTypes: ['square', 'circle'] },
      { name: 'East Conservatory', x: 970, y: 140, preferredTypes: ['star', 'circle'] },
      { name: 'Clockwork Pier', x: 975, y: 655, preferredTypes: ['square', 'triangle'] },
    ],
  },

  crescent_bay: {
    id: 'crescent_bay',
    name: 'Crescent Bay',
    subtitle: 'Coastal Harbor & Tunnel Dilemma',
    difficultyLabel: 'Strategic',
    description:
      'A sweeping harbor separates east and west piers. Decide between shoreline arcs or daring cross-bay tunnels.',
    startingPerk: 'Starts with 1 Hub Upgrade',
    startingBridges: 3,
    startingTrains: 3,
    startingLines: 3,
    startingHubs: 1,
    waterMode: 'rivers',
    waterPolygons: [crescentBayWater, crescentNorthCreek],
    landPolygons: [],
    starterStations: [
      { name: 'Bayview North', type: 'triangle', x: 500, y: 255 },
      { name: 'Marina West', type: 'circle', x: 225, y: 475 },
      { name: 'East Promontory', type: 'square', x: 1055, y: 455 },
    ],
    candidateSpawns: [
      { name: 'Financial Heights', x: 815, y: 245, preferredTypes: ['diamond', 'triangle'] },
      { name: 'West Bluff', x: 225, y: 235, preferredTypes: ['circle'] },
      { name: 'Cape Terminal', x: 1135, y: 615, preferredTypes: ['star', 'circle'] },
      { name: 'South Point', x: 205, y: 625, preferredTypes: ['circle', 'square'] },
      { name: 'Crestline Park', x: 485, y: 130, preferredTypes: ['circle'] },
      { name: 'East Terrace', x: 1030, y: 220, preferredTypes: ['circle', 'triangle'] },
      { name: 'Seawall Market', x: 345, y: 360, preferredTypes: ['triangle', 'circle'] },
      { name: 'Harbor Spire', x: 935, y: 345, preferredTypes: ['diamond', 'star'] },
      { name: 'Northridge', x: 810, y: 125, preferredTypes: ['circle', 'square'] },
      { name: 'West Docks', x: 115, y: 355, preferredTypes: ['square', 'circle'] },
      { name: 'East Beacon', x: 1165, y: 325, preferredTypes: ['circle'] },
      { name: 'Foggy Point', x: 120, y: 565, preferredTypes: ['circle'] },
      { name: 'Bayfront Exchange', x: 545, y: 340, preferredTypes: ['diamond', 'triangle'] },
    ],
  },

  metroplex: {
    id: 'metroplex',
    name: 'Metroplex Confluence',
    subtitle: 'Grand Tri-River Metropolis',
    difficultyLabel: 'Expert',
    description:
      'Three wide waterways meet at the city center. Build a grand ring-and-radial metro with a starting Loop Permit.',
    startingPerk: 'Starts with 1 Loop Permit & 4 Trains',
    startingBridges: 4,
    startingTrains: 4,
    startingLines: 3,
    startingLoops: 1,
    waterMode: 'rivers',
    waterPolygons: [metroWestArm, metroEastArm, metroSouthEstuary],
    landPolygons: [],
    starterStations: [
      { name: 'Northern Crown', type: 'diamond', x: 640, y: 195 },
      { name: 'West Tech Park', type: 'square', x: 295, y: 495 },
      { name: 'East Commons', type: 'circle', x: 975, y: 490 },
    ],
    candidateSpawns: [
      { name: 'Midtown Arc', x: 465, y: 190, preferredTypes: ['triangle', 'circle'] },
      { name: 'East Midtown', x: 825, y: 190, preferredTypes: ['circle', 'triangle'] },
      { name: 'South Westgate', x: 475, y: 595, preferredTypes: ['circle'] },
      { name: 'South Eastgate', x: 805, y: 595, preferredTypes: ['square', 'diamond'] },
      { name: 'Grand Terminal', x: 640, y: 95, preferredTypes: ['star', 'diamond'] },
      { name: 'West Heights', x: 245, y: 135, preferredTypes: ['circle'] },
      { name: 'East Heights', x: 1035, y: 135, preferredTypes: ['circle'] },
      { name: 'Foundry Bend', x: 155, y: 410, preferredTypes: ['square', 'circle'] },
      { name: 'Harbor Row', x: 1130, y: 405, preferredTypes: ['triangle', 'circle'] },
      { name: 'West Quay', x: 255, y: 640, preferredTypes: ['circle', 'star'] },
      { name: 'East Quay', x: 1030, y: 640, preferredTypes: ['circle', 'triangle'] },
      { name: 'North Plaza', x: 375, y: 105, preferredTypes: ['circle'] },
      { name: 'Civic Arch', x: 905, y: 105, preferredTypes: ['diamond', 'star'] },
    ],
  },
};

export const SCENARIO_ORDER: ScenarioId[] = [
  'riverdale',
  'archipelago',
  'rush_hour',
  'twin_canals',
  'crescent_bay',
  'metroplex',
];

export function pointInPolygon(x: number, y: number, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInWater(x: number, y: number, scenario: ScenarioDefinition): boolean {
  if (scenario.waterMode === 'rivers') {
    for (const poly of scenario.waterPolygons) {
      if (pointInPolygon(x, y, poly)) return true;
    }
    return false;
  }
  // archipelago: water is everywhere outside landPolygons
  for (const poly of scenario.landPolygons) {
    if (pointInPolygon(x, y, poly)) return false;
  }
  return true;
}
