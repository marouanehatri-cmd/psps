/* ============================================================
   TAZA DASH — 2D Platformer Engine
   1000 procedurally generated levels across 20 themed worlds,
   deterministic per-seed generation, full physics/collision,
   enemies, coins, powerups, and touch+keyboard controls.
   ============================================================ */

// ---------- Canvas setup ----------
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const gameContainer = document.getElementById('gameContainer');

const TILE = 32;              // logical tile size
const VIEW_W = 480;           // logical viewport width (px)
const VIEW_H = 288;           // logical viewport height (px)
let DPR = Math.min(window.devicePixelRatio || 1, 2);

function resizeCanvas(){
  const maxW = document.documentElement.clientWidth || window.innerWidth || 360;
  const maxH = document.documentElement.clientHeight || window.innerHeight || 640;
  if(!maxW || !maxH) return; // dimensions not ready yet, skip this pass
  let scale = Math.min(maxW / VIEW_W, maxH / VIEW_H);
  scale = Math.max(scale, 1);
  canvas.style.width = (VIEW_W * scale) + 'px';
  canvas.style.height = (VIEW_H * scale) + 'px';
  canvas.width = VIEW_W * DPR;
  canvas.height = VIEW_H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
}

// ---------- Landscape enforcement ----------
// This is a landscape-only game. Two complementary strategies:
// 1) Try the real Screen Orientation API to lock/rotate the OS-level
//    screen to landscape (works when installed as a standalone app/TWA,
//    or after a fullscreen request in some browsers).
// 2) Regardless of whether the lock succeeds, show a friendly "rotate
//    your device" overlay whenever the physical screen is portrait, so
//    the game is never shown squished or cut off — the person is asked
//    to just turn their phone sideways, same as any landscape-only game.
const rotatePrompt = document.getElementById('rotatePrompt');
function isPortraitNow(){
  const w = document.documentElement.clientWidth || window.innerWidth || 0;
  const h = document.documentElement.clientHeight || window.innerHeight || 0;
  return h > w;
}
function updateOrientationUI(){
  const portrait = isPortraitNow();
  if(rotatePrompt) rotatePrompt.classList.toggle('hidden', !portrait);
  resizeCanvas();
}
async function tryLockLandscape(){
  try{
    if(screen.orientation && screen.orientation.lock){
      await screen.orientation.lock('landscape');
    }
  }catch(e){
    // Lock isn't available in this context (e.g. plain browser tab
    // without fullscreen/standalone) — the rotate-device overlay below
    // covers that case instead.
  }
}
tryLockLandscape();
window.addEventListener('load', tryLockLandscape);
document.addEventListener('click', tryLockLandscape, {once:true});
if(screen.orientation){
  screen.orientation.addEventListener('change', updateOrientationUI);
}
window.addEventListener('resize', updateOrientationUI);
window.addEventListener('orientationchange', ()=>{
  // Android WebView reports stale dimensions immediately after rotation;
  // re-measure a few times as the layout settles.
  setTimeout(updateOrientationUI, 50);
  setTimeout(updateOrientationUI, 200);
  setTimeout(updateOrientationUI, 500);
});
if(window.visualViewport){
  window.visualViewport.addEventListener('resize', updateOrientationUI);
}
updateOrientationUI();
// Retry a few times after initial load: some Android WebViews report
// window.innerWidth/Height as 0 or stale values until the native view
// has fully measured itself post-launch.
document.addEventListener('DOMContentLoaded', updateOrientationUI);
window.addEventListener('load', updateOrientationUI);
setTimeout(updateOrientationUI, 50);
setTimeout(updateOrientationUI, 150);
setTimeout(updateOrientationUI, 400);
setTimeout(updateOrientationUI, 1000);

// ---------- Simple deterministic PRNG (mulberry32) ----------
function makeRng(seed){
  let a = seed >>> 0;
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(str){
  let h = 2166136261;
  for(let i=0;i<str.length;i++){
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// ---------- World theming ----------
// 20 worlds x 50 levels = 1000 levels
const WORLD_THEMES = [
  {name:"Taza Hills",        sky:['#5ec8f2','#bdeeff'], ground:'#3fae4a', groundDk:'#2c7f36', accent:'#c9622b', hazard:'pit',    bg:'hills'},
  {name:"Medina Rooftops",   sky:['#f2a65e','#ffe0b3'], ground:'#c96b2b', groundDk:'#8f4a1c', accent:'#e0c65e', hazard:'gap',    bg:'city'},
  {name:"Argan Forest",      sky:['#3f8f6a','#a9dfc0'], ground:'#2f6b3a', groundDk:'#1f4a27', accent:'#7a4a2b', hazard:'thorns', bg:'forest'},
  {name:"Atlas Cliffs",      sky:['#7391c8','#c7d8f0'], ground:'#8a8f99', groundDk:'#5d616b', accent:'#c9622b', hazard:'pit',    bg:'mountain'},
  {name:"Underground Souk",  sky:['#2b2140','#4a3a66'], ground:'#5c4a3a', groundDk:'#3a2e24', accent:'#8a6a4a', hazard:'spikes', bg:'cave'},
  {name:"Chefchaouen Blues", sky:['#3a6bb0','#8fc2e8'], ground:'#3a5c9c', groundDk:'#28407a', accent:'#e0e8f5', hazard:'gap',    bg:'city'},
  {name:"Sahara Dunes",      sky:['#f2c96e','#ffe8b8'], ground:'#d9a54a', groundDk:'#a6772c', accent:'#8a5a2b', hazard:'pit',    bg:'desert'},
  {name:"Cascades d'Ouzoud", sky:['#4fa8d8','#bfe6f5'], ground:'#3fae4a', groundDk:'#2c7f36', accent:'#5ec8f2', hazard:'water',  bg:'falls'},
  {name:"Volcano Depths",    sky:['#3a1010','#7a2a1a'], ground:'#4a3030', groundDk:'#2a1818', accent:'#ff5e3c', hazard:'lava',   bg:'volcano'},
  {name:"Sky Kasbah",        sky:['#3a5ec8','#a8c8ff'], ground:'#e0c65e', groundDk:'#a68f2c', accent:'#c9622b', hazard:'fall',   bg:'sky'},
  {name:"Frozen Rif",        sky:['#a8d8f0','#e8f8ff'], ground:'#cfe8f5', groundDk:'#9cc4d9', accent:'#7391c8', hazard:'ice',    bg:'snow'},
  {name:"Jemaa Night Market",sky:['#150a2b','#3a2360'], ground:'#5c3a6b', groundDk:'#3a2340', accent:'#ffc93c', hazard:'gap',    bg:'night'},
  {name:"Miniature Kitchen", sky:['#f2d68e','#fff0c8'], ground:'#c9622b', groundDk:'#8f4318', accent:'#ffc93c', hazard:'pit',    bg:'kitchen'},
  {name:"Coastal Essaouira", sky:['#5ec8e0','#d8f5ff'], ground:'#e0c68e', groundDk:'#b89a5e', accent:'#5ec8e0', hazard:'water',  bg:'beach'},
  {name:"Cedar Ifrane Woods",sky:['#2f5c3f','#a0c9a8'], ground:'#3a6b3a', groundDk:'#22401f', accent:'#5c3a24', hazard:'thorns', bg:'forest'},
  {name:"Copper Mines",      sky:['#4a2818','#8a5a3a'], ground:'#8a5a3a', groundDk:'#5c3a20', accent:'#c9622b', hazard:'spikes', bg:'cave'},
  {name:"Cloud Minaret",     sky:['#6ea8e0','#dff0ff'], ground:'#f5eedd', groundDk:'#c9c0a8', accent:'#e0c65e', hazard:'fall',   bg:'sky'},
  {name:"Dead Sea Flats",    sky:['#e07a5e','#ffd8b0'], ground:'#d9c9a0', groundDk:'#a69a70', accent:'#8fc2e8', hazard:'pit',    bg:'desert'},
  {name:"Toubkal Summit",    sky:['#1a2a50','#4a6ea8'], ground:'#dfe8f0', groundDk:'#adc0d0', accent:'#7391c8', hazard:'ice',    bg:'snow'},
  {name:"Sultan's Fortress", sky:['#2a1a3a','#5c3a6b'], ground:'#3a2a4a', groundDk:'#221830', accent:'#ffc93c', hazard:'lava',   bg:'castle'},
];
const LEVELS_PER_WORLD = 50;
const TOTAL_LEVELS = WORLD_THEMES.length * LEVELS_PER_WORLD; // 1000

function getTheme(worldIdx){ return WORLD_THEMES[worldIdx % WORLD_THEMES.length]; }

// ---------- Tile types ----------
const T = {
  EMPTY:0, GROUND:1, BRICK:2, QBLOCK:3, USEDBLOCK:4, PIPE_TOP:5, PIPE_BODY:6,
  SPIKES:7, LAVA:8, WATER:9, PLATFORM:10, FLAGPOLE:11, FLAGBASE:12,
  COIN:13, CLOUD:14, ICE:15,
};

// ============================================================
// PROCEDURAL LEVEL GENERATOR
// Deterministic given (worldIdx, levelIdx). Produces a tile grid
// plus entity list (enemies, coins already embedded as tiles).
// ============================================================
function generateLevel(worldIdx, levelIdx){
  const theme = getTheme(worldIdx);
  const globalNum = worldIdx * LEVELS_PER_WORLD + levelIdx; // 0-based
  const rng = makeRng(hashSeed('taza-dash-' + globalNum + '-' + theme.name));

  // Difficulty scales with progress (0..1)
  const progress = globalNum / TOTAL_LEVELS;
  const isBoss = (levelIdx === LEVELS_PER_WORLD - 1); // last level of world
  const isCastle = (levelIdx % 10 === 9); // every 10th level: gauntlet

  // Level length in tiles
  let cols = 90 + Math.floor(progress * 90) + Math.floor(rng()*20);
  if(isBoss) cols += 40;
  const rows = 16; // fixed vertical tile rows visible+below
  const groundRow = rows - 3;

  // grid[row][col]
  const grid = [];
  for(let r=0;r<rows;r++) grid.push(new Array(cols).fill(T.EMPTY));

  // enemy list: {type, col, row}
  const enemies = [];
  // decorative clouds
  const clouds = [];

  const speedFactor = 0.35 + progress*0.65; // affects enemy speed/density later
  const gapChance = 0.10 + progress*0.22;
  const enemyChance = 0.08 + progress*0.20;
  const maxGap = Math.min(2 + Math.floor(progress*3), 5);

  let col = 0;
  let curGroundHeight = groundRow; // row index of top of ground
  let sinceLastGap = 6;
  let sinceLastEnemy = 3;
  let sinceLastCoinRow = 0;

  // Starting safe platform
  for(let c=0; c<6; c++){
    for(let r=curGroundHeight; r<rows; r++) grid[r][c] = T.GROUND;
    col = c+1;
  }

  while(col < cols - 8){
    sinceLastGap++;
    sinceLastEnemy++;

    // Decide feature
    const roll = rng();

    // GAP (pit hazard) - only if not water/ice theme forcing platforms differently
    if(sinceLastGap > 5 && roll < gapChance && theme.hazard !== 'ice'){
      const gapW = 1 + Math.floor(rng()*maxGap);
      // ensure not exceeding bounds
      const realGap = Math.min(gapW, cols - col - 6);
      if(realGap > 0){
        col += realGap;
        sinceLastGap = 0;
        // place a floating platform mid-gap sometimes
        if(realGap > 2 && rng() < 0.5){
          const midCol = col - Math.floor(realGap/2);
          const pRow = curGroundHeight - 2 - Math.floor(rng()*2);
          for(let c2=midCol-1;c2<=midCol+1;c2++){
            if(c2>=0 && c2<cols) grid[pRow][c2] = T.PLATFORM;
          }
        }
        continue;
      }
    }

    // STEP UP/DOWN terrain variation
    if(roll < gapChance + 0.12){
      const dir = rng() < 0.5 ? -1 : 1;
      const amt = 1 + Math.floor(rng()*2);
      curGroundHeight = clamp(curGroundHeight + dir*amt, groundRow-4, groundRow+1);
    }

    // Fill ground column
    for(let r=curGroundHeight; r<rows; r++){
      grid[r][col] = T.GROUND;
    }

    // Hazard on ground surface
    if(roll > gapChance+0.12 && roll < gapChance+0.12+0.05 && sinceLastGap>3){
      if(theme.hazard==='spikes' || theme.hazard==='thorns'){
        grid[curGroundHeight][col] = T.SPIKES;
      } else if(theme.hazard==='lava'){
        // small lava pit instead
      }
    }

    // Pipes (obstacle to jump over)
    if(rng() < 0.035 && sinceLastGap>4){
      const h = 1+Math.floor(rng()*2);
      for(let hh=0; hh<h; hh++){
        const r = curGroundHeight-1-hh;
        if(r>=0) grid[r][col] = (hh===h-1)? T.PIPE_TOP : T.PIPE_BODY;
      }
    }

    // Floating brick/question block clusters
    if(rng() < 0.09){
      const blockRow = curGroundHeight - 4 - Math.floor(rng()*2);
      const len = 1 + Math.floor(rng()*3);
      for(let i=0;i<len;i++){
        const c2 = col+i;
        if(c2>=cols) break;
        if(blockRow>=0 && blockRow < curGroundHeight-1){
          grid[blockRow][c2] = rng()<0.4 ? T.QBLOCK : T.BRICK;
        }
      }
    }

    // Coin arcs
    sinceLastCoinRow++;
    if(rng() < 0.12 && sinceLastCoinRow > 3){
      sinceLastCoinRow = 0;
      const arcLen = 3+Math.floor(rng()*3);
      const baseRow = curGroundHeight - 3 - Math.floor(rng()*3);
      for(let i=0;i<arcLen;i++){
        const c2 = col+i;
        if(c2>=cols) break;
        const arcOffset = Math.round(Math.sin((i/(arcLen-1||1))*Math.PI)* -2);
        const r = clamp(baseRow+arcOffset, 1, curGroundHeight-1);
        if(grid[r][c2]===T.EMPTY) grid[r][c2] = T.COIN;
      }
    }

    // Enemies
    if(sinceLastEnemy > (isCastle?2:4) && rng() < enemyChance){
      sinceLastEnemy = 0;
      let type = 'goomba';
      const tr = rng();
      if(progress > 0.15 && tr>0.6) type = 'koopa';
      if(progress > 0.4 && tr>0.85) type = 'flyer';
      if(isBoss && rng()<0.3) type='tank';
      enemies.push({type, col, row: curGroundHeight-1});
    }

    // Floating platform sequences (sky sections)
    if(rng() < 0.04){
      const plen = 3+Math.floor(rng()*4);
      const prow = curGroundHeight - 5 - Math.floor(rng()*3);
      for(let i=0;i<plen;i++){
        const c2=col+i;
        if(c2>=cols) break;
        if(prow>=0) grid[prow][c2] = T.PLATFORM;
        if(rng()<0.3 && prow-1>=0) grid[prow-1][c2]=T.COIN;
      }
    }

    col++;
  }

  // Fill remainder to flag with solid ground
  for(let c=col; c<cols; c++){
    for(let r=groundRow; r<rows; r++) grid[r][c]=T.GROUND;
  }

  // Flag pole near end
  const flagCol = cols-4;
  for(let r=groundRow-8; r<groundRow; r++){
    if(flagCol<cols) grid[r][flagCol] = T.FLAGPOLE;
  }
  if(flagCol<cols) grid[groundRow-1][flagCol]=T.FLAGPOLE;
  grid[groundRow][flagCol] = T.FLAGBASE;

  // decorative clouds
  const cloudCount = 6 + Math.floor(rng()*8);
  for(let i=0;i<cloudCount;i++){
    clouds.push({x: rng()*cols*TILE, y: 20+rng()*70, s: 0.6+rng()*0.8});
  }

  return {
    theme, worldIdx, levelIdx, globalNum,
    cols, rows, groundRow, grid, enemies, clouds,
    playerStart:{x: 2*TILE, y:(groundRow-3)*TILE},
    flagCol, isBoss, isCastle,
    difficulty: progress
  };
}

function clamp(v,lo,hi){ return Math.max(lo, Math.min(hi, v)); }

// ============================================================
// SAVE DATA
// ============================================================
const SAVE_KEY = 'tazaDashSave_v1';
function loadSave(){
  try{
    const raw = localStorage.getItem(SAVE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return { unlockedLevel:0, coinsTotal:0, stars:{}, lastPlayed:0 };
}
function saveSave(){
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify(saveData)); }catch(e){}
}
let saveData = loadSave();

// ============================================================
// GAME STATE
// ============================================================
const Game = {
  state: 'menu', // menu, worldSelect, levelSelect, playing, paused, win, lose
  currentWorld: 0,
  currentLevelIdx: 0,
  level: null,
  camX: 0,
  coins: 0,
  lives: 3,
  timeLeft: 300,
  elapsed: 0,
  keys: {},
  touch: {left:false, right:false, jump:false, run:false},
};

let player = null;
let particles = [];
let floatTexts = [];

// ============================================================
// ENTITY: Player
// ============================================================
function makePlayer(x,y){
  return {
    x, y, w: 20, h: 26,
    vx:0, vy:0,
    onGround:false,
    facing:1,
    running:false,
    jumpHeld:false,
    jumpTime:0,
    invuln:0,
    dead:false,
    winAnim:false,
    animTimer:0,
    animFrame:0,
    squish:1,
  };
}

// ============================================================
// PHYSICS CONSTANTS
// ============================================================
const GRAVITY = 1400;
const MOVE_ACCEL = 900;
const MOVE_ACCEL_RUN = 1400;
const MAX_SPEED = 130;
const MAX_SPEED_RUN = 210;
const FRICTION = 1200;
const JUMP_VELOCITY = -390;
const JUMP_HOLD_BOOST = -900; // extra accel while holding jump early
const JUMP_HOLD_MAX = 0.18;
const MAX_FALL = 520;

// ============================================================
// TILE HELPERS
// ============================================================
function tileAt(level, col, row){
  if(row<0||row>=level.rows||col<0||col>=level.cols) return T.EMPTY;
  return level.grid[row][col];
}
function setTile(level,col,row,v){
  if(row<0||row>=level.rows||col<0||col>=level.cols) return;
  level.grid[row][col]=v;
}
function isSolid(t){
  return t===T.GROUND||t===T.BRICK||t===T.QBLOCK||t===T.USEDBLOCK||t===T.PIPE_TOP||t===T.PIPE_BODY||t===T.PLATFORM||t===T.ICE;
}
function isHazard(t){
  return t===T.SPIKES||t===T.LAVA;
}

// ============================================================
// INIT LEVEL / RESET
// ============================================================
function startLevel(worldIdx, levelIdx, keepLives){
  Game.currentWorld = worldIdx;
  Game.currentLevelIdx = levelIdx;
  Game.level = generateLevel(worldIdx, levelIdx);
  Game.camX = 0;
  Game.coins = 0;
  if(!keepLives) Game.lives = 3;
  Game.timeLeft = 300;
  Game.elapsed = 0;
  player = makePlayer(Game.level.playerStart.x, Game.level.playerStart.y);
  particles = [];
  floatTexts = [];
  Game.state = 'playing';
  showGameUI();
  updateHud();
}

function resetPlayerPosition(){
  player = makePlayer(Game.level.playerStart.x, Game.level.playerStart.y);
  Game.camX = 0;
}

// ============================================================
// UPDATE LOOP
// ============================================================
let lastTime = performance.now();
function loop(now){
  const dt = Math.min((now-lastTime)/1000, 1/30);
  lastTime = now;
  // Pause simulation while the phone is portrait (rotate-prompt showing)
  // so the person doesn't lose time/lives while they can't see the game.
  if(Game.state === 'playing' && !isPortraitNow()){
    update(dt);
  }
  render();
  requestAnimationFrame(loop);
}

function update(dt){
  const level = Game.level;
  Game.elapsed += dt;
  Game.timeLeft -= dt;
  if(Game.timeLeft<=0){ Game.timeLeft=0; killPlayer(); }

  updatePlayer(dt, level);
  updateEnemies(dt, level);
  updateParticles(dt);

  // camera follow
  const targetCamX = clamp(player.x - VIEW_W*0.4, 0, Math.max(0, level.cols*TILE - VIEW_W));
  Game.camX += (targetCamX - Game.camX) * Math.min(1, dt*8);

  updateHud();
}

function updatePlayer(dt, level){
  if(player.dead || player.winAnim){
    // simple death/win fall or float
    if(player.winAnim){
      player.vy = 0;
      if(player.x < level.flagCol*TILE+8){
        player.x += 40*dt;
      } else {
        // walk to castle then trigger win
        finishLevelIfReady();
      }
      player.animTimer+=dt;
      return;
    }
    player.vy += GRAVITY*dt;
    player.y += player.vy*dt;
    player.animTimer += dt;
    if(player.y > level.rows*TILE+100){
      onPlayerLostLife();
    }
    return;
  }

  const left = Game.keys['ArrowLeft']||Game.keys['KeyA']||Game.touch.left;
  const right = Game.keys['ArrowRight']||Game.keys['KeyD']||Game.touch.right;
  const run = Game.keys['ShiftLeft']||Game.keys['ShiftRight']||Game.touch.run;
  const jumpKey = Game.keys['Space']||Game.keys['ArrowUp']||Game.keys['KeyW']||Game.touch.jump;

  player.running = run;
  const accel = run?MOVE_ACCEL_RUN:MOVE_ACCEL;
  const maxSp = run?MAX_SPEED_RUN:MAX_SPEED;

  if(left && !right){
    player.vx -= accel*dt;
    player.facing = -1;
  } else if(right && !left){
    player.vx += accel*dt;
    player.facing = 1;
  } else {
    // friction
    if(player.vx>0) player.vx = Math.max(0, player.vx - FRICTION*dt);
    else if(player.vx<0) player.vx = Math.min(0, player.vx + FRICTION*dt);
  }
  player.vx = clamp(player.vx, -maxSp, maxSp);

  // Jump
  if(jumpKey && player.onGround && !player.jumpHeld){
    player.vy = JUMP_VELOCITY;
    player.onGround = false;
    player.jumpHeld = true;
    player.jumpTime = 0;
    spawnParticleBurst(player.x+player.w/2, player.y+player.h, '#fff', 3);
  }
  if(jumpKey && player.jumpHeld){
    player.jumpTime += dt;
    if(player.jumpTime < JUMP_HOLD_MAX){
      player.vy += JUMP_HOLD_BOOST*dt;
    }
  }
  if(!jumpKey){
    player.jumpHeld = false;
  }

  // Gravity
  player.vy += GRAVITY*dt;
  player.vy = Math.min(player.vy, MAX_FALL);

  // Move + collide X
  player.x += player.vx*dt;
  collideAxis(level, player, 'x');

  // Move + collide Y
  player.onGround = false;
  player.y += player.vy*dt;
  collideAxis(level, player, 'y');

  // world bounds
  player.x = clamp(player.x, 0, level.cols*TILE - player.w);

  // Fell in pit
  if(player.y > level.rows*TILE + 60){
    onPlayerLostLife();
    return;
  }

  // hazard check
  checkHazards(level);

  // coin collection
  checkCoinTiles(level);

  // question block hit (from below)
  // handled inside collideAxis via block-hit detection

  // flagpole check
  if(!player.winAnim){
    const pc = Math.floor((player.x+player.w/2)/TILE);
    if(pc >= level.flagCol){
      triggerWin();
    }
  }

  if(player.invuln>0) player.invuln -= dt;

  // animation
  if(Math.abs(player.vx)>5){
    player.animTimer += dt * (player.running?14:9);
  }
  player.animFrame = Math.floor(player.animTimer)%4;
}

function collideAxis(level, ent, axis){
  const tiles = getOverlapTiles(level, ent);
  for(const {col,row,t} of tiles){
    if(!isSolid(t)) continue;
    const tx = col*TILE, ty = row*TILE;
    if(axis==='x'){
      if(ent.vx>0 && ent.x+ent.w>tx && ent.x<tx){
        ent.x = tx-ent.w; ent.vx=0;
      } else if(ent.vx<0 && ent.x<tx+TILE && ent.x+ent.w>tx+TILE){
        ent.x = tx+TILE; ent.vx=0;
      }
    } else {
      if(ent.vy>0 && ent.y+ent.h>ty && ent.y<ty){
        // platform pass-through from below allowed except solid ground tiles
        if(t===T.PLATFORM && ent.y+ent.h - ent.vy*0.016 > ty+4) continue;
        ent.y = ty-ent.h; ent.vy=0; ent.onGround=true;
      } else if(ent.vy<0 && ent.y<ty+TILE && ent.y+ent.h>ty+TILE){
        if(t===T.PLATFORM) continue;
        ent.y = ty+TILE; ent.vy=0;
        // hit block from below
        if((t===T.QBLOCK) && ent===player){
          hitBlock(level, col, row);
        }
      }
    }
  }
}

function getOverlapTiles(level, ent){
  const results=[];
  const c0 = Math.floor(ent.x/TILE)-1;
  const c1 = Math.floor((ent.x+ent.w)/TILE)+1;
  const r0 = Math.floor(ent.y/TILE)-1;
  const r1 = Math.floor((ent.y+ent.h)/TILE)+1;
  for(let r=r0;r<=r1;r++){
    for(let c=c0;c<=c1;c++){
      const t = tileAt(level,c,r);
      if(t!==T.EMPTY){
        const tx=c*TILE, ty=r*TILE;
        if(ent.x+ent.w>tx && ent.x<tx+TILE && ent.y+ent.h>ty && ent.y<ty+TILE){
          results.push({col:c,row:r,t});
        }
      }
    }
  }
  return results;
}

function hitBlock(level,col,row){
  setTile(level,col,row,T.USEDBLOCK);
  const roll = Math.random();
  if(roll<0.6){
    Game.coins++;
    floatTexts.push({x:col*TILE+8,y:row*TILE, text:'+1', life:0.6, color:'#ffc93c'});
  } else {
    floatTexts.push({x:col*TILE+2,y:row*TILE, text:'★', life:0.8, color:'#ff5e5e'});
    Game.coins += 3;
  }
  spawnParticleBurst(col*TILE+16, row*TILE, '#ffc93c', 6);
}

function checkHazards(level){
  const tiles = getOverlapTiles(level, player);
  for(const {t} of tiles){
    if(isHazard(t)){
      onPlayerLostLife();
      return;
    }
  }
}

function checkCoinTiles(level){
  const c0 = Math.floor(player.x/TILE);
  const c1 = Math.floor((player.x+player.w)/TILE);
  const r0 = Math.floor(player.y/TILE);
  const r1 = Math.floor((player.y+player.h)/TILE);
  for(let r=r0;r<=r1;r++){
    for(let c=c0;c<=c1;c++){
      if(tileAt(level,c,r)===T.COIN){
        setTile(level,c,r,T.EMPTY);
        Game.coins++;
        spawnParticleBurst(c*TILE+16,r*TILE+16,'#ffc93c',4);
      }
    }
  }
}

// ============================================================
// ENEMIES
// ============================================================
function updateEnemies(dt, level){
  for(const e of level.enemies){
    if(e.dead) continue;
    if(e._x===undefined){
      e._x = e.col*TILE;
      e._y = e.row*TILE;
      e._vx = (e.type==='flyer'?60:40) * (Math.random()<0.5?-1:1);
      e._vy = 0;
      e._baseY = e._y;
      e._t = Math.random()*10;
    }
    e._t += dt;
    if(e.type==='flyer'){
      e._x += e._vx*dt;
      e._y = e._baseY + Math.sin(e._t*3)*14;
    } else {
      e._vy += GRAVITY*dt;
      e._vy = Math.min(e._vy, MAX_FALL);
      // simple ground collision
      const nx = e._x + e._vx*dt;
      const testEnt = {x:nx,y:e._y,w:20,h:20,vx:e._vx,vy:0};
      const tiles = getOverlapTiles(level,testEnt);
      let blocked=false;
      for(const {t,col} of tiles){
        if(isSolid(t)){ blocked=true; break; }
      }
      if(!blocked) e._x = nx; else e._vx*=-1;

      const testEntY = {x:e._x,y:e._y+e._vy*dt,w:20,h:20,vx:0,vy:e._vy};
      const tilesY = getOverlapTiles(level,testEntY);
      let landed=false;
      for(const {t,row} of tilesY){
        if(isSolid(t)){
          e._y = row*TILE-20;
          e._vy=0; landed=true; break;
        }
      }
      if(!landed) e._y += e._vy*dt;

      // edge detection: turn around if about to walk off ledge (only for goomba/koopa occasionally)
      if(Math.random()<0.01){
        const aheadCol = Math.floor((e._x + (e._vx>0?22:-2))/TILE);
        const belowRow = Math.floor((e._y+22)/TILE);
        if(!isSolid(tileAt(level,aheadCol,belowRow))){
          e._vx*=-1;
        }
      }
    }

    // collision with player
    if(!player.dead && !player.winAnim && player.invuln<=0){
      const ew = e.type==='tank'?26:20, eh=e.type==='tank'?26:20;
      if(rectsOverlap(player.x,player.y,player.w,player.h, e._x,e._y,ew,eh)){
        const stomping = player.vy>40 && (player.y+player.h) < (e._y+eh*0.6);
        if(stomping && e.type!=='flyer' || (stomping && e.type==='flyer')){
          e.dead = true;
          player.vy = JUMP_VELOCITY*0.6;
          Game.coins += e.type==='tank'?3:1;
          spawnParticleBurst(e._x+10,e._y+10,'#c9622b',8);
          floatTexts.push({x:e._x,y:e._y,text:'+'+(e.type==='tank'?3:1),life:0.5,color:'#fff'});
        } else {
          onPlayerHurt();
        }
      }
    }
  }
}

function rectsOverlap(x1,y1,w1,h1,x2,y2,w2,h2){
  return x1<x2+w2 && x1+w1>x2 && y1<y2+h2 && y1+h1>y2;
}

// ============================================================
// PLAYER STATE EVENTS
// ============================================================
function onPlayerHurt(){
  if(player.invuln>0 || player.dead || player.winAnim) return;
  player.invuln = 1.5;
  spawnParticleBurst(player.x+10,player.y+10,'#ff5e5e',6);
  // knockback
  player.vy = -260;
  player.vx = player.facing*-120;
  Game.lives--;
  if(Game.lives<=0){
    killPlayer();
  }
}
function onPlayerLostLife(){
  if(player.dead) return;
  player.dead = true;
  player.vy = -300;
  Game.lives--;
  setTimeout(()=>{
    if(Game.lives>0 && Game.state==='playing'){
      resetPlayerPosition();
    } else if(Game.state==='playing'){
      killPlayer();
    }
  }, 900);
}
function killPlayer(){
  if(Game.state!=='playing') return;
  Game.state='lose';
  showOverlay('loseMenu');
  document.getElementById('loseStats').innerHTML =
    `World ${Game.currentWorld+1} · Level ${Game.currentLevelIdx+1}<br>Coins collected: ${Game.coins}`;
}
function triggerWin(){
  if(player.winAnim) return;
  player.winAnim = true;
  player.vx = 0;
}
function finishLevelIfReady(){
  if(Game.state!=='playing') return;
  Game.state='win';
  const globalIdx = Game.currentWorld*LEVELS_PER_WORLD + Game.currentLevelIdx;
  saveData.unlockedLevel = Math.max(saveData.unlockedLevel, globalIdx+1);
  saveData.coinsTotal = (saveData.coinsTotal||0) + Game.coins;
  const key = globalIdx+'';
  const timeBonus = Game.timeLeft>200?1:0;
  const stars = 1 + (Game.coins>=5?1:0) + timeBonus;
  saveData.stars[key] = Math.max(saveData.stars[key]||0, stars);
  saveData.lastPlayed = globalIdx;
  saveSave();
  showOverlay('winMenu');
  document.getElementById('winStats').innerHTML =
    `World ${Game.currentWorld+1} · Level ${Game.currentLevelIdx+1}<br>🪙 Coins: ${Game.coins}<br>⭐ Stars: ${'★'.repeat(stars)}${'☆'.repeat(3-stars)}<br>⏱ Time left: ${Math.ceil(Game.timeLeft)}s`;
}

// ============================================================
// PARTICLES
// ============================================================
function spawnParticleBurst(x,y,color,count){
  for(let i=0;i<count;i++){
    particles.push({
      x,y,
      vx:(Math.random()-0.5)*160,
      vy:-Math.random()*180-40,
      life:0.5+Math.random()*0.3,
      color
    });
  }
}
function updateParticles(dt){
  for(const p of particles){
    p.vy += GRAVITY*0.6*dt;
    p.x += p.vx*dt;
    p.y += p.vy*dt;
    p.life -= dt;
  }
  particles = particles.filter(p=>p.life>0);
  for(const f of floatTexts){
    f.y -= 30*dt;
    f.life -= dt;
  }
  floatTexts = floatTexts.filter(f=>f.life>0);
}

// ============================================================
// RENDERING
// ============================================================
function render(){
  ctx.clearRect(0,0,VIEW_W,VIEW_H);
  if(Game.state==='menu' || Game.state==='worldSelect' || Game.state==='levelSelect'){
    renderIdleBackground();
    return;
  }
  if(!Game.level) return;
  const level = Game.level;
  const theme = level.theme;

  // sky gradient
  const grad = ctx.createLinearGradient(0,0,0,VIEW_H);
  grad.addColorStop(0, theme.sky[0]);
  grad.addColorStop(1, theme.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0,0,VIEW_W,VIEW_H);

  // parallax clouds
  ctx.save();
  for(const c of level.clouds){
    const sx = c.x - Game.camX*0.4;
    if(sx<-60||sx>VIEW_W+60) continue;
    drawCloud(sx, c.y, c.s);
  }
  ctx.restore();

  // tiles
  ctx.save();
  ctx.translate(-Game.camX,0);
  const c0 = Math.max(0, Math.floor(Game.camX/TILE)-1);
  const c1 = Math.min(level.cols, Math.ceil((Game.camX+VIEW_W)/TILE)+1);
  for(let r=0;r<level.rows;r++){
    for(let c=c0;c<c1;c++){
      const t = level.grid[r][c];
      if(t===T.EMPTY) continue;
      drawTile(t, c*TILE, r*TILE, theme);
    }
  }

  // enemies
  for(const e of level.enemies){
    if(e.dead || e._x===undefined) continue;
    if(e._x < Game.camX-40 || e._x>Game.camX+VIEW_W+40) continue;
    drawEnemy(e);
  }

  // particles
  for(const p of particles){
    ctx.globalAlpha = clamp(p.life*2,0,1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x-2,p.y-2,4,4);
    ctx.globalAlpha=1;
  }

  // player
  drawPlayer();

  // float texts
  ctx.font='bold 12px Trebuchet MS';
  ctx.textAlign='center';
  for(const f of floatTexts){
    ctx.globalAlpha = clamp(f.life*2,0,1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha=1;
  }

  ctx.restore();

  // vignette for hazard themes
  if(theme.hazard==='lava'){
    ctx.fillStyle='rgba(255,60,20,0.05)';
    ctx.fillRect(0,0,VIEW_W,VIEW_H);
  }
}

function renderIdleBackground(){
  const grad = ctx.createLinearGradient(0,0,0,VIEW_H);
  grad.addColorStop(0,'#2b3a67');
  grad.addColorStop(1,'#12172b');
  ctx.fillStyle=grad;
  ctx.fillRect(0,0,VIEW_W,VIEW_H);
}

function drawCloud(x,y,s){
  ctx.fillStyle='rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(x,y,18*s,10*s,0,0,Math.PI*2);
  ctx.ellipse(x+14*s,y-4*s,13*s,9*s,0,0,Math.PI*2);
  ctx.ellipse(x-14*s,y-2*s,12*s,8*s,0,0,Math.PI*2);
  ctx.fill();
}

function drawTile(t,x,y,theme){
  switch(t){
    case T.GROUND:
      ctx.fillStyle = theme.groundDk;
      ctx.fillRect(x,y,TILE,TILE);
      ctx.fillStyle = theme.ground;
      ctx.fillRect(x,y,TILE,6);
      ctx.strokeStyle='rgba(0,0,0,0.12)';
      ctx.strokeRect(x+0.5,y+0.5,TILE-1,TILE-1);
      break;
    case T.BRICK:
      ctx.fillStyle = theme.accent;
      ctx.fillRect(x,y,TILE,TILE);
      ctx.strokeStyle='rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(x,y+TILE/2); ctx.lineTo(x+TILE,y+TILE/2);
      ctx.moveTo(x+TILE/2,y); ctx.lineTo(x+TILE/2,y+TILE/2);
      ctx.moveTo(x+TILE/4,y+TILE/2); ctx.lineTo(x+TILE/4,y+TILE);
      ctx.moveTo(x+TILE*3/4,y+TILE/2); ctx.lineTo(x+TILE*3/4,y+TILE);
      ctx.stroke();
      break;
    case T.QBLOCK:
      ctx.fillStyle='#ffc93c';
      ctx.fillRect(x,y,TILE,TILE);
      ctx.strokeStyle='#a6772c';
      ctx.strokeRect(x+2,y+2,TILE-4,TILE-4);
      ctx.fillStyle='#a6772c';
      ctx.font='bold 16px Trebuchet MS';
      ctx.textAlign='center';
      ctx.fillText('?',x+TILE/2,y+TILE/2+6);
      break;
    case T.USEDBLOCK:
      ctx.fillStyle='#a68f6e';
      ctx.fillRect(x,y,TILE,TILE);
      ctx.strokeStyle='rgba(0,0,0,0.2)';
      ctx.strokeRect(x+0.5,y+0.5,TILE-1,TILE-1);
      break;
    case T.PIPE_TOP:
      ctx.fillStyle='#2c9c4a';
      ctx.fillRect(x-2,y,TILE+4,TILE*0.5);
      ctx.fillStyle='#1f7534';
      ctx.fillRect(x-2,y,TILE+4,6);
      break;
    case T.PIPE_BODY:
      ctx.fillStyle='#2c9c4a';
      ctx.fillRect(x+2,y,TILE-4,TILE);
      ctx.fillStyle='#1f7534';
      ctx.fillRect(x+2,y,4,TILE);
      break;
    case T.SPIKES:
      ctx.fillStyle='#9098a5';
      for(let i=0;i<4;i++){
        ctx.beginPath();
        ctx.moveTo(x+i*8,y+TILE);
        ctx.lineTo(x+i*8+4,y+TILE-14);
        ctx.lineTo(x+i*8+8,y+TILE);
        ctx.fill();
      }
      break;
    case T.LAVA:
      ctx.fillStyle='#ff5e3c';
      ctx.fillRect(x,y,TILE,TILE);
      ctx.fillStyle='#ffb23c';
      ctx.fillRect(x,y,TILE,4);
      break;
    case T.WATER:
      ctx.fillStyle='rgba(94,200,232,0.7)';
      ctx.fillRect(x,y,TILE,TILE);
      break;
    case T.PLATFORM:
      ctx.fillStyle=theme.accent;
      ctx.fillRect(x,y,TILE,10);
      break;
    case T.COIN:
      ctx.fillStyle='#ffc93c';
      ctx.beginPath();
      ctx.arc(x+TILE/2,y+TILE/2,9,0,Math.PI*2);
      ctx.fill();
      ctx.strokeStyle='#a6772c';
      ctx.lineWidth=2;
      ctx.stroke();
      ctx.lineWidth=1;
      break;
    case T.FLAGPOLE:
      ctx.fillStyle='#dfe8f0';
      ctx.fillRect(x+TILE/2-2,y,4,TILE);
      break;
    case T.FLAGBASE:
      ctx.fillStyle=theme.groundDk;
      ctx.fillRect(x,y,TILE,TILE);
      ctx.fillStyle='#ff5e5e';
      ctx.beginPath();
      ctx.moveTo(x+TILE/2+2,y-30);
      ctx.lineTo(x+TILE/2+22,y-22);
      ctx.lineTo(x+TILE/2+2,y-14);
      ctx.fill();
      break;
  }
}

function drawEnemy(e){
  const x=e._x, y=e._y;
  if(e.type==='goomba'){
    ctx.fillStyle='#8a5a3a';
    ctx.beginPath();
    ctx.ellipse(x+10,y+12,10,10,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle='#5c3a24';
    ctx.fillRect(x+2,y+18,16,4);
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.arc(x+6,y+10,2.5,0,Math.PI*2);
    ctx.arc(x+14,y+10,2.5,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle='#000';
    ctx.beginPath();
    ctx.arc(x+6,y+10,1.2,0,Math.PI*2);
    ctx.arc(x+14,y+10,1.2,0,Math.PI*2);
    ctx.fill();
  } else if(e.type==='koopa'){
    ctx.fillStyle='#3fae4a';
    ctx.beginPath();
    ctx.ellipse(x+10,y+12,10,11,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle='#2c7f36';
    ctx.fillRect(x+2,y+6,16,10);
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.arc(x+10,y+4,4,0,Math.PI*2);
    ctx.fill();
  } else if(e.type==='flyer'){
    ctx.fillStyle='#c9622b';
    ctx.beginPath();
    ctx.ellipse(x+10,y+10,9,7,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.7)';
    const flap = Math.sin(e._t*10)*6;
    ctx.beginPath();
    ctx.ellipse(x+2,y+10-flap,7,3,0,0,Math.PI*2);
    ctx.ellipse(x+18,y+10-flap,7,3,0,0,Math.PI*2);
    ctx.fill();
  } else if(e.type==='tank'){
    ctx.fillStyle='#6b4a8a';
    ctx.fillRect(x,y,26,26);
    ctx.fillStyle='#fff';
    ctx.beginPath();
    ctx.arc(x+8,y+10,3,0,Math.PI*2);
    ctx.arc(x+18,y+10,3,0,Math.PI*2);
    ctx.fill();
  }
}

function drawPlayer(){
  const x=player.x, y=player.y;
  ctx.save();
  if(player.invuln>0 && Math.floor(player.invuln*20)%2===0){
    ctx.globalAlpha=0.4;
  }
  const cx = x+player.w/2;
  ctx.translate(cx, y+player.h/2);
  ctx.scale(player.facing, 1);
  ctx.translate(-player.w/2,-player.h/2);

  // legs (simple run cycle)
  const legOffset = player.onGround && Math.abs(player.vx)>5 ? Math.sin(player.animFrame*1.6)*4 : 0;
  ctx.fillStyle='#2a5ea8';
  ctx.fillRect(3,18+Math.max(0,legOffset),6,8);
  ctx.fillRect(11,18+Math.max(0,-legOffset),6,8);

  // body
  ctx.fillStyle='#ff5e5e';
  ctx.fillRect(2,8,16,12);
  // overalls
  ctx.fillStyle='#2a5ea8';
  ctx.fillRect(2,12,16,8);

  // head
  ctx.fillStyle='#ffd9a0';
  ctx.fillRect(3,0,14,10);
  // cap
  ctx.fillStyle='#ff5e5e';
  ctx.fillRect(2,-2,16,5);
  ctx.fillRect(12,1,8,3);
  // eye
  ctx.fillStyle='#1a1a2e';
  ctx.fillRect(12,4,2,2);

  ctx.restore();
}

// ============================================================
// UI / MENU HANDLING
// ============================================================
const els = {
  mainMenu: document.getElementById('mainMenu'),
  howMenu: document.getElementById('howMenu'),
  worldSelect: document.getElementById('worldSelect'),
  levelSelect: document.getElementById('levelSelect'),
  pauseMenu: document.getElementById('pauseMenu'),
  winMenu: document.getElementById('winMenu'),
  loseMenu: document.getElementById('loseMenu'),
  hud: document.getElementById('hud'),
  controls: document.getElementById('controls'),
};
function hideAllOverlays(){
  for(const k of ['mainMenu','howMenu','worldSelect','levelSelect','pauseMenu','winMenu','loseMenu']){
    els[k].classList.add('hidden');
  }
}
function showOverlay(key){
  hideAllOverlays();
  els[key].classList.remove('hidden');
}
function showGameUI(){
  hideAllOverlays();
  els.hud.classList.remove('hidden');
  els.controls.classList.remove('hidden');
}
function hideGameUI(){
  els.hud.classList.add('hidden');
  els.controls.classList.add('hidden');
}

function updateHud(){
  document.getElementById('hudWorldLevel').textContent = `${Game.currentWorld+1}-${Game.currentLevelIdx+1}`;
  document.getElementById('hudCoins').textContent = Game.coins;
  document.getElementById('hudLives').textContent = Math.max(0,Game.lives);
}

// ---- Main menu buttons ----
document.getElementById('playBtn').onclick = ()=>{
  Game.state='worldSelect';
  buildWorldGrid();
  showOverlay('worldSelect');
};
document.getElementById('continueBtn').onclick = ()=>{
  const g = saveData.lastPlayed||0;
  const w = Math.floor(g/LEVELS_PER_WORLD), l = g%LEVELS_PER_WORLD;
  hideGameUI();
  startLevel(w,l,false);
};
document.getElementById('howBtn').onclick = ()=> showOverlay('howMenu');
document.getElementById('closeHowBtn').onclick = ()=> showOverlay('mainMenu');
document.getElementById('backToMenuBtn').onclick = ()=> showOverlay('mainMenu');
document.getElementById('backToWorldsBtn').onclick = ()=>{ buildWorldGrid(); showOverlay('worldSelect'); };

function buildWorldGrid(){
  const grid = document.getElementById('worldGrid');
  grid.innerHTML='';
  const unlockedWorld = Math.floor((saveData.unlockedLevel||0)/LEVELS_PER_WORLD);
  WORLD_THEMES.forEach((theme,i)=>{
    const card = document.createElement('div');
    const locked = i>unlockedWorld;
    card.className='worldCard'+(locked?' locked':'');
    card.innerHTML = `<span class="wnum">${i+1}</span>${theme.name}`;
    if(!locked){
      card.onclick = ()=>{ buildLevelGrid(i); showOverlay('levelSelect'); };
    }
    grid.appendChild(card);
  });
}

function buildLevelGrid(worldIdx){
  document.getElementById('levelSelectTitle').textContent = `${worldIdx+1}. ${getTheme(worldIdx).name}`;
  const grid = document.getElementById('levelGrid');
  grid.innerHTML='';
  const unlockedLevel = saveData.unlockedLevel||0;
  for(let i=0;i<LEVELS_PER_WORLD;i++){
    const globalIdx = worldIdx*LEVELS_PER_WORLD+i;
    const locked = globalIdx>unlockedLevel;
    const stars = (saveData.stars&&saveData.stars[globalIdx])||0;
    const card = document.createElement('div');
    card.className='levelCard'+(locked?' locked':'')+(stars>0?' done':'');
    const label = (i===LEVELS_PER_WORLD-1)?'👑':(i%10===9?'🏰':(i+1));
    card.innerHTML = `${label}<span class="star">${stars>0?'★'.repeat(stars):''}</span>`;
    if(!locked){
      card.onclick = ()=>{ hideGameUI(); startLevel(worldIdx,i,false); };
    }
    grid.appendChild(card);
  }
}

// ---- Pause ----
document.getElementById('pauseBtn').onclick = ()=>{
  if(Game.state==='playing'){
    Game.state='paused';
    showOverlay('pauseMenu');
  }
};
document.getElementById('resumeBtn').onclick = ()=>{
  Game.state='playing';
  hideAllOverlays();
  showGameUI();
};
document.getElementById('restartBtn').onclick = ()=>{
  startLevel(Game.currentWorld, Game.currentLevelIdx, true);
};
document.getElementById('quitBtn').onclick = ()=>{
  hideGameUI();
  Game.state='menu';
  showOverlay('mainMenu');
};

// ---- Win ----
document.getElementById('nextLevelBtn').onclick = ()=>{
  let w=Game.currentWorld, l=Game.currentLevelIdx+1;
  if(l>=LEVELS_PER_WORLD){ w++; l=0; }
  if(w>=WORLD_THEMES.length){ showOverlay('mainMenu'); hideGameUI(); Game.state='menu'; return; }
  hideGameUI();
  startLevel(w,l,false);
};
document.getElementById('winMenuBtn').onclick = ()=>{
  hideGameUI();
  buildLevelGrid(Game.currentWorld);
  Game.state='levelSelect';
  showOverlay('levelSelect');
};

// ---- Lose ----
document.getElementById('retryBtn').onclick = ()=>{
  startLevel(Game.currentWorld, Game.currentLevelIdx, false);
};
document.getElementById('loseMenuBtn').onclick = ()=>{
  hideGameUI();
  buildLevelGrid(Game.currentWorld);
  Game.state='levelSelect';
  showOverlay('levelSelect');
};

// ============================================================
// INPUT
// ============================================================
window.addEventListener('keydown', e=>{ Game.keys[e.code]=true; if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault(); });
window.addEventListener('keyup', e=>{ Game.keys[e.code]=false; });

function bindTouch(id, onDown, onUp){
  const el = document.getElementById(id);
  el.addEventListener('touchstart', e=>{ e.preventDefault(); onDown(); }, {passive:false});
  el.addEventListener('touchend', e=>{ e.preventDefault(); onUp(); }, {passive:false});
  el.addEventListener('mousedown', e=>{ e.preventDefault(); onDown(); });
  el.addEventListener('mouseup', e=>{ e.preventDefault(); onUp(); });
  el.addEventListener('mouseleave', e=>{ onUp(); });
}
bindTouch('leftBtn', ()=>Game.touch.left=true, ()=>Game.touch.left=false);
bindTouch('rightBtn', ()=>Game.touch.right=true, ()=>Game.touch.right=false);
bindTouch('jumpBtn', ()=>Game.touch.jump=true, ()=>Game.touch.jump=false);
bindTouch('runBtn', ()=>Game.touch.run=true, ()=>Game.touch.run=false);

// prevent page scroll/zoom on mobile
document.addEventListener('touchmove', e=>{ e.preventDefault(); }, {passive:false});

// init continue button state
if(!saveData.unlockedLevel){
  document.getElementById('continueBtn').disabled = true;
}

// ============================================================
// START LOOP
// ============================================================
requestAnimationFrame(loop);
