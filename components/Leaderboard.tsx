import React from 'react';
import type { GlobalLeaderboardEntry } from '../types';

interface LeaderboardProps {
    data: GlobalLeaderboardEntry[];
    loading: boolean;
    playerBest: number;
    onClose: () => void;
}

// Helper to convert country code to flag emoji
function countryCodeToEmoji(code: string): string {
    const OFFSET = 127397; // Offset for regional indicator symbols
    return code
        .toUpperCase()
        .split('')
        .map(char => String.fromCodePoint(char.charCodeAt(0) + OFFSET))
        .join('');
}

const PanelButton: React.FC<React.PropsWithChildren<{ onClick: () => void; variant?: 'ghost' }>> = ({ children, onClick, variant = 'ghost' }) => {
  const baseClasses = 'w-full max-w-xs text-center py-3 px-5 rounded-xl border-none cursor-pointer font-black text-base transition-all duration-200 hover:scale-105 hover:-translate-y-1 focus:outline-none focus:ring-4';
  const variantClasses = {
    ghost: 'bg-transparent border-2 border-[#7CE7FF] text-[#7CE7FF] shadow-none hover:bg-cyan-500/10 focus:ring-cyan-400/50'
  };
  return <button className={`${baseClasses} ${variantClasses[variant]}`} onClick={onClick}>{children}</button>;
};

export const Leaderboard: React.FC<LeaderboardProps> = ({ data, loading, playerBest, onClose }) => {
    return (
        <>
            <h2 className="text-3xl font-black mb-4 brand-gradient-text">GLOBAL RANKING</h2>
            <div className="flex flex-col gap-2 text-left max-h-80 overflow-y-auto pr-2 relative">
                {loading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 rounded-lg">
                        <div className="w-12 h-12 border-4 border-cyan-400 border-t-transparent rounded-full animate-spin"></div>
                    </div>
                )}
                {!loading && data.map((entry) => (
                    <div key={entry.rank} className="flex justify-between items-center bg-white/5 p-3 rounded-lg w-full">
                        <div className="flex items-center">
                            <span className="font-bold text-lg text-gray-400 w-8">{entry.rank}.</span>
                            <span className="text-2xl mr-3">{countryCodeToEmoji(entry.countryCode)}</span>
                            <span className="font-bold text-lg truncate">{entry.name}</span>
                        </div>
                        <span className="font-black text-xl text-cyan-300">{entry.score.toLocaleString()}</span>
                    </div>
                ))}
            </div>

            {playerBest > 0 && !loading && (
                <div className="mt-4 border-t-2 border-yellow-400/50 pt-4">
                     <div className="flex justify-between items-center bg-yellow-400/10 p-3 rounded-lg w-full ring-2 ring-yellow-400">
                        <div className="flex items-center">
                            <span className="font-bold text-lg text-yellow-200 w-8">YOU</span>
                             <span className="font-bold text-lg truncate">Your Best</span>
                        </div>
                        <span className="font-black text-xl text-yellow-200">{playerBest.toLocaleString()}</span>
                    </div>
                </div>
            )}

            <div className="mt-8 text-center">
                <PanelButton onClick={onClose} variant="ghost">Close</PanelButton>
            </div>
        </>
    );
};
