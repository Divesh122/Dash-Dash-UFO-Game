
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Hud } from './components/Hud';
import { OverlayPanel } from './components/OverlayPanel';
import { DailyChallengeDisplay } from './components/DailyChallengeDisplay';
import type { GameState, Obstacle, PanelType, Particle, Player, PowerUp, Star, GlobalLeaderboardEntry } from './types';
import { CONFIG, SKINS, UPGRADE_COST, ACHIEVEMENTS, STORAGE_KEY, DAILY_CHALLENGES, MOCK_LEADERBOARD_DATA } from './constants';

// --- Helper Hooks & Functions ---
const laneYs: number[] = [];
function updateLanes(H: number) {
  const spacing = H * 0.22;
  const center = H * 0.5;
  for (let i = 0; i < CONFIG.lanes; i++) {
    laneYs[i] = center + (i - 1.5) * spacing;
  }
}

let audioCtx: AudioContext | null = null;
const initAudio = () => {
    if (!audioCtx) {
        try {
            audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        } catch (e) {
            console.error("AudioContext not supported", e);
        }
    }
};

const defaultState = (initial: Partial<GameState> = {}): GameState => {
    const today = new Date().toISOString().slice(0, 10);
    let dailyChallenge = initial.dailyChallenge;
     if (!dailyChallenge || dailyChallenge.assignedDate !== today) {
        const newChallenge = DAILY_CHALLENGES[Math.floor(Math.random() * DAILY_CHALLENGES.length)];
        dailyChallenge = {
            challengeId: newChallenge.id,
            progress: 0,
            completedToday: false,
            assignedDate: today,
        };
    } else {
        // Reset progress for the day, but keep completion status
        dailyChallenge.progress = 0;
    }

    return {
      status: 'idle', paused: false, sound: initial.sound ?? true,
      score: 0, best: initial.best ?? 0, stars: initial.stars ?? 0,
      combo: 0, lives: 1, elapsed: 0, speed: 1,
      player: { lane: 1, targetLane: 1, y: 0, x: CONFIG.playerX, skin: initial.player?.skin ?? 0, trail: [] },
      achievements: initial.achievements ?? [],
      upgrades: initial.upgrades ?? { magnet: 0, speedStart: 0 },
      unlockedSkins: initial.unlockedSkins ?? [0],
      dailyChallenge,
      leaderboard: initial.leaderboard ?? [],
      tutorial: initial.tutorial ?? true,
      invincibleTimer: 0,
      starRushTimer: 0,
      lastPlayerName: initial.lastPlayerName ?? '',
   }
};

// --- Main App Component ---
export default function App() {
  const [gameState, setGameState] = useState<GameState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return defaultState(saved ? JSON.parse(saved) : {});
    } catch (e) {
      console.error("Failed to load saved state", e);
      return defaultState();
    }
  });

  // Ref to hold the latest game state for the game loop and callbacks
  const gameStateRef = useRef(gameState);
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const [panel, setPanel] = useState<PanelType>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [newHigh, setNewHigh] = useState(false);
  
  const [globalLeaderboard, setGlobalLeaderboard] = useState<GlobalLeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // State for new high score UI
  const [showNewBestUI, setShowNewBestUI] = useState(false);
  const [newBestName, setNewBestName] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameId = useRef<number | null>(null);
  const lastTime = useRef<number>(0);
  const touchY = useRef(0);
  
  const obstacles = useRef<Obstacle[]>([]);
  const powerups = useRef<PowerUp[]>([]);
  const particles = useRef<Particle[]>([]);
  const stars = useRef<Star[]>([]);
  const activeTimeouts = useRef<number[]>([]);
  
  const starsCollectedThisRun = useRef(0);
  const spawnTimer = useRef(0);
  const comboTimer = useRef(0);
  const slowMo = useRef(0);
  const shake = useRef(0);
  let nextId = useRef(0);
  
  const playSFX = useCallback((freq: number, dur = 0.08, type: OscillatorType = 'sine', vol = 0.1) => {
    if (!gameStateRef.current.sound || !audioCtx) return;
    try {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, audioCtx.currentTime);
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(0);
      o.stop(audioCtx.currentTime + dur);
    } catch (e) { console.error(e) }
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const cleanupTimeouts = () => {
    activeTimeouts.current.forEach(clearTimeout);
    activeTimeouts.current = [];
  }

  const addPlayerExplosion = (player: Player) => {
    const skinColor = SKINS[player.skin]?.color || '#7CE7FF';
    for(let i=0; i < 50; i++) {
        particles.current.push({
            id: nextId.current++,
            x: player.x,
            y: player.y,
            vx: (Math.random() - 0.5) * 800,
            vy: (Math.random() - 0.5) * 800,
            life: 1,
            decay: 0.02 + Math.random() * 0.03,
            size: 2 + Math.random() * 5,
            color: skinColor,
        });
    }
  }

  const endGame = useCallback(() => {
    cleanupTimeouts();
    const gs = gameStateRef.current;
    addPlayerExplosion(gs.player);

    const isNewHigh = gs.score > gs.best;
    if (isNewHigh) {
      setNewHigh(true);
      setTimeout(() => setNewHigh(false), 3000);
      showToast("Score submitted to Global Leaderboard!");
    }
    
    const minLeaderboardScore = gs.leaderboard.length < 10 ? 0 : gs.leaderboard[9].score;

    if (gs.score > 0 && gs.score > minLeaderboardScore) {
        setShowNewBestUI(true);
        setNewBestName(gs.lastPlayerName || 'UFO Pilot');
    }

    setGameState(prev => ({ 
        ...prev, 
        status: 'gameOver', 
        best: isNewHigh ? Math.floor(gs.score) : gs.best,
        stars: prev.stars + starsCollectedThisRun.current,
    }));
    setTimeout(() => setPanel('revive'), 800);
  }, []);
  
  const gameLoop = useCallback((time: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const gameState = gameStateRef.current; // Always use the latest state from the ref

    let dt = (time - lastTime.current) / 1000;
    if (dt > 1/30) dt = 1/30; // Frame cap
    lastTime.current = time;

    const W = canvas.width / (window.devicePixelRatio || 1);
    const H = canvas.height / (window.devicePixelRatio || 1);

    const effectiveDt = (gameState.paused || gameState.status !== 'playing') ? 0 : (slowMo.current > 0 ? dt * 0.5 : dt);
    if(slowMo.current > 0) slowMo.current = Math.max(0, slowMo.current - dt);

    let challengeJustCompleted = false;

    if (gameState.status === 'playing') {
        setGameState(prev => {
            // All state updates are based on 'prev' to ensure correctness
            let newScore = prev.score + effectiveDt * 50 * prev.speed * (1 + prev.combo * 0.05);
            let newElapsed = prev.elapsed + effectiveDt;
            let newCombo = prev.combo;
            let newSpeed = prev.speed + (CONFIG.gradualSpeedIncreaseFactor * effectiveDt);
            let newStars = prev.stars;
            let newInvincibleTimer = prev.invincibleTimer > 0 ? prev.invincibleTimer - effectiveDt : 0;
            let newStarRushTimer = prev.starRushTimer > 0 ? prev.starRushTimer - effectiveDt : 0;

            if (Math.floor(newScore / 1000) > Math.floor(prev.score / 1000) && prev.score > 0) {
                playSFX(1200 + Math.floor(newScore / 1000) * 50, 0.15, 'square');
                shake.current = 10;
            }

            if (comboTimer.current > 0) comboTimer.current -= effectiveDt;
            if (comboTimer.current <= 0) newCombo = Math.floor(newCombo * CONFIG.comboDecay);
            
            spawnTimer.current += effectiveDt;
            if (spawnTimer.current > CONFIG.spawnBase / prev.speed) {
                spawnTimer.current = 0;
                 if (prev.score > 500 && Math.random() < 0.25) {
                    obstacles.current.push({ id: nextId.current++, x: W + 100, type: 'wall', lane: -1, gapLane: Math.floor(Math.random() * CONFIG.lanes), size: 60, passed: false });
                } else {
                    obstacles.current.push({ id: nextId.current++, x: W + 100, type: 'block', lane: Math.floor(Math.random() * CONFIG.lanes), size: 40 + Math.random() * 40, passed: false });
                }

                if (Math.random() < CONFIG.powerupChance) powerups.current.push({ id: nextId.current++, x: W + 100, type: ['shield', 'speed', 'slow', 'starRush'][Math.floor(Math.random() * 4)] as any, y: laneYs[Math.floor(Math.random() * CONFIG.lanes)], collected: false });
                
                const starSpawnChance = newStarRushTimer > 0 ? 0.9 : CONFIG.starChance;
                if (Math.random() < starSpawnChance) stars.current.push({ id: nextId.current++, x: W + 100, y: laneYs[Math.floor(Math.random() * CONFIG.lanes)], collected: false });
            }

            const playerY = prev.player.y + (laneYs[prev.player.targetLane] - prev.player.y) * 15 * effectiveDt;
            const newPlayer = {...prev.player, y: playerY };
            newPlayer.trail.push({ x: newPlayer.x, y: newPlayer.y });
            if (newPlayer.trail.length > 15) newPlayer.trail.shift();

            obstacles.current.forEach(o => {
                o.x -= CONFIG.baseSpeed * prev.speed * effectiveDt;
                if (!o.passed && o.x < newPlayer.x) {
                    o.passed = true;
                    newCombo += o.type === 'wall' ? CONFIG.wallPassCombo : 1;
                    newCombo = Math.min(CONFIG.maxCombo, newCombo);
                    comboTimer.current = 3;
                    playSFX(800 + newCombo * 20, 0.12);
                    newScore += 10 * newCombo;
                }
                if (!o.nearMissed && o.type === 'block' && o.lane !== newPlayer.lane && Math.abs(o.lane - newPlayer.lane) === 1 && Math.abs(newPlayer.x - o.x) < 30) {
                    o.nearMissed = true;
                    newScore += CONFIG.nearMissScore;
                    newCombo = Math.min(CONFIG.maxCombo, newCombo + 1);
                    playSFX(1200, 0.08, 'triangle');
                    shake.current = 5;
                }
            });
            powerups.current.forEach(p => p.x -= 200 * prev.speed * effectiveDt);
            stars.current.forEach(s => s.x -= 200 * prev.speed * effectiveDt);
            
            obstacles.current = obstacles.current.filter(o => o.x > -o.size);
            powerups.current = powerups.current.filter(p => p.x > -50);
            stars.current = stars.current.filter(s => s.x > -50);
            
            let isHit = false;
            if (prev.invincibleTimer <= 0) {
                for (const o of obstacles.current) {
                    const checkX = Math.abs(newPlayer.x - o.x) < 22 + o.size * 0.5;
                    if(o.type === 'wall') {
                        if (o.gapLane !== newPlayer.lane && checkX) { isHit = true; break; }
                    } else {
                        if (o.lane === newPlayer.lane && checkX) { isHit = true; break; }
                    }
                }
            }
            
            for (const p of powerups.current) {
                if (!p.collected && Math.hypot(newPlayer.x - p.x, newPlayer.y - p.y) < 50) {
                    p.collected = true; playSFX(1200, 0.1);
                    if (p.type === 'shield') newInvincibleTimer = 5; // Use invincible timer for shield
                    if (p.type === 'starRush') newStarRushTimer = 5;
                    if (p.type === 'speed') {
                        newSpeed *= 1.5; 
                        const timeoutId = window.setTimeout(() => {
                           setGameState(gs => ({...gs, speed: gs.speed / 1.5}));
                           activeTimeouts.current = activeTimeouts.current.filter(id => id !== timeoutId);
                        }, 5000);
                        activeTimeouts.current.push(timeoutId);
                    }
                    if (p.type === 'slow') slowMo.current = CONFIG.slowMoDuration;
                }
            }
            for (const s of stars.current) {
                if (!s.collected && Math.hypot(newPlayer.x - s.x, newPlayer.y - s.y) < 50) {
                    s.collected = true; playSFX(1000, 0.1);
                    starsCollectedThisRun.current += 1;
                }
            }
            
            let newDailyChallenge = prev.dailyChallenge;
            if (!prev.dailyChallenge.completedToday) {
                const challenge = DAILY_CHALLENGES.find(c => c.id === prev.dailyChallenge.challengeId);
                if (challenge) {
                    let currentProgress = 0;
                    if (challenge.metric === 'score') currentProgress = newScore;
                    if (challenge.metric === 'elapsed') currentProgress = newElapsed;
                    if (challenge.metric === 'starsCollected') currentProgress = starsCollectedThisRun.current;

                    newDailyChallenge = { ...prev.dailyChallenge, progress: currentProgress };
                    if (currentProgress >= challenge.goal) {
                        challengeJustCompleted = true;
                        newStars += challenge.reward;
                        newDailyChallenge = { ...newDailyChallenge, completedToday: true };
                    }
                }
            }
            
            if (isHit) {
                playSFX(200, 0.2, 'sawtooth', 0.15);
                shake.current = 20;
                endGame();
                return { ...prev, status: 'gameOver', lives: 0, invincibleTimer: 0 };
            }

            return { ...prev, score: newScore, elapsed: newElapsed, combo: newCombo, speed: newSpeed, player: newPlayer, dailyChallenge: newDailyChallenge, stars: newStars, invincibleTimer: newInvincibleTimer, starRushTimer: newStarRushTimer };
        });
    }

    // --- Rendering ---
    const DPR = window.devicePixelRatio || 1;
    ctx.save();
    ctx.scale(DPR, DPR);
    if (shake.current > 1) { ctx.translate((Math.random() - 0.5) * shake.current, (Math.random() - 0.5) * shake.current); shake.current *= 0.9; }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#040712'; ctx.fillRect(0, 0, W, H);
    
    if(gameState.status === 'playing' || gameState.status === 'gameOver') {
        ctx.strokeStyle = '#7CE7FF'; ctx.lineWidth = 2; ctx.shadowColor = '#7CE7FF'; ctx.shadowBlur = 10;
        laneYs.forEach(y => { ctx.globalAlpha = 0.3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); });
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;

        obstacles.current.forEach(o => {
          ctx.fillStyle = '#FF6FD8'; ctx.shadowColor = '#FF6FD8'; ctx.shadowBlur = 20;
          if (o.type === 'wall') {
            for (let i = 0; i < CONFIG.lanes; i++) {
              if (i !== o.gapLane) {
                ctx.fillRect(o.x - o.size / 2, laneYs[i] - o.size / 2, o.size, o.size);
              }
            }
          } else {
            ctx.fillRect(o.x - o.size / 2, laneYs[o.lane] - o.size / 2, o.size, o.size);
          }
        });
        powerups.current.forEach(p => { 
            if(!p.collected) { 
                ctx.fillStyle = p.type === 'shield' ? '#7CE7FF' : p.type === 'speed' ? '#FF4500' : p.type === 'slow' ? '#00FF88' : '#FFD700'; 
                ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 20; 
                if (p.type === 'starRush') {
                    ctx.font = '30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🌟', p.x, p.y);
                } else {
                    ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, Math.PI * 2); ctx.fill(); 
                }
            }
        });
        stars.current.forEach(s => { if(!s.collected) { ctx.fillStyle = '#FFD700'; ctx.shadowColor = '#FFD700'; ctx.shadowBlur = 20; ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', s.x, s.y); }});

        const isInvincible = gameState.invincibleTimer > 0;
        const blinkOn = Math.floor(gameState.invincibleTimer * 10) % 2 === 0;
        
        if (gameState.status !== 'gameOver' && (!isInvincible || blinkOn)) {
            const skin = SKINS[gameState.player.skin];
            const playerSkinColor = skin?.color || '#7CE7FF';
            
            if (skin.isSpecial && skin.name === 'Rainbow' && (gameState.status === 'playing' || gameState.status === 'gameOver')) {
              const rainbowGrad = ctx.createLinearGradient(gameState.player.x - 22, gameState.player.y, gameState.player.x + 22, gameState.player.y);
              rainbowGrad.addColorStop(0, `hsl(${time/10 % 360}, 100%, 70%)`);
              rainbowGrad.addColorStop(1, `hsl(${(time/10 + 180) % 360}, 100%, 70%)`);
              ctx.fillStyle = rainbowGrad;
              ctx.shadowColor = `hsl(${(time/10 + 90) % 360}, 100%, 70%)`;
            } else {
              ctx.fillStyle = playerSkinColor;
              ctx.shadowColor = playerSkinColor;
            }
            
            gameState.player.trail.forEach((p, i) => { ctx.globalAlpha = (i / gameState.player.trail.length) * 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, 20 * (i / gameState.player.trail.length), 0, Math.PI * 2); ctx.fill(); });
            ctx.globalAlpha = 1;
            ctx.shadowBlur = 25;
            ctx.beginPath(); ctx.arc(gameState.player.x, gameState.player.y, 22, 0, Math.PI * 2); ctx.fill();
            if (isInvincible) {
                ctx.strokeStyle = '#7CE7FF';
                ctx.lineWidth = 4;
                ctx.globalAlpha = 0.5 + Math.sin(time / 50) * 0.5;
                ctx.beginPath();
                ctx.arc(gameState.player.x, gameState.player.y, 30, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }
            ctx.fillStyle = '#012345'; ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.arc(gameState.player.x, gameState.player.y, 12, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = playerSkinColor; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(gameState.player.x, gameState.player.y, 18, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }
    
    if (gameState.starRushTimer > 0) {
      ctx.globalAlpha = Math.min(0.3, gameState.starRushTimer / 5);
      const rushGrad = ctx.createRadialGradient(W/2, H/2, 100, W/2, H/2, W/2);
      rushGrad.addColorStop(0, 'rgba(255, 215, 0, 0.5)');
      rushGrad.addColorStop(1, 'rgba(255, 215, 0, 0)');
      ctx.fillStyle = rushGrad;
      ctx.fillRect(0,0,W,H);
      ctx.globalAlpha = 1;
    }

    particles.current.forEach((p, i) => {
        p.life -= p.decay * dt * 60;
        if(p.life <= 0) particles.current.splice(i, 1);
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.98; p.vy *= 0.98;
        ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
    });
    ctx.globalAlpha = 1;

    if (challengeJustCompleted) {
        const challenge = DAILY_CHALLENGES.find(c => c.id === gameState.dailyChallenge.challengeId);
        if (challenge) showToast(`Challenge Complete! +${challenge.reward} ★`);
    }

    ctx.restore();
    animationFrameId.current = requestAnimationFrame(gameLoop);
  }, [endGame, playSFX]);
  
  const startGame = useCallback(() => {
    cleanupTimeouts();
    setPanel(null);
    setShowNewBestUI(false);
    setGameState(prev => ({
        ...defaultState(prev),
        status: 'playing', paused: false, score: 0, lives: 1, elapsed: 0,
        speed: 1 + prev.upgrades.speedStart * 0.2, combo: 0, invincibleTimer: 0, starRushTimer: 0,
        player: { ...prev.player, lane: 1, targetLane: 1, y: laneYs[1], trail: [] },
        dailyChallenge: { ...prev.dailyChallenge, progress: 0 }
    }));
    obstacles.current = [];
    powerups.current = [];
    particles.current = [];
    stars.current = [];
    starsCollectedThisRun.current = 0;
    comboTimer.current = 0;
    slowMo.current = 0;
    lastTime.current = performance.now();
    if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    animationFrameId.current = requestAnimationFrame(gameLoop);
  }, [gameLoop]);

  const goToMenu = useCallback(() => {
    setPanel(null);
    setShowNewBestUI(false);
    setGameState(prev => ({
        ...defaultState(prev),
        status: 'idle',
    }));
    obstacles.current = [];
    powerups.current = [];
    particles.current = [];
    stars.current = [];
    if (animationFrameId.current) {
        cancelAnimationFrame(animationFrameId.current);
        animationFrameId.current = null;
    }
    // Rerender once to clear canvas
    requestAnimationFrame(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if(!canvas || !ctx) return;
        const DPR = window.devicePixelRatio || 1;
        const W = canvas.width / DPR;
        const H = canvas.height / DPR;
        ctx.save();
        ctx.scale(DPR, DPR);
        ctx.clearRect(0,0, W, H);
        ctx.fillStyle = '#040712'; ctx.fillRect(0, 0, W, H);
        ctx.restore();
    });
  }, []);

  const changeLane = useCallback((dir: number) => {
    const gs = gameStateRef.current;
    if (gs.status !== 'playing' || gs.paused) return;
    setGameState(prev => {
        const newLane = Math.max(0, Math.min(CONFIG.lanes - 1, prev.player.lane + dir));
        if (newLane !== prev.player.lane) {
            playSFX(880, 0.06);
            return { ...prev, player: { ...prev.player, targetLane: newLane, lane: newLane } };
        }
        return prev;
    });
  }, [playSFX]);

  const togglePause = useCallback(() => {
    const gs = gameStateRef.current;
    if (gs.status !== 'playing') return;
    setGameState(prev => ({ ...prev, paused: !prev.paused }));
    setPanel(p => p ? null : 'pause');
  }, []);

  const handleSubmitScore = useCallback(() => {
    if (!newBestName.trim()) {
        showToast("Please enter a name!");
        return;
    }

    setGameState(prev => {
        const newEntry = { score: Math.floor(prev.score), name: newBestName.trim(), date: new Date().toLocaleDateString() };
        const newLeaderboard = [newEntry, ...prev.leaderboard].sort((a, b) => b.score - a.score).slice(0, 10);
        return {
            ...prev,
            leaderboard: newLeaderboard,
            lastPlayerName: newBestName.trim(),
        };
    });

    setShowNewBestUI(false);
    showToast("Score saved to local leaderboard!");
  }, [newBestName]);

  const revive = useCallback(() => {
    setPanel(null);
    setShowNewBestUI(false);
    setGameState(prev => ({...prev, lives: 1, status: 'playing', speed: prev.speed * 0.8, invincibleTimer: 2 }));
    obstacles.current = obstacles.current.filter(o => o.x > CONFIG.playerX + 200);
    lastTime.current = performance.now();
    if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    animationFrameId.current = requestAnimationFrame(gameLoop);
  }, [gameLoop]);

  useEffect(() => {
    const handleResize = () => { if (canvasRef.current) { const DPR = window.devicePixelRatio || 1; const rect = canvasRef.current.getBoundingClientRect(); canvasRef.current.width = rect.width * DPR; canvasRef.current.height = rect.height * DPR; updateLanes(rect.height); }};
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    animationFrameId.current = requestAnimationFrame(gameLoop);
    return () => { if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current); cleanupTimeouts() };
  }, [gameLoop]);
  
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => { if (['ArrowUp', 'w', 'W'].includes(e.key)) changeLane(-1); if (['ArrowDown', 's', 'S'].includes(e.key)) changeLane(1); if (e.key.toLowerCase() === 'p') togglePause(); };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [changeLane, togglePause]);

  useEffect(() => {
    try {
      // Exclude volatile state from being saved
      const { status, paused, score, combo, lives, elapsed, speed, player, invincibleTimer, starRushTimer, ...rest } = gameState;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rest, player: { skin: player.skin }}));
    } catch (e) {
        console.error("Failed to save state:", e);
    }
  }, [gameState]);
  
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    initAudio(); touchY.current = e.clientY;
    if (gameStateRef.current.status === 'idle') { 
        if (gameStateRef.current.tutorial) { 
            setPanel('tutorial'); 
            setGameState(p => ({...p, tutorial: false})); 
        } else { 
            startGame(); 
        } 
    }
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => { if (Math.abs(touchY.current - e.clientY) > 20) { changeLane(touchY.current > e.clientY ? -1 : 1); }};

  const handleReviveWithStars = () => { if (gameState.stars >= CONFIG.reviveCost) { setGameState(p => ({...p, stars: p.stars - CONFIG.reviveCost})); revive(); } else { showToast("Not enough stars!"); } };
  const handleWatchAd = () => { showToast("Ad reward! +25 stars"); setGameState(p => ({...p, stars: p.stars + 25})); };
  const handleWatchReviveAd = () => { setPanel(null); showToast("Watching ad for revive..."); setTimeout(() => { showToast("Revived!"); revive(); }, 2000); };
  const handleSelectSkin = (skinIndex: number) => {
    const skin = SKINS[skinIndex];
    const isUnlocked = gameState.unlockedSkins.includes(skinIndex);
    if (isUnlocked) {
        setGameState(p => ({ ...p, player: { ...p.player, skin: skinIndex } }));
        showToast(`${skin.name} skin equipped!`);
    } else {
        if (gameState.stars >= skin.cost) {
            setGameState(p => ({
                ...p,
                stars: p.stars - skin.cost,
                unlockedSkins: [...p.unlockedSkins, skinIndex],
                player: { ...p.player, skin: skinIndex }
            }));
            showToast(`Unlocked ${skin.name} skin!`);
        } else {
            showToast("Not enough stars!");
        }
    }
  };
  const handleUpgrade = (type: 'magnet' | 'speedStart') => {
    const cost = UPGRADE_COST * (gameState.upgrades[type] + 1);
    if (gameState.stars >= cost) {
      setGameState(p => ({ ...p, stars: p.stars - cost, upgrades: { ...p.upgrades, [type]: p.upgrades[type] + 1 } }));
      showToast(`${type === 'magnet' ? 'Magnet' : 'Speed Start'} upgraded!`);
    } else { showToast("Not enough stars!"); }
  };

  const generateShareImage = async (score: number): Promise<File | null> => {
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 400;
      const ctx = canvas.getContext('2d');
      if(!ctx) return null;

      // Background
      const grad = ctx.createLinearGradient(0,0,0,400);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#040712');
      ctx.fillStyle = grad;
      ctx.fillRect(0,0,800,400);

      // Title
      ctx.font = 'bold 72px Inter, sans-serif';
      const titleGrad = ctx.createLinearGradient(0,0,800,0);
      titleGrad.addColorStop(0, '#7CE7FF');
      titleGrad.addColorStop(1, '#FF6FD8');
      ctx.fillStyle = titleGrad;
      ctx.textAlign = 'center';
      ctx.fillText('UFO DASH', 400, 100);

      // Score
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 120px Inter, sans-serif';
      ctx.fillText(score.toLocaleString(), 400, 250);

      ctx.fillStyle = '#9aa7c7';
      ctx.font = '32px Inter, sans-serif';
      ctx.fillText('Can you beat my score?', 400, 320);

      // Add URL to the image
      ctx.fillStyle = '#7CE7FF';
      ctx.font = '24px Inter, sans-serif';
      ctx.fillText('divesh122.github.io/UFO-Dash/', 400, 370);

      return new Promise(resolve => {
        canvas.toBlob(blob => {
            if(!blob) return resolve(null);
            resolve(new File([blob], 'score.png', { type: 'image/png' }));
        }, 'image/png');
      });
  }
  
  const handleShare = useCallback(async () => {
    const gs = gameStateRef.current;
    const score = Math.floor(gs.score);
    const gameUrl = 'https://divesh122.github.io/UFO-Dash/';
    const text = `I scored ${score} in UFO Dash! Can you beat my score? 🛸 #UFODash`;
    const textWithUrl = `I scored ${score} in UFO Dash! Play here: ${gameUrl} 🛸 #UFODash`;
    
    try {
        const imageFile = await generateShareImage(score);
        if (imageFile && navigator.canShare && navigator.canShare({ files: [imageFile] })) {
            await navigator.share({
                files: [imageFile],
                title: 'UFO Dash High Score!',
                text: text, // Keep text clean, URL is on image
                url: gameUrl // Provide URL for link previews
            });
        } else {
            // Fallback for browsers that can't share files
            if(navigator.share) {
                await navigator.share({ 
                  title: 'UFO Dash High Score!', 
                  text: text,
                  url: gameUrl // Use the URL field for better previews
                });
            } else {
                navigator.clipboard.writeText(textWithUrl);
                showToast("Copied to clipboard!");
            }
        }
    } catch (err: any) {
         if (err.name !== 'AbortError') {
            console.error("Couldn't share", err);
            showToast("Sharing failed.");
         }
    }
  }, []);
  
  const handleOpenGlobalLeaderboard = useCallback(() => {
    setPanel('global_leaderboard');
    setLeaderboardLoading(true);
    // Simulate API fetch
    setTimeout(() => {
        setGlobalLeaderboard(MOCK_LEADERBOARD_DATA);
        setLeaderboardLoading(false);
    }, 1500);
  }, []);

  const currentChallenge = DAILY_CHALLENGES.find(c => c.id === gameState.dailyChallenge.challengeId)!;

  return (
    <div className="flex flex-col items-center justify-center gap-5 p-5 min-h-screen w-full touch-none select-none overflow-hidden">
      <div className="w-full max-w-4xl flex justify-between items-center py-3 px-5 rounded-2xl bg-white/5 backdrop-blur-xl shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
        <div className="font-black tracking-widest text-lg md:text-2xl brand-gradient-text">UFO DASH</div>
        <div className="flex items-center gap-2">
            <DailyChallengeDisplay challenge={currentChallenge} dailyState={gameState.dailyChallenge} />
            <button onClick={() => setPanel('leaderboard')} className="bg-transparent border-2 border-cyan-400 text-cyan-400 p-2 rounded-lg text-xl hover:bg-cyan-500/10 transition">🏆</button>
            <button onClick={() => setPanel('shop')} className="bg-transparent border-2 border-cyan-400 text-cyan-400 p-2 rounded-lg text-xl hover:bg-cyan-500/10 transition">🛒</button>
            <button onClick={() => setGameState(p => ({...p, sound: !p.sound}))} className="bg-transparent border-2 border-cyan-400 text-cyan-400 p-2 rounded-lg text-xl hover:bg-cyan-500/10 transition">{gameState.sound ? '🔊' : '🔇'}</button>
        </div>
      </div>
      
      <div className="w-full max-w-4xl aspect-[16/9] p-2 sm:p-5 rounded-2xl bg-gradient-to-br from-white/10 to-white/5 shadow-[0_20px_60px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.1)]">
        <div 
          className="relative w-full h-full rounded-2xl overflow-hidden bg-[radial-gradient(ellipse_at_top_left,rgba(124,231,255,0.05),transparent_70%)] shadow-[inset_0_0_100px_rgba(0,0,0,0.5)] cursor-pointer"
          onPointerDown={handlePointerDown} 
          onPointerUp={handlePointerUp}
        >
            <canvas ref={canvasRef} className="w-full h-full block"/>
            
            {gameState.status === 'idle' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-20 pointer-events-none">
                    <h1 className="text-6xl md:text-8xl font-black brand-gradient-text animate-pulse">UFO DASH</h1>
                    <p className="text-xl mt-4 text-cyan-200">Tap to Start</p>
                </div>
            )}
            
            {(gameState.status === 'playing' || gameState.status === 'gameOver') && <Hud score={gameState.score} best={gameState.best} stars={gameState.stars} combo={gameState.combo} />}
            {toast && <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-gradient-to-r from-yellow-400 to-orange-500 text-black py-2 px-6 rounded-full font-bold shadow-lg animate-bounce">{toast}</div>}
            {newHigh && <div className="absolute top-5 right-5 bg-gradient-to-r from-yellow-400 to-orange-500 text-black py-3 px-5 rounded-full font-black text-lg shadow-[0_10px_40px_rgba(255,215,0,0.6)] animate-pulse">NEW BEST!</div>}
            
            {gameState.status === 'playing' && <>
                <div onClick={handleWatchAd} className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-white/5 backdrop-blur-lg py-2 px-5 rounded-full shadow-[0_8px_32px_rgba(0,0,0,0.4)] font-bold text-cyan-300 cursor-pointer transition hover:bg-cyan-500/10">+25 Stars ▶️</div>
                <button onClick={togglePause} className="absolute bottom-5 right-5 bg-transparent border-2 border-cyan-400 text-cyan-400 w-12 h-12 rounded-full text-xl hover:bg-cyan-500/10 transition">{gameState.paused ? '▶️' : '⏸️'}</button>
            </>}
        </div>
      </div>

      <div className="text-center text-[#9aa7c7] text-xs"> Tap canvas to start! Swipe / ↑↓ WASD • P=Pause </div>

      <OverlayPanel 
        panel={panel} 
        gameState={gameState}
        globalLeaderboard={globalLeaderboard}
        leaderboardLoading={leaderboardLoading}
        onClose={panel === 'pause' ? togglePause : () => setPanel(null)} 
        onStartGame={startGame}
        onGoToMenu={goToMenu}
        onReviveWithStars={handleReviveWithStars} 
        onWatchReviveAd={handleWatchReviveAd} 
        onSelectSkin={handleSelectSkin} 
        onUpgradeMagnet={() => handleUpgrade('magnet')}
        onUpgradeSpeed={() => handleUpgrade('speedStart')}
        onShare={handleShare}
        onOpenGlobalLeaderboard={handleOpenGlobalLeaderboard}
        showNewBestUI={showNewBestUI}
        newBestName={newBestName}
        onNewBestNameChange={setNewBestName}
        onSubmitScore={handleSubmitScore}
      />
    </div>
  );
}
