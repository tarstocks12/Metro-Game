export type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'DRAFT_MODAL' | 'GAME_OVER';

export type ScenarioId =
  | 'riverdale'
  | 'archipelago'
  | 'rush_hour'
  | 'twin_canals'
  | 'crescent_bay'
  | 'metroplex';

export type StationType = 'circle' | 'triangle' | 'square' | 'diamond' | 'star';

export type SimulationSpeed = 0 | 1 | 2.5;

export interface Point {
  x: number;
  y: number;
}

export interface WaterCrossing {
  entry: Point;
  exit: Point;
  mid: Point;
  angle: number;
}

export interface Passenger {
  id: string;
  destType: StationType;
  originStationId: string;
  spawnTime: number;
  transferCount: number;
}

export interface Station {
  id: string;
  name: string;
  type: StationType;
  x: number;
  y: number;
  isHub: boolean;
  capacity: number; // 6 standard, 12 hub
  waiting: Passenger[];
  congestionTimer: number; // 0..35s
  maxCongestionReached: number;
  totalBoarded: number;
  totalDeliveredHere: number;
  waitTimeSum: number;
  waitTimeCount: number;
  spawnAnim: number; // 0..1 entrance animation
  hubAnim: number; // 0..1 hub upgrade pulse
  highDensity: boolean; // upgraded neighborhood
}

export interface Segment {
  key: string; // canonical unordered station key e.g. "s1|s2"
  fromId: string;
  toId: string;
  points: Point[]; // sampled smooth octilinear polyline
  cumLengths: number[]; // cumulative arc length per point
  totalLength: number;
  waterCrossings: WaterCrossing[];
  bridgesRequired: number;
  isExpress: boolean;
}

export interface MetroLine {
  id: string;
  index: number; // 0..4
  name: string;
  colorLight: string;
  colorDark: string;
  stationIds: string[];
  isLoop: boolean;
  segments: Segment[];
  expressKeys: string[]; // canonical keys of express segments on this line
  totalDelivered: number;
  utilization: number; // 0..1 smoothed load ratio
}

export interface Train {
  id: string;
  lineId: string;
  segmentIndex: number;
  t: number; // 0..1 along current segment
  direction: 1 | -1;
  carriages: number; // extra high-capacity carriages (each +6 cap)
  passengers: Passenger[];
  dwellTimer: number;
  dwellStationId: string | null;
  actionCooldown: number;
  x: number;
  y: number;
  angle: number;
  trailPositions: { x: number; y: number; angle: number }[];
}

export interface Inventory {
  linesUnlocked: number; // starts at 3, max 5
  trainsAvailable: number; // spare locomotives ready to deploy
  carriagesAvailable: number; // spare +6 carriages
  bridgesTotal: number;
  bridgesUsed: number;
  hubUpgradesAvailable: number;
  expressTokensAvailable: number;
  loopPermitsAvailable: number;
}

export type DraftUpgradeId =
  | 'new_line'
  | 'two_bridges'
  | 'carriage'
  | 'hub_upgrade'
  | 'express_track'
  | 'loop_permit';

export interface DraftOption {
  id: DraftUpgradeId;
  title: string;
  subtitle: string;
  detail: string;
  disabledReason?: string;
}

export interface ActiveDraft {
  weekCompleted: number;
  options: [DraftOption, DraftOption];
}

export type ActiveTool =
  | { kind: 'line'; lineId: string }
  | { kind: 'place_train' }
  | { kind: 'place_carriage' }
  | { kind: 'place_hub' }
  | { kind: 'place_express' }
  | { kind: 'snip' };

export type RushPhase = 'balanced' | 'morning_surge' | 'midday_lull' | 'evening_surge';

export interface ActiveCityEvent {
  title: string;
  targetType: StationType;
  targetStationId?: string;
  remainingSec: number;
  durationSec: number;
}

export interface MilestoneToast {
  title: string;
  reward: string;
  remainingSec: number;
}

export interface SelectedStationInfo {
  id: string;
  name: string;
  type: StationType;
  isHub: boolean;
  highDensity: boolean;
  waitingCount: number;
  capacity: number;
  congestionRatio: number;
  avgWaitSec: number;
  totalDeliveredHere: number;
  waitingByType: Partial<Record<StationType, number>>;
  servingLineIndices: { index: number; colorLight: string; colorDark: string; name: string }[];
}

export interface LineStatSummary {
  id: string;
  name: string;
  colorLight: string;
  colorDark: string;
  stationCount: number;
  trainCount: number;
  delivered: number;
  utilization: number;
  isLoop: boolean;
}

export interface PostGameReport {
  scenarioId: ScenarioId;
  scenarioName: string;
  passengersDelivered: number;
  peakEfficiency: number;
  finalEfficiency: number;
  longestCleanStreakSec: number;
  averageCommuteSec: number;
  weeksSurvived: number;
  dayReached: number;
  causeStation: {
    id: string;
    name: string;
    type: StationType;
    waitingCount: number;
    capacity: number;
    isHub: boolean;
  } | null;
  lineStats: LineStatSummary[];
  isNewBest: boolean;
}

export interface HUDState {
  screen: GameScreenState;
  scenarioId: ScenarioId;
  speed: SimulationSpeed;
  prePauseSpeed: 1 | 2.5;
  week: number;
  day: number; // 1..7
  cycleProgress: number; // 0..1 within 60s week
  passengersDelivered: number;
  nextMilestoneTarget: number | null;
  nextMilestoneReward: string | null;
  efficiency: number; // 0..100
  averageCommuteSec: number;
  rushPhase: RushPhase;
  rushWaveLabel: string;
  activeEvent: ActiveCityEvent | null;
  milestoneToast: MilestoneToast | null;
  inventory: Inventory;
  lines: {
    id: string;
    index: number;
    name: string;
    colorLight: string;
    colorDark: string;
    stationCount: number;
    trainCount: number;
    isLoop: boolean;
    utilization: number;
    unlocked: boolean;
  }[];
  activeTool: ActiveTool;
  heatmapEnabled: boolean;
  activeDraft: ActiveDraft | null;
  postGameReport: PostGameReport | null;
  statusHint: string;
  warningStationName: string | null;
  warningLevel: number; // 0..1 highest station congestion
  isDraggingTrain: boolean;
  recallToDepotHover: boolean;
  selectedStation: SelectedStationInfo | null;
  hubCount: number;
}

export interface ScenarioDefinition {
  id: ScenarioId;
  name: string;
  subtitle: string;
  difficultyLabel: string;
  description: string;
  startingPerk?: string;
  startingBridges: number;
  startingTrains: number;
  startingLines: number;
  startingHubs?: number;
  startingLoops?: number;
  startingCarriages?: number;
  waterMode: 'rivers' | 'archipelago';
  waterPolygons: Point[][]; // rivers/bays when waterMode === 'rivers'
  landPolygons: Point[][]; // islands when waterMode === 'archipelago'
  starterStations: {
    name: string;
    type: StationType;
    x: number;
    y: number;
  }[];
  candidateSpawns: {
    name: string;
    x: number;
    y: number;
    preferredTypes?: StationType[];
  }[];
}

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 780;
export const CYCLE_DURATION_SEC = 60;
export const CONGESTION_LIMIT_SEC = 35;

export const LINE_PALETTE = [
  { id: 'line-0', name: 'Crimson Line', colorLight: '#D63031', colorDark: '#F25555' },
  { id: 'line-1', name: 'Cobalt Line', colorLight: '#1F6FEB', colorDark: '#4D96FF' },
  { id: 'line-2', name: 'Emerald Line', colorLight: '#15805B', colorDark: '#26BD85' },
  { id: 'line-3', name: 'Amber Line', colorLight: '#D97706', colorDark: '#F59E0B' },
  { id: 'line-4', name: 'Violet Line', colorLight: '#7C3AED', colorDark: '#A78BFA' },
] as const;

export const STATION_TYPE_LABELS: Record<StationType, string> = {
  circle: 'Residential',
  triangle: 'Commercial',
  square: 'Tech / Industrial',
  diamond: 'Financial District',
  star: 'Cultural / Airport',
};
