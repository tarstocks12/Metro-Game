import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Activity,
  Award,
  FastForward,
  GripVertical,
  HelpCircle,
  Home,
  Moon,
  Pause,
  Play,
  Scissors,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { getSavedSessionSummary, MetroEngine, SavedSessionSummary } from './game/engine';
import {
  computeViewportTransform,
  renderMetroCanvas,
  screenToWorld,
  ViewportTransform,
} from './game/renderer';
import { SCENARIOS } from './game/scenarios';
import { HUDState, ScenarioId, STATION_TYPE_LABELS, StationType } from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { DraftModal } from './components/DraftModal';
import { DebriefModal } from './components/DebriefModal';
import { StationGlyph } from './components/StationGlyph';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class GameErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[Metro Architect UI Guard]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-screen h-screen flex items-center justify-center p-6 bg-[#F7F6F2] dark:bg-[#0F1722] text-slate-900 dark:text-slate-100">
          <div className="max-w-md w-full bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700 rounded-xl p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
              Transit Control Display Interrupted
            </h2>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              The interface recovered from an unexpected display error ({this.state.message}). Click below to resume Metro Architect cleanly.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1F6FEB] hover:bg-[#3B82F6] rounded-lg transition-colors cursor-pointer"
            >
              Resume Interface
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <GameErrorBoundary>
      <MetroArchitectApp />
    </GameErrorBoundary>
  );
}

const ALL_STATION_TYPES: StationType[] = ['circle', 'triangle', 'square', 'diamond', 'star'];

function MetroArchitectApp() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MetroEngine | null>(null);
  const vpRef = useRef<ViewportTransform>(computeViewportTransform(1280, 780));
  const isDarkRef = useRef(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('metro_architect_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioId>('riverdale');
  const [showHelp, setShowHelp] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [savedSession, setSavedSession] = useState<SavedSessionSummary | null>(() =>
    getSavedSessionSummary()
  );
  const [hud, setHud] = useState<HUDState | null>(null);
  const lastHoverMoveMsRef = useRef(0);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    isDarkRef.current = isDark;
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('metro_architect_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  // Initialize MetroEngine, auto-restore recent session & run resilient 60fps Canvas Loop
  useEffect(() => {
    const engine = new MetroEngine((nextHud) => {
      setHud(nextHud);
    });
    engineRef.current = engine;

    if (engine.tryAutoRestoreRecentSession()) {
      setSelectedScenario(engine.scenarioId);
      setSavedSession(null);
    } else {
      setSavedSession(getSavedSessionSummary());
    }

    setIsMuted(engine.audio.isMuted());
    setHud(engine.getHUDState());

    const handlePersistNow = () => {
      engine.saveSessionSnapshot();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        engine.saveSessionSnapshot();
      }
    };
    window.addEventListener('pagehide', handlePersistNow);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Number.isFinite(rawDt) && rawDt >= 0 ? Math.min(rawDt, 0.1) : 0.016;

      try {
        engine.update(dt);
      } catch (err) {
        console.error('[Metro Architect Simulation Guard]', err);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        try {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            renderMetroCanvas(ctx, engine, vpRef.current, isDarkRef.current, now / 1000, dpr);
          }
        } catch (err) {
          console.error('[Metro Architect Render Guard]', err);
        }
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pagehide', handlePersistNow);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      engine.saveSessionSnapshot();
      engine.audio.dispose();
    };
  }, []);

  // Responsive High-DPI Canvas Resize (capped at 2x DPR to prevent GPU memory bloat)
  useEffect(() => {
    const updateSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      vpRef.current = computeViewportTransform(rect.width, rect.height);
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // Keyboard Shortcuts: Space (Pause), 1/2/3 (Speeds), Tab (Heatmap), Esc (Cancel tool / modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || engine.screen !== 'PLAYING') return;

      if (e.code === 'Space') {
        e.preventDefault();
        engine.togglePause();
      } else if (e.key === '1') {
        engine.setSpeed(0);
      } else if (e.key === '2') {
        engine.setSpeed(1);
      } else if (e.key === '3') {
        engine.setSpeed(2.5);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        engine.toggleHeatmap();
      } else if (e.key === 'Escape') {
        setShowHelp(false);
        setConfirmLeave(false);
        engine.clearSelectedStation();
        engine.selectTool({ kind: 'line', lineId: engine.lines[0].id });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Global window pointer move/up so dragging from dock onto canvas works seamlessly
  useEffect(() => {
    const handleWindowMove = (e: PointerEvent) => {
      const engine = engineRef.current;
      const canvas = canvasRef.current;
      if (!engine || !canvas || engine.drag.kind === 'none') return;
      try {
        const rect = canvas.getBoundingClientRect();
        const worldPt = screenToWorld(e.clientX, e.clientY, rect, vpRef.current);
        engine.handlePointerMove(worldPt);
        canvas.style.cursor = engine.cursorStyle;
      } catch (err) {
        console.error('[Metro Architect Pointer Move Guard]', err);
      }
    };

    const handleWindowUp = (e: PointerEvent) => {
      const engine = engineRef.current;
      const canvas = canvasRef.current;
      if (!engine || !canvas || engine.drag.kind === 'none') return;
      try {
        const rect = canvas.getBoundingClientRect();
        const worldPt = screenToWorld(e.clientX, e.clientY, rect, vpRef.current);
        engine.handlePointerUp(worldPt);
        canvas.style.cursor = engine.cursorStyle;
      } catch (err) {
        console.error('[Metro Architect Pointer Up Guard]', err);
      }
    };

    window.addEventListener('pointermove', handleWindowMove);
    window.addEventListener('pointerup', handleWindowUp);
    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
    };
  }, []);

  const handleCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    try {
      const rect = canvas.getBoundingClientRect();
      const worldPt = screenToWorld(e.clientX, e.clientY, rect, vpRef.current);
      engine.handlePointerDown(worldPt, e.button);
      canvas.style.cursor = engine.cursorStyle;
    } catch (err) {
      console.error('[Metro Architect Pointer Down Guard]', err);
    }
  }, []);

  const handleCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!engine || !canvas) return;
    if (engine.drag.kind === 'none') {
      const now = performance.now();
      if (now - lastHoverMoveMsRef.current < 16) return;
      lastHoverMoveMsRef.current = now;
    }
    try {
      const rect = canvas.getBoundingClientRect();
      const worldPt = screenToWorld(e.clientX, e.clientY, rect, vpRef.current);
      engine.handlePointerMove(worldPt);
      canvas.style.cursor = engine.cursorStyle;
    } catch (err) {
      console.error('[Metro Architect Hover Guard]', err);
    }
  }, []);

  const startDockItemDrag = useCallback(
    (
      e: React.PointerEvent,
      kind: 'dock_train' | 'dock_carriage' | 'dock_hub' | 'dock_express',
      fallbackTool: 'place_train' | 'place_carriage' | 'place_hub' | 'place_express'
    ) => {
      e.preventDefault();
      const engine = engineRef.current;
      const canvas = canvasRef.current;
      if (!engine || !canvas) return;
      engine.selectTool({ kind: fallbackTool });
      const rect = canvas.getBoundingClientRect();
      const worldPt = screenToWorld(e.clientX, e.clientY, rect, vpRef.current);
      engine.startDockDrag(kind, worldPt);
    },
    []
  );

  const handleSelectScenario = (id: ScenarioId) => {
    setSelectedScenario(id);
    engineRef.current?.initTitlePreview(id);
  };

  const handleStartGame = (id: ScenarioId) => {
    setSelectedScenario(id);
    setShowHelp(false);
    setConfirmLeave(false);
    setSavedSession(null);
    engineRef.current?.startGame(id);
  };

  const handleResumeSavedSession = () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (engine.restoreSavedSession()) {
      setSelectedScenario(engine.scenarioId);
      setShowHelp(false);
      setConfirmLeave(false);
      setSavedSession(null);
    } else {
      setSavedSession(null);
    }
  };

  const handleToggleMute = () => {
    if (!engineRef.current) return;
    setIsMuted(engineRef.current.audio.toggleMute());
  };

  const handleRequestLeave = () => {
    if (hud?.screen === 'PLAYING') {
      setConfirmLeave(true);
    } else {
      setSavedSession(null);
      engineRef.current?.returnToTitle();
    }
  };

  const bridgesRemaining = hud ? hud.inventory.bridgesTotal - hud.inventory.bridgesUsed : 0;
  const activeLineId = hud?.activeTool.kind === 'line' ? hud.activeTool.lineId : null;
  const activeLineObj = hud?.lines.find((l) => l.id === activeLineId);
  const isSpecialToolActive = !!hud && hud.screen === 'PLAYING' && hud.activeTool.kind !== 'line';

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none bg-[#F7F6F2] dark:bg-[#0F1722] text-slate-900 dark:text-slate-100">
      {/* Full-Viewport Architectural Transit Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full h-full touch-none ${
          hud?.activeTool.kind === 'snip'
            ? 'cursor-crosshair'
            : hud?.activeTool.kind === 'line'
              ? 'cursor-default'
              : 'cursor-pointer'
        }`}
      />

      {/* ==================== MINIMALIST TOP HUD BAR ==================== */}
      {hud && hud.screen !== 'TITLE_MENU' && (
        <header className="fixed top-0 inset-x-0 z-20 h-14 px-4 sm:px-6 flex items-center justify-between gap-4 bg-[#F7F6F2]/94 dark:bg-[#0F1722]/94 backdrop-blur-sm border-b border-slate-200/90 dark:border-slate-800">
          {/* Left Zone: Brand + Scenario & Weekly Progress */}
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0">
              Metro Architect
            </span>
            <span className="hidden md:inline-block h-4 w-px bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
            <div className="hidden md:flex items-center gap-3 min-w-0">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap truncate">
                {SCENARIOS[hud.scenarioId].name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono-tabular font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                  W{hud.week} · D{hud.day}
                </span>
                <div
                  className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden"
                  title="Progress to next Weekly Council Draft"
                >
                  <div
                    className="h-full bg-[#1F6FEB] dark:bg-[#4D96FF] transition-all duration-150"
                    style={{ width: `${Math.round(hud.cycleProgress * 100)}%` }}
                  />
                </div>
              </div>
              {hud.scenarioId === 'rush_hour' && (
                <span className="hidden xl:inline text-xs text-amber-700 dark:text-amber-400 font-medium whitespace-nowrap">
                  · {hud.rushWaveLabel}
                </span>
              )}
            </div>
          </div>

          {/* Center Zone: Clean Unboxed Tabular Performance Metrics */}
          <div className="flex items-center gap-4 text-xs shrink-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Delivered</span>
              <span className="font-mono-tabular text-sm font-semibold text-slate-900 dark:text-slate-50">
                {hud.passengersDelivered}
              </span>
              {hud.nextMilestoneTarget && (
                <span
                  className="hidden xl:inline font-mono-tabular text-[11px] text-slate-400 dark:text-slate-500"
                  title={`Next Civic Milestone at ${hud.nextMilestoneTarget}: ${hud.nextMilestoneReward}`}
                >
                  /{hud.nextMilestoneTarget}
                </span>
              )}
            </div>
            <span className="h-3.5 w-px bg-slate-300/80 dark:bg-slate-700" aria-hidden="true" />
            <div className="flex items-baseline gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Efficiency</span>
              <span
                className={`font-mono-tabular text-sm font-semibold ${
                  hud.efficiency >= 75
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : hud.efficiency >= 50
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-red-700 dark:text-red-400'
                }`}
              >
                {hud.efficiency}%
              </span>
            </div>
            <span className="hidden sm:inline-block h-3.5 w-px bg-slate-300/80 dark:bg-slate-700" aria-hidden="true" />
            <div className="hidden sm:flex items-baseline gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Commute</span>
              <span className="font-mono-tabular text-sm font-semibold text-slate-800 dark:text-slate-200">
                {hud.averageCommuteSec > 0 ? `${hud.averageCommuteSec}s` : '—'}
              </span>
            </div>
            {hud.hubCount > 0 && (
              <>
                <span className="hidden lg:inline-block h-3.5 w-px bg-slate-300/80 dark:bg-slate-700" aria-hidden="true" />
                <div className="hidden lg:flex items-baseline gap-1.5">
                  <span className="text-amber-700 dark:text-amber-400 font-medium">Hubs</span>
                  <span className="font-mono-tabular text-sm font-semibold text-amber-700 dark:text-amber-300">
                    {hud.hubCount}
                  </span>
                </div>
              </>
            )}
            {hud.warningStationName && (
              <>
                <span className="hidden lg:inline-block h-3.5 w-px bg-slate-300/80 dark:bg-slate-700" aria-hidden="true" />
                <span className="hidden lg:inline text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
                  Congestion: {hud.warningStationName} ({Math.round(hud.warningLevel * 100)}%)
                </span>
              </>
            )}
          </div>

          {/* Right Zone: Speed Controls + Functional Utilities */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="flex items-center p-0.5 rounded-lg bg-slate-200/75 dark:bg-slate-800 border border-slate-300/60 dark:border-slate-700"
              role="group"
              aria-label="Simulation speed"
            >
              <button
                type="button"
                onClick={() => engineRef.current?.setSpeed(0)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  hud.speed === 0
                    ? 'bg-white dark:bg-slate-700 text-[#1F6FEB] dark:text-[#4D96FF] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Pause — Planning Mode (Space or 1)"
              >
                <Pause className="w-3 h-3" />
                <span className="hidden sm:inline">Pause</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setSpeed(1)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  hud.speed === 1
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Normal Speed 1x (Key 2)"
              >
                <Play className="w-3 h-3" />
                <span>1×</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setSpeed(2.5)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  hud.speed === 2.5
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Fast-Forward 2.5x (Key 3)"
              >
                <FastForward className="w-3 h-3" />
                <span>2.5×</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleHeatmap()}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                hud.heatmapEnabled
                  ? 'bg-[#1F6FEB] text-white border-[#1F6FEB]'
                  : 'bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="Toggle Bottleneck Heatmap Overlay (Tab)"
            >
              <Activity className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Heatmap</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Toggle Light Map / Dark Blueprint"
              aria-label="Toggle Light Map / Dark Blueprint"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title={isMuted ? 'Unmute Audio' : 'Mute Audio'}
              aria-label={isMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowHelp((h) => !h)}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Controls & Architecture Guide"
              aria-label="Controls Guide"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleRequestLeave}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              title="Return to Scenario Menu"
              aria-label="Return to Scenario Menu"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* ==================== TOP-CENTER CONTEXT BANNERS (Tool Mode / Pause / Event / Milestone) ==================== */}
      {hud && hud.screen === 'PLAYING' && (
        <div className="fixed top-[66px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-none max-w-[92vw]">
          {/* Prominent Active Upgrade Tool Banner (especially clear for Hub placement) */}
          {isSpecialToolActive && (
            <div
              className={`pointer-events-auto px-4 py-2 rounded-lg border shadow-md flex items-center gap-3 text-xs ${
                hud.activeTool.kind === 'place_hub'
                  ? 'bg-amber-50/95 dark:bg-amber-950/90 border-amber-500/70 text-amber-950 dark:text-amber-100'
                  : hud.activeTool.kind === 'snip'
                    ? 'bg-red-50/95 dark:bg-red-950/90 border-red-500/70 text-red-950 dark:text-red-100'
                    : 'bg-white/95 dark:bg-[#131F2E]/95 border-[#1F6FEB]/60 text-slate-900 dark:text-slate-100'
              }`}
            >
              {hud.activeTool.kind === 'place_hub' && (
                <>
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-semibold whitespace-nowrap">Interchange Hub Mode</span>
                  <span className="hidden sm:inline opacity-85">
                    Click any glowing station to upgrade (12 capacity · 2× boarding speed)
                  </span>
                </>
              )}
              {hud.activeTool.kind === 'place_express' && (
                <>
                  <Zap className="w-4 h-4 text-[#1F6FEB] dark:text-[#4D96FF] shrink-0" />
                  <span className="font-semibold whitespace-nowrap">Express Track Mode</span>
                  <span className="hidden sm:inline opacity-85">
                    Click any glowing metro track segment to double train speed
                  </span>
                </>
              )}
              {hud.activeTool.kind === 'place_train' && (
                <>
                  <span className="font-semibold whitespace-nowrap">Deploy Locomotive</span>
                  <span className="hidden sm:inline opacity-85">
                    Click or drop onto any active metro line
                  </span>
                </>
              )}
              {hud.activeTool.kind === 'place_carriage' && (
                <>
                  <span className="font-semibold whitespace-nowrap">Couple Carriage (+6)</span>
                  <span className="hidden sm:inline opacity-85">
                    Click or drop onto any train or line
                  </span>
                </>
              )}
              {hud.activeTool.kind === 'snip' && (
                <>
                  <Scissors className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                  <span className="font-semibold whitespace-nowrap">Snip Track Mode</span>
                  <span className="hidden sm:inline opacity-85">
                    Click any segment to remove &amp; refund bridges immediately
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  engineRef.current?.selectTool({ kind: 'line', lineId: hud.lines[0].id })
                }
                className="ml-1 px-2 py-0.5 rounded bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 font-semibold cursor-pointer whitespace-nowrap"
              >
                Cancel (Esc)
              </button>
            </div>
          )}

          {/* Paused — Planning Mode Banner */}
          {hud.speed === 0 && (
            <div className="px-4 py-1.5 rounded-md bg-white/95 dark:bg-[#131F2E]/95 border border-[#1F6FEB]/40 dark:border-[#4D96FF]/45 shadow-sm flex items-center gap-3">
              <span className="text-xs font-semibold tracking-wide text-[#1F6FEB] dark:text-[#4D96FF] whitespace-nowrap">
                PAUSED — PLANNING MODE
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
                Redesign lines &amp; reassign trains freely · Press Space to resume
              </span>
            </div>
          )}

          {/* Civic Milestone Unlocked Toast */}
          {hud.milestoneToast && (
            <div className="px-4 py-2 rounded-lg bg-emerald-50/95 dark:bg-emerald-950/90 border border-emerald-500/60 shadow-md flex items-center gap-2.5 text-xs text-emerald-950 dark:text-emerald-100">
              <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold">{hud.milestoneToast.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                {hud.milestoneToast.reward}
              </span>
            </div>
          )}

          {/* Live Dynamic City Event Banner */}
          {hud.activeEvent && !isSpecialToolActive && (
            <div className="px-3.5 py-1.5 rounded-md bg-amber-50/92 dark:bg-amber-950/85 border border-amber-500/50 shadow-xs flex items-center gap-2 text-xs text-amber-950 dark:text-amber-100">
              <StationGlyph type={hud.activeEvent.targetType} size={13} />
              <span className="font-semibold">{hud.activeEvent.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular text-amber-800 dark:text-amber-300">
                {Math.ceil(hud.activeEvent.remainingSec)}s
              </span>
            </div>
          )}
        </div>
      )}

      {/* ==================== STATION INSPECTOR CARD (Top-Left when a station is clicked) ==================== */}
      {hud && hud.screen === 'PLAYING' && hud.selectedStation && (
        <aside className="fixed top-[68px] left-4 z-20 w-72 bg-white/96 dark:bg-[#131F2E]/96 backdrop-blur-sm border border-slate-200 dark:border-slate-700/80 rounded-xl shadow-lg p-4 text-xs">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-700/70">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${
                  hud.selectedStation.isHub
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <StationGlyph type={hud.selectedStation.type} size={18} />
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm text-slate-900 dark:text-slate-50 truncate">
                  {hud.selectedStation.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span>{STATION_TYPE_LABELS[hud.selectedStation.type]}</span>
                  {hud.selectedStation.isHub && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-700 dark:text-amber-400">
                        Interchange Hub
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.clearSelectedStation()}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close station inspector"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Live Platform Load & Capacity */}
          <div className="mt-3">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-slate-500 dark:text-slate-400">Platform Queue</span>
              <span
                className={`font-mono-tabular font-semibold ${
                  hud.selectedStation.waitingCount > hud.selectedStation.capacity
                    ? 'text-red-600 dark:text-red-400'
                    : hud.selectedStation.isHub
                      ? 'text-amber-700 dark:text-amber-300'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {hud.selectedStation.waitingCount} / {hud.selectedStation.capacity}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${
                  hud.selectedStation.waitingCount > hud.selectedStation.capacity
                    ? 'bg-red-600'
                    : hud.selectedStation.isHub
                      ? 'bg-amber-500'
                      : 'bg-[#1F6FEB]'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round(
                      (hud.selectedStation.waitingCount / Math.max(1, hud.selectedStation.capacity)) *
                        100
                    )
                  )}%`,
                }}
              />
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              <span>Avg wait {hud.selectedStation.avgWaitSec}s</span>
              <span>Served {hud.selectedStation.totalDeliveredHere}</span>
            </div>
          </div>

          {/* Waiting Passengers by Destination Symbol */}
          {hud.selectedStation.waitingCount > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                Waiting Destinations
              </div>
              <div className="flex flex-wrap items-center gap-3 text-slate-800 dark:text-slate-200">
                {ALL_STATION_TYPES.map((t) => {
                  const cnt = hud.selectedStation?.waitingByType[t] ?? 0;
                  if (cnt <= 0) return null;
                  return (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 font-mono-tabular font-semibold"
                    >
                      <StationGlyph type={t} size={12} filled />
                      <span>{cnt}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Connected Metro Lines */}
          <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Serving Lines</span>
            <div className="flex items-center gap-1.5">
              {hud.selectedStation.servingLineIndices.length > 0 ? (
                hud.selectedStation.servingLineIndices.map((l) => (
                  <span
                    key={l.index}
                    className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                    style={{ backgroundColor: isDark ? l.colorDark : l.colorLight }}
                    title={l.name}
                  >
                    {l.index + 1}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-slate-400 dark:text-slate-500">Unconnected</span>
              )}
            </div>
          </div>

          {/* Direct 1-Click Interchange Hub Upgrade CTA */}
          {hud.selectedStation.isHub ? (
            <div className="mt-3 pt-2.5 border-t border-amber-200/80 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-300 font-medium">
              Active Interchange Hub · 12 passenger capacity · 2× boarding speed
            </div>
          ) : hud.inventory.hubUpgradesAvailable > 0 ? (
            <button
              type="button"
              onClick={() => engineRef.current?.applyHubUpgrade(hud.selectedStation!.id)}
              className="mt-3 w-full py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Upgrade to Interchange Hub ({hud.inventory.hubUpgradesAvailable})</span>
            </button>
          ) : null}
        </aside>
      )}

      {/* ==================== SAFE RETURN-TO-MENU CONFIRMATION ==================== */}
      {confirmLeave && hud?.screen === 'PLAYING' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]">
          <div className="w-full max-w-sm bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Return to City Menu?
            </h2>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Your current network on <span className="font-semibold">{SCENARIOS[hud.scenarioId].name}</span> (Week {hud.week}, {hud.passengersDelivered} delivered) will end if you return to the scenario selector.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeave(false);
                  setShowHelp(false);
                  engineRef.current?.returnToTitle();
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK CONTROLS POPOVER ==================== */}
      {showHelp && hud?.screen === 'PLAYING' && (
        <div className="fixed top-16 right-4 z-30 w-80 bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-5 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-50">
              Architectural Controls
            </span>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              aria-label="Close guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <dl className="mt-3 space-y-2.5 text-slate-600 dark:text-slate-300">
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-100">Fluid Chain Drawing</dt>
              <dd>Drag smoothly across multiple stations in one stroke, or pull a line&apos;s numbered terminal badge. Sweep back over the previous stop to retract.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-100">Station Inspector &amp; Hubs</dt>
              <dd>Click any station to inspect live demand or upgrade it into a golden 12-capacity Interchange Hub in one click.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-100">Insert &amp; Snip Track</dt>
              <dd>Drag the middle of any track onto a station to insert it. Right-click any segment to snip and immediately refund bridges.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-100">Drag Trains &amp; Upgrades</dt>
              <dd>Drag any running train onto another line—or pull it down to the bottom dock to recall it to the Depot.</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-800 dark:text-slate-100">Keyboard Shortcuts</dt>
              <dd className="font-mono-tabular">Space: Pause · 1/2/3: Speed · Tab: Heatmap · Esc: Cancel</dd>
            </div>
          </dl>
        </div>
      )}

      {/* ==================== BOTTOM ARCHITECTURAL DOCK ==================== */}
      {hud && hud.screen === 'PLAYING' && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[calc(100vw-24px)]">
          {/* Contextual Prompt OR Active Depot Recall Drop Target */}
          {hud.isDraggingTrain ? (
            <div
              className={`px-4 py-1.5 rounded-lg border text-xs font-semibold transition-all ${
                hud.recallToDepotHover
                  ? 'bg-red-600 text-white border-red-600 shadow-md scale-105'
                  : 'bg-white/95 dark:bg-[#131F2E]/95 text-slate-700 dark:text-slate-200 border-dashed border-slate-400 dark:border-slate-500'
              }`}
            >
              {hud.recallToDepotHover
                ? 'Release to Recall Train & Carriages to Depot'
                : 'Drop on any metro track — or drag here to recall to Depot'}
            </div>
          ) : (
            <div className="px-3 py-1 rounded-md bg-white/88 dark:bg-[#131F2E]/88 border border-slate-200/80 dark:border-slate-700/70 text-[11.5px] text-slate-600 dark:text-slate-300 truncate max-w-[90vw]">
              {hud.statusHint}
            </div>
          )}

          {/* Main Compact Dock Bar */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-[#131F2E]/95 border border-slate-200 dark:border-slate-700/80 shadow-lg shadow-slate-900/5 dark:shadow-black/35 overflow-x-auto max-w-full">
            {/* Metro Lines Selector (Real Circular Route Bullets) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {hud.lines.map((line) => {
                if (!line.unlocked) return null;
                const isSelected =
                  hud.activeTool.kind === 'line' && hud.activeTool.lineId === line.id;
                const color = isDark ? line.colorDark : line.colorLight;

                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() =>
                      engineRef.current?.selectTool({ kind: 'line', lineId: line.id })
                    }
                    className={`group relative px-2 py-1.5 rounded-lg border text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'border-slate-900 dark:border-slate-200 bg-slate-100/90 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-700/70 hover:border-slate-300 dark:hover:border-slate-600 text-slate-700 dark:text-slate-300'
                    }`}
                    title={`${line.name} (${line.stationCount} stations, ${line.trainCount} trains${line.isLoop ? ', Loop' : ''})`}
                  >
                    <span
                      className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                      style={{ backgroundColor: color }}
                    >
                      {line.index + 1}
                    </span>
                    {line.stationCount > 0 ? (
                      <span className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300 pr-0.5">
                        {line.stationCount}
                        {line.isLoop ? '↻' : ''}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 dark:text-slate-500 pr-0.5">
                        New
                      </span>
                    )}
                  </button>
                );
              })}

              {/* Quick Clear Active Line button (only when selected line has tracks) */}
              {activeLineObj && activeLineObj.stationCount > 0 && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.clearLine(activeLineObj.id)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 transition-colors cursor-pointer"
                  title={`Clear ${activeLineObj.name} (refunds trains, upgrades & bridges)`}
                  aria-label={`Clear ${activeLineObj.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Snip Tool */}
              <button
                type="button"
                onClick={() =>
                  engineRef.current?.selectTool(
                    hud.activeTool.kind === 'snip'
                      ? { kind: 'line', lineId: hud.lines[0].id }
                      : { kind: 'snip' }
                  )
                }
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  hud.activeTool.kind === 'snip'
                    ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="Snip Segment (or Right-Click any segment directly)"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Snip</span>
              </button>
            </div>

            <span className="h-6 w-px bg-slate-200 dark:bg-slate-700 shrink-0" aria-hidden="true" />

            {/* Draggable Fleet & Infrastructure Tokens */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Locomotives */}
              <button
                type="button"
                onPointerDown={(e) => {
                  if (hud.inventory.trainsAvailable > 0) {
                    startDockItemDrag(e, 'dock_train', 'place_train');
                  }
                }}
                disabled={hud.inventory.trainsAvailable <= 0}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-all whitespace-nowrap ${
                  hud.inventory.trainsAvailable > 0
                    ? hud.activeTool.kind === 'place_train'
                      ? 'border-[#1F6FEB] bg-[#1F6FEB]/10 text-[#1F6FEB] dark:text-[#4D96FF] cursor-grab active:cursor-grabbing'
                      : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-[#1F6FEB] cursor-grab active:cursor-grabbing'
                    : 'border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
                title="Drag onto any active metro line to deploy a Locomotive (or click then click a line)"
              >
                {hud.inventory.trainsAvailable > 0 && (
                  <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                )}
                <span>Trains</span>
                <span className="font-mono-tabular font-semibold ml-0.5">
                  {hud.inventory.trainsAvailable}
                </span>
              </button>

              {/* High-Capacity Carriages */}
              <button
                type="button"
                onPointerDown={(e) => {
                  if (hud.inventory.carriagesAvailable > 0) {
                    startDockItemDrag(e, 'dock_carriage', 'place_carriage');
                  }
                }}
                disabled={hud.inventory.carriagesAvailable <= 0}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-all whitespace-nowrap ${
                  hud.inventory.carriagesAvailable > 0
                    ? hud.activeTool.kind === 'place_carriage'
                      ? 'border-[#1F6FEB] bg-[#1F6FEB]/10 text-[#1F6FEB] dark:text-[#4D96FF] cursor-grab active:cursor-grabbing'
                      : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-[#1F6FEB] cursor-grab active:cursor-grabbing'
                    : 'border-slate-200/60 dark:border-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                }`}
                title="Drag onto any train or line to couple a +6 High-Capacity Carriage"
              >
                {hud.inventory.carriagesAvailable > 0 && (
                  <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                )}
                <span>Carriages</span>
                <span className="font-mono-tabular font-semibold ml-0.5">
                  {hud.inventory.carriagesAvailable}
                </span>
              </button>

              {/* Bridges Counter (Unboxed clean status indicator) */}
              <div
                className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  bridgesRemaining === 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-700 dark:text-slate-200'
                }`}
                title="Available Bridges / Tunnels for water crossings"
              >
                <span>Bridges</span>
                <span className="font-mono-tabular font-semibold">
                  {bridgesRemaining}/{hud.inventory.bridgesTotal}
                </span>
              </div>

              {/* Unmistakable Golden Interchange Hub Upgrade Token */}
              {hud.inventory.hubUpgradesAvailable > 0 && (
                <button
                  type="button"
                  onPointerDown={(e) => startDockItemDrag(e, 'dock_hub', 'place_hub')}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-all whitespace-nowrap cursor-grab active:cursor-grabbing ${
                    hud.activeTool.kind === 'place_hub'
                      ? 'border-amber-600 bg-amber-500 text-white shadow-sm'
                      : 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                  }`}
                  title="Drag onto any station (or click then click a station) to build a 12-capacity Interchange Hub"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Hub</span>
                  <span className="font-mono-tabular font-bold ml-0.5">
                    {hud.inventory.hubUpgradesAvailable}
                  </span>
                </button>
              )}

              {hud.inventory.expressTokensAvailable > 0 && (
                <button
                  type="button"
                  onPointerDown={(e) => startDockItemDrag(e, 'dock_express', 'place_express')}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-all whitespace-nowrap cursor-grab active:cursor-grabbing ${
                    hud.activeTool.kind === 'place_express'
                      ? 'border-[#1F6FEB] bg-[#1F6FEB] text-white shadow-sm'
                      : 'border-sky-500/70 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50'
                  }`}
                  title="Drag onto any track segment to convert to 2x Express Track"
                >
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <span>Express</span>
                  <span className="font-mono-tabular font-bold ml-0.5">
                    {hud.inventory.expressTokensAvailable}
                  </span>
                </button>
              )}

              {hud.inventory.loopPermitsAvailable > 0 && (
                <div
                  className="px-2.5 py-1.5 text-xs font-medium text-violet-700 dark:text-violet-300 flex items-center gap-1.5 whitespace-nowrap"
                  title="Drag a line endpoint onto its opposite endpoint to close a circular Loop Line"
                >
                  <span>Loop Permits</span>
                  <span className="font-mono-tabular font-semibold">
                    {hud.inventory.loopPermitsAvailable}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TITLE MENU OVERLAY ==================== */}
      {hud && hud.screen === 'TITLE_MENU' && (
        <TitleOverlay
          selectedScenario={selectedScenario}
          onSelectScenario={handleSelectScenario}
          onStart={handleStartGame}
          savedSession={savedSession}
          onResumeSavedSession={handleResumeSavedSession}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* ==================== WEEKLY COUNCIL DRAFT MODAL ==================== */}
      {hud && hud.screen === 'DRAFT_MODAL' && hud.activeDraft && (
        <DraftModal
          draft={hud.activeDraft}
          onChoose={(id) => engineRef.current?.chooseDraftOption(id)}
        />
      )}

      {/* ==================== POST-GAME EXECUTIVE DEBRIEF ==================== */}
      {hud && hud.screen === 'GAME_OVER' && hud.postGameReport && (
        <DebriefModal
          report={hud.postGameReport}
          isDark={isDark}
          onPlayAgain={() => handleStartGame(hud.scenarioId)}
          onChangeScenario={() => engineRef.current?.returnToTitle()}
        />
      )}
    </div>
  );
}

