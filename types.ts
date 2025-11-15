export interface Player {
  lane: number;
  targetLane: number;
  y: number;
  x: number;
  skin: number;
  trail: { x: number; y: number }[];
}

export interface Obstacle {
  id: number;
  x: number;
  type: 'block' | 'wall' | 'chaser';
  lane: number;
  size: number;
  passed: boolean;
  gapLane?: number; // for wall type
  nearMissed?: boolean;
}

export type PowerUpType = 'shield' | 'speed' | 'slow' | 'starRush';

export interface PowerUp {
  id: number;
  x: number;
  y: number;
  type: PowerUpType;
  collected: boolean;
}

export interface Star {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  size: number;
  color: string;
}

export interface Upgrades {
  magnet: number;
  speedStart: number;
}

export interface Achievement {
  id: string;
  name: string;
  desc: string;
  condition: (gameState: GameState) => boolean;
}

export interface DailyChallenge {
  id: string;
  description: string;
  metric: 'score' | 'starsCollected' | 'elapsed';
  goal: number;
  reward: number;
}

export interface DailyChallengeState {
  challengeId: string;
  progress: number;
  completedToday: boolean;
  assignedDate: string; // YYYY-MM-DD
}

export interface LeaderboardEntry {
    score: number;
    name: string;
    date: string;
}

export interface GlobalLeaderboardEntry {
  rank: number;
  name: string;
  score: number;
  countryCode: string;
}


export interface GameState {
  status: 'idle' | 'playing' | 'gameOver';
  paused: boolean;
  sound: boolean;
  score: number;
  best: number;
  stars: number;
  combo: number;
  lives: number;
  elapsed: number;
  speed: number;
  player: Player;
  achievements: string[];
  upgrades: Upgrades;
  unlockedSkins: number[];
  dailyChallenge: DailyChallengeState;
  leaderboard: LeaderboardEntry[];
  tutorial: boolean;
  invincibleTimer: number;
  starRushTimer: number;
  lastPlayerName: string;
}

export type PanelType = 'revive' | 'shop' | 'pause' | 'tutorial' | 'settings' | 'leaderboard' | 'global_leaderboard' | null;