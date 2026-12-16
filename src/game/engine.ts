import { MetroAudio } from './audio';
import {
  analyzeWaterCrossings,
  buildOctilinearPolyline,
  buildTransitGraph,
  canonicalSegmentKey,
  distancePointToPolyline,
  findBestRoute,
  rebuildAllLineSegments,
  RouteDecision,
  samplePolyline,
  stepsAlongLineInDirection,
  TransitGraph,
} from './routing';
import { isPointInWater, SCENARIOS } from './scenarios';
import {
  ActiveCityEvent,
  ActiveDraft,
  ActiveTool,
  CONGESTION_LIMIT_SEC,
  CYCLE_DURATION_SEC,
  DraftOption,
  DraftUpgradeId,
  GameScreenState,
  HUDState,
  Inventory,
  LINE_PALETTE,
  MetroLine,
  MilestoneToast,
  Passenger,
  Point,
  PostGameReport,
  RushPhase,
  ScenarioDefinition,
  ScenarioId,
  SelectedStationInfo,
  SimulationSpeed,
  Station,
  StationType,
  Train,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';

export interface DragState {
  kind:
    | 'none'
    | 'draw_line'
    | 'insert_segment'
    | 'move_train'
    | 'dock_train'
    | 'dock_carriage'
    | 'dock_hub'
    | 'dock_express';
  lineId?: string;
  fromStationId?: string;
  fromEnd?: 'start' | 'end';
  segmentIndex?: number;
  trainId?: string;
  startWorld?: Point;
  hasMoved?: boolean;
  pointerWorld: Point;
  hoveredStationId: string | null;
  hoveredLineId: string | null;
  hoveredSegmentIndex: number | null;
  hoveredTrainId: string | null;
  previewValid: boolean;
  previewMessage: string;
  previewBridgesDelta: number;
  previewWillLoop: boolean;
  snapPoint?: { x: number; y: number; angle: number };
  snapT?: number;
  recallToDepot?: boolean;
}

export interface DeliveryEffect {
  x: number;
  y: number;
  color: string;
  life: number; // 0..1
  label?: string;
  isHubPulse?: boolean;
}

export interface StoredRecord {
  bestDelivered: number;
  bestEfficiency: number;
  bestWeeks: number;
}

interface MilestoneDef {
  target: number;
  title: string;
  rewardLabel: string;
  apply: (inv: Inventory) => void;
}

const MILESTONES: MilestoneDef[] = [
  {
    target: 50,
    title: 'Commuter Trust Award',
    rewardLabel: '+1 High-Capacity Carriage',
    apply: (inv) => {
      inv.carriagesAvailable += 1;
    },
  },
  {
    target: 120,
    title: 'Metropolitan Hub Grant',
    rewardLabel: '+1 Interchange Hub Upgrade',
    apply: (inv) => {
      inv.hubUpgradesAvailable += 1;
    },
  },
  {
    target: 220,
    title: 'High-Speed Rail Bond',
    rewardLabel: '+1 Express Track Segment',
    apply: (inv) => {
      inv.expressTokensAvailable += 1;
    },
  },
  {
    target: 350,
    title: 'Grand Ring Charter',
    rewardLabel: '+1 Loop Permit & +1 Locomotive',
    apply: (inv) => {
      inv.loopPermitsAvailable += 1;
      inv.trainsAvailable += 1;
    },
  },
];

const RECORDS_STORAGE_KEY = 'metro_architect_records_v1';
const ACTIVE_SESSION_STORAGE_KEY = 'metro_architect_active_session_v1';

export interface SavedSessionSummary {
  scenarioId: ScenarioId;
  scenarioName: string;
  week: number;
  passengersDelivered: number;
  efficiency: number;
  savedAt: number;
}

interface SerializedSessionSnapshot {
  version: 1;
  savedAt: number;
  screen: 'PLAYING' | 'DRAFT_MODAL';
  scenarioId: ScenarioId;
  prePauseSpeed: 1 | 2.5;
  simTime: number;
  cycleTimer: number;
  week: number;
  midWeekSpawnDone: boolean;
  spawnCandidateIndex: number;
  passengerSpawnAcc: number;
  draftPairRotation: number;
  nextMilestoneIdx: number;
  eventCooldownSec: number;
  nextId: number;
  passengersDelivered: number;
  commuteDurationSum: number;
  commuteDurationCount: number;
  efficiency: number;
  peakEfficiency: number;
  currentCleanStreakSec: number;
  longestCleanStreakSec: number;
  inventory: Inventory;
  activeEvent: ActiveCityEvent | null;
  activeDraft: ActiveDraft | null;
  stations: Station[];
  lines: {
    id: string;
    stationIds: string[];
    isLoop: boolean;
    expressKeys: string[];
    totalDelivered: number;
    utilization: number;
  }[];
  trains: Omit<Train, 'trailPositions'>[];
}

export function getSavedSessionSummary(): SavedSessionSummary | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as Partial<SerializedSessionSnapshot>;
    if (
      snap.version !== 1 ||
      !snap.scenarioId ||
      !SCENARIOS[snap.scenarioId] ||
      !Array.isArray(snap.stations) ||
      snap.stations.length === 0
    ) {
      return null;
    }
    return {
      scenarioId: snap.scenarioId,
      scenarioName: SCENARIOS[snap.scenarioId].name,
      week: typeof snap.week === 'number' && Number.isFinite(snap.week) ? snap.week : 1,
      passengersDelivered:
        typeof snap.passengersDelivered === 'number' && Number.isFinite(snap.passengersDelivered)
          ? snap.passengersDelivered
          : 0,
      efficiency:
        typeof snap.efficiency === 'number' && Number.isFinite(snap.efficiency)
          ? Math.round(snap.efficiency)
          : 100,
      savedAt: typeof snap.savedAt === 'number' ? snap.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadScenarioRecords(): Record<ScenarioId, StoredRecord> {
  const zero = (): StoredRecord => ({ bestDelivered: 0, bestEfficiency: 0, bestWeeks: 0 });
  const empty: Record<ScenarioId, StoredRecord> = {
    riverdale: zero(),
    archipelago: zero(),
    rush_hour: zero(),
    twin_canals: zero(),
    crescent_bay: zero(),
    metroplex: zero(),
  };
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<ScenarioId, StoredRecord>>;
    return {
      riverdale: parsed.riverdale ?? zero(),
      archipelago: parsed.archipelago ?? zero(),
      rush_hour: parsed.rush_hour ?? zero(),
      twin_canals: parsed.twin_canals ?? zero(),
      crescent_bay: parsed.crescent_bay ?? zero(),
      metroplex: parsed.metroplex ?? zero(),
    };
  } catch {
    return empty;
  }
}

function saveScenarioRecord(
  scenarioId: ScenarioId,
  delivered: number,
  efficiency: number,
  weeks: number
): boolean {
  const records = loadScenarioRecords();
  const prev = records[scenarioId] ?? { bestDelivered: 0, bestEfficiency: 0, bestWeeks: 0 };
  const isNewBest = delivered > prev.bestDelivered;
  records[scenarioId] = {
    bestDelivered: Math.max(prev.bestDelivered, delivered),
    bestEfficiency: Math.max(prev.bestEfficiency, efficiency),
    bestWeeks: Math.max(prev.bestWeeks, weeks),
  };
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
  return isNewBest;
}

export class MetroEngine {
  public screen: GameScreenState = 'TITLE_MENU';
  public scenarioId: ScenarioId = 'riverdale';
  public scenario: ScenarioDefinition = SCENARIOS.riverdale;

  public speed: SimulationSpeed = 1;
  public prePauseSpeed: 1 | 2.5 = 1;

  public simTime = 0;
  public cycleTimer = 0;
  public week = 1;
  public midWeekSpawnDone = false;

  public stations: Station[] = [];
  public stationMap = new Map<string, Station>();
  public lines: MetroLine[] = [];
  public trains: Train[] = [];
  public effects: DeliveryEffect[] = [];

  public inventory: Inventory = {
    linesUnlocked: 3,
    trainsAvailable: 3,
    carriagesAvailable: 0,
    bridgesTotal: 3,
    bridgesUsed: 0,
    hubUpgradesAvailable: 0,
    expressTokensAvailable: 0,
    loopPermitsAvailable: 0,
  };

  public activeTool: ActiveTool = { kind: 'line', lineId: LINE_PALETTE[0].id };
  public heatmapEnabled = false;
  public activeDraft: ActiveDraft | null = null;
  public postGameReport: PostGameReport | null = null;
  public statusHint = 'Drag from station to station to build your first metro line.';

  // Exciting dynamic gameplay features
  public activeEvent: ActiveCityEvent | null = null;
  public milestoneToast: MilestoneToast | null = null;
  public selectedStationId: string | null = null;
  private nextMilestoneIdx = 0;
  private eventCooldownSec = 38;

  // Analytics
  public passengersDelivered = 0;
  public commuteDurationSum = 0;
  public commuteDurationCount = 0;
  public efficiency = 100;
  public peakEfficiency = 100;
  public currentCleanStreakSec = 0;
  public longestCleanStreakSec = 0;
  public rushPhase: RushPhase = 'balanced';
  public rushWaveLabel = 'Balanced Demand';

  // Internal counters, route cache, prebuilt graph & hover state
  private nextId = 1;
  private spawnCandidateIndex = 0;
  private passengerSpawnAcc = 0;
  private draftPairRotation = 0;
  private hudEmitAcc = 0;
  private autoSaveAcc = 0;
  private lastChainCommitMs = 0;
  private routeCache = new Map<string, RouteDecision>();
  private transitGraph: TransitGraph = new Map();
  private segmentBridgeCache = new Map<string, number>();
  private hoverWorld: Point = { x: -999, y: -999 };
  public hoveredStationId: string | null = null;
  public hoveredSegment: { lineId: string; segmentIndex: number } | null = null;
  public hoveredTrainId: string | null = null;
  public hoveredEndpoint: { lineId: string; end: 'start' | 'end' } | null = null;
  public cursorStyle: 'default' | 'grab' | 'grabbing' | 'pointer' | 'crosshair' = 'default';

  public drag: DragState = {
    kind: 'none',
    pointerWorld: { x: 0, y: 0 },
    hoveredStationId: null,
    hoveredLineId: null,
    hoveredSegmentIndex: null,
    hoveredTrainId: null,
    previewValid: true,
    previewMessage: '',
    previewBridgesDelta: 0,
    previewWillLoop: false,
  };

  public readonly audio = new MetroAudio();
  private onHUDUpdate: (hud: HUDState) => void;

  constructor(onHUDUpdate: (hud: HUDState) => void) {
    this.onHUDUpdate = onHUDUpdate;
    this.initTitlePreview('riverdale');
  }

  private uid(prefix: string): string {
    return `${prefix}-${this.nextId++}`;
  }

  private invalidateRouteCache(): void {
    this.routeCache.clear();
  }

  private pushEffect(fx: DeliveryEffect): void {
    if (!Number.isFinite(fx.x) || !Number.isFinite(fx.y)) return;
    if (this.effects.length >= 45) {
      this.effects.shift();
    }
    this.effects.push(fx);
  }

  private getCachedRoute(
    stationId: string,
    destType: StationType,
    maxTransfers: number
  ): RouteDecision {
    const key = `${stationId}|${destType}|${maxTransfers}`;
    const cached = this.routeCache.get(key);
    if (cached) return cached;
    if (this.routeCache.size > 4000) {
      this.routeCache.clear();
    }
    const res = findBestRoute(
      stationId,
      destType,
      maxTransfers,
      this.lines,
      this.stationMap,
      this.transitGraph
    );
    this.routeCache.set(key, res);
    return res;
  }

  public saveSessionSnapshot(): void {
    if (this.screen !== 'PLAYING' && this.screen !== 'DRAFT_MODAL') return;
    try {
      const snapshot: SerializedSessionSnapshot = {
        version: 1,
        savedAt: Date.now(),
        screen: this.screen,
        scenarioId: this.scenarioId,
        prePauseSpeed: this.prePauseSpeed,
        simTime: this.simTime,
        cycleTimer: this.cycleTimer,
        week: this.week,
        midWeekSpawnDone: this.midWeekSpawnDone,
        spawnCandidateIndex: this.spawnCandidateIndex,
        passengerSpawnAcc: this.passengerSpawnAcc,
        draftPairRotation: this.draftPairRotation,
        nextMilestoneIdx: this.nextMilestoneIdx,
        eventCooldownSec: this.eventCooldownSec,
        nextId: this.nextId,
        passengersDelivered: this.passengersDelivered,
        commuteDurationSum: this.commuteDurationSum,
        commuteDurationCount: this.commuteDurationCount,
        efficiency: this.efficiency,
        peakEfficiency: this.peakEfficiency,
        currentCleanStreakSec: this.currentCleanStreakSec,
        longestCleanStreakSec: this.longestCleanStreakSec,
        inventory: { ...this.inventory },
        activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
        activeDraft: this.activeDraft,
        stations: this.stations.map((s) => ({
          ...s,
          waiting: s.waiting.slice(0, 24).map((p) => ({ ...p })),
        })),
        lines: this.lines.map((l) => ({
          id: l.id,
          stationIds: [...l.stationIds],
          isLoop: l.isLoop,
          expressKeys: [...l.expressKeys],
          totalDelivered: l.totalDelivered,
          utilization: l.utilization,
        })),
        trains: this.trains.map(({ trailPositions: _omit, ...rest }) => ({
          ...rest,
          passengers: rest.passengers.map((p) => ({ ...p })),
        })),
      };
      localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota or private-mode errors
    }
  }

  public clearSavedSession(): void {
    try {
      localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  public tryAutoRestoreRecentSession(maxAgeMs = 15 * 60 * 1000): boolean {
    const summary = getSavedSessionSummary();
    if (!summary) return false;
    if (Date.now() - summary.savedAt > maxAgeMs) return false;
    return this.restoreSavedSession();
  }

  public restoreSavedSession(): boolean {
    try {
      const raw = localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
      if (!raw) return false;
      const snap = JSON.parse(raw) as Partial<SerializedSessionSnapshot>;
      if (
        snap.version !== 1 ||
        !snap.scenarioId ||
        !SCENARIOS[snap.scenarioId] ||
        !Array.isArray(snap.stations) ||
        snap.stations.length === 0
      ) {
        return false;
      }

      this.scenarioId = snap.scenarioId;
      this.scenario = SCENARIOS[snap.scenarioId];
      this.resetWorldState(snap.scenarioId);

      this.simTime = Number.isFinite(snap.simTime) ? snap.simTime! : 0;
      this.cycleTimer = Number.isFinite(snap.cycleTimer) ? snap.cycleTimer! : 0;
      this.week = Number.isFinite(snap.week) && snap.week! >= 1 ? snap.week! : 1;
      this.midWeekSpawnDone = !!snap.midWeekSpawnDone;
      this.spawnCandidateIndex = Number.isFinite(snap.spawnCandidateIndex)
        ? snap.spawnCandidateIndex!
        : 0;
      this.passengerSpawnAcc = Number.isFinite(snap.passengerSpawnAcc) ? snap.passengerSpawnAcc! : 0;
      this.draftPairRotation = Number.isFinite(snap.draftPairRotation) ? snap.draftPairRotation! : 0;
      this.nextMilestoneIdx = Number.isFinite(snap.nextMilestoneIdx) ? snap.nextMilestoneIdx! : 0;
      this.eventCooldownSec = Number.isFinite(snap.eventCooldownSec) ? snap.eventCooldownSec! : 30;
      this.nextId = Number.isFinite(snap.nextId) && snap.nextId! > 1 ? snap.nextId! : 1000;

      this.passengersDelivered = Number.isFinite(snap.passengersDelivered)
        ? snap.passengersDelivered!
        : 0;
      this.commuteDurationSum = Number.isFinite(snap.commuteDurationSum)
        ? snap.commuteDurationSum!
        : 0;
      this.commuteDurationCount = Number.isFinite(snap.commuteDurationCount)
        ? snap.commuteDurationCount!
        : 0;
      this.efficiency = Number.isFinite(snap.efficiency) ? snap.efficiency! : 100;
      this.peakEfficiency = Number.isFinite(snap.peakEfficiency) ? snap.peakEfficiency! : 100;
      this.currentCleanStreakSec = Number.isFinite(snap.currentCleanStreakSec)
        ? snap.currentCleanStreakSec!
        : 0;
      this.longestCleanStreakSec = Number.isFinite(snap.longestCleanStreakSec)
        ? snap.longestCleanStreakSec!
        : 0;
      this.prePauseSpeed = snap.prePauseSpeed === 2.5 ? 2.5 : 1;

      if (snap.inventory) {
        this.inventory = {
          linesUnlocked: Math.max(1, Math.min(LINE_PALETTE.length, snap.inventory.linesUnlocked ?? 3)),
          trainsAvailable: Math.max(0, snap.inventory.trainsAvailable ?? 0),
          carriagesAvailable: Math.max(0, snap.inventory.carriagesAvailable ?? 0),
          bridgesTotal: Math.max(0, snap.inventory.bridgesTotal ?? this.scenario.startingBridges),
          bridgesUsed: 0,
          hubUpgradesAvailable: Math.max(0, snap.inventory.hubUpgradesAvailable ?? 0),
          expressTokensAvailable: Math.max(0, snap.inventory.expressTokensAvailable ?? 0),
          loopPermitsAvailable: Math.max(0, snap.inventory.loopPermitsAvailable ?? 0),
        };
      }

      // Restore stations strictly
      this.stations = [];
      this.stationMap.clear();
      for (const s of snap.stations) {
        if (!s || typeof s.id !== 'string' || !Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
        const cleanSt: Station = {
          id: s.id,
          name: typeof s.name === 'string' ? s.name : 'Station',
          type: s.type,
          x: s.x,
          y: s.y,
          isHub: !!s.isHub,
          capacity: s.isHub ? 12 : 6,
          waiting: Array.isArray(s.waiting) ? s.waiting.slice(0, 24) : [],
          congestionTimer: Number.isFinite(s.congestionTimer) ? Math.max(0, s.congestionTimer) : 0,
          maxCongestionReached: Number.isFinite(s.maxCongestionReached) ? s.maxCongestionReached : 0,
          totalBoarded: Number.isFinite(s.totalBoarded) ? s.totalBoarded : 0,
          totalDeliveredHere: Number.isFinite(s.totalDeliveredHere) ? s.totalDeliveredHere : 0,
          waitTimeSum: Number.isFinite(s.waitTimeSum) ? s.waitTimeSum : 0,
          waitTimeCount: Number.isFinite(s.waitTimeCount) ? s.waitTimeCount : 0,
          spawnAnim: 1,
          hubAnim: 0,
          highDensity: !!s.highDensity,
        };
        this.stations.push(cleanSt);
        this.stationMap.set(cleanSt.id, cleanSt);
      }

      if (this.stations.length === 0) {
        this.initTitlePreview(this.scenarioId);
        return false;
      }

      // Restore lines
      if (Array.isArray(snap.lines)) {
        for (const savedLine of snap.lines) {
          const line = this.lines.find((l) => l.id === savedLine.id);
          if (!line) continue;
          const validIds = Array.isArray(savedLine.stationIds)
            ? savedLine.stationIds.filter((id) => this.stationMap.has(id))
            : [];
          line.stationIds = validIds;
          line.isLoop = !!savedLine.isLoop && validIds.length >= 3;
          line.expressKeys = Array.isArray(savedLine.expressKeys) ? [...savedLine.expressKeys] : [];
          line.totalDelivered = Number.isFinite(savedLine.totalDelivered) ? savedLine.totalDelivered : 0;
          line.utilization = Number.isFinite(savedLine.utilization) ? savedLine.utilization : 0;
        }
      }

      // Restore trains
      this.trains = [];
      if (Array.isArray(snap.trains)) {
        for (const t of snap.trains) {
          if (!t || typeof t.id !== 'string' || typeof t.lineId !== 'string') continue;
          this.trains.push({
            id: t.id,
            lineId: t.lineId,
            segmentIndex: Number.isFinite(t.segmentIndex) ? t.segmentIndex : 0,
            t: Number.isFinite(t.t) ? t.t : 0.5,
            direction: t.direction === -1 ? -1 : 1,
            carriages: Math.max(0, Math.min(3, Math.floor(t.carriages ?? 0))),
            passengers: Array.isArray(t.passengers) ? t.passengers : [],
            dwellTimer: Number.isFinite(t.dwellTimer) ? t.dwellTimer : 0,
            dwellStationId:
              typeof t.dwellStationId === 'string' && this.stationMap.has(t.dwellStationId)
                ? t.dwellStationId
                : null,
            actionCooldown: Number.isFinite(t.actionCooldown) ? t.actionCooldown : 0,
            x: Number.isFinite(t.x) ? t.x : 0,
            y: Number.isFinite(t.y) ? t.y : 0,
            angle: Number.isFinite(t.angle) ? t.angle : 0,
            trailPositions: [],
          });
        }
      }

      this.activeEvent = snap.activeEvent ?? null;
      this.activeDraft = snap.screen === 'DRAFT_MODAL' && snap.activeDraft ? snap.activeDraft : null;
      this.screen = this.activeDraft ? 'DRAFT_MODAL' : 'PLAYING';
      this.speed = 0; // Restore paused in Planning Mode so the player never loses a second
      this.rebuildSegments();
      this.statusHint = 'Network restored in Planning Mode — press Space when ready to resume.';
      this.emitHUD();
      return true;
    } catch {
      this.clearSavedSession();
      return false;
    }
  }

  public cancelDrag(): void {
    this.drag.kind = 'none';
    this.drag.recallToDepot = false;
    this.drag.snapPoint = undefined;
    this.drag.snapT = undefined;
    this.cursorStyle = 'default';
  }

  /** Serene live background metro preview on Title Menu */
  public initTitlePreview(scenarioId: ScenarioId): void {
    const safeId: ScenarioId = SCENARIOS[scenarioId] ? scenarioId : 'riverdale';
    this.scenarioId = safeId;
    this.scenario = SCENARIOS[safeId];
    this.screen = 'TITLE_MENU';
    this.resetWorldState(safeId);

    for (let i = 0; i < 4; i++) {
      this.spawnNextDistrict(true);
    }

    if (this.stations.length >= 6) {
      this.lines[0].stationIds = [this.stations[0].id, this.stations[1].id, this.stations[4].id];
      this.lines[1].stationIds = [
        this.stations[3].id,
        this.stations[1].id,
        this.stations[2].id,
        this.stations[5].id,
      ];
      // Showcase a prominent Interchange Hub in the title preview!
      this.stations[1].isHub = true;
      this.stations[1].capacity = 12;
      this.rebuildSegments();
      this.deployTrainOnLine(this.lines[0].id, 0, true);
      this.deployTrainOnLine(this.lines[1].id, 1, true);
    }
    this.speed = 1;
    this.emitHUD();
  }

  public startGame(scenarioId: ScenarioId): void {
    const safeId: ScenarioId = SCENARIOS[scenarioId] ? scenarioId : 'riverdale';
    this.scenarioId = safeId;
    this.scenario = SCENARIOS[safeId];
    this.screen = 'PLAYING';
    this.resetWorldState(safeId);
    this.speed = 1;
    this.prePauseSpeed = 1;

    if (this.inventory.hubUpgradesAvailable > 0) {
      this.statusHint =
        'Drag across stations to draw lines · You have 1 Hub Upgrade ready in the dock!';
    } else if (this.inventory.loopPermitsAvailable > 0) {
      this.statusHint =
        'Drag across stations to draw lines · You have 1 Loop Permit ready to close a ring line!';
    } else {
      this.statusHint =
        'Drag across stations in one stroke to build a line · Press Space anytime to pause & plan.';
    }
    this.audio.playDraftChime();
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  public returnToTitle(): void {
    this.cancelDrag();
    this.selectedStationId = null;
    this.clearSavedSession();
    this.initTitlePreview(this.scenarioId);
  }

  private resetWorldState(scenarioId: ScenarioId): void {
    const def = SCENARIOS[scenarioId] ?? SCENARIOS.riverdale;
    this.scenario = def;
    this.simTime = 0;
    this.cycleTimer = 0;
    this.week = 1;
    this.midWeekSpawnDone = false;
    this.spawnCandidateIndex = 0;
    this.passengerSpawnAcc = 0;
    this.draftPairRotation = 0;
    this.nextMilestoneIdx = 0;
    this.eventCooldownSec = 42;
    this.autoSaveAcc = 0;
    this.lastChainCommitMs = 0;
    this.activeEvent = null;
    this.milestoneToast = null;
    this.selectedStationId = null;
    this.routeCache.clear();
    this.transitGraph.clear();
    this.segmentBridgeCache.clear();

    this.stations = [];
    this.stationMap.clear();
    this.trains = [];
    this.effects = [];
    this.activeDraft = null;
    this.postGameReport = null;

    this.passengersDelivered = 0;
    this.commuteDurationSum = 0;
    this.commuteDurationCount = 0;
    this.efficiency = 100;
    this.peakEfficiency = 100;
    this.currentCleanStreakSec = 0;
    this.longestCleanStreakSec = 0;
    this.rushPhase = 'balanced';
    this.rushWaveLabel = scenarioId === 'rush_hour' ? 'Morning Surge' : 'Balanced Demand';

    this.inventory = {
      linesUnlocked: def.startingLines,
      trainsAvailable: def.startingTrains,
      carriagesAvailable: def.startingCarriages ?? 0,
      bridgesTotal: def.startingBridges,
      bridgesUsed: 0,
      hubUpgradesAvailable: def.startingHubs ?? 0,
      expressTokensAvailable: 0,
      loopPermitsAvailable: def.startingLoops ?? 0,
    };

    this.lines = LINE_PALETTE.map((p, index) => ({
      id: p.id,
      index,
      name: p.name,
      colorLight: p.colorLight,
      colorDark: p.colorDark,
      stationIds: [],
      isLoop: false,
      segments: [],
      expressKeys: [],
      totalDelivered: 0,
      utilization: 0,
    }));

    this.activeTool = { kind: 'line', lineId: LINE_PALETTE[0].id };
    this.cancelDrag();

    for (const s of def.starterStations) {
      const station: Station = {
        id: this.uid('st'),
        name: s.name,
        type: s.type,
        x: s.x,
        y: s.y,
        isHub: false,
        capacity: 6,
        waiting: [],
        congestionTimer: 0,
        maxCongestionReached: 0,
        totalBoarded: 0,
        totalDeliveredHere: 0,
        waitTimeSum: 0,
        waitTimeCount: 0,
        spawnAnim: 1,
        hubAnim: 0,
        highDensity: false,
      };
      this.stations.push(station);
      this.stationMap.set(station.id, station);
    }

    for (const st of this.stations) {
      this.spawnPassengerAtStation(st);
    }
  }

  public setSpeed(newSpeed: SimulationSpeed): void {
    if (this.screen !== 'PLAYING') return;
    const wasPaused = this.speed === 0;
    this.speed = newSpeed;
    if (newSpeed !== 0) {
      this.prePauseSpeed = newSpeed;
    }
    this.audio.playPauseToggle((newSpeed === 0) !== wasPaused ? newSpeed === 0 : false);
    this.emitHUD();
  }

  public togglePause(): void {
    if (this.screen !== 'PLAYING') return;
    if (this.speed === 0) this.setSpeed(this.prePauseSpeed);
    else this.setSpeed(0);
  }

  public toggleHeatmap(): void {
    this.heatmapEnabled = !this.heatmapEnabled;
    this.audio.playPauseToggle(this.heatmapEnabled);
    this.emitHUD();
  }

  public clearSelectedStation(): void {
    this.selectedStationId = null;
    this.emitHUD();
  }

  public selectTool(tool: ActiveTool): void {
    if (tool.kind === 'line') {
      const line = this.lines.find((l) => l.id === tool.lineId);
      if (!line || line.index >= this.inventory.linesUnlocked) return;
      this.activeTool = tool;
      this.statusHint = `Editing ${line.name} · Sweep across stations to connect, right-click to snip.`;
    } else if (tool.kind === 'place_train') {
      if (this.inventory.trainsAvailable <= 0) return;
      this.activeTool = tool;
      this.statusHint = 'Click or drag onto any active metro line to deploy a locomotive.';
    } else if (tool.kind === 'place_carriage') {
      if (this.inventory.carriagesAvailable <= 0) return;
      this.activeTool = tool;
      this.statusHint = 'Click or drag onto a train or line to couple a +6 High-Capacity Carriage.';
    } else if (tool.kind === 'place_hub') {
      if (this.inventory.hubUpgradesAvailable <= 0) return;
      this.activeTool = tool;
      this.statusHint = 'Click or drag onto any highlighted station to build an Interchange Hub (12 cap · 2× boarding).';
    } else if (tool.kind === 'place_express') {
      if (this.inventory.expressTokensAvailable <= 0) return;
      this.activeTool = tool;
      this.statusHint = 'Click or drag onto any track segment to convert it to 2× Express Track.';
    } else if (tool.kind === 'snip') {
      this.activeTool = tool;
      this.statusHint = 'Click any track segment to snip it and immediately refund its bridge.';
    }
    this.emitHUD();
  }

  public clearLine(lineId: string): void {
    if (this.screen !== 'PLAYING') return;
    const line = this.lines.find((l) => l.id === lineId);
    if (!line || line.stationIds.length === 0) return;

    const lineTrains = this.trains.filter((t) => t.lineId === lineId);
    for (const tr of lineTrains) {
      this.disembarkAllTrainPassengers(tr);
      this.inventory.trainsAvailable += 1;
      this.inventory.carriagesAvailable += tr.carriages;
    }
    this.trains = this.trains.filter((t) => t.lineId !== lineId);

    if (line.isLoop) {
      this.inventory.loopPermitsAvailable += 1;
      line.isLoop = false;
    }

    if (line.expressKeys.length > 0) {
      this.inventory.expressTokensAvailable += line.expressKeys.length;
      line.expressKeys = [];
    }

    line.stationIds = [];
    this.rebuildSegments();
    this.audio.playLineSnip();
    this.statusHint = `Cleared ${line.name} — trains, upgrades, and bridges refunded.`;
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  private disembarkAllTrainPassengers(train: Train): void {
    if (train.passengers.length === 0) return;
    const line = this.lines.find((l) => l.id === train.lineId);
    let fallback: Station | undefined;
    if (line && line.stationIds.length > 0) {
      let bestDist = Infinity;
      for (const sid of line.stationIds) {
        const s = this.stationMap.get(sid);
        if (!s) continue;
        const d = Math.hypot(s.x - train.x, s.y - train.y);
        if (d < bestDist) {
          bestDist = d;
          fallback = s;
        }
      }
    }
    for (const p of train.passengers) {
      const target = fallback ?? this.stationMap.get(p.originStationId);
      if (target && target.type !== p.destType && target.waiting.length < 24) {
        target.waiting.push(p);
      }
    }
    train.passengers = [];
  }

  public rebuildSegments(): void {
    this.invalidateRouteCache();
    this.inventory.bridgesUsed = rebuildAllLineSegments(
      this.lines,
      this.stationMap,
      this.scenario
    );
    this.transitGraph = buildTransitGraph(this.lines);

    // Sanitize all trains so complex topology edits can NEVER leave orphaned or NaN trains
    for (let i = this.trains.length - 1; i >= 0; i--) {
      const tr = this.trains[i];
      const line = this.lines.find((l) => l.id === tr.lineId);
      if (!line || line.segments.length === 0) {
        // Auto-recall train cleanly if its line was emptied
        this.disembarkAllTrainPassengers(tr);
        this.inventory.trainsAvailable += 1;
        this.inventory.carriagesAvailable += tr.carriages;
        this.trains.splice(i, 1);
        continue;
      }

      if (tr.dwellStationId && (!this.stationMap.has(tr.dwellStationId) || !line.stationIds.includes(tr.dwellStationId))) {
        tr.dwellStationId = null;
        tr.dwellTimer = 0;
        tr.actionCooldown = 0;
      }

      if (!Number.isFinite(tr.segmentIndex) || tr.segmentIndex < 0) tr.segmentIndex = 0;
      if (tr.segmentIndex >= line.segments.length) {
        tr.segmentIndex = line.segments.length - 1;
        tr.t = 0.5;
      }
      if (!Number.isFinite(tr.t)) tr.t = 0.5;
      tr.t = Math.max(0, Math.min(1, tr.t));

      const seg = line.segments[tr.segmentIndex];
      if (!seg || seg.points.length < 2) continue;
      const pos = samplePolyline(seg.points, seg.cumLengths, seg.totalLength, tr.t);
      if (Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.angle)) {
        tr.x = pos.x;
        tr.y = pos.y;
        tr.angle = pos.angle + (tr.direction === -1 ? Math.PI : 0);
      }

      if (tr.trailPositions.length > 0) {
        tr.trailPositions = tr.trailPositions.filter(
          (pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.angle)
        );
      }
    }
  }

  private getSegmentBridgeCount(idA: string, idB: string): number {
    if (idA === idB) return 0;
    const key = canonicalSegmentKey(idA, idB);
    const cached = this.segmentBridgeCache.get(key);
    if (cached !== undefined) return cached;
    const sA = this.stationMap.get(idA);
    const sB = this.stationMap.get(idB);
    if (!sA || !sB) return 0;
    const poly = buildOctilinearPolyline(sA, sB, 0, sA.id > sB.id);
    const count = analyzeWaterCrossings(
      poly.points,
      poly.cumLengths,
      poly.totalLength,
      this.scenario
    ).length;
    this.segmentBridgeCache.set(key, count);
    return count;
  }

  private estimateBridgesForLineMutation(
    lineId: string,
    newStationIds: string[],
    newIsLoop: boolean
  ): number {
    const line = this.lines.find((l) => l.id === lineId);
    if (!line) return 0;

    let oldBridges = 0;
    for (const seg of line.segments) oldBridges += seg.bridgesRequired;

    let newBridges = 0;
    if (newStationIds.length >= 2) {
      const count = newIsLoop ? newStationIds.length : newStationIds.length - 1;
      for (let i = 0; i < count; i++) {
        newBridges += this.getSegmentBridgeCount(
          newStationIds[i],
          newStationIds[(i + 1) % newStationIds.length]
        );
      }
    }
    return newBridges - oldBridges;
  }

  // ==================== SIMULATION LOOP ====================

  public update(realDt: number): void {
    const dt = Number.isFinite(realDt) ? Math.min(0.05, Math.max(0, realDt)) : 0.016;

    // Smooth UI/Canvas animations even while paused
    for (const st of this.stations) {
      if (st.spawnAnim < 1) st.spawnAnim = Math.min(1, st.spawnAnim + dt * 3.2);
      if (st.hubAnim > 0) st.hubAnim = Math.max(0, st.hubAnim - dt * 1.15);
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].life -= dt * (this.effects[i].isHubPulse ? 0.9 : 1.5);
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
    if (this.milestoneToast) {
      this.milestoneToast.remainingSec -= dt;
      if (this.milestoneToast.remainingSec <= 0) {
        this.milestoneToast = null;
      }
    }

    if (this.screen === 'DRAFT_MODAL' || this.screen === 'GAME_OVER') {
      return;
    }

    const simDt = dt * (this.screen === 'TITLE_MENU' ? 0.85 : this.speed);
    if (simDt <= 0) {
      this.hudEmitAcc += dt;
      if (this.hudEmitAcc >= 0.14) {
        this.hudEmitAcc = 0;
        this.emitHUD();
      }
      return;
    }

    this.simTime += simDt;

    if (this.screen === 'PLAYING') {
      this.cycleTimer += simDt;

      // Mid-week 1 extra district spawn so routing gets interesting right away
      if (this.week === 1 && !this.midWeekSpawnDone && this.cycleTimer >= 26) {
        this.midWeekSpawnDone = true;
        this.spawnNextDistrict(false);
      }

      // Weekly 60-second cycle completion
      if (this.cycleTimer >= CYCLE_DURATION_SEC) {
        this.cycleTimer -= CYCLE_DURATION_SEC;
        const completedWeek = this.week;
        this.week += 1;
        this.spawnNextDistrict(false);
        this.openWeeklyDraft(completedWeek);
        return;
      }

      this.updateCityEvents(simDt);
    }

    this.updateRushPhase();
    this.updatePassengerSpawning(simDt);
    this.updateTrains(simDt);
    this.updateStationCongestion(simDt);
    this.updateAnalytics(simDt);

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.1) {
      this.hudEmitAcc = 0;
      this.emitHUD();
    }

    if (this.screen === 'PLAYING') {
      this.autoSaveAcc += dt;
      if (this.autoSaveAcc >= 3.0) {
        this.autoSaveAcc = 0;
        this.saveSessionSnapshot();
      }
    }
  }

  private updateCityEvents(simDt: number): void {
    if (this.activeEvent) {
      this.activeEvent.remainingSec -= simDt;
      if (this.activeEvent.remainingSec <= 0) {
        this.activeEvent = null;
        this.eventCooldownSec = 36 + Math.random() * 14;
      }
      return;
    }

    if (this.week < 2 || this.stations.length < 5) return;
    this.eventCooldownSec -= simDt;
    if (this.eventCooldownSec <= 0) {
      const candidates = this.stations.filter(
        (s) => s.type === 'diamond' || s.type === 'star' || s.type === 'triangle' || s.type === 'square'
      );
      if (candidates.length === 0) {
        this.eventCooldownSec = 25;
        return;
      }
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const titleMap: Record<StationType, string> = {
        diamond: `Market Surge at ${chosen.name}`,
        star: `Cultural Gala at ${chosen.name}`,
        triangle: `Shopping Peak at ${chosen.name}`,
        square: `Tech Shift Change at ${chosen.name}`,
        circle: `Evening Commute to ${chosen.name}`,
      };
      this.activeEvent = {
        title: titleMap[chosen.type],
        targetType: chosen.type,
        targetStationId: chosen.id,
        durationSec: 22,
        remainingSec: 22,
      };
      this.statusHint = `City Event: ${this.activeEvent.title} — elevated commuter demand for 22s.`;
      this.emitHUD();
    }
  }

  private checkMilestones(): void {
    if (this.screen !== 'PLAYING') return;
    while (
      this.nextMilestoneIdx < MILESTONES.length &&
      this.passengersDelivered >= MILESTONES[this.nextMilestoneIdx].target
    ) {
      const m = MILESTONES[this.nextMilestoneIdx++];
      m.apply(this.inventory);
      this.milestoneToast = {
        title: `${m.target} Delivered — ${m.title}`,
        reward: m.rewardLabel,
        remainingSec: 5.5,
      };
      this.statusHint = `Milestone reached! Earned ${m.rewardLabel}.`;
      this.audio.playDraftChime();
      this.emitHUD();
    }
  }

  private updateRushPhase(): void {
    if (this.scenarioId !== 'rush_hour') {
      this.rushPhase = 'balanced';
      this.rushWaveLabel = 'Balanced Demand';
      return;
    }
    const t = this.cycleTimer % CYCLE_DURATION_SEC;
    if (t < 22) {
      this.rushPhase = 'morning_surge';
      this.rushWaveLabel = 'Morning Rush (Residential → Financial)';
    } else if (t < 35) {
      this.rushPhase = 'midday_lull';
      this.rushWaveLabel = 'Midday Transfer Window';
    } else if (t < 55) {
      this.rushPhase = 'evening_surge';
      this.rushWaveLabel = 'Evening Rush (Core → Residential)';
    } else {
      this.rushPhase = 'balanced';
      this.rushWaveLabel = 'Late Evening Lull';
    }
  }

  private updatePassengerSpawning(simDt: number): void {
    if (this.stations.length < 2) return;

    const stationFactor = 0.65 + this.stations.length * 0.115;
    const weekFactor = 1 + (this.week - 1) * 0.135;
    let waveMult = 1.0;
    if (this.scenarioId === 'rush_hour') {
      waveMult =
        this.rushPhase === 'morning_surge' || this.rushPhase === 'evening_surge' ? 1.3 : 0.74;
    }
    if (this.activeEvent) {
      waveMult *= 1.16;
    }
    if (this.screen === 'TITLE_MENU') {
      waveMult = 0.45;
    }

    const rate = 0.42 * stationFactor * weekFactor * waveMult;
    this.passengerSpawnAcc += simDt * rate;

    // Hard cap loop count per frame for safety
    let spawned = 0;
    while (this.passengerSpawnAcc >= 1 && spawned < 6) {
      this.passengerSpawnAcc -= 1;
      spawned++;
      const origin = this.pickOriginStation();
      if (origin) {
        this.spawnPassengerAtStation(origin);
      }
    }
  }

  private pickOriginStation(): Station | null {
    if (this.stations.length === 0) return null;
    const weights = this.stations.map((st) => {
      let w = st.highDensity ? 1.4 : 1.0;
      if (this.scenarioId === 'rush_hour') {
        if (this.rushPhase === 'morning_surge' && st.type === 'circle') w *= 2.3;
        if (
          this.rushPhase === 'evening_surge' &&
          (st.type === 'diamond' || st.type === 'triangle' || st.type === 'square')
        ) {
          w *= 2.1;
        }
      }
      if (this.screen === 'TITLE_MENU' && st.waiting.length >= 4) w *= 0.1;
      return w;
    });

    const total = weights.reduce((a, b) => a + b, 0);
    if (total <= 0) return this.stations[0];
    let r = Math.random() * total;
    for (let i = 0; i < this.stations.length; i++) {
      r -= weights[i];
      if (r <= 0) return this.stations[i];
    }
    return this.stations[this.stations.length - 1];
  }

  private spawnPassengerAtStation(origin: Station): void {
    const otherTypes = Array.from(
      new Set(this.stations.filter((s) => s.type !== origin.type).map((s) => s.type))
    );
    if (otherTypes.length === 0) return;

    const weights = otherTypes.map((t) => {
      let w = 1.0;
      if (t === 'diamond') w = 1.3;
      if (t === 'star') w = 1.2;
      if (this.scenarioId === 'rush_hour') {
        if (this.rushPhase === 'morning_surge' && (t === 'diamond' || t === 'triangle')) w *= 2.3;
        if (this.rushPhase === 'evening_surge' && (t === 'circle' || t === 'star')) w *= 2.2;
      }
      if (this.activeEvent && t === this.activeEvent.targetType) {
        w *= 2.2;
      }
      return w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let destType = otherTypes[0];
    for (let i = 0; i < otherTypes.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        destType = otherTypes[i];
        break;
      }
    }

    if (origin.waiting.length >= 24) return;

    origin.waiting.push({
      id: this.uid('pax'),
      destType,
      originStationId: origin.id,
      spawnTime: this.simTime,
      transferCount: 0,
    });
  }

  private spawnNextDistrict(silent: boolean): void {
    const candidates = this.scenario.candidateSpawns;
    let chosen: { name: string; x: number; y: number; preferredTypes?: StationType[] } | null = null;

    while (this.spawnCandidateIndex < candidates.length) {
      const cand = candidates[this.spawnCandidateIndex++];
      const inWater = isPointInWater(cand.x, cand.y, this.scenario);
      const tooClose = this.stations.some((s) => Math.hypot(s.x - cand.x, s.y - cand.y) < 82);
      if (!inWater && !tooClose) {
        chosen = cand;
        break;
      }
    }

    if (!chosen) {
      const candidateUpgrade = this.stations.find((s) => !s.highDensity);
      if (candidateUpgrade) {
        candidateUpgrade.highDensity = true;
        candidateUpgrade.hubAnim = 1;
        if (!silent) {
          this.statusHint = `${candidateUpgrade.name} grew into a high-density district.`;
        }
      }
      return;
    }

    const existingTypes = new Set(this.stations.map((s) => s.type));
    let type: StationType = 'circle';

    if (!existingTypes.has('diamond') && this.stations.length >= 4) {
      type = 'diamond';
    } else if (!existingTypes.has('star') && this.stations.length >= 6) {
      type = 'star';
    } else if (chosen.preferredTypes && chosen.preferredTypes.length > 0) {
      const counts = new Map<StationType, number>();
      for (const s of this.stations) counts.set(s.type, (counts.get(s.type) ?? 0) + 1);
      type = [...chosen.preferredTypes].sort(
        (a, b) => (counts.get(a) ?? 0) - (counts.get(b) ?? 0)
      )[0];
    } else {
      const pool: StationType[] = ['circle', 'circle', 'triangle', 'square', 'diamond', 'star'];
      type = pool[this.stations.length % pool.length];
    }

    const station: Station = {
      id: this.uid('st'),
      name: chosen.name,
      type,
      x: chosen.x,
      y: chosen.y,
      isHub: false,
      capacity: 6,
      waiting: [],
      congestionTimer: 0,
      maxCongestionReached: 0,
      totalBoarded: 0,
      totalDeliveredHere: 0,
      waitTimeSum: 0,
      waitTimeCount: 0,
      spawnAnim: 0,
      hubAnim: 0,
      highDensity: false,
    };

    this.stations.push(station);
    this.stationMap.set(station.id, station);
    this.invalidateRouteCache();

    if (!silent) {
      this.spawnPassengerAtStation(station);
      this.statusHint = `New district opened: ${station.name}. Connect it before commuters pile up.`;
      this.audio.playLineConnect(this.stations.length);
    }
  }

  private openWeeklyDraft(completedWeek: number): void {
    // CRITICAL: Cancel any active pointer drag cleanly before modal opens!
    this.cancelDrag();
    this.inventory.trainsAvailable += 1;

    const pairIndex = this.draftPairRotation % 3;
    this.draftPairRotation += 1;

    let options: [DraftOption, DraftOption];

    if (pairIndex === 0) {
      const linesMaxed = this.inventory.linesUnlocked >= LINE_PALETTE.length;
      options = [
        {
          id: 'new_line',
          title: 'New Metro Line',
          subtitle: linesMaxed
            ? 'All 5 metro corridors unlocked'
            : `Unlock ${LINE_PALETTE[this.inventory.linesUnlocked].name}`,
          detail: linesMaxed
            ? 'Fallback: grants +1 High-Capacity Carriage instead.'
            : 'Adds a dedicated new transit line color to relieve shared trunk corridors.',
        },
        {
          id: 'two_bridges',
          title: '2× Bridges & Tunnels',
          subtitle: `Expand capacity (${this.inventory.bridgesTotal} → ${this.inventory.bridgesTotal + 2})`,
          detail: 'Cross waterways in two additional corridors to shorten cross-river commutes.',
        },
      ];
    } else if (pairIndex === 1) {
      options = [
        {
          id: 'carriage',
          title: 'High-Capacity Carriage',
          subtitle: '+6 Passenger Capacity on any train',
          detail: 'Couple to an existing locomotive to expand rolling capacity along busy routes.',
        },
        {
          id: 'hub_upgrade',
          title: 'Interchange Hub Upgrade',
          subtitle: '12 Capacity & 2× Boarding Speed',
          detail: 'Transform one critical transfer station into a golden architectural interchange hub.',
        },
      ];
    } else {
      options = [
        {
          id: 'express_track',
          title: 'Express Track Segment',
          subtitle: '2× Train Speed between two stations',
          detail: 'Upgrade any track segment to high-speed express rails to clear distant corridors rapidly.',
        },
        {
          id: 'loop_permit',
          title: 'Loop Line Permit',
          subtitle: 'Connect endpoints into a circular loop',
          detail: 'Authorizes closing any 3+ station line into a continuous bi-directional ring line.',
        },
      ];
    }

    this.activeDraft = {
      weekCompleted: completedWeek,
      options,
    };
    this.screen = 'DRAFT_MODAL';
    this.audio.playDraftChime();
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  public chooseDraftOption(optionId: DraftUpgradeId): void {
    if (this.screen !== 'DRAFT_MODAL' || !this.activeDraft) return;
    this.cancelDrag();

    switch (optionId) {
      case 'new_line':
        if (this.inventory.linesUnlocked < LINE_PALETTE.length) {
          this.inventory.linesUnlocked += 1;
          const unlocked = LINE_PALETTE[this.inventory.linesUnlocked - 1];
          this.activeTool = { kind: 'line', lineId: unlocked.id };
          this.statusHint = `${unlocked.name} unlocked (+1 Locomotive added to your fleet).`;
        } else {
          this.inventory.carriagesAvailable += 1;
          this.statusHint = 'All lines unlocked — received +1 High-Capacity Carriage & +1 Locomotive.';
        }
        break;
      case 'two_bridges':
        this.inventory.bridgesTotal += 2;
        this.statusHint = '+2 Bridges/Tunnels & +1 Locomotive added to your inventory.';
        break;
      case 'carriage':
        this.inventory.carriagesAvailable += 1;
        this.statusHint = '+1 High-Capacity Carriage & +1 Locomotive ready in the dock.';
        break;
      case 'hub_upgrade':
        this.inventory.hubUpgradesAvailable += 1;
        // Automatically arm Hub Upgrade tool so player immediately sees every upgradable station glow!
        this.activeTool = { kind: 'place_hub' };
        this.statusHint = 'Hub Upgrade armed! Click or drag onto any glowing station to build a 12-cap Hub.';
        break;
      case 'express_track':
        this.inventory.expressTokensAvailable += 1;
        this.activeTool = { kind: 'place_express' };
        this.statusHint = 'Express Track armed! Click or drag onto any track segment for 2× train speed.';
        break;
      case 'loop_permit':
        this.inventory.loopPermitsAvailable += 1;
        this.statusHint = '+1 Loop Line Permit & +1 Locomotive ready — drag a line terminal badge onto its opposite end.';
        break;
    }

    this.activeDraft = null;
    this.screen = 'PLAYING';
    this.audio.playUpgradePlace();
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  // ==================== TRAIN & PASSENGER SIMULATION ====================

  private updateTrains(simDt: number): void {
    const baseSpeedPx = 114;

    for (const train of this.trains) {
      const line = this.lines.find((l) => l.id === train.lineId);
      if (!line || line.segments.length === 0) continue;

      if (!Number.isFinite(train.segmentIndex) || train.segmentIndex < 0) {
        train.segmentIndex = 0;
      } else if (train.segmentIndex >= line.segments.length) {
        train.segmentIndex = line.segments.length - 1;
        train.t = 0.5;
      }

      const seg = line.segments[train.segmentIndex];
      if (!seg || seg.points.length < 2) continue;

      const trainCap = 6 + train.carriages * 6;

      if (train.dwellStationId) {
        const station = this.stationMap.get(train.dwellStationId);
        if (!station) {
          train.dwellStationId = null;
          continue;
        }

        train.actionCooldown -= simDt;
        const stepInterval = station.isHub ? 0.13 : 0.27;

        if (train.actionCooldown <= 0) {
          const didAction = this.processOneStationExchange(train, line, station, trainCap);
          if (didAction) {
            train.actionCooldown = stepInterval;
            train.dwellTimer = Math.max(train.dwellTimer, stepInterval * 1.1);
          } else {
            train.dwellTimer -= simDt;
          }
        } else {
          train.dwellTimer -= simDt;
        }

        if (train.dwellTimer <= 0 && train.actionCooldown <= 0) {
          train.dwellStationId = null;
        }
        continue;
      }

      const safeLength = Math.max(8, seg.totalLength);
      if (!Number.isFinite(train.t)) train.t = 0.5;

      const edgeDist = Math.min(train.t, 1 - train.t) * safeLength;
      const easeFactor = edgeDist < 36 ? 0.42 + 0.58 * Math.max(0, edgeDist / 36) : 1.0;
      const speedPx = baseSpeedPx * (seg.isExpress ? 2.0 : 1.0) * easeFactor;
      const dtT = (speedPx * simDt) / safeLength;

      train.t += dtT * train.direction;

      const pos = samplePolyline(seg.points, seg.cumLengths, safeLength, train.t);
      const heading = pos.angle + (train.direction === -1 ? Math.PI : 0);
      train.x = pos.x;
      train.y = pos.y;
      train.angle = heading;

      if (
        train.trailPositions.length === 0 ||
        Math.hypot(train.trailPositions[0].x - pos.x, train.trailPositions[0].y - pos.y) >= 4
      ) {
        train.trailPositions.unshift({ x: pos.x, y: pos.y, angle: heading });
        if (train.trailPositions.length > 40) train.trailPositions.pop();
      }

      if (train.t >= 1) {
        this.arriveAtStation(train, line, seg.toId, true);
      } else if (train.t <= 0) {
        this.arriveAtStation(train, line, seg.fromId, false);
      }
    }

    for (const line of this.lines) {
      const lineTrains = this.trains.filter((t) => t.lineId === line.id);
      if (lineTrains.length === 0) {
        line.utilization = 0;
        continue;
      }
      let totalPax = 0;
      let totalCap = 0;
      for (const tr of lineTrains) {
        totalPax += tr.passengers.length;
        totalCap += 6 + tr.carriages * 6;
      }
      const instant = totalCap > 0 ? totalPax / totalCap : 0;
      const blend = Math.min(1, simDt * 1.2);
      line.utilization = line.utilization * (1 - blend) + instant * blend;
    }
  }

  private arriveAtStation(
    train: Train,
    line: MetroLine,
    stationId: string,
    reachedToEnd: boolean
  ): void {
    const segCount = line.segments.length;
    if (segCount === 0) return;

    if (reachedToEnd) {
      if (train.segmentIndex + 1 < segCount) {
        train.segmentIndex += 1;
        train.t = 0;
      } else if (line.isLoop) {
        train.segmentIndex = 0;
        train.t = 0;
      } else {
        train.t = 1;
        train.direction = -1;
      }
    } else {
      if (train.segmentIndex - 1 >= 0) {
        train.segmentIndex -= 1;
        train.t = 1;
      } else if (line.isLoop) {
        train.segmentIndex = segCount - 1;
        train.t = 1;
      } else {
        train.t = 0;
        train.direction = 1;
      }
    }

    train.segmentIndex = Math.max(0, Math.min(segCount - 1, train.segmentIndex));
    const seg = line.segments[train.segmentIndex];
    if (!seg || seg.points.length < 2) return;

    const pos = samplePolyline(seg.points, seg.cumLengths, seg.totalLength, train.t);
    train.x = pos.x;
    train.y = pos.y;
    train.angle = pos.angle + (train.direction === -1 ? Math.PI : 0);

    train.dwellStationId = stationId;
    train.dwellTimer = 0.2;
    train.actionCooldown = 0.04;
  }

  private processOneStationExchange(
    train: Train,
    line: MetroLine,
    station: Station,
    trainCap: number
  ): boolean {
    // 1. Alight arriving passengers
    for (let i = 0; i < train.passengers.length; i++) {
      const p = train.passengers[i];
      if (p.destType === station.type) {
        train.passengers.splice(i, 1);
        this.passengersDelivered += 1;
        line.totalDelivered += 1;
        station.totalDeliveredHere += 1;

        const commute = Math.max(1, this.simTime - p.spawnTime);
        this.commuteDurationSum += commute;
        this.commuteDurationCount += 1;

        this.pushEffect({
          x: station.x,
          y: station.y,
          color: line.colorLight,
          life: 1,
          label: '+1',
        });
        if (this.screen === 'PLAYING') {
          this.audio.playPassengerDeliver(line.index);
          this.checkMilestones();
        }
        return true;
      }
    }

    // 2. Smart multi-hub transfers (up to 2 transfers)
    for (let i = 0; i < train.passengers.length; i++) {
      const p = train.passengers[i];
      if (p.transferCount >= 2) continue;

      const directOnCurrent = line.stationIds.some(
        (sid) => this.stationMap.get(sid)?.type === p.destType
      );
      if (directOnCurrent) continue;

      const route = this.getCachedRoute(station.id, p.destType, 2 - p.transferCount);
      if (route.reachable && route.firstLineId && route.firstLineId !== line.id) {
        if (station.waiting.length < 24) {
          train.passengers.splice(i, 1);
          p.transferCount += 1;
          station.waiting.push(p);
          return true;
        }
      }
    }

    // 3. Board waiting commuters
    if (train.passengers.length < trainCap && station.waiting.length > 0) {
      for (let i = 0; i < station.waiting.length; i++) {
        const p = station.waiting[i];
        if (this.shouldPassengerBoard(p, station, line, train.direction)) {
          station.waiting.splice(i, 1);
          train.passengers.push(p);
          station.totalBoarded += 1;
          station.waitTimeSum += Math.max(0, this.simTime - p.spawnTime);
          station.waitTimeCount += 1;
          return true;
        }
      }
    }

    return false;
  }

  private shouldPassengerBoard(
    p: Passenger,
    station: Station,
    line: MetroLine,
    direction: 1 | -1
  ): boolean {
    const remainingTransfers = Math.max(0, 2 - p.transferCount);
    const route = this.getCachedRoute(station.id, p.destType, remainingTransfers);

    if (!route.reachable || !route.firstLineId) return false;

    if (route.firstLineId === line.id && route.firstNextStationId) {
      const fwdSteps = stepsAlongLineInDirection(line, station.id, direction, route.firstNextStationId);
      const revSteps = stepsAlongLineInDirection(
        line,
        station.id,
        (direction * -1) as 1 | -1,
        route.firstNextStationId
      );
      if (fwdSteps <= revSteps) return true;
      return fwdSteps === 1;
    }

    let bestTarget: string | null = null;
    let bestFwd = Infinity;
    for (const sid of line.stationIds) {
      const st = this.stationMap.get(sid);
      if (st && st.type === p.destType) {
        const steps = stepsAlongLineInDirection(line, station.id, direction, sid);
        if (steps < bestFwd) {
          bestFwd = steps;
          bestTarget = sid;
        }
      }
    }
    if (bestTarget) {
      const rev = stepsAlongLineInDirection(line, station.id, (direction * -1) as 1 | -1, bestTarget);
      if (bestFwd <= rev && bestFwd <= route.totalCost + 1.5) return true;
    }

    return false;
  }

  // ==================== CONGESTION & FAILURE ====================

  private updateStationCongestion(simDt: number): void {
    if (this.screen !== 'PLAYING') return;

    let anyOvercrowded = false;
    let maxRatio = 0;

    for (const st of this.stations) {
      if (st.waiting.length > st.capacity) {
        anyOvercrowded = true;
        const overflow = st.waiting.length - st.capacity;
        const mult = 1 + Math.min(0.45, (overflow - 1) * 0.08);
        st.congestionTimer = Math.min(CONGESTION_LIMIT_SEC, st.congestionTimer + simDt * mult);
        st.maxCongestionReached = Math.max(st.maxCongestionReached, st.congestionTimer);

        const ratio = st.congestionTimer / CONGESTION_LIMIT_SEC;
        if (ratio > maxRatio) maxRatio = ratio;

        if (st.congestionTimer >= CONGESTION_LIMIT_SEC) {
          this.triggerGameOver(st);
          return;
        }
      } else if (st.congestionTimer > 0) {
        st.congestionTimer = Math.max(0, st.congestionTimer - simDt * 1.45);
      }
    }

    if (maxRatio >= 0.8) {
      this.audio.playCongestionPulse();
    }

    if (!anyOvercrowded) {
      this.currentCleanStreakSec += simDt;
      if (this.currentCleanStreakSec > this.longestCleanStreakSec) {
        this.longestCleanStreakSec = this.currentCleanStreakSec;
      }
    } else {
      this.currentCleanStreakSec = 0;
    }
  }

  private updateAnalytics(simDt: number): void {
    if (this.stations.length === 0) return;

    let pressureSum = 0;
    for (const st of this.stations) {
      const loadRatio = st.waiting.length / Math.max(1, st.capacity);
      pressureSum += Math.min(1.5, loadRatio);
    }
    const avgLoad = pressureSum / this.stations.length;
    const avgCommute =
      this.commuteDurationCount > 0 ? this.commuteDurationSum / this.commuteDurationCount : 12;

    const loadScore = Math.max(0, 100 - avgLoad * 52);
    const commutePenalty = Math.max(0, (avgCommute - 14) * 1.25);
    const instantEff = Math.max(12, Math.min(100, loadScore - commutePenalty));

    const alpha = Math.min(1, simDt * 0.5);
    this.efficiency = this.efficiency * (1 - alpha) + instantEff * alpha;
    if (this.passengersDelivered >= 5 && this.efficiency > this.peakEfficiency) {
      this.peakEfficiency = this.efficiency;
    }
  }

  private triggerGameOver(causeStation: Station): void {
    this.cancelDrag();
    this.selectedStationId = null;
    this.clearSavedSession();
    this.screen = 'GAME_OVER';
    this.speed = 0;
    this.audio.playGameOver();

    const avgCommute =
      this.commuteDurationCount > 0 ? this.commuteDurationSum / this.commuteDurationCount : 0;
    const dayReached = Math.min(7, Math.floor((this.cycleTimer / CYCLE_DURATION_SEC) * 7) + 1);
    const isNewBest = saveScenarioRecord(
      this.scenarioId,
      this.passengersDelivered,
      Math.round(this.peakEfficiency),
      this.week
    );

    this.postGameReport = {
      scenarioId: this.scenarioId,
      scenarioName: this.scenario.name,
      passengersDelivered: this.passengersDelivered,
      peakEfficiency: Math.round(this.peakEfficiency),
      finalEfficiency: Math.round(this.efficiency),
      longestCleanStreakSec: Math.round(this.longestCleanStreakSec),
      averageCommuteSec: Math.round(avgCommute * 10) / 10,
      weeksSurvived: this.week,
      dayReached,
      causeStation: {
        id: causeStation.id,
        name: causeStation.name,
        type: causeStation.type,
        waitingCount: causeStation.waiting.length,
        capacity: causeStation.capacity,
        isHub: causeStation.isHub,
      },
      lineStats: this.lines
        .filter((l) => l.stationIds.length >= 2)
        .map((l) => ({
          id: l.id,
          name: l.name,
          colorLight: l.colorLight,
          colorDark: l.colorDark,
          stationCount: l.stationIds.length,
          trainCount: this.trains.filter((t) => t.lineId === l.id).length,
          delivered: l.totalDelivered,
          utilization: Math.round(l.utilization * 100),
          isLoop: l.isLoop,
        })),
      isNewBest,
    };

    this.emitHUD();
  }

  // ==================== INTERACTION & TACTILE EDITING ====================

  public findStationAt(p: Point, radius = 26): Station | null {
    let best: Station | null = null;
    let bestD = radius;
    for (const st of this.stations) {
      const rBoost = st.isHub ? 6 : 0;
      const d = Math.hypot(st.x - p.x, st.y - p.y);
      if (d < bestD + rBoost) {
        bestD = d - rBoost;
        best = st;
      }
    }
    return best;
  }

  public findTrainAt(p: Point, radius = 24): Train | null {
    let best: Train | null = null;
    let bestD = radius;
    for (const tr of this.trains) {
      let d = Math.hypot(tr.x - p.x, tr.y - p.y);
      for (let c = 1; c <= tr.carriages; c++) {
        const idx = Math.min(tr.trailPositions.length - 1, c * 7);
        const pos = idx >= 0 ? tr.trailPositions[idx] : null;
        if (pos) {
          d = Math.min(d, Math.hypot(pos.x - p.x, pos.y - p.y));
        }
      }
      if (d < bestD) {
        bestD = d;
        best = tr;
      }
    }
    return best;
  }

  public findSegmentAt(
    p: Point,
    maxDist = 16
  ): {
    line: MetroLine;
    segmentIndex: number;
    dist: number;
    closest: Point;
    t: number;
    angle: number;
  } | null {
    let best: {
      line: MetroLine;
      segmentIndex: number;
      dist: number;
      closest: Point;
      t: number;
      angle: number;
    } | null = null;
    for (const line of this.lines) {
      for (let i = 0; i < line.segments.length; i++) {
        const seg = line.segments[i];
        const hit = distancePointToPolyline(p.x, p.y, seg.points, seg.cumLengths, seg.totalLength);
        if (hit.dist < maxDist && (!best || hit.dist < best.dist)) {
          best = {
            line,
            segmentIndex: i,
            dist: hit.dist,
            closest: hit.closest,
            t: hit.t,
            angle: hit.angle,
          };
        }
      }
    }
    return best;
  }

  private findLineEndpointHandleAt(
    p: Point
  ): { line: MetroLine; end: 'start' | 'end'; stationId: string } | null {
    for (const line of this.lines) {
      if (line.isLoop || line.segments.length === 0) continue;
      const firstSeg = line.segments[0];
      const lastSeg = line.segments[line.segments.length - 1];

      const p0 = firstSeg?.points[0];
      const p1 = firstSeg?.points[1];
      if (p0 && p1) {
        const a = Math.atan2(p0.y - p1.y, p0.x - p1.x);
        const hx = p0.x + Math.cos(a) * 32;
        const hy = p0.y + Math.sin(a) * 32;
        if (Math.hypot(p.x - hx, p.y - hy) < 22) {
          return { line, end: 'start', stationId: line.stationIds[0] };
        }
      }

      const pn = lastSeg?.points[lastSeg.points.length - 1];
      const pn1 = lastSeg?.points[lastSeg.points.length - 2];
      if (pn && pn1) {
        const a = Math.atan2(pn.y - pn1.y, pn.x - pn1.x);
        const hx = pn.x + Math.cos(a) * 32;
        const hy = pn.y + Math.sin(a) * 32;
        if (Math.hypot(p.x - hx, p.y - hy) < 22) {
          return {
            line,
            end: 'end',
            stationId: line.stationIds[line.stationIds.length - 1],
          };
        }
      }
    }
    return null;
  }

  public startDockDrag(
    kind: 'dock_train' | 'dock_carriage' | 'dock_hub' | 'dock_express',
    worldPt: Point
  ): void {
    if (this.screen !== 'PLAYING') return;
    if (kind === 'dock_train' && this.inventory.trainsAvailable <= 0) return;
    if (kind === 'dock_carriage' && this.inventory.carriagesAvailable <= 0) return;
    if (kind === 'dock_hub' && this.inventory.hubUpgradesAvailable <= 0) return;
    if (kind === 'dock_express' && this.inventory.expressTokensAvailable <= 0) return;

    this.drag = {
      kind,
      startWorld: { ...worldPt },
      hasMoved: false,
      pointerWorld: worldPt,
      hoveredStationId: null,
      hoveredLineId: null,
      hoveredSegmentIndex: null,
      hoveredTrainId: null,
      previewValid: false,
      previewMessage: '',
      previewBridgesDelta: 0,
      previewWillLoop: false,
    };
    this.updateDragPreview(worldPt);
  }

  public handlePointerDown(worldPt: Point, button: number): void {
    if (this.screen !== 'PLAYING') return;

    if (button === 2) {
      const hitSeg = this.findSegmentAt(worldPt, 16);
      if (hitSeg) {
        this.snipSegment(hitSeg.line.id, hitSeg.segmentIndex);
      }
      return;
    }

    if (button !== 0) return;

    // 1. Targeted placement tools
    if (this.activeTool.kind === 'snip') {
      const hitSeg = this.findSegmentAt(worldPt, 18);
      if (hitSeg) this.snipSegment(hitSeg.line.id, hitSeg.segmentIndex);
      return;
    }

    if (this.activeTool.kind === 'place_hub') {
      const st = this.findStationAt(worldPt, 34);
      if (st) {
        this.applyHubUpgrade(st.id);
      } else {
        this.statusHint = 'Click directly on any glowing station to upgrade it to an Interchange Hub.';
        this.emitHUD();
      }
      return;
    }

    if (this.activeTool.kind === 'place_train') {
      const hitSeg = this.findSegmentAt(worldPt, 24);
      if (hitSeg) {
        this.deployTrainOnLine(hitSeg.line.id, hitSeg.segmentIndex, false, hitSeg.t);
      }
      return;
    }

    if (this.activeTool.kind === 'place_carriage') {
      const hitTrain = this.findTrainAt(worldPt, 28);
      if (hitTrain) {
        this.attachCarriageToTrain(hitTrain.id);
        return;
      }
      const hitSeg = this.findSegmentAt(worldPt, 24);
      if (hitSeg) {
        this.attachCarriageToLine(hitSeg.line.id);
      }
      return;
    }

    if (this.activeTool.kind === 'place_express') {
      const hitSeg = this.findSegmentAt(worldPt, 22);
      if (hitSeg) {
        this.applyExpressToSegment(hitSeg.line.id, hitSeg.segmentIndex);
      }
      return;
    }

    // 2. Standard tactile line / train editing mode
    const endpointHit = this.findLineEndpointHandleAt(worldPt);
    if (endpointHit) {
      this.activeTool = { kind: 'line', lineId: endpointHit.line.id };
      this.drag = {
        kind: 'draw_line',
        lineId: endpointHit.line.id,
        fromStationId: endpointHit.stationId,
        fromEnd: endpointHit.end,
        startWorld: { ...worldPt },
        hasMoved: false,
        pointerWorld: worldPt,
        hoveredStationId: null,
        hoveredLineId: null,
        hoveredSegmentIndex: null,
        hoveredTrainId: null,
        previewValid: true,
        previewMessage: '',
        previewBridgesDelta: 0,
        previewWillLoop: false,
      };
      this.cursorStyle = 'grabbing';
      this.emitHUD();
      return;
    }

    const hitStation = this.findStationAt(worldPt, 26);
    if (hitStation) {
      this.selectedStationId = hitStation.id;
      const activeLineId = this.activeTool.kind === 'line' ? this.activeTool.lineId : null;
      const activeLine = activeLineId ? this.lines.find((l) => l.id === activeLineId) : undefined;
      let targetLine: MetroLine | undefined;
      let fromEnd: 'start' | 'end' = 'end';

      if (activeLine && activeLine.stationIds.length === 0) {
        targetLine = activeLine;
        fromEnd = 'end';
      } else if (activeLine && !activeLine.isLoop) {
        if (activeLine.stationIds[activeLine.stationIds.length - 1] === hitStation.id) {
          targetLine = activeLine;
          fromEnd = 'end';
        } else if (activeLine.stationIds[0] === hitStation.id) {
          targetLine = activeLine;
          fromEnd = 'start';
        }
      }

      if (!targetLine) {
        for (const l of this.lines) {
          if (l.index >= this.inventory.linesUnlocked || l.isLoop || l.stationIds.length === 0) continue;
          if (l.stationIds[l.stationIds.length - 1] === hitStation.id) {
            targetLine = l;
            fromEnd = 'end';
            break;
          }
          if (l.stationIds[0] === hitStation.id) {
            targetLine = l;
            fromEnd = 'start';
            break;
          }
        }
      }

      if (!targetLine) {
        const emptyLine = this.lines.find(
          (l) => l.index < this.inventory.linesUnlocked && l.stationIds.length === 0
        );
        if (emptyLine) {
          targetLine = emptyLine;
          fromEnd = 'end';
        }
      }

      if (targetLine) {
        this.activeTool = { kind: 'line', lineId: targetLine.id };
        this.drag = {
          kind: 'draw_line',
          lineId: targetLine.id,
          fromStationId: hitStation.id,
          fromEnd,
          startWorld: { ...worldPt },
          hasMoved: false,
          pointerWorld: worldPt,
          hoveredStationId: null,
          hoveredLineId: null,
          hoveredSegmentIndex: null,
          hoveredTrainId: null,
          previewValid: true,
          previewMessage: '',
          previewBridgesDelta: 0,
          previewWillLoop: false,
        };
        this.cursorStyle = 'grabbing';
      } else {
        this.statusHint = `Inspecting ${hitStation.name} · Pull a line terminal badge or drag a track segment onto this station.`;
      }
      this.emitHUD();
      return;
    }

    const hitTrain = this.findTrainAt(worldPt, 24);
    if (hitTrain) {
      this.drag = {
        kind: 'move_train',
        trainId: hitTrain.id,
        startWorld: { ...worldPt },
        hasMoved: false,
        pointerWorld: worldPt,
        hoveredStationId: null,
        hoveredLineId: null,
        hoveredSegmentIndex: null,
        hoveredTrainId: null,
        previewValid: false,
        previewMessage: 'Drop onto any metro line — or pull down to dock to recall',
        previewBridgesDelta: 0,
        previewWillLoop: false,
      };
      this.cursorStyle = 'grabbing';
      this.emitHUD();
      return;
    }

    const hitSeg = this.findSegmentAt(worldPt, 16);
    if (hitSeg) {
      this.activeTool = { kind: 'line', lineId: hitSeg.line.id };
      this.drag = {
        kind: 'insert_segment',
        lineId: hitSeg.line.id,
        segmentIndex: hitSeg.segmentIndex,
        startWorld: { ...worldPt },
        hasMoved: false,
        pointerWorld: worldPt,
        hoveredStationId: null,
        hoveredLineId: null,
        hoveredSegmentIndex: null,
        hoveredTrainId: null,
        previewValid: false,
        previewMessage: 'Drag onto any station to insert it mid-line',
        previewBridgesDelta: 0,
        previewWillLoop: false,
      };
      this.cursorStyle = 'grabbing';
      this.emitHUD();
      return;
    }

    // Clicked empty canvas -> close station inspector cleanly
    if (this.selectedStationId) {
      this.selectedStationId = null;
      this.emitHUD();
    }
  }

  public handlePointerMove(worldPt: Point): void {
    this.hoverWorld = worldPt;

    if (this.drag.kind !== 'none') {
      if (
        this.drag.startWorld &&
        Math.hypot(worldPt.x - this.drag.startWorld.x, worldPt.y - this.drag.startWorld.y) > 8
      ) {
        this.drag.hasMoved = true;
      }
      this.cursorStyle = 'grabbing';
      this.updateDragPreview(worldPt);
      return;
    }

    const ep = this.findLineEndpointHandleAt(worldPt);
    this.hoveredEndpoint = ep ? { lineId: ep.line.id, end: ep.end } : null;

    const st = ep ? null : this.findStationAt(worldPt, 26);
    this.hoveredStationId = st ? st.id : null;

    const tr = !ep && !st ? this.findTrainAt(worldPt, 24) : null;
    this.hoveredTrainId = tr ? tr.id : null;

    if (!ep && !st && !tr) {
      const seg = this.findSegmentAt(worldPt, 16);
      this.hoveredSegment = seg ? { lineId: seg.line.id, segmentIndex: seg.segmentIndex } : null;
    } else {
      this.hoveredSegment = null;
    }

    if (this.activeTool.kind === 'snip') {
      this.cursorStyle = 'crosshair';
    } else if (this.activeTool.kind !== 'line') {
      this.cursorStyle = 'pointer';
    } else if (ep || tr || st || this.hoveredSegment) {
      this.cursorStyle = 'grab';
    } else {
      this.cursorStyle = 'default';
    }
  }

  private updateDragPreview(worldPt: Point): void {
    this.drag.pointerWorld = worldPt;
    this.drag.hoveredStationId = null;
    this.drag.hoveredLineId = null;
    this.drag.hoveredSegmentIndex = null;
    this.drag.hoveredTrainId = null;
    this.drag.previewValid = false;
    this.drag.previewMessage = '';
    this.drag.previewBridgesDelta = 0;
    this.drag.previewWillLoop = false;
    this.drag.snapPoint = undefined;
    this.drag.snapT = undefined;
    const prevRecall = !!this.drag.recallToDepot;
    this.drag.recallToDepot = false;

    if (this.drag.kind === 'draw_line' && this.drag.lineId && this.drag.fromStationId) {
      const line = this.lines.find((l) => l.id === this.drag.lineId);
      const target = this.findStationAt(worldPt, 32);
      if (!line) return;

      if (target && target.id !== this.drag.fromStationId) {
        this.drag.hoveredStationId = target.id;
        const evalRes = this.evaluateLineExtension(
          line,
          this.drag.fromEnd ?? 'end',
          this.drag.fromStationId,
          target.id
        );
        this.drag.previewValid = evalRes.valid;
        this.drag.previewMessage = evalRes.message;
        this.drag.previewBridgesDelta = evalRes.bridgeDelta;
        this.drag.previewWillLoop = evalRes.willLoop;

        // Smooth fluid multi-station chain drawing (debounced to prevent trackpad oscillation)
        const distToCenter = Math.hypot(worldPt.x - target.x, worldPt.y - target.y);
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (
          this.drag.hasMoved &&
          evalRes.valid &&
          !evalRes.willLoop &&
          distToCenter < 22 &&
          nowMs - this.lastChainCommitMs >= 90
        ) {
          this.lastChainCommitMs = nowMs;
          this.commitLineExtension(
            line.id,
            this.drag.fromEnd ?? 'end',
            this.drag.fromStationId,
            target.id
          );
          const updatedLine = this.lines.find((l) => l.id === line.id);
          if (updatedLine && updatedLine.stationIds.length > 0) {
            this.drag.fromStationId = target.id;
            this.drag.hoveredStationId = null;
            this.drag.previewMessage = 'Keep dragging to chain more stations';
            this.emitHUD();
          } else {
            this.drag.fromStationId = target.id;
            this.drag.fromEnd = 'end';
            this.drag.hoveredStationId = null;
            this.emitHUD();
          }
          return;
        }
      } else {
        const fromSt = this.stationMap.get(this.drag.fromStationId);
        if (fromSt) {
          const poly = buildOctilinearPolyline(fromSt, worldPt, 0, false);
          const crosses = analyzeWaterCrossings(
            poly.points,
            poly.cumLengths,
            poly.totalLength,
            this.scenario
          ).length;
          const bridgesLeft = this.inventory.bridgesTotal - this.inventory.bridgesUsed;
          this.drag.previewBridgesDelta = crosses;
          this.drag.previewValid = crosses <= bridgesLeft;
          if (crosses > bridgesLeft) {
            this.drag.previewMessage = `Requires ${crosses} bridge (${bridgesLeft} left)`;
          } else if (crosses > 0) {
            this.drag.previewMessage = `Uses ${crosses} bridge`;
          }
        }
      }
      return;
    }

    if (
      this.drag.kind === 'insert_segment' &&
      this.drag.lineId !== undefined &&
      this.drag.segmentIndex !== undefined
    ) {
      const line = this.lines.find((l) => l.id === this.drag.lineId);
      const target = this.findStationAt(worldPt, 38);
      if (!line) return;
      if (target) {
        this.drag.hoveredStationId = target.id;
        if (line.stationIds.includes(target.id)) {
          this.drag.previewValid = false;
          this.drag.previewMessage = 'Already connected on this line';
        } else {
          const candidateIds = [...line.stationIds];
          candidateIds.splice(this.drag.segmentIndex + 1, 0, target.id);
          const delta = this.estimateBridgesForLineMutation(line.id, candidateIds, line.isLoop);
          const bridgesLeft = this.inventory.bridgesTotal - this.inventory.bridgesUsed;
          this.drag.previewBridgesDelta = delta;
          if (delta > bridgesLeft) {
            this.drag.previewValid = false;
            this.drag.previewMessage = `Needs ${delta} more bridge (${bridgesLeft} left)`;
          } else {
            this.drag.previewValid = true;
            this.drag.previewMessage = `Release to insert ${target.name}`;
          }
        }
      } else {
        this.drag.previewMessage = 'Drag onto a station to insert mid-line';
      }
      return;
    }

    if (this.drag.kind === 'move_train' || this.drag.kind === 'dock_train') {
      if (this.drag.kind === 'move_train' && worldPt.y > WORLD_HEIGHT - 16) {
        this.drag.recallToDepot = true;
        this.drag.previewValid = true;
        this.drag.previewMessage = 'Release to return train to Depot';
        if (!prevRecall) this.emitHUD();
        return;
      }
      if (prevRecall) this.emitHUD();

      const hitSeg = this.findSegmentAt(worldPt, 36);
      if (hitSeg) {
        this.drag.hoveredLineId = hitSeg.line.id;
        this.drag.hoveredSegmentIndex = hitSeg.segmentIndex;
        this.drag.snapPoint = {
          x: hitSeg.closest.x,
          y: hitSeg.closest.y,
          angle: hitSeg.angle,
        };
        this.drag.snapT = hitSeg.t;
        this.drag.previewValid = true;
        this.drag.previewMessage =
          this.drag.kind === 'move_train'
            ? `Reassign to ${hitSeg.line.name}`
            : `Deploy on ${hitSeg.line.name}`;
      } else {
        this.drag.previewMessage =
          this.drag.kind === 'move_train'
            ? 'Drop on a track — or pull down to dock to recall'
            : 'Drop onto any active metro line';
      }
      return;
    }

    if (this.drag.kind === 'dock_carriage') {
      const hitTr = this.findTrainAt(worldPt, 34);
      if (hitTr) {
        this.drag.hoveredTrainId = hitTr.id;
        this.drag.snapPoint = { x: hitTr.x, y: hitTr.y, angle: hitTr.angle };
        if (hitTr.carriages >= 3) {
          this.drag.previewValid = false;
          this.drag.previewMessage = 'Train at max length (4 cars)';
        } else {
          this.drag.previewValid = true;
          this.drag.previewMessage = `Couple +6 Carriage (cap ${6 + (hitTr.carriages + 1) * 6})`;
        }
        return;
      }
      const hitSeg = this.findSegmentAt(worldPt, 32);
      if (hitSeg && this.trains.some((t) => t.lineId === hitSeg.line.id)) {
        this.drag.hoveredLineId = hitSeg.line.id;
        this.drag.snapPoint = {
          x: hitSeg.closest.x,
          y: hitSeg.closest.y,
          angle: hitSeg.angle,
        };
        this.drag.previewValid = true;
        this.drag.previewMessage = `Couple +6 Carriage to ${hitSeg.line.name}`;
      } else {
        this.drag.previewMessage = 'Drop onto any train or active line';
      }
      return;
    }

    if (this.drag.kind === 'dock_hub') {
      const st = this.findStationAt(worldPt, 38);
      if (st) {
        this.drag.hoveredStationId = st.id;
        if (st.isHub) {
          this.drag.previewValid = false;
          this.drag.previewMessage = 'Already an Interchange Hub';
        } else {
          this.drag.previewValid = true;
          this.drag.previewMessage = `Upgrade ${st.name} → 12-cap Interchange Hub`;
        }
      } else {
        this.drag.previewMessage = 'Drop onto any highlighted station';
      }
      return;
    }

    if (this.drag.kind === 'dock_express') {
      const hitSeg = this.findSegmentAt(worldPt, 30);
      if (hitSeg) {
        this.drag.hoveredLineId = hitSeg.line.id;
        this.drag.hoveredSegmentIndex = hitSeg.segmentIndex;
        const seg = hitSeg.line.segments[hitSeg.segmentIndex];
        if (seg.isExpress) {
          this.drag.previewValid = false;
          this.drag.previewMessage = 'Already Express Track';
        } else {
          this.drag.previewValid = true;
          this.drag.previewMessage = `Upgrade ${hitSeg.line.name} segment to 2× Express`;
        }
      } else {
        this.drag.previewMessage = 'Drop onto any track segment';
      }
    }
  }

  public handlePointerUp(worldPt: Point): void {
    if (this.drag.kind === 'none') return;
    this.updateDragPreview(worldPt);

    const d = { ...this.drag };
    this.cancelDrag();

    if (d.kind === 'draw_line' && d.lineId && d.fromStationId && d.hoveredStationId) {
      this.commitLineExtension(d.lineId, d.fromEnd ?? 'end', d.fromStationId, d.hoveredStationId);
    } else if (
      d.kind === 'insert_segment' &&
      d.lineId &&
      d.segmentIndex !== undefined &&
      d.hoveredStationId &&
      d.previewValid
    ) {
      this.commitSegmentInsert(d.lineId, d.segmentIndex, d.hoveredStationId);
    } else if (d.kind === 'move_train' && d.trainId) {
      if (d.recallToDepot) {
        this.recallTrainToDepot(d.trainId);
      } else if (d.hoveredLineId && d.hoveredSegmentIndex !== null) {
        this.reassignTrainToLine(d.trainId, d.hoveredLineId, d.hoveredSegmentIndex, d.snapT);
      }
    } else if (d.kind === 'dock_train' && d.hoveredLineId && d.hoveredSegmentIndex !== null) {
      this.deployTrainOnLine(d.hoveredLineId, d.hoveredSegmentIndex, false, d.snapT);
    } else if (d.kind === 'dock_carriage') {
      if (d.hoveredTrainId && d.previewValid) this.attachCarriageToTrain(d.hoveredTrainId);
      else if (d.hoveredLineId) this.attachCarriageToLine(d.hoveredLineId);
    } else if (d.kind === 'dock_hub' && d.hoveredStationId && d.previewValid) {
      this.applyHubUpgrade(d.hoveredStationId);
    } else if (
      d.kind === 'dock_express' &&
      d.hoveredLineId &&
      d.hoveredSegmentIndex !== null &&
      d.previewValid
    ) {
      this.applyExpressToSegment(d.hoveredLineId, d.hoveredSegmentIndex);
    }
    this.emitHUD();
  }

  private evaluateLineExtension(
    line: MetroLine,
    fromEnd: 'start' | 'end',
    fromStationId: string,
    targetStationId: string
  ): {
    valid: boolean;
    message: string;
    bridgeDelta: number;
    willLoop: boolean;
    willTrimBack: boolean;
    nextStationIds: string[];
    nextIsLoop: boolean;
  } {
    const bridgesLeft = this.inventory.bridgesTotal - this.inventory.bridgesUsed;

    if (line.stationIds.length === 0) {
      const nextIds = [fromStationId, targetStationId];
      const delta = this.estimateBridgesForLineMutation(line.id, nextIds, false);
      if (delta > bridgesLeft) {
        return {
          valid: false,
          message: `Needs ${delta} bridge (${bridgesLeft} available)`,
          bridgeDelta: delta,
          willLoop: false,
          willTrimBack: false,
          nextStationIds: nextIds,
          nextIsLoop: false,
        };
      }
      return {
        valid: true,
        message: delta > 0 ? `Connect (uses ${delta} bridge)` : 'Start new line',
        bridgeDelta: delta,
        willLoop: false,
        willTrimBack: false,
        nextStationIds: nextIds,
        nextIsLoop: false,
      };
    }

    if (
      fromEnd === 'end' &&
      line.stationIds.length >= 2 &&
      line.stationIds[line.stationIds.length - 2] === targetStationId
    ) {
      const nextIds = line.stationIds.slice(0, -1);
      const delta = this.estimateBridgesForLineMutation(line.id, nextIds.length >= 2 ? nextIds : [], false);
      return {
        valid: true,
        message: 'Retract segment',
        bridgeDelta: delta,
        willLoop: false,
        willTrimBack: true,
        nextStationIds: nextIds.length >= 2 ? nextIds : [],
        nextIsLoop: false,
      };
    }

    if (
      fromEnd === 'start' &&
      line.stationIds.length >= 2 &&
      line.stationIds[1] === targetStationId
    ) {
      const nextIds = line.stationIds.slice(1);
      const delta = this.estimateBridgesForLineMutation(line.id, nextIds.length >= 2 ? nextIds : [], false);
      return {
        valid: true,
        message: 'Retract segment',
        bridgeDelta: delta,
        willLoop: false,
        willTrimBack: true,
        nextStationIds: nextIds.length >= 2 ? nextIds : [],
        nextIsLoop: false,
      };
    }

    const oppositeEndpoint =
      fromEnd === 'end' ? line.stationIds[0] : line.stationIds[line.stationIds.length - 1];
    if (targetStationId === oppositeEndpoint && line.stationIds.length >= 3 && !line.isLoop) {
      if (this.inventory.loopPermitsAvailable <= 0) {
        return {
          valid: false,
          message: 'Requires a Loop Line Permit (earned via Council Draft)',
          bridgeDelta: 0,
          willLoop: true,
          willTrimBack: false,
          nextStationIds: line.stationIds,
          nextIsLoop: true,
        };
      }
      const delta = this.estimateBridgesForLineMutation(line.id, line.stationIds, true);
      if (delta > bridgesLeft) {
        return {
          valid: false,
          message: `Closing loop needs ${delta} bridge (${bridgesLeft} left)`,
          bridgeDelta: delta,
          willLoop: true,
          willTrimBack: false,
          nextStationIds: line.stationIds,
          nextIsLoop: true,
        };
      }
      return {
        valid: true,
        message: 'Release to close continuous Loop Line (1 Permit)',
        bridgeDelta: delta,
        willLoop: true,
        willTrimBack: false,
        nextStationIds: line.stationIds,
        nextIsLoop: true,
      };
    }

    if (line.stationIds.includes(targetStationId)) {
      return {
        valid: false,
        message: 'Station already on this line',
        bridgeDelta: 0,
        willLoop: false,
        willTrimBack: false,
        nextStationIds: line.stationIds,
        nextIsLoop: line.isLoop,
      };
    }

    const nextIds =
      fromEnd === 'end'
        ? [...line.stationIds, targetStationId]
        : [targetStationId, ...line.stationIds];
    const delta = this.estimateBridgesForLineMutation(line.id, nextIds, false);

    if (delta > bridgesLeft) {
      return {
        valid: false,
        message: `Needs ${delta} bridge (${bridgesLeft} available)`,
        bridgeDelta: delta,
        willLoop: false,
        willTrimBack: false,
        nextStationIds: nextIds,
        nextIsLoop: false,
      };
    }

    return {
      valid: true,
      message: delta > 0 ? `Extend line (uses ${delta} bridge)` : 'Extend line',
      bridgeDelta: delta,
      willLoop: false,
      willTrimBack: false,
      nextStationIds: nextIds,
      nextIsLoop: false,
    };
  }

  private commitLineExtension(
    lineId: string,
    fromEnd: 'start' | 'end',
    fromStationId: string,
    targetStationId: string
  ): void {
    const line = this.lines.find((l) => l.id === lineId);
    if (!line) return;

    const evalRes = this.evaluateLineExtension(line, fromEnd, fromStationId, targetStationId);
    if (!evalRes.valid) {
      this.statusHint = evalRes.message;
      return;
    }

    const wasEmpty = line.stationIds.length === 0;

    if (evalRes.willTrimBack && evalRes.nextStationIds.length === 0) {
      this.clearLine(line.id);
      return;
    }

    if (evalRes.willLoop) {
      this.inventory.loopPermitsAvailable -= 1;
      line.isLoop = true;
    }

    const prepended = !evalRes.willTrimBack && !evalRes.willLoop && !wasEmpty && fromEnd === 'start';
    const trimmedStart = evalRes.willTrimBack && fromEnd === 'start';

    line.stationIds = evalRes.nextStationIds;

    // Shift train segment indices BEFORE rebuildSegments so positions snap onto the exact same physical track
    for (const tr of this.trains) {
      if (tr.lineId !== line.id) continue;
      if (prepended) tr.segmentIndex += 1;
      if (trimmedStart) tr.segmentIndex = Math.max(0, tr.segmentIndex - 1);
      if (evalRes.willTrimBack) tr.trailPositions = [];
    }

    this.rebuildSegments();

    if (wasEmpty && this.inventory.trainsAvailable > 0) {
      this.deployTrainOnLine(line.id, 0, true);
    }

    if (evalRes.willTrimBack) {
      this.audio.playLineSnip();
      this.statusHint = `Retracted ${line.name} segment.`;
    } else if (evalRes.willLoop) {
      this.audio.playUpgradePlace();
      this.statusHint = `${line.name} is now a continuous circular Loop Line.`;
    } else {
      this.audio.playLineConnect(line.stationIds.length);
      this.statusHint = `${line.name} connected (${line.stationIds.length} stations).`;
    }
    this.saveSessionSnapshot();
  }

  private commitSegmentInsert(lineId: string, segmentIndex: number, stationId: string): void {
    const line = this.lines.find((l) => l.id === lineId);
    if (!line || line.stationIds.includes(stationId)) return;
    if (segmentIndex < 0 || segmentIndex >= line.segments.length) return;

    const insertPos = Math.min(line.stationIds.length, segmentIndex + 1);
    line.stationIds.splice(insertPos, 0, stationId);

    // Shift train segment indices BEFORE rebuildSegments
    for (const tr of this.trains) {
      if (tr.lineId !== line.id) continue;
      if (tr.segmentIndex > segmentIndex) {
        tr.segmentIndex += 1;
      } else if (tr.segmentIndex === segmentIndex) {
        tr.trailPositions = [];
      }
    }

    this.rebuildSegments();

    const st = this.stationMap.get(stationId);
    this.audio.playLineConnect(line.stationIds.length);
    this.statusHint = `Inserted ${st?.name ?? 'station'} into ${line.name}.`;
    this.saveSessionSnapshot();
  }

  public snipSegment(lineId: string, segmentIndex: number): void {
    const line = this.lines.find((l) => l.id === lineId);
    if (!line || segmentIndex < 0 || segmentIndex >= line.segments.length) return;

    const seg = line.segments[segmentIndex];
    const expIdx = line.expressKeys.indexOf(seg.key);
    if (expIdx !== -1) {
      line.expressKeys.splice(expIdx, 1);
      this.inventory.expressTokensAvailable += 1;
    }

    if (line.isLoop) {
      line.isLoop = false;
      this.inventory.loopPermitsAvailable += 1;
      const n = line.stationIds.length;
      const startIdx = (segmentIndex + 1) % n;
      const rotated: string[] = [];
      for (let i = 0; i < n; i++) {
        rotated.push(line.stationIds[(startIdx + i) % n]);
      }
      line.stationIds = rotated;

      // Rotate train segment indices to match the newly opened linear topology BEFORE rebuildSegments
      for (const tr of this.trains) {
        if (tr.lineId !== line.id) continue;
        if (tr.segmentIndex === segmentIndex) {
          tr.segmentIndex = 0;
          tr.t = 0.08;
          tr.direction = 1;
          tr.dwellStationId = null;
          tr.dwellTimer = 0;
        } else {
          tr.segmentIndex = (tr.segmentIndex - startIdx + n) % n;
        }
        tr.trailPositions = [];
      }

      this.rebuildSegments();
      this.audio.playLineSnip();
      this.statusHint = `Opened ${line.name} loop — Loop Permit & any bridge refunded.`;
      this.saveSessionSnapshot();
      this.emitHUD();
      return;
    }

    if (line.stationIds.length <= 2) {
      this.clearLine(line.id);
      return;
    }

    if (segmentIndex === 0) {
      line.stationIds.shift();
      for (const tr of this.trains) {
        if (tr.lineId === line.id) {
          tr.segmentIndex = Math.max(0, tr.segmentIndex - 1);
          tr.trailPositions = [];
        }
      }
    } else if (segmentIndex === line.segments.length - 1) {
      line.stationIds.pop();
      for (const tr of this.trains) {
        if (tr.lineId === line.id && tr.segmentIndex >= line.stationIds.length - 1) {
          tr.trailPositions = [];
        }
      }
    } else {
      const leftCount = segmentIndex + 1;
      const rightCount = line.stationIds.length - leftCount;
      if (leftCount >= rightCount) {
        line.stationIds = line.stationIds.slice(0, leftCount);
        for (const tr of this.trains) {
          if (tr.lineId === line.id && tr.segmentIndex >= leftCount - 1) {
            tr.trailPositions = [];
          }
        }
      } else {
        line.stationIds = line.stationIds.slice(leftCount);
        for (const tr of this.trains) {
          if (tr.lineId === line.id) {
            tr.segmentIndex = Math.max(0, tr.segmentIndex - leftCount);
            tr.trailPositions = [];
          }
        }
      }
    }

    const remainingKeys = new Set<string>();
    for (let i = 0; i < line.stationIds.length - 1; i++) {
      remainingKeys.add(canonicalSegmentKey(line.stationIds[i], line.stationIds[i + 1]));
    }
    const keptExpress = line.expressKeys.filter((k) => remainingKeys.has(k));
    const refundedExpress = line.expressKeys.length - keptExpress.length;
    if (refundedExpress > 0) {
      line.expressKeys = keptExpress;
      this.inventory.expressTokensAvailable += refundedExpress;
    }

    this.rebuildSegments();
    this.audio.playLineSnip();
    this.statusHint = `Snipped ${line.name} segment — bridges refunded immediately.`;
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  public deployTrainOnLine(
    lineId: string,
    segmentIndex: number,
    silent: boolean,
    customT?: number
  ): void {
    const line = this.lines.find((l) => l.id === lineId);
    if (!line || line.segments.length === 0) return;
    if (this.inventory.trainsAvailable <= 0) return;

    this.inventory.trainsAvailable -= 1;
    const clampedSeg = Math.max(0, Math.min(line.segments.length - 1, segmentIndex));
    const seg = line.segments[clampedSeg];
    const existingCount = this.trains.filter((t) => t.lineId === line.id).length;
    const direction: 1 | -1 = existingCount % 2 === 0 ? 1 : -1;
    const t = customT !== undefined && Number.isFinite(customT) ? customT : existingCount === 0 ? 0.18 : 0.62;
    const pos = samplePolyline(seg.points, seg.cumLengths, seg.totalLength, t);

    this.trains.push({
      id: this.uid('tr'),
      lineId: line.id,
      segmentIndex: clampedSeg,
      t,
      direction,
      carriages: 0,
      passengers: [],
      dwellTimer: 0,
      dwellStationId: null,
      actionCooldown: 0,
      x: pos.x,
      y: pos.y,
      angle: pos.angle + (direction === -1 ? Math.PI : 0),
      trailPositions: [],
    });

    if (!silent) {
      this.audio.playUpgradePlace();
      this.statusHint = `Deployed locomotive onto ${line.name}.`;
      if (this.inventory.trainsAvailable <= 0 && this.activeTool.kind === 'place_train') {
        this.activeTool = { kind: 'line', lineId: line.id };
      }
      this.saveSessionSnapshot();
      this.emitHUD();
    }
  }

  private reassignTrainToLine(
    trainId: string,
    targetLineId: string,
    targetSegIdx: number,
    customT?: number
  ): void {
    const train = this.trains.find((t) => t.id === trainId);
    const targetLine = this.lines.find((l) => l.id === targetLineId);
    if (!train || !targetLine || targetLine.segments.length === 0) return;

    if (train.lineId !== targetLineId) {
      this.disembarkAllTrainPassengers(train);
    }

    train.lineId = targetLineId;
    train.segmentIndex = Math.max(0, Math.min(targetLine.segments.length - 1, targetSegIdx));
    train.t = customT !== undefined && Number.isFinite(customT) ? customT : 0.5;
    train.dwellStationId = null;
    train.dwellTimer = 0;
    train.trailPositions = [];

    const seg = targetLine.segments[train.segmentIndex];
    const pos = samplePolyline(seg.points, seg.cumLengths, seg.totalLength, train.t);
    train.x = pos.x;
    train.y = pos.y;
    train.angle = pos.angle + (train.direction === -1 ? Math.PI : 0);

    this.audio.playUpgradePlace();
    this.statusHint = `Reassigned locomotive to ${targetLine.name}.`;
    this.saveSessionSnapshot();
  }

  public recallTrainToDepot(trainId: string): void {
    const idx = this.trains.findIndex((t) => t.id === trainId);
    if (idx === -1) return;
    const train = this.trains[idx];
    this.disembarkAllTrainPassengers(train);
    this.trains.splice(idx, 1);
    this.inventory.trainsAvailable += 1;
    this.inventory.carriagesAvailable += train.carriages;
    this.audio.playLineSnip();
    this.statusHint =
      train.carriages > 0
        ? `Returned train + ${train.carriages} carriage${train.carriages > 1 ? 's' : ''} to Depot.`
        : 'Returned locomotive to Depot.';
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  private attachCarriageToTrain(trainId: string): void {
    if (this.inventory.carriagesAvailable <= 0) return;
    const train = this.trains.find((t) => t.id === trainId);
    if (!train) return;
    if (train.carriages >= 3) {
      this.statusHint = 'This train is already at maximum length (4 cars / 24 capacity).';
      return;
    }

    this.inventory.carriagesAvailable -= 1;
    train.carriages += 1;
    this.audio.playUpgradePlace();
    this.statusHint = `Coupled High-Capacity Carriage (+6 capacity → ${6 + train.carriages * 6} total).`;
    if (this.inventory.carriagesAvailable <= 0 && this.activeTool.kind === 'place_carriage') {
      this.activeTool = { kind: 'line', lineId: train.lineId };
    }
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  private attachCarriageToLine(lineId: string): void {
    const lineTrains = this.trains
      .filter((t) => t.lineId === lineId && t.carriages < 3)
      .sort((a, b) => a.carriages - b.carriages);
    if (lineTrains.length === 0) {
      this.statusHint = 'Deploy a locomotive on this line first before coupling carriages.';
      return;
    }
    this.attachCarriageToTrain(lineTrains[0].id);
  }

  public applyHubUpgrade(stationId: string): void {
    if (this.inventory.hubUpgradesAvailable <= 0) return;
    const st = this.stationMap.get(stationId);
    if (!st || st.isHub) return;

    this.inventory.hubUpgradesAvailable -= 1;
    st.isHub = true;
    st.capacity = 12;
    st.hubAnim = 1;
    st.congestionTimer = Math.max(0, st.congestionTimer - 14);
    this.selectedStationId = st.id;
    this.invalidateRouteCache();

    // Unmistakable golden shockwave effect on the newly inaugurated Interchange Hub
    this.pushEffect({
      x: st.x,
      y: st.y,
      color: '#D97706',
      life: 1,
      label: 'HUB',
      isHubPulse: true,
    });

    this.audio.playHubActivated();
    this.statusHint = `${st.name} inaugurated as an Interchange Hub (12 capacity · 2× boarding speed).`;
    if (this.inventory.hubUpgradesAvailable <= 0 && this.activeTool.kind === 'place_hub') {
      this.activeTool = { kind: 'line', lineId: LINE_PALETTE[0].id };
    }
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  private applyExpressToSegment(lineId: string, segmentIndex: number): void {
    if (this.inventory.expressTokensAvailable <= 0) return;
    const line = this.lines.find((l) => l.id === lineId);
    if (!line || !line.segments[segmentIndex]) return;
    const seg = line.segments[segmentIndex];
    if (seg.isExpress) {
      this.statusHint = 'This segment already has Express Track.';
      return;
    }

    this.inventory.expressTokensAvailable -= 1;
    line.expressKeys.push(seg.key);
    this.rebuildSegments();
    this.audio.playUpgradePlace();
    this.statusHint = `Upgraded segment on ${line.name} to 2× Express Track.`;
    if (this.inventory.expressTokensAvailable <= 0 && this.activeTool.kind === 'place_express') {
      this.activeTool = { kind: 'line', lineId: line.id };
    }
    this.saveSessionSnapshot();
    this.emitHUD();
  }

  public getHoverWorld(): Point {
    return this.hoverWorld;
  }

  private buildSelectedStationInfo(): SelectedStationInfo | null {
    if (!this.selectedStationId) return null;
    const st = this.stationMap.get(this.selectedStationId);
    if (!st) return null;

    const waitingByType: Partial<Record<StationType, number>> = {};
    for (const p of st.waiting) {
      waitingByType[p.destType] = (waitingByType[p.destType] ?? 0) + 1;
    }

    const servingLineIndices = this.lines
      .filter((l) => l.segments.length > 0 && l.stationIds.includes(st.id))
      .map((l) => ({
        index: l.index,
        colorLight: l.colorLight,
        colorDark: l.colorDark,
        name: l.name,
      }));

    return {
      id: st.id,
      name: st.name,
      type: st.type,
      isHub: st.isHub,
      highDensity: st.highDensity,
      waitingCount: st.waiting.length,
      capacity: st.capacity,
      congestionRatio: Math.min(1, st.congestionTimer / CONGESTION_LIMIT_SEC),
      avgWaitSec: st.waitTimeCount > 0 ? Math.round(st.waitTimeSum / st.waitTimeCount) : 0,
      totalDeliveredHere: st.totalDeliveredHere,
      waitingByType,
      servingLineIndices,
    };
  }

  public getHUDState(): HUDState {
    const day = Math.min(7, Math.floor((this.cycleTimer / CYCLE_DURATION_SEC) * 7) + 1);
    const avgCommute =
      this.commuteDurationCount > 0 ? this.commuteDurationSum / this.commuteDurationCount : 0;

    let warningStationName: string | null = null;
    let warningLevel = 0;
    let hubCount = 0;
    for (const st of this.stations) {
      if (st.isHub) hubCount++;
      const r = st.congestionTimer / CONGESTION_LIMIT_SEC;
      if (r > warningLevel) {
        warningLevel = r;
        warningStationName = st.name;
      }
    }

    const nextM = this.nextMilestoneIdx < MILESTONES.length ? MILESTONES[this.nextMilestoneIdx] : null;

    return {
      screen: this.screen,
      scenarioId: this.scenarioId,
      speed: this.speed,
      prePauseSpeed: this.prePauseSpeed,
      week: this.week,
      day,
      cycleProgress: Math.min(1, this.cycleTimer / CYCLE_DURATION_SEC),
      passengersDelivered: this.passengersDelivered,
      nextMilestoneTarget: nextM ? nextM.target : null,
      nextMilestoneReward: nextM ? nextM.rewardLabel : null,
      efficiency: Math.round(this.efficiency),
      averageCommuteSec: Math.round(avgCommute * 10) / 10,
      rushPhase: this.rushPhase,
      rushWaveLabel: this.rushWaveLabel,
      activeEvent: this.activeEvent ? { ...this.activeEvent } : null,
      milestoneToast: this.milestoneToast ? { ...this.milestoneToast } : null,
      inventory: { ...this.inventory },
      lines: this.lines.map((l) => ({
        id: l.id,
        index: l.index,
        name: l.name,
        colorLight: l.colorLight,
        colorDark: l.colorDark,
        stationCount: l.stationIds.length,
        trainCount: this.trains.filter((t) => t.lineId === l.id).length,
        isLoop: l.isLoop,
        utilization: Math.round(l.utilization * 100),
        unlocked: l.index < this.inventory.linesUnlocked,
      })),
      activeTool: this.activeTool,
      heatmapEnabled: this.heatmapEnabled,
      activeDraft: this.activeDraft,
      postGameReport: this.postGameReport,
      statusHint: this.statusHint,
      warningStationName: warningLevel >= 0.45 ? warningStationName : null,
      warningLevel,
      isDraggingTrain: this.drag.kind === 'move_train',
      recallToDepotHover: !!this.drag.recallToDepot,
      selectedStation: this.buildSelectedStationInfo(),
      hubCount,
    };
  }

  private emitHUD(): void {
    this.onHUDUpdate(this.getHUDState());
  }
}

export { WORLD_WIDTH, WORLD_HEIGHT };
