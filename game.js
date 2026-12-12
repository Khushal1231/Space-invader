/*
- Name: Khushal
- Date: 2024-06-10
- Title: Galactic Boss Fight
- Description: Defend Earth by piloting your starfighter and shooting down waves of descending alien invaders! Use weapon modes (which consume energy) and destroy the entire alien fleet before they reach your ship or deplete your health.
*/

// 1. GAME SETTINGS (CHANGE ANYTHING HERE)
const CONFIG = {
  assets: {
    player: 'assets/player.png',
    alien1: 'assets/alien1.png',
    alien2: 'assets/alien2.png',
    boss: 'assets/boss.png'
  },
  difficulties: {
    easy:   { label: 'Easy',   bossSpeed: 2, alienSpeed: 0.001,  bossShootDelay: 110, color: '#2ecc71' },
    normal: { label: 'Normal', bossSpeed: 3, alienSpeed: 0.0035, bossShootDelay: 90,  color: '#f1c40f' },
    hard:   { label: 'Hard',   bossSpeed: 4, alienSpeed: 0.0055, bossShootDelay: 65,  color: '#e74c3c' }
  },
  player: {
    width: 50,
    height: 50,
    speed: 10,
    maxHp: 1,
    maxEnergy: 900000000000,
    energyRegen: 10000,
    shootCost: 100,
    shootCooldown: 1,
    fallbackColor: '#00ffff'
  },
  aliens: {
    rows: 10,
    cols: 10,
    width: 40,
    height: 40,
    gap: 1,
    crashDamage: 100000000,
    fallbackColor: '#39ff14'
  },
  boss: {
    width: 100,
    height: 100,
    maxHp: 300000000,
    bulletDamage: 1,
    // Phase 1 (> 66% HP): alien1 | Phase 2 (> 33% HP): alien2 | Phase 3 (<= 33% HP): boss
    phases: [
      { phase: 1, minHpRatio: 0.66, assetKey: 'alien1', speedMult: 1.5, fallbackColor: '#39ff14' },
      { phase: 2, minHpRatio: 0.33, assetKey: 'alien2', speedMult: 2.5, fallbackColor: '#ff9500' },
      { phase: 3, minHpRatio: 0,    assetKey: 'boss',   speedMult: 4.5, fallbackColor: '#ff3b30' }
    ]
  },
  bullets: {
    player: { width: 5, height: 10, speed: 7, damage: 111297, color: 'yellow' },
    enemy:  { width: 8, height: 15, speed: 4, color: 'red' }
  }
};

// 2. CANVAS, HUD & GAME STATE
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const hud = {
  playerHp: document.getElementById('playerHp'),
  bossHp: document.getElementById('bossHp'),
  gameState: document.getElementById('gameState')
};

const images = {};
const keys = {};
let gameState = 'menu'; // 'menu', 'playing', 'paused', 'won', 'lost'
let currentDifficulty = 'normal';

const player = { x: 0, y: 0, width: CONFIG.player.width, height: CONFIG.player.height, hp: 0, energy: 0, cooldown: 0 };
// [BOSS PHASES STATE] Added `phase` property to track the boss's current phase (1, 2, or 3)
const boss = {
  x: 0, y: 20, width: CONFIG.boss.width, height: CONFIG.boss.height,
  hp: 0, baseSpeed: 0, direction: 1, shootTimer: 0, phase: 1
};
let aliens = [];
let bullets = [];
let enemyBullets = [];

// UI Buttons generated automatically from CONFIG
const menuButtons = Object.keys(CONFIG.difficulties).map((key, index) => ({
  id: key,
  label: `${CONFIG.difficulties[key].label} Mode (${index + 1})`,
  x: canvas.width / 2 - 110,
  y: 190 + index * 58,
  width: 220,
  height: 42,
  color: CONFIG.difficulties[key].color
}));

const endButtons = [
  { id: 'restart', label: 'Play Again (R)',        x: canvas.width / 2 - 110, y: canvas.height / 2 + 30, width: 220, height: 42, color: '#3498db' },
  { id: 'menu',    label: 'Change Difficulty (M)', x: canvas.width / 2 - 110, y: canvas.height / 2 + 85, width: 220, height: 42, color: '#9b59b6' }
];

// 3. INITIALIZATION & ASSET LOADING
function loadImages(callback) {
  const entries = Object.entries(CONFIG.assets);
  let loadedCount = 0;

  entries.forEach(([key, src]) => {
    const img = new Image();
    img.src = src;
    img.onload = img.onerror = (e) => {
      img.loaded = e.type === 'load';
      if (!img.loaded) console.warn(`Missing image: ${src} — using fallback color.`);
      images[key] = img;
      if (++loadedCount === entries.length) callback();
    };
  });
}

// [BOSS PHASES HELPER] Selects the active phase config from boss HP percentage
function getBossPhaseData() {
  const hpRatio = boss.hp / CONFIG.boss.maxHp;
  const sortedPhases = [...CONFIG.boss.phases].sort((a, b) => b.minHpRatio - a.minHpRatio);
  return sortedPhases.find((p, idx) => idx === sortedPhases.length - 1 || hpRatio > p.minHpRatio);
}

function startGame(difficultyKey) {
  currentDifficulty = difficultyKey;
  const diff = CONFIG.difficulties[difficultyKey];

  // Reset Player
  Object.assign(player, {
    x: canvas.width / 2 - CONFIG.player.width / 2,
    y: canvas.height - CONFIG.player.height - 10,
    hp: CONFIG.player.maxHp,
    energy: CONFIG.player.maxEnergy,
    cooldown: 0
  });

  // Reset Boss (including starting back at phase 1)
  Object.assign(boss, {
    x: canvas.width / 2 - CONFIG.boss.width / 2,
    y: 20,
    hp: CONFIG.boss.maxHp,
    baseSpeed: diff.bossSpeed,
    direction: 1,
    shootTimer: 0,
    phase: 1 // [BOSS PHASES RESET]
  });

  // Reset Projectiles & Aliens
  bullets = [];
  enemyBullets = [];
  aliens = [];

  for (let row = 0; row < CONFIG.aliens.rows; row++) {
    for (let col = 0; col < CONFIG.aliens.cols; col++) {
      aliens.push({
        x: col * (CONFIG.aliens.width + CONFIG.aliens.gap) + 50,
        y: row * (CONFIG.aliens.height + CONFIG.aliens.gap) + 130,
        width: CONFIG.aliens.width,
        height: CONFIG.aliens.height,
        speed: diff.alienSpeed,
        image: row % 2 === 0 ? images.alien1 : images.alien2
      });
    }
  }

  gameState = 'playing';
  updateHUD();
  requestAnimationFrame(gameLoop);
}

function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    updateHUD();
    drawPauseOverlay();
  } else if (gameState === 'paused') {
    gameState = 'playing';
    updateHUD();
    requestAnimationFrame(gameLoop);
  }
}

// 4. INPUT HANDLING
document.addEventListener('keydown', (e) => {
  if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
  const key = e.key.toLowerCase();
  keys[key] = true;

  if (key === 'p') {
    togglePause();
    return;
  }

  if (gameState === 'menu') {
    const diffKeys = Object.keys(CONFIG.difficulties);
    const choice = diffKeys[parseInt(e.key) - 1];
    if (choice) startGame(choice);
  } else if (gameState === 'won' || gameState === 'lost') {
    if (key === 'r') startGame(currentDifficulty);
    if (key === 'm') showMenu();
  }
});

document.addEventListener('keyup', (e) => (keys[e.key.toLowerCase()] = false));

canvas.addEventListener('click', (e) => {
  const rect = canvas.getBoundingClientRect();
  const click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  const activeButtons = gameState === 'menu' ? menuButtons : (gameState === 'won' || gameState === 'lost') ? endButtons : [];

  activeButtons.forEach((btn) => {
    if (isColliding({ ...click, width: 1, height: 1 }, btn)) {
      if (gameState === 'menu') startGame(btn.id);
      else if (btn.id === 'restart') startGame(currentDifficulty);
      else if (btn.id === 'menu') showMenu();
    }
  });
});

// 5. MAIN GAME LOOP & UPDATES
function gameLoop() {
  if (gameState === 'playing') {
    update();
    draw();
    requestAnimationFrame(gameLoop);
  } else if (gameState === 'paused') {
    drawPauseOverlay();
  } else if (gameState === 'won' || gameState === 'lost') {
    updateHUD();
    drawGameOver();
  }
}

function update() {
  updatePlayer();
  updateBoss();
  updateAliens();
  updateBullets();
  checkCollisions();

  if (aliens.length === 0 && boss.hp <= 0) gameState = 'won';
  updateHUD();
}

function updatePlayer() {
  const cfg = CONFIG.player;
  if (keys['arrowleft'] && player.x > 0) player.x -= cfg.speed;
  if (keys['arrowright'] && player.x < canvas.width - player.width) player.x += cfg.speed;

  if (player.cooldown > 0) player.cooldown--;
  player.energy = Math.min(cfg.maxEnergy, player.energy + cfg.energyRegen);

  if (keys[' '] && player.energy >= cfg.shootCost && player.cooldown === 0) {
    const bCfg = CONFIG.bullets.player;
    bullets.push({
      x: player.x + player.width / 2 - bCfg.width / 2,
      y: player.y,
      width: bCfg.width,
      height: bCfg.height,
      speed: -bCfg.speed
    });
    player.energy -= cfg.shootCost;
    player.cooldown = cfg.shootCooldown;
  }
}

function updateBoss() {
  if (boss.hp <= 0) return;

  // [BOSS PHASES UPDATE] Sync current phase and scale movement speed for the active phase
  const phaseData = getBossPhaseData();
  boss.phase = phaseData.phase;

  const currentSpeed = boss.baseSpeed * phaseData.speedMult;
  boss.x += currentSpeed * boss.direction;
  if (boss.x <= 0 || boss.x + boss.width >= canvas.width) {
    boss.x = Math.max(0, Math.min(canvas.width - boss.width, boss.x));
    boss.direction *= -1;
  }

  boss.shootTimer++;
  if (boss.shootTimer >= CONFIG.difficulties[currentDifficulty].bossShootDelay) {
    const bCfg = CONFIG.bullets.enemy;
    enemyBullets.push({
      x: boss.x + boss.width / 2 - bCfg.width / 2,
      y: boss.y + boss.height,
      width: bCfg.width,
      height: bCfg.height,
      speed: bCfg.speed
    });
    boss.shootTimer = 0;
  }
}

function updateAliens() {
  aliens.forEach((alien) => {
    alien.y += alien.speed;
    if (alien.y + alien.height > canvas.height) gameState = 'lost';
  });
}

function updateBullets() {
  bullets = bullets.filter((b) => {
    b.y += b.speed;
    return b.y + b.height > 0;
  });

  enemyBullets = enemyBullets.filter((b) => {
    b.y += b.speed;
    return b.y < canvas.height;
  });
}

// 6. COLLISIONS & HELPERS
function checkCollisions() {
  // Player bullets vs Aliens & Boss
  bullets = bullets.filter((bullet) => {
    const hitAlienIndex = aliens.findIndex((alien) => isColliding(bullet, alien));
    if (hitAlienIndex !== -1) {
      aliens.splice(hitAlienIndex, 1);
      return false; // Remove bullet
    }
    if (boss.hp > 0 && isColliding(bullet, boss)) {
      boss.hp = Math.max(0, boss.hp - CONFIG.bullets.player.damage);
      return false; // Remove bullet
    }
    return true;
  });

  // Enemy bullets vs Player
  enemyBullets = enemyBullets.filter((bullet) => {
    if (isColliding(bullet, player)) {
      damagePlayer(CONFIG.boss.bulletDamage);
      return false;
    }
    return true;
  });

  // Aliens vs Player
  aliens = aliens.filter((alien) => {
    if (isColliding(alien, player)) {
      damagePlayer(CONFIG.aliens.crashDamage);
      return false;
    }
    return true;
  });
}

function damagePlayer(amount) {
  player.hp = Math.max(0, player.hp - amount);
  if (player.hp === 0) gameState = 'lost';
}

function isColliding(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

// 7. DRAWING & UI
function drawEntity(entity, img, fallbackColor) {
  if (img && img.loaded) {
    ctx.drawImage(img, entity.x, entity.y, entity.width, entity.height);
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(entity.x, entity.y, entity.width, entity.height);
  }
}

function drawButtons(buttonList, darkTextForNormal = false) {
  buttonList.forEach((btn) => {
    ctx.fillStyle = btn.color;
    ctx.fillRect(btn.x, btn.y, btn.width, btn.height);
    ctx.fillStyle = darkTextForNormal && btn.id !== 'hard' ? 'black' : 'white';
    ctx.font = 'bold 15px Arial';
    ctx.fillText(btn.label, btn.x + btn.width / 2, btn.y + 26);
  });
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  drawEntity(player, images.player, CONFIG.player.fallbackColor);
  aliens.forEach((alien) => drawEntity(alien, alien.image, CONFIG.aliens.fallbackColor));

  // [BOSS PHASES DRAW] Draw the boss using the sprite and fallback color for its current phase
  if (boss.hp > 0) {
    const phaseData = getBossPhaseData();
    drawEntity(boss, images[phaseData.assetKey], phaseData.fallbackColor);
  }

  bullets.forEach((b) => drawEntity(b, null, CONFIG.bullets.player.color));
  enemyBullets.forEach((b) => drawEntity(b, null, CONFIG.bullets.enemy.color));
}

function drawPauseOverlay() {
  draw();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'white';
  ctx.font = 'bold 32px Arial';
  ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2 - 10);

  ctx.fillStyle = '#cccccc';
  ctx.font = '16px Arial';
  ctx.fillText('Press P to Resume', canvas.width / 2, canvas.height / 2 + 25);
}

function showMenu() {
  gameState = 'menu';
  updateHUD();
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = 'center';
  ctx.fillStyle = 'white';
  ctx.font = 'bold 28px Arial';
  ctx.fillText('GALACTIC BOSS FIGHT', canvas.width / 2, 100);

  ctx.fillStyle = '#cccccc';
  ctx.font = '16px Arial';
  ctx.fillText('Select Difficulty Level to Begin', canvas.width / 2, 145);

  drawButtons(menuButtons, true);

  ctx.fillStyle = '#aaaaaa';
  ctx.font = '13px Arial';
  ctx.fillText('Arrow Keys: Move | Spacebar: Shoot | P: Pause', canvas.width / 2, 395);
}

function drawGameOver() {
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = 'center';
  ctx.fillStyle = gameState === 'won' ? '#2ecc71' : '#e74d3cf1';
  ctx.font = 'bold 30px Arial';
  ctx.fillText(gameState === 'won' ? 'You Won!' : 'Game Over!', canvas.width / 2, canvas.height / 2 - 35);

  ctx.fillStyle = '#cccccc';
  ctx.font = '16px Arial';
  ctx.fillText(`Difficulty: ${CONFIG.difficulties[currentDifficulty].label}`, canvas.width / 2, canvas.height / 2);

  drawButtons(endButtons);
}

function updateHUD() {
  const diffLabel = CONFIG.difficulties[currentDifficulty].label;
  if (hud.playerHp) hud.playerHp.textContent = player.hp;
  if (hud.bossHp) hud.bossHp.textContent = boss.hp;
  if (hud.gameState) {
    // [BOSS PHASES HUD] Show active phase number (P1, P2, P3) during active or paused gameplay
    const phaseText = gameState === 'playing' || gameState === 'paused' ? ` | P${boss.phase}` : '';
    hud.gameState.textContent = `${gameState.toUpperCase()} (${diffLabel}${phaseText})`;
  }
}

// Start the app
loadImages(showMenu);