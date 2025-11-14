/* game.js - Dash Dash UFO (Neon, 4 lanes)
   Comments explain design choices & important lines.
   No external libs required. If enabling Firebase, uncomment SDKs in index.html and set FIREBASE_ENABLED=true + config below.
*/

/* ===========================
   CONFIG & CONSTANTS
   =========================== */
const CONFIG = {
  lanes: 4,                      // 4 lanes for higher skill ceiling
  lanePadding: 60,               // vertical padding from top/bottom edges
  baseSpeed: 260,                // base obstacles speed (px/s)
  speedIncrementEvery: 10,       // seconds -> speed increases
  speedMultiplierPerStep: 1.06,  // slight multiplier every step
  spawnIntervalBase: 1.1,        // seconds between spawns initial
  spawnTightenPerStep: 0.93,     // spawn interval multiplier per step
  laneChangeDuration: 140,       // ms animation for lane change at base speed
  laneChangeDurationFast: 90,    // ms when faster
  gravitySim: false,             // not needed; lateral lane shifts only
  phaseTimes: [20, 45, 80],      // cutoffs for phases 1..4
  impossibleScoreLimit: 50000,   // anti-cheat
  interstitialEvery: 5,          // placeholder
};

/* ===========================
   CANVAS & UI ELEMENTS
   =========================== */
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let DPR = window.devicePixelRatio || 1;
let CSSW, CSSH;

function resizeCanvas(){
  // responsive sized canvas - we choose a comfortable width
  const maxWidth = Math.min(window.innerWidth * 0.86, 900);
  const w = Math.max(560, maxWidth);
  const h = Math.round(w * 0.66);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  canvas.width = Math.floor(w * DPR);
  canvas.height = Math.floor(h * DPR);
  CSSW = canvas.width / DPR;
  CSSH = canvas.height / DPR;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

/* UI refs */
const uiScore = document.getElementById('uiScore');
const uiBest  = document.getElementById('uiBest');
const uiRunT  = document.getElementById('uiRunT');
const uiLives = document.getElementById('uiLives');
const uiLeaderLocal = document.getElementById('leaderLocal');
const overlay = document.getElementById('uiOverlay');
const newHighEl = document.getElementById('newHigh');

/* Buttons */
const btnRestart = document.getElementById('btnRestart');
const btnPause   = document.getElementById('btnPause');
const btnMute    = document.getElementById('btnMute');
const btnSettings= document.getElementById('btnSettings');
const btnLogin   = document.getElementById('btnLogin');
const btnReward  = document.getElementById('btnReward');
const btnUpload  = document.getElementById('btnUpload');

btnRestart.addEventListener('click', quickRestart);
btnPause.addEventListener('click', ()=>{ paused = !paused; btnPause.textContent = paused ? 'Resume' : 'Pause'; });
btnMute.addEventListener('click', ()=>{ soundOn = !soundOn; btnMute.textContent = soundOn ? 'Sound: On' : 'Sound: Off'; state.settings.sound = soundOn; saveLocal(); });
btnSettings.addEventListener('click', openSettings);
btnReward.addEventListener('click', ()=>{ /* rewarded ad placeholder -> grant life */ lives += 1; updateUI(); console.log('[Ad] Rewarded placeholder - grant +1 life'); });
btnUpload.addEventListener('click', ()=>uploadScore(Math.floor(score)).then(()=>alert('Uploaded (or queued)')).catch(e=>alert('Upload failed: '+e.message)));

/* ===========================
   AUDIO (procedural SFX)
   =========================== */
let soundOn = true;
function playTone(freq, time=0.06, type='sine', vol=0.06){
  if(!soundOn) return;
  try{
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g); g.connect(ac.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + time);
    o.stop(ac.currentTime + time + 0.02);
  }catch(e){}
}
function sfxMove(){ playTone(880, 0.04, 'sine', 0.06); }
function sfxNear(){ playTone(1500, 0.06, 'sine', 0.06); }
function sfxCrash(){ playTone(120, 0.16, 'sawtooth', 0.12); }
function sfxLevelUp(){ playTone(1000, 0.12, 'triangle', 0.08); }

/* ===========================
   PERSISTENCE (local backup + leaderboard)
   =========================== */
const LOCAL_KEY = 'dashdashufo_v1';
let state = {
  best: 0,
  stars: 0,
  runs: 0,
  settings: { sound: true, theme: 'dark' },
  leaderboardLocal: []
};
(function loadLocal(){ try{ const raw = localStorage.getItem(LOCAL_KEY); if(raw) Object.assign(state, JSON.parse(raw)); }catch(e){ console.warn(e); } updateUI(); })();
function saveLocal(){ try{ localStorage.setItem(LOCAL_KEY, JSON.stringify(state)); }catch(e){} }

/* ===========================
   RUNTIME GAME STATE
   =========================== */
let running = false;
let paused = false;
let score = 0;
let lives = 1;
let elapsed = 0;         // seconds in current run
let runCount = 0;
let speed = CONFIG.baseSpeed;
let spawnInterval = CONFIG.spawnIntervalBase;
let lastSpawn = 0;
let pipes = [];          // obstacles array
let lastTime = performance.now();
let laneY = [];          // computed y positions for lanes
let player = null;       // player object
let laneChangeAnimating = false;
let lastSpeedStepAt = 0;
let interstitialCounter = 0;

/* ===========================
   LANE + PLAYER SETUP
   =========================== */
function computeLanes(){
  laneY = [];
  const availableH = CSSH - CONFIG.lanePadding*2;
  // 4 lanes evenly spaced
  for(let i=0;i<CONFIG.lanes;i++){
    const y = CONFIG.lanePadding + (i + 0.5) * (availableH / CONFIG.lanes);
    laneY.push(y);
  }
}
computeLanes();
window.addEventListener('resize', ()=>{ resizeCanvas(); computeLanes(); resetPlayerPosition(); });

function resetPlayerPosition(){
  if(!player) return;
  player.lane = Math.floor(CONFIG.lanes/2); // start near middle
  player.x = CSSW * 0.18;
  player.y = laneY[player.lane];
}
function createPlayer(){
  player = {
    lane: Math.floor(CONFIG.lanes/2),
    x: CSSW * 0.18,
    y: laneY[Math.floor(CONFIG.lanes/2)],
    radius: Math.max(12, Math.round(CSSH * 0.04)),
    anim: null
  };
}
createPlayer();

/* ===========================
   SPAWNING OBSTACLES
   =========================== */
function spawnObstacle(){
  // obstacle moves from right to left toward player
  const w = 46 + Math.round(Math.random()*40);
  // choose random lane pattern (single lane obstacle or wall)
  const t = Math.random();
  let type = 'single';
  if(Math.random() < 0.12) type = 'moving';         // moving small obstacle
  else if(Math.random() < 0.08) type = 'wall';     // wall blocking multiple lanes
  // choose lane (for single/moving)
  let laneIndex = Math.floor(Math.random()*CONFIG.lanes);
  // starting x (outside right)
  const x = CSSW + 60;
  const obj = { x, w, type, vx: speed * (1 + elapsed/120), created: elapsed, removed:false };
  if(type === 'single' || type === 'moving'){
    obj.lane = laneIndex;
    obj.y = laneY[laneIndex];
    obj.vx = speed * (1 + elapsed/120);
    obj.amm = (type === 'moving') ? (Math.random()<0.5 ? -1 : 1) : 0; // horizontal oscillation sign
  } else if(type === 'wall'){
    // wall: define holes (gaps) that player must go through
    // pick an opening lane index (where the player can pass)
    const hole = Math.floor(Math.random()*CONFIG.lanes);
    obj.hole = hole;
    obj.y = 0; // walls occupy full height but will be drawn across lanes; holes at laneY[hole]
    obj.vx = speed * (1 + elapsed/120);
  }
  pipes.push(obj);
}

/* ===========================
   CONTROLS (swipe up/down + keyboard)
   =========================== */
let touchStartY = null;
let touchStartX = null;
const SWIPE_MIN = 30; // px

canvas.addEventListener('pointerdown', (e)=>{
  touchStartY = e.clientY;
  touchStartX = e.clientX;
});
canvas.addEventListener('pointerup', (e)=>{
  if(touchStartY === null) return;
  const dy = touchStartY - e.clientY;
  const dx = e.clientX - touchStartX;
  if(Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > SWIPE_MIN){
    if(dy > 0) changeLane(-1); else changeLane(1);
  } else {
    // tap = small boost / micro dash forward? We'll treat as no-op; keep game simple
  }
  touchStartY = null;
  touchStartX = null;
});

window.addEventListener('keydown', (e)=>{
  if(e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') changeLane(-1);
  if(e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') changeLane(1);
  if(e.key === ' ' || e.key === 'Enter') { // instant start / restart
    if(!running) startRun();
  }
});

/* changeLane(d) - d = -1 (up) or 1 (down) */
function changeLane(delta){
  if(!running) { startRun(); return; } // start run on first control for instant retry
  if(laneChangeAnimating) return; // prevent double changes during animation
  const newLane = clamp(player.lane + delta, 0, CONFIG.lanes-1);
  if(newLane === player.lane) return;
  // animate Y from current to new lane
  const fromY = player.y;
  const toY = laneY[newLane];
  const start = performance.now();
  // animation speed scales with current speed (faster game -> faster lane-change)
  const speedFactor = Math.max(1, (speed / CONFIG.baseSpeed));
  const duration = speedFactor > 1 ? CONFIG.laneChangeDurationFast : CONFIG.laneChangeDuration;
  laneChangeAnimating = true;
  const frame = (t)=>{
    const p = Math.min(1, (t - start) / duration);
    // easeOutQuad
    const eased = 1 - (1 - p)*(1 - p);
    player.y = fromY + (toY - fromY) * eased;
    if(p < 1) requestAnimationFrame(frame); else {
      laneChangeAnimating = false;
      player.lane = newLane;
      player.y = toY;
      // play SFX
      sfxMove();
    }
  };
  requestAnimationFrame(frame);
}

/* ===========================
   GAME START / END / RESTART
   =========================== */
function startRun(){
  running = true; paused = false; score = 0; elapsed = 0;
  runCount++; interstitialCounter++;
  speed = CONFIG.baseSpeed;
  spawnInterval = CONFIG.spawnIntervalBase;
  lastSpawn = 0; pipes = [];
  lives = 1;
  resetPlayerPosition();
  lastTime = performance.now();
  // hide overlay
  overlay.classList.add('hidden');
  // start loop
  requestAnimationFrame(loop);
}
function endRun(){
  running = false;
  sfxCrash();
  // award stars for progress
  state.stars = (state.stars || 0) + Math.floor(score/10);
  // local leader push
  pushLocalScore(Math.floor(score));
  saveLocal();
  // show overlay with quick retry
  showEndOverlay();
  // interstitial placeholder
  if(interstitialCounter >= CONFIG.interstitialEvery){
    interstitialCounter = 0;
    console.log('[Ad] Interstitial placeholder - show ad here');
  }
}
function quickRestart(){ startRun(); }

/* ===========================
   RENDERING - NEON STYLE
   =========================== */
function clear(){
  ctx.save();
  ctx.fillStyle = '#020815';
  ctx.fillRect(0,0,CSSW,CSSH);
  ctx.restore();
}
function drawNeonRect(x,y,w,h, color){
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillStyle = color;
  ctx.fillRect(x,y,w,h);
  ctx.restore();
}
function drawNeonCircle(x,y,r,color){
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
}
function drawLanes(){
  // draw vertical lanes lines for aesthetic
  const laneX = CSSW * 0.2; // player's x anchor
  for(let i=0;i<CONFIG.lanes;i++){
    const y = laneY[i];
    // subtle horizontal neon tick
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#7CE7FF';
    ctx.fillRect(0, y-1, CSSW, 2);
    ctx.restore();
  }
}
function drawPlayer(){
  const color = '#7CE7FF';
  // body neon
  drawNeonCircle(player.x, player.y, player.radius, color);
  // small inner core
  ctx.beginPath(); ctx.fillStyle='#011'; ctx.arc(player.x, player.y, player.radius*0.5,0,Math.PI*2); ctx.fill();
  // glow trail
  ctx.save(); ctx.globalAlpha = 0.08; for(let i=1;i<6;i++){ drawNeonCircle(player.x - i*6, player.y, player.radius*(1 - i*0.12), color); } ctx.restore();
}
function drawObstacles(){
  for(const o of pipes){
    const x = o.x;
    if(o.type === 'single' || o.type === 'moving'){
      const color = '#FF6FD8';
      drawNeonRect(x - o.w/2, o.y - o.w/2, o.w, o.w, color);
      // small core for depth
      ctx.fillStyle = '#011'; ctx.fillRect(x - o.w/6, o.y - o.w/6, o.w/3, o.w/3);
    } else if(o.type === 'wall'){
      const color = '#66ffbb';
      // draw vertical bars across lanes, leave hole at hole index
      for(let i=0;i<CONFIG.lanes;i++){
        if(i === o.hole) continue;
        const hy = laneY[i] - 28;
        drawNeonRect(x - o.w/2, hy - 28, o.w, 56, color);
      }
    }
  }
}

/* ===========================
   GAME LOOP
   =========================== */
function loop(ts){
  const now = performance.now();
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if(paused) dt = 0;
  // clamp large dt
  dt = Math.min(dt, 0.05);

  if(running){
    elapsed += dt;
    uiRunT.textContent = Math.floor(elapsed) + 's';
    // every speedIncrementEvery seconds -> tighten spawn/speed and play levelup
    if(elapsed - lastSpeedStepAt >= CONFIG.speedIncrementEvery){
      lastSpeedStepAt = elapsed;
      speed *= CONFIG.speedMultiplierPerStep;
      spawnInterval *= CONFIG.spawnTightenPerStep;
      sfxLevelUp();
    }
    // phase transitions: optional special patterns (we incorporate in spawn logic)
    // spawn obstacles
    lastSpawn += dt;
    if(lastSpawn >= spawnInterval){
      lastSpawn = 0;
      spawnObstacle();
    }
    // update obstacles
    for(let i = pipes.length - 1; i >= 0; i--){
      const o = pipes[i];
      // moving obstacles have slight vertical oscillation
      if(o.type === 'moving'){
        // horizontal motion plus slight vertical sin for challenging movement
        o.y += Math.sin((elapsed + o.created) * 6) * 20 * dt;
      }
      // move left
      o.x -= o.vx * dt;
      // mark offscreen
      if(o.x + o.w < -60) pipes.splice(i,1);
    }

    // score: when obstacle passes player x and not yet counted -> award points
    for(const o of pipes){
      if(!o.scored && o.x + o.w/2 < player.x){
        o.scored = true;
        score++;
        // risk reward: smaller gap/wall near edge -> extra score (we use created timestamp to award more later)
        if(o.type === 'wall') score += 1;
      }
    }

    // collisions
    for(const o of pipes){
      if(o.type === 'single' || o.type === 'moving'){
        // approximate collision as circle-rect
        const rx = o.x - o.w/2, ry = o.y - o.w/2, rw = o.w, rh = o.w;
        if(circleRectCollision(player.x, player.y, player.radius, rx, ry, rw, rh)){
          // hit
          handleHit();
          break;
        } else {
          // near miss detection
          if(Math.abs(o.y - player.y) < player.radius + o.w*0.6 &&
             Math.abs(o.x - player.x) < 60 &&
             !o.near){
            o.near = true;
            sfxNear();
            score += 0; // small bonus optional
          }
        }
      } else if(o.type === 'wall'){
        // wall collision: if player's lane is not the hole and x overlaps
        if(o.x - o.w/2 < player.x + player.radius && o.x + o.w/2 > player.x - player.radius){
          if(player.lane !== o.hole){
            handleHit();
            break;
          } else {
            // passing through hole -> reward
            if(!o.passed){ score += 1; o.passed = true; }
          }
        }
      }
    }

    // update UI
    uiScore.textContent = score;
    // difficulty phases: visual cues can be added here
  }

  // render
  render();

  requestAnimationFrame(loop);
}

/* ===========================
   COLLISION HELPERS
   =========================== */
function circleRectCollision(cx, cy, cr, rx, ry, rw, rh){
  const closestX = clamp(cx, rx, rx+rw);
  const closestY = clamp(cy, ry, ry+rh);
  const dx = cx - closestX, dy = cy - closestY;
  return (dx*dx + dy*dy) < (cr*cr);
}
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }

/* ===========================
   HANDLE HIT / DEATH
   =========================== */
function handleHit(){
  sfxCrash();
  lives -= 1;
  if(lives > 0){
    // brief invulnerability or continue
    // small screen flash
    flashScreen();
  } else {
    // end run
    endRun();
  }
}

function flashScreen(){
  overlay.innerHTML = '<div style="padding:8px;background:rgba(255,255,255,0.06);border-radius:8px">Near miss!</div>';
  overlay.classList.remove('hidden');
  setTimeout(()=>{ overlay.classList.add('hidden'); }, 500);
}

/* ===========================
   END RUN UI
   =========================== */
function showEndOverlay(){
  overlay.innerHTML = '';
  overlay.classList.remove('hidden');
  const s = Math.floor(score);
  const html = document.createElement('div');
  html.style.textAlign = 'center';
  html.innerHTML = `<h2 style="margin:0 0 8px 0">Game Over</h2>
                    <div style="font-size:20px;font-weight:800">${s}</div>
                    <p class="muted">Earned ${Math.floor(score/10)} stars</p>
                    <div style="display:flex;gap:8px;justify-content:center;margin-top:10px">
                      <button id="retryNow" class="btn">Play Again</button>
                      <button id="uploadNow" class="btn ghost">Upload Score</button>
                    </div>`;
  overlay.appendChild(html);
  document.getElementById('retryNow').addEventListener('click', ()=>{
    overlay.classList.add('hidden'); quickRestart();
  });
  document.getElementById('uploadNow').addEventListener('click', ()=> uploadScore(s).then(()=>alert('Uploaded (or queued)')).catch(e=>alert('Upload failed: '+e.message)));
  // check new high
  if(s > state.best){
    state.best = s;
    // local leaderboard insert
    state.leaderboardLocal.unshift(s);
    state.leaderboardLocal = [...new Set(state.leaderboardLocal)].sort((a,b)=>b-a).slice(0,10);
    saveLocal();
    triggerNewHigh();
  }
  updateUI();
}

/* NEW HIGH animation */
function triggerNewHigh(){
  newHighEl.style.opacity = 1; newHighEl.style.transform = 'scale(1.02)';
  setTimeout(()=>{ newHighEl.style.opacity = 0; newHighEl.style.transform = 'scale(.96)'; }, 1600);
}

/* ===========================
   RENDER ALL
   =========================== */
function render(){
  clear();
  // lanes guide
  drawLanes();
  // obstacles
  drawObstacles();
  // player
  drawPlayer();
  // small HUD overlay: nothing else (UI is DOM)
  updateUI();
}

/* update UI texts */
function updateUI(){
  uiScore.textContent = Math.floor(score);
  uiBest.textContent = state.best;
  uiLives.textContent = lives;
  uiLeaderLocal.innerHTML = (state.leaderboardLocal && state.leaderboardLocal.length) ? state.leaderboardLocal.slice(0,6).map((s,i)=>`${i+1}. ${s}`).join('<br/>') : 'No runs yet';
}

/* ===========================
   LOCAL LEADERBOARD PUSH
   =========================== */
function pushLocalScore(s){
  state.leaderboardLocal = state.leaderboardLocal || [];
  state.leaderboardLocal.push(s);
  state.leaderboardLocal = state.leaderboardLocal.sort((a,b)=>b-a).slice(0,20);
  saveLocal();
}

/* ===========================
   SETTINGS & MODAL
   =========================== */
function openSettings(){
  document.getElementById('modalTitle').innerText = 'Settings';
  const b = document.getElementById('modalBody');
  b.innerHTML = `<label><input type="checkbox" id="setSound" ${state.settings.sound ? 'checked' : ''}> Sound</label><br/>
                 <label><input type="checkbox" id="setTheme" ${state.settings.theme === 'light' ? 'checked' : ''}> Light Theme</label>
                 <p class="muted">Enable Cloud to sync leaderboard (Firebase)</p>
                 <div style="text-align:right;margin-top:10px"><button id="saveSettings" class="btn">Save</button></div>`;
  document.getElementById('modal').classList.remove('hidden');
  document.getElementById('saveSettings').addEventListener('click', ()=>{
    state.settings.sound = document.getElementById('setSound').checked;
    state.settings.theme = document.getElementById('setTheme').checked ? 'light' : 'dark';
    document.body.className = state.settings.theme === 'light' ? 'theme-light' : 'theme-dark';
    soundOn = state.settings.sound;
    saveLocal();
    document.getElementById('modal').classList.add('hidden');
  });
  document.getElementById('modalClose').addEventListener('click', ()=> document.getElementById('modal').classList.add('hidden'));
}

/* ===========================
   UPLOAD SCORE (Firebase stub + offline queue)
   =========================== */
const FIREBASE_ENABLED = false; // set true after adding SDK + config
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID"
};
// client-side anti-cheat checks: rate limit & impossible cap
function uploadScore(s){
  return new Promise((resolve, reject)=>{
    if(s > CONFIG.impossibleScoreLimit) return reject(new Error('Score exceeds allowed limit'));
    const minute = 60000;
    if(state.lastUpload && Date.now() - state.lastUpload < minute) return reject(new Error('Submit rate limited (1/min)'));
    state.lastUpload = Date.now();
    // if firebase disabled -> queue locally
    if(!FIREBASE_ENABLED || typeof firebase === 'undefined'){
      state.pending = state.pending || []; state.pending.push({score:s, ts:Date.now()}); saveLocal();
      return resolve();
    }
    // else upload to firestore
    try{
      const db = firebase.firestore();
      db.collection('dashdash_scores').add({ score: s, ts: Date.now(), uid: (state.auth && state.auth.uid) || null })
        .then(()=>{ resolve(); }).catch(e=> reject(e));
    }catch(e){ reject(e); }
  });
}

/* ===========================
   UTILITIES & STARTUP
   =========================== */
function resetPlayerPosition(){
  if(!player) createPlayer();
  player.lane = Math.floor(CONFIG.lanes/2);
  player.x = CSSW * 0.18;
  player.y = laneY[player.lane];
}
function renderStarter(){
  // initial screen instructions
  ctx.save(); ctx.fillStyle = '#eaf6ff'; ctx.font = '600 20px Inter, Arial';
  ctx.fillText('Swipe Up / Down or press ↑↓ to change lanes. Tap to begin.', 26, 30);
  ctx.restore();
}
resetPlayerPosition();
renderStarter();
setInterval(saveLocal, 5000);

/* expose some helpers for console testing */
window._DDU = { startRun, endRun, quickRestart, state };

/* Kick off a small loop to keep animations active if user starts */
requestAnimationFrame(loop);
