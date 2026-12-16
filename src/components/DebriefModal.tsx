import React, { useState } from 'react';
import { Eye, EyeOff, RotateCcw, Map } from 'lucide-react';
import { PostGameReport, STATION_TYPE_LABELS } from '../game/types';
import { StationGlyph } from './StationGlyph';

interface DebriefModalProps {
  report: PostGameReport;
  isDark: boolean;
  onPlayAgain: () => void;
  onChangeScenario: () => void;
}

export const DebriefModal: React.FC<DebriefModalProps> = ({
  report,
  isDark,
  onPlayAgain,
  onChangeScenario,
}) => {
  const [inspectingMap, setInspectingMap] = useState(false);

  if (inspectingMap) {
    return (
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2.5 bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
          Inspecting Final Network — Bottleneck at {report.causeStation?.name ?? 'Station'}
        </span>
        <button
          type="button"
          onClick={() => setInspectingMap(false)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1A1D21] dark:bg-[#1F6FEB] rounded-md cursor-pointer whitespace-nowrap"
        >
          <EyeOff className="w-3.5 h-3.5" />
          Return to Report
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-slate-900/40 dark:bg-black/60 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-7 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-slate-700/70">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {report.scenarioName} · Week {report.weeksSurvived}, Day {report.dayReached}
              {report.isNewBest ? ' · New Personal Record' : ''}
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Network Gridlock — Executive Debrief
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setInspectingMap(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5" />
            Inspect Map
          </button>
        </div>

        {/* Bottleneck Diagnosis */}
        {report.causeStation && (
          <div className="mt-5 p-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 flex items-start gap-3">
            <div className="mt-0.5 text-red-700 dark:text-red-400 shrink-0">
              <StationGlyph type={report.causeStation.type} size={20} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-red-900 dark:text-red-200">
                Primary Bottleneck: {report.causeStation.name} ({STATION_TYPE_LABELS[report.causeStation.type]})
              </h3>
              <p className="mt-1 text-xs text-red-800/90 dark:text-red-300/90 leading-relaxed">
                Overcrowded with{' '}
                <span className="font-mono-tabular font-semibold">
                  {report.causeStation.waitingCount}
                </span>{' '}
                waiting passengers (capacity{' '}
                <span className="font-mono-tabular font-semibold">
                  {report.causeStation.capacity}
                </span>
                {report.causeStation.isHub ? ', Interchange Hub' : ''}) for 35 seconds. Consider
                splitting transfer demand across an adjacent hub or adding rolling stock to its
                serving corridors.
              </p>
            </div>
          </div>
        )}

        {/* 4 Tabular KPI Metrics */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-slate-200/80 dark:border-slate-700/70">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Passengers Moved</div>
            <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
              {report.passengersDelivered}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Peak Efficiency</div>
            <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
              {report.peakEfficiency}%
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Clean Streak</div>
            <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
              {report.longestCleanStreakSec}s
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Avg Commute</div>
            <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-50">
              {report.averageCommuteSec}s
            </div>
          </div>
        </div>

        {/* Per-Line Performance Table */}
        {report.lineStats.length > 0 && (
          <div className="mt-5">
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
              Corridor Performance Breakdown
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                    <th className="py-2 font-medium">Corridor</th>
                    <th className="py-2 font-medium text-right">Stations</th>
                    <th className="py-2 font-medium text-right">Trains</th>
                    <th className="py-2 font-medium text-right">Delivered</th>
                    <th className="py-2 font-medium text-right">Load</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.lineStats.map((ls) => (
                    <tr key={ls.id} className="text-slate-800 dark:text-slate-200">
                      <td className="py-2.5 font-medium flex items-center gap-2">
                        <span
                          className="inline-block w-3 h-1.5 rounded-xs shrink-0"
                          style={{ backgroundColor: isDark ? ls.colorDark : ls.colorLight }}
                        />
                        <span>
                          {ls.name}
                          {ls.isLoop ? ' (Loop)' : ''}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular">{ls.stationCount}</td>
                      <td className="py-2.5 text-right font-mono-tabular">{ls.trainCount}</td>
                      <td className="py-2.5 text-right font-mono-tabular font-semibold">
                        {ls.delivered}
                      </td>
                      <td className="py-2.5 text-right font-mono-tabular">{ls.utilization}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-700/70 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onChangeScenario}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Map className="w-3.5 h-3.5" />
            Change Scenario
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#1A1D21] dark:bg-[#1F6FEB] hover:bg-slate-800 dark:hover:bg-[#3B82F6] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
};
