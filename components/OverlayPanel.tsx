import React from 'react';
import type { PanelType, GameState, GlobalLeaderboardEntry } from '../types';
import { SKINS, UPGRADE_COST } from '../constants';
import { Leaderboard } from './Leaderboard';

interface OverlayPanelProps {
  panel: PanelType;
  gameState: GameState;
  globalLeaderboard: GlobalLeaderboardEntry[];
  leaderboardLoading: boolean;
  onClose: () => void;
  onStartGame: () => void;
  onGoToMenu: () => void;
  onReviveWithStars: () => void;
  onWatchReviveAd: () => void;
  onSelectSkin: (skinIndex: number) => void;
  onUpgradeMagnet: () => void;
  onUpgradeSpeed: () => void;
  onShare: () => void;
  onOpenGlobalLeaderboard: () => void;
  // New props for high score submission
  showNewBestUI: boolean;
  newBestName: string;
  onNewBestNameChange: (name: string) => void;
  onSubmitScore: () => void;
}

const PanelButton: React.FC<React.PropsWithChildren<{ onClick: () => void; variant?: 'primary' | 'ad' | 'ghost' }>> = ({ children, onClick, variant = 'primary' }) => {
  const baseClasses = 'w-full max-w-xs text-center py-3 px-5 rounded-xl border-none cursor-pointer font-black text-base transition-all duration-200 hover:scale-105 hover:-translate-y-1 focus:outline-none focus:ring-4';
  const variantClasses = {
    primary: 'bg-gradient-to-r from-[#7CE7FF] to-[#FF6FD8] text-black shadow-[0_4px_20px_rgba(124,231,255,0.3)] hover:shadow-[0_8px_32px_rgba(124,231,255,0.5)] focus:ring-cyan-400',
    ad: 'bg-gradient-to-r from-[#FFD700] to-[#ffed4a] text-black shadow-[0_4px_20px_rgba(255,215,0,0.4)] hover:shadow-[0_8px_32px_rgba(255,215,0,0.6)] focus:ring-yellow-400',
    ghost: 'bg-transparent border-2 border-[#7CE7FF] text-[#7CE7FF] shadow-none hover:bg-cyan-500/10 focus:ring-cyan-400/50'
  };
  return <button className={`${baseClasses} ${variantClasses[variant]}`} onClick={onClick}>{children}</button>;
};

export const OverlayPanel: React.FC<OverlayPanelProps> = ({ 
  panel, 
  gameState,
  globalLeaderboard,
  leaderboardLoading,
  onClose, 
  onStartGame,
  onGoToMenu,
  onReviveWithStars,
  onWatchReviveAd,
  onSelectSkin,
  onUpgradeMagnet,
  onUpgradeSpeed,
  onShare,
  onOpenGlobalLeaderboard,
  showNewBestUI,
  newBestName,
  onNewBestNameChange,
  onSubmitScore
}) => {
  if (!panel) return null;

  const renderContent = () => {
    switch (panel) {
      case 'revive':
        return (
          <>
            <h2 className="text-4xl font-black mb-2 brand-gradient-text">CRASHED!</h2>
            <div className="text-3xl font-black mb-6">{Math.floor(gameState.score)}</div>

            {showNewBestUI && (
              <div className="my-4 p-4 bg-yellow-400/10 rounded-xl ring-2 ring-yellow-400">
                <h3 className="font-bold text-yellow-200">NEW BEST SCORE!</h3>
                <p className="text-xs text-yellow-300/80 mb-2">Enter your name for the leaderboard.</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newBestName}
                    onChange={(e) => onNewBestNameChange(e.target.value)}
                    className="flex-grow bg-white/10 border border-white/20 rounded-lg px-3 py-2 text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    maxLength={12}
                  />
                  <button onClick={onSubmitScore} className="bg-yellow-400 text-black font-bold px-4 rounded-lg hover:bg-yellow-300 transition">Submit</button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-4 items-center">
              <PanelButton onClick={onReviveWithStars}>75 Stars - Continue</PanelButton>
              <PanelButton onClick={onWatchReviveAd} variant="ad">FREE Revive (Ad)</PanelButton>
              <PanelButton onClick={onStartGame} variant="ghost">New Run</PanelButton>
              <PanelButton onClick={onShare} variant="ghost">Share Score Card 🚀</PanelButton>
              <button onClick={onGoToMenu} className="text-sm mt-4 text-cyan-300 hover:underline"> Main Menu </button>
            </div>
          </>
        );
      case 'shop':
        return (
           <>
            <h2 className="text-3xl font-black mb-4 text-center">STAR SHOP (<span className="text-yellow-300">{gameState.stars} ★</span>)</h2>
            <h3 className="text-xl font-bold mt-6 mb-3 text-cyan-300">UFO SKINS</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {SKINS.map((skin, i) => {
                    const isUnlocked = gameState.unlockedSkins.includes(i);
                    const isEquipped = gameState.player.skin === i;
                    let statusText = '';
                    let statusColor = 'text-yellow-400';
                    if (isEquipped) {
                        statusText = 'EQUIPPED';
                        statusColor = 'text-cyan-400';
                    } else if (isUnlocked) {
                        statusText = 'SELECT';
                    } else {
                        statusText = `${skin.cost} ★`;
                    }

                    return (
                        <div key={skin.name} onClick={() => onSelectSkin(i)} className={`p-4 rounded-2xl border-2 transition-all duration-300 cursor-pointer bg-white/5 backdrop-blur-sm text-center ${isEquipped ? 'border-cyan-400 shadow-[0_0_20px_rgba(124,231,255,0.5)]' : 'border-white/10 hover:border-cyan-400 hover:-translate-y-2'}`}>
                            <div className="w-16 h-16 rounded-full mx-auto mb-2 border-4" style={{ background: skin.color, borderColor: skin.isSpecial ? 'transparent' : skin.color }}></div>
                            <div className="font-bold">{skin.name}</div>
                            <div className={`text-sm font-bold ${statusColor}`}>{statusText}</div>
                        </div>
                    );
                })}
            </div>
            <h3 className="text-xl font-bold mt-6 mb-3 text-pink-400">UPGRADES</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div onClick={onUpgradeMagnet} className="p-4 rounded-2xl border-2 border-white/10 hover:border-pink-400 hover:-translate-y-2 transition-all duration-300 cursor-pointer bg-white/5 backdrop-blur-sm text-center">
                    <div className="text-4xl mb-2">🧲</div>
                    <div className="font-bold">Magnet Lv.{gameState.upgrades.magnet + 1}</div>
                    <div className="text-sm text-yellow-400">{UPGRADE_COST * (gameState.upgrades.magnet + 1)} ★</div>
                 </div>
                 <div onClick={onUpgradeSpeed} className="p-4 rounded-2xl border-2 border-white/10 hover:border-pink-400 hover:-translate-y-2 transition-all duration-300 cursor-pointer bg-white/5 backdrop-blur-sm text-center">
                    <div className="text-4xl mb-2">🚀</div>
                    <div className="font-bold">Speed Start Lv.{gameState.upgrades.speedStart + 1}</div>
                    <div className="text-sm text-yellow-400">{UPGRADE_COST * (gameState.upgrades.speedStart + 1)} ★</div>
                 </div>
            </div>
            <div className="mt-8 text-center">
                <PanelButton onClick={onClose} variant="ghost">Close</PanelButton>
            </div>
          </>
        );
      case 'pause':
        return (
          <>
            <h2 className="text-4xl font-black mb-6 brand-gradient-text">PAUSED</h2>
            <div className="flex flex-col gap-4 items-center">
              <PanelButton onClick={onClose}>Resume</PanelButton>
            </div>
          </>
        );
      case 'tutorial':
        return (
          <>
            <h2 className="text-4xl font-black mb-4 brand-gradient-text">TUTORIAL</h2>
            <p className="text-lg mb-6 text-center">Swipe up/down or use W/S/Arrow Keys to change lanes.<br/>Dodge obstacles, collect stars & power-ups!</p>
            <PanelButton onClick={() => { onClose(); onStartGame(); }}>Let's Fly!</PanelButton>
          </>
        );
      case 'leaderboard':
        return (
          <>
            <h2 className="text-3xl font-black mb-2 brand-gradient-text">MY BEST RUNS</h2>
            <p className="text-xs text-gray-400 mb-4">Your top 10 local scores</p>
            <div className="flex flex-col gap-2 text-left max-h-64 overflow-y-auto pr-2">
                {gameState.leaderboard.length > 0 ? gameState.leaderboard.map((entry, i) => (
                    <div key={i} className="flex justify-between items-center bg-white/5 p-3 rounded-lg w-full">
                        <span className="font-bold text-lg truncate"><span className="text-gray-500 text-sm mr-2 w-6 inline-block">{i+1}.</span>{entry.name}</span>
                        <div className="flex flex-col items-end">
                          <span className="font-bold text-lg text-cyan-300">{entry.score.toLocaleString()}</span>
                          <span className="text-xs text-gray-400">{entry.date}</span>
                        </div>
                    </div>
                )) : <p className="text-center text-gray-400">No scores yet. Play a game!</p>}
            </div>
             <div className="mt-8 text-center flex flex-col items-center gap-4">
                <PanelButton onClick={onOpenGlobalLeaderboard}>View Global Leaderboard 🌍</PanelButton>
                <PanelButton onClick={onClose} variant="ghost">Close</PanelButton>
            </div>
          </>
        );
      case 'global_leaderboard':
        return (
            <Leaderboard 
                data={globalLeaderboard}
                loading={leaderboardLoading}
                playerBest={gameState.best}
                onClose={onClose}
            />
        )
      default:
        return null;
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 transition-opacity duration-300">
      <div className="bg-white/5 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 md:p-10 max-w-lg w-11/12 max-h-[90vh] overflow-y-auto text-center shadow-[0_30px_80px_rgba(0,0,0,0.8)]">
        {renderContent()}
      </div>
    </div>
  );
};