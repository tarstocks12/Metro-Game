import React from 'react';
import { ActiveDraft, DraftUpgradeId } from '../game/types';
import { DraftUpgradeDiagram } from './StationGlyph';

interface DraftModalProps {
  draft: ActiveDraft;
  onChoose: (id: DraftUpgradeId) => void;
}

export const DraftModal: React.FC<DraftModalProps> = ({ draft, onChoose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-slate-900/35 dark:bg-black/55 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl bg-white dark:bg-[#131F2E] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl p-7">
        <div className="pb-5 border-b border-slate-200/80 dark:border-slate-700/70">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            Week {draft.weekCompleted} Complete · Simulation Paused
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            City Council Engineering Draft
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Your transit authority automatically receives{' '}
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              +1 Locomotive
            </span>
            . Select one capital upgrade for the coming week.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {draft.options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChoose(opt.id)}
              className="group text-left p-5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#1F6FEB] dark:hover:border-[#4D96FF] hover:bg-[#1F6FEB]/[0.03] dark:hover:bg-[#4D96FF]/[0.08] transition-all cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="mb-4">
                  <DraftUpgradeDiagram id={opt.id} />
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50 group-hover:text-[#1F6FEB] dark:group-hover:text-[#4D96FF] transition-colors">
                  {opt.title}
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                  {opt.subtitle}
                </p>
                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {opt.detail}
                </p>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-200/70 dark:border-slate-700/60 text-xs font-semibold text-[#1F6FEB] dark:text-[#4D96FF]">
                Approve Allocation →
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
