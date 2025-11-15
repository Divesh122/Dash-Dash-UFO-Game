
import React from 'react';

interface HudProps {
  score: number;
  best: number;
  stars: number;
  combo: number;
}

const Stat: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="flex flex-col items-center font-black">
    <div className="text-xs text-[#9aa7c7] mb-1">{label}</div>
    <div className="text-2xl md:text-3xl brand-gradient-text">{value}</div>
  </div>
);

export const Hud: React.FC<HudProps> = ({ score, best, stars, combo }) => {
  return (
    <div className="absolute top-5 left-1/2 -translate-x-1/2 z-10 flex gap-4 md:gap-8 bg-white/5 backdrop-blur-lg py-2 px-4 md:py-3 md:px-6 rounded-full shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
      <Stat label="SCORE" value={Math.floor(score)} />
      <Stat label="BEST" value={Math.floor(best)} />
      <Stat label="STARS" value={stars} />
      <Stat label="COMBO" value={`${Math.floor(combo)}x`} />
    </div>
  );
};
