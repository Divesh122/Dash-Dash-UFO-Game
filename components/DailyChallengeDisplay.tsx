
import React from 'react';
import type { DailyChallenge, DailyChallengeState } from '../types';

interface DailyChallengeDisplayProps {
  challenge: DailyChallenge;
  dailyState: DailyChallengeState;
}

export const DailyChallengeDisplay: React.FC<DailyChallengeDisplayProps> = ({ challenge, dailyState }) => {
  const { description, goal } = challenge;
  const { progress, completedToday } = dailyState;

  const percentage = completedToday ? 100 : Math.min(100, (progress / goal) * 100);

  return (
    <div className="hidden sm:flex items-center gap-3 bg-white/5 backdrop-blur-lg py-2 px-4 rounded-full">
      <div className="text-sm font-bold text-yellow-300">{completedToday ? '✅' : '🎯'}</div>
      <div className="flex flex-col">
        <div className="text-xs font-semibold text-white/80 whitespace-nowrap">{description}</div>
        <div className="w-24 h-2 bg-black/30 rounded-full overflow-hidden mt-1">
          <div
            className="h-full bg-gradient-to-r from-yellow-400 to-orange-500 transition-all duration-300"
            style={{ width: `${percentage}%` }}
          ></div>
        </div>
      </div>
    </div>
  );
};
