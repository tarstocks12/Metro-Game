import React from 'react';
import { DraftUpgradeId, ScenarioId, StationType } from '../game/types';

export const StationGlyph: React.FC<{
  type: StationType;
  size?: number;
  className?: string;
  filled?: boolean;
}> = ({ type, size = 16, className = '', filled = false }) => {
  const strokeWidth = filled ? 0 : 2.2;
  const fill = filled ? 'currentColor' : 'none';
  const stroke = filled ? 'none' : 'currentColor';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      {type === 'circle' && (
        <circle cx="12" cy="12" r="8" fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
      )}
      {type === 'square' && (
        <rect
          x="5"
          y="5"
          width="14"
          height="14"
          rx="1"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      )}
      {type === 'triangle' && (
        <polygon
          points="12,3.5 21,19.5 3,19.5"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {type === 'diamond' && (
        <polygon
          points="12,3 21,12 12,21 3,12"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
      {type === 'star' && (
        <polygon
          points="12,2.8 14.8,8.7 21.3,9.5 16.5,14 17.8,20.5 12,17.3 6.2,20.5 7.5,14 2.7,9.5 9.2,8.7"
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
};

export const ScenarioMiniMap: React.FC<{
  scenarioId: ScenarioId;
  isDark: boolean;
}> = ({ scenarioId, isDark }) => {
  const water = isDark ? '#1E3A56' : '#CFE2EC';
  const land = isDark ? '#152232' : '#F3F1EA';
  const stroke = isDark ? '#325274' : '#AFCBD8';
  const lineA = isDark ? '#F25555' : '#D63031';
  const lineB = isDark ? '#4D96FF' : '#1F6FEB';
  const ink = isDark ? '#E8EDF4' : '#1E242B';

  return (
    <svg
      viewBox="0 0 220 96"
      className="w-full h-24 rounded-md border border-slate-200/80 dark:border-slate-700/70"
      aria-hidden="true"
    >
      {scenarioId === 'riverdale' && (
        <>
          <rect width="220" height="96" fill={land} />
          <path
            d="M -10 56 Q 55 62 108 48 Q 160 56 230 50"
            fill="none"
            stroke={water}
            strokeWidth="16"
            strokeLinecap="round"
          />
          <path
            d="M 108 48 Q 124 25 142 -6"
            fill="none"
            stroke={water}
            strokeWidth="12"
            strokeLinecap="round"
          />
          <polyline
            points="52,30 96,30 112,46 112,72"
            fill="none"
            stroke={lineA}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <polyline
            points="158,34 112,34 96,30"
            fill="none"
            stroke={lineB}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="52" cy="30" r="4" fill={land} stroke={ink} strokeWidth="2" />
          <polygon points="96,25 101,34 91,34" fill={land} stroke={ink} strokeWidth="1.8" />
          <rect x="108" y="68" width="8" height="8" fill={land} stroke={ink} strokeWidth="1.8" />
          <polygon points="158,29 163,34 158,39 153,34" fill={land} stroke={ink} strokeWidth="1.8" />
        </>
      )}

      {scenarioId === 'archipelago' && (
        <>
          <rect width="220" height="96" fill={water} />
          <rect x="14" y="16" width="54" height="64" rx="14" fill={land} stroke={stroke} strokeWidth="1.5" />
          <rect x="84" y="14" width="52" height="68" rx="14" fill={land} stroke={stroke} strokeWidth="1.5" />
          <rect x="152" y="16" width="54" height="64" rx="14" fill={land} stroke={stroke} strokeWidth="1.5" />
          <line x1="42" y1="48" x2="110" y2="48" stroke={lineA} strokeWidth="2.5" />
          <line x1="110" y1="48" x2="178" y2="48" stroke={lineB} strokeWidth="2.5" />
          <circle cx="42" cy="48" r="4" fill={land} stroke={ink} strokeWidth="2" />
          <polygon points="110,43 115,52 105,52" fill={land} stroke={ink} strokeWidth="1.8" />
          <rect x="174" y="44" width="8" height="8" fill={land} stroke={ink} strokeWidth="1.8" />
        </>
      )}

      {scenarioId === 'rush_hour' && (
        <>
          <rect width="220" height="96" fill={land} />
          <path
            d="M -10 40 Q 65 44 106 58 Q 152 46 230 38"
            fill="none"
            stroke={water}
            strokeWidth="16"
            strokeLinecap="round"
          />
          <polyline
            points="44,24 94,24 112,38 168,38"
            fill="none"
            stroke={lineB}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <polyline
            points="112,38 96,54 96,74"
            fill="none"
            stroke={lineA}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="24" r="4" fill={land} stroke={ink} strokeWidth="2" />
          <polygon points="112,32 118,38 112,44 106,38" fill={land} stroke={ink} strokeWidth="1.8" />
          <polygon points="96,69 101,78 91,78" fill={land} stroke={ink} strokeWidth="1.8" />
          <circle cx="168" cy="38" r="4" fill={land} stroke={ink} strokeWidth="2" />
        </>
      )}

      {scenarioId === 'twin_canals' && (
        <>
          <rect width="220" height="96" fill={land} />
          <line x1="68" y1="-6" x2="68" y2="102" stroke={water} strokeWidth="10" />
          <line x1="152" y1="-6" x2="152" y2="102" stroke={water} strokeWidth="10" />
          <line x1="-6" y1="50" x2="226" y2="50" stroke={water} strokeWidth="10" />
          <polyline
            points="40,28 110,28 110,70"
            fill="none"
            stroke={lineA}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <polyline
            points="110,28 182,28 182,70"
            fill="none"
            stroke={lineB}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="28" r="4" fill={land} stroke={ink} strokeWidth="2" />
          <polygon points="110,23 115,32 105,32" fill={land} stroke={ink} strokeWidth="1.8" />
          <rect x="106" y="66" width="8" height="8" fill={land} stroke={ink} strokeWidth="1.8" />
          <polygon points="182,23 187,28 182,33 177,28" fill={land} stroke={ink} strokeWidth="1.8" />
        </>
      )}

      {scenarioId === 'crescent_bay' && (
        <>
          <rect width="220" height="96" fill={land} />
          <path
            d="M 56 102 Q 66 48 114 48 Q 162 48 176 102 Z"
            fill={water}
            stroke={stroke}
            strokeWidth="1.2"
          />
          <line x1="114" y1="48" x2="114" y2="-6" stroke={water} strokeWidth="9" />
          <polyline
            points="38,58 84,30 144,30 182,56"
            fill="none"
            stroke={lineB}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <line x1="38" y1="58" x2="182" y2="56" stroke={lineA} strokeWidth="2" strokeDasharray="3 2" />
          <circle cx="38" cy="58" r="4" fill={land} stroke={ink} strokeWidth="2" />
          <circle cx="84" cy="30" r="6.5" fill={land} stroke="#D97706" strokeWidth="1.8" />
          <polygon points="84,26 88,33 80,33" fill={land} stroke={ink} strokeWidth="1.5" />
          <rect x="178" y="52" width="8" height="8" fill={land} stroke={ink} strokeWidth="1.8" />
        </>
      )}

      {scenarioId === 'metroplex' && (
        <>
          <rect width="220" height="96" fill={land} />
          <path d="M -8 26 L 110 50 L 228 26" fill="none" stroke={water} strokeWidth="13" strokeLinejoin="round" />
          <line x1="110" y1="50" x2="110" y2="104" stroke={water} strokeWidth="16" />
          <polygon
            points="110,22 170,62 50,62"
            fill="none"
            stroke={isDark ? '#A78BFA' : '#7C3AED'}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <polygon points="110,16 116,22 110,28 104,22" fill={land} stroke={ink} strokeWidth="1.8" />
          <rect x="46" y="58" width="8" height="8" fill={land} stroke={ink} strokeWidth="1.8" />
          <circle cx="170" cy="62" r="4" fill={land} stroke={ink} strokeWidth="2" />
        </>
      )}
    </svg>
  );
};

export const DraftUpgradeDiagram: React.FC<{ id: DraftUpgradeId }> = ({ id }) => {
  return (
    <svg viewBox="0 0 64 40" className="w-16 h-10 text-slate-800 dark:text-slate-200" aria-hidden="true">
      {id === 'new_line' && (
        <>
          <polyline
            points="6,28 24,28 38,14 58,14"
            fill="none"
            stroke="#D97706"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="6" cy="28" r="4.5" fill="currentColor" />
          <circle cx="58" cy="14" r="4.5" fill="currentColor" />
        </>
      )}
      {id === 'two_bridges' && (
        <>
          <rect x="20" y="4" width="24" height="32" rx="3" fill="#CFE2EC" opacity="0.55" />
          <line x1="8" y1="14" x2="56" y2="14" stroke="#1F6FEB" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="8" y1="26" x2="56" y2="26" stroke="#15805B" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="20" y1="9" x2="20" y2="19" stroke="currentColor" strokeWidth="2" />
          <line x1="44" y1="9" x2="44" y2="19" stroke="currentColor" strokeWidth="2" />
          <line x1="20" y1="21" x2="20" y2="31" stroke="currentColor" strokeWidth="2" />
          <line x1="44" y1="21" x2="44" y2="31" stroke="currentColor" strokeWidth="2" />
        </>
      )}
      {id === 'carriage' && (
        <>
          <rect x="6" y="13" width="22" height="14" rx="3.5" fill="#1F6FEB" />
          <line x1="28" y1="20" x2="34" y2="20" stroke="currentColor" strokeWidth="2.5" />
          <rect x="34" y="13" width="22" height="14" rx="3.5" fill="none" stroke="#1F6FEB" strokeWidth="2.5" strokeDasharray="3 2" />
          <circle cx="13" cy="18" r="1.5" fill="#fff" />
          <circle cx="20" cy="18" r="1.5" fill="#fff" />
          <circle cx="13" cy="22" r="1.5" fill="#fff" />
          <circle cx="20" cy="22" r="1.5" fill="#fff" />
        </>
      )}
      {id === 'hub_upgrade' && (
        <>
          <line x1="6" y1="20" x2="58" y2="20" stroke="#D63031" strokeWidth="3" />
          <line x1="32" y1="4" x2="32" y2="36" stroke="#1F6FEB" strokeWidth="3" />
          <circle cx="32" cy="20" r="13" fill="#D97706" opacity="0.18" />
          <circle cx="32" cy="20" r="11" fill="#FFFFFF" className="dark:fill-[#0F1722]" stroke="#D97706" strokeWidth="2.5" />
          <circle cx="32" cy="20" r="6" fill="#FFFFFF" className="dark:fill-[#0F1722]" stroke="#B45309" strokeWidth="2.2" />
        </>
      )}
      {id === 'express_track' && (
        <>
          <line x1="6" y1="20" x2="58" y2="20" stroke="#15805B" strokeWidth="7" strokeLinecap="round" />
          <line x1="10" y1="20" x2="54" y2="20" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="5 4" />
        </>
      )}
      {id === 'loop_permit' && (
        <>
          <rect
            x="12"
            y="8"
            width="40"
            height="24"
            rx="12"
            fill="none"
            stroke="#7C3AED"
            strokeWidth="3.5"
          />
          <circle cx="12" cy="20" r="3.5" fill="currentColor" />
          <circle cx="52" cy="20" r="3.5" fill="currentColor" />
          <circle cx="32" cy="8" r="3.5" fill="currentColor" />
        </>
      )}
    </svg>
  );
};
