import React, { useState } from 'react';
import { Moon, Sun, Volume2, VolumeX, ArrowRight, RotateCcw } from 'lucide-react';
import { SCENARIOS, SCENARIO_ORDER } from '../game/scenarios';
import { ScenarioId } from '../game/types';
import { loadScenarioRecords, SavedSessionSummary } from '../game/engine';
import { ScenarioMiniMap, StationGlyph } from './StationGlyph';

interface TitleOverlayProps {
  selectedScenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  onStart: (id: ScenarioId) => void;
  savedSession?: SavedSessionSummary | null;
  onResumeSavedSession?: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  selectedScenario,
  onSelectScenario,
  onStart,
  savedSession,
  onResumeSavedSession,
  isDark,
  onToggleTheme,
  isMuted,
  onToggleMute,
}) => {
  const [records] = useState(() => loadScenarioRecords());

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-[#F7F6F2]/78 dark:bg-[#0F1722]/82 backdrop-blur-[3px]">
      <div className="w-full max-w-5xl max-h-[94vh] overflow-y-auto bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700/80 rounded-xl shadow-xl shadow-slate-900/5 dark:shadow-black/40 p-6 sm:p-7">
        {/* Top Row: Architectural Wordmark + Utility Controls */}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-700/70">
          <div>
            <div className="flex items-center gap-3">
              <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
                <path
                  d="M4 20 L11 20 L17 8 L24 8"
                  fill="none"
                  stroke="#D63031"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M4 10 L11 10 L17 20 L24 20"
                  fill="none"
                  stroke="#1F6FEB"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx="14"
                  cy="14"
                  r="3.2"
                  fill={isDark ? '#131F2E' : '#FFFFFF'}
                  stroke={isDark ? '#E8EDF4' : '#1E242B'}
                  strokeWidth="2"
                />
              </svg>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                Metro Architect
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              Design clean octilinear transit networks, balance scarce bridges, and engineer multi-hub transfers. Pause anytime with Spacebar to rebuild without losing resources.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              title="Switch between Light Map and Dark Blueprint Mode"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Light Map' : 'Dark Blueprint'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="p-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
              title={isMuted ? 'Unmute Sound' : 'Mute Sound'}
              aria-label={isMuted ? 'Unmute Sound' : 'Mute Sound'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* 6 City Scenarios Grid (3 x 2) */}
        <div className="mt-5">
          <div className="flex items-baseline justify-between mb-3 gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Select City Scenario (6 Cities)
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Weekly Council Draft every 60s · Civic Milestones unlock bonus gear
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {SCENARIO_ORDER.map((id) => {
              const sc = SCENARIOS[id];
              const rec = records[id] ?? { bestDelivered: 0, bestEfficiency: 0, bestWeeks: 0 };
              const isSelected = selectedScenario === id;

              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectScenario(id)}
                  onDoubleClick={() => onStart(id)}
                  className={`text-left p-3.5 rounded-lg border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'border-[#1F6FEB] bg-[#1F6FEB]/[0.05] dark:bg-[#4D96FF]/[0.10] ring-1 ring-[#1F6FEB]'
                      : 'border-slate-200 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600 bg-transparent'
                  }`}
                >
                  <div>
                    <ScenarioMiniMap scenarioId={id} isDark={isDark} />
                    <div className="mt-2.5 flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                        {sc.name}
                      </h3>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        {sc.difficultyLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {sc.description}
                    </p>
                    {sc.startingPerk && (
                      <p className="mt-1.5 text-[11.5px] font-medium text-amber-700 dark:text-amber-400">
                        {sc.startingPerk}
                      </p>
                    )}
                  </div>

                  <div className="mt-2.5 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {sc.startingLines} Lines · {sc.startingBridges} Bridges · {sc.startingTrains} Trains
                    </span>
                    {rec.bestDelivered > 0 ? (
                      <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-200">
                        Best {rec.bestDelivered}
                      </span>
                    ) : (
                      <span>Uncharted</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* District Legend + Primary Action */}
        <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <StationGlyph type="circle" size={13} /> Residential
            </span>
            <span className="inline-flex items-center gap-1.5">
              <StationGlyph type="triangle" size={13} /> Commercial
            </span>
            <span className="inline-flex items-center gap-1.5">
              <StationGlyph type="square" size={13} /> Tech
            </span>
            <span className="inline-flex items-center gap-1.5">
              <StationGlyph type="diamond" size={13} /> Financial
            </span>
            <span className="inline-flex items-center gap-1.5">
              <StationGlyph type="star" size={13} /> Cultural
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {savedSession && onResumeSavedSession && (
              <button
                type="button"
                onClick={onResumeSavedSession}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  Resume {savedSession.scenarioName} ({savedSession.passengersDelivered})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onStart(selectedScenario)}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#1A1D21] dark:bg-[#1F6FEB] hover:bg-slate-800 dark:hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Start {SCENARIOS[selectedScenario].name}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Concise Controls Reference */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span>Drag station to station to lay track</span>
          <span aria-hidden="true">·</span>
          <span>Click any station to inspect or upgrade to Hub</span>
          <span aria-hidden="true">·</span>
          <span>Right-click segment to snip &amp; refund bridge</span>
          <span aria-hidden="true">·</span>
          <span>Space to pause · Tab for heatmap</span>
        </div>
      </div>
    </div>
  );
};

