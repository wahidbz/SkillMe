import {
  LEVELS,
  REGULAR_OBJECTS,
  SPECIAL_OBJECTS,
  OBJECT_MAP,
  clamp,
  choice,
  createLevelGeometry,
  createProjectileType,
  drawObject,
  projectToNearestPath,
  samplePath,
  angleBetween,
  distance,
  rand
} from './engine.js';
import { UIController } from './ui.js';
import { AuthManager } from './auth.js';
import { DatabaseManager } from './database.js';

class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  tone(freq = 440, duration = 0.08, type = 'sine', gain = 0.03) {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.value = gain;
    osc.connect(amp).connect(ctx.destination);
    const now = ctx.currentTime;
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.start(now);
    osc.stop(now + duration);
  }

  shoot() { this.tone(580, 0.08, 'triangle', 0.022); }
  hit() { this.tone(260, 0.12, 'square', 0.025); }
  combo() { this.tone(760, 0.15, 'sawtooth', 0.018); }
  fail() { this.tone(140, 0.26, 'sine', 0.03); }
  reward() { this.tone(880, 0.18, 'triangle', 0.024); }
}

class SkillMeApp {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.ui = new UIController();
    this.auth = new AuthManager();
    this.db = new DatabaseManager();
    this.audio = new SoundFX();

    this.mode = 'classic';
    this.boardView = 'global';
    this.user = null;
    this.profile = null;
    this.levelIndex = 1;
    this.isPaused = false;
    this.inGame = false;
    this.pendingAction = 'resume';

    this.center = { x: 0, y: 0 };
    this.pointer = { x: 0, y: 0 };
    this.aimAngle = -Math.PI / 2;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.lastTime = 0;
    this.chainSpacing = 30;
    this.objectRadius = 17;
    this.roundNumber = 0;
    this.inventory = { freezeCharges: 0, scoreBoostTimer: 0 };
    this.spinCooldownUntil = 0;

    this.resetState();
    this.bindUI();
    this.resize();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  resetState() {
    this.state = {
      score: 0,
      coins: 0,
      combo: 0,
      multiplier: 1,
      comboTimer: 0,
      freezeTimer: 0,
      challengeTimer: 0,
      chainSpeed: 60,
      modeLabel: 'Classic',
      currentName: 'Football',
      nextName: 'Basketball',
      level: this.levelIndex
    };
    this.geometry = { path: null, walls: [], portals: [] };
    this.chain = [];
    this.projectiles = [];
    this.particles = [];
    this.projectileTrail = [];
    this.currentType = 'football';
    this.nextType = 'basketball';
    this.stars = this.createStars();
  }

  async boot() {
    await this.db.init();
    this.user = await this.auth.init();
    this.profile = await this.db.ensureProfile(this.user);
    this.levelIndex = this.profile.level || 1;
    this.state.coins = this.profile.coins || 0;
    this.ui.updatePlayer(this.profile, this.user);
    await this.refreshLeaderboards();
    this.updateDailyStatus();
    this.ui.hideLoading();
    this.registerServiceWorker();
  }

  bindUI() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (event) => {
      if (event.code === 'Space' || event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (this.inGame) this.swapShot();
      }
      if (event.key.toLowerCase() === 'p' && this.inGame) {
        this.togglePause();
      }
    });

    this.canvas.addEventListener('pointermove', (event) => this.onPointerMove(event));
    this.canvas.addEventListener('pointerdown', (event) => {
      this.onPointerMove(event);
      this.audio.ensure();
      if (!this.isPaused && this.inGame) this.shoot();
    });

    document.getElementById('loginBtn').addEventListener('click', async () => {
      this.user = await this.auth.loginPreferred();
      this.profile = await this.db.ensureProfile(this.user);
      this.state.coins = this.profile.coins || 0;
      this.ui.updatePlayer(this.profile, this.user);
      this.ui.showToast(this.user.provider === 'pi' ? 'تم تسجيل الدخول بحساب Pi.' : 'تم الدخول كضيف.', 'success');
      await this.refreshLeaderboards();
    });

    document.querySelectorAll('.mode-card').forEach((card) => {
      card.addEventListener('click', () => this.startMode(card.dataset.mode));
    });

    document.getElementById('pauseBtn').addEventListener('click', () => this.togglePause());
    document.getElementById('swapBtn').addEventListener('click', () => this.swapShot());
    document.getElementById('menuBtn').addEventListener('click', () => this.openMenuConfirm());
    document.getElementById('overlayPrimary').addEventListener('click', () => this.handleOverlayPrimary());
    document.getElementById('overlaySecondary').addEventListener('click', () => this.handleOverlaySecondary());

    document.getElementById('dailyRewardBtn').addEventListener('click', async () => {
      const reward = await this.db.claimDailyReward(this.user || this.auth.ensureGuest());
      if (!reward.ok) {
        this.ui.showToast('المكافأة اليومية اتاخدت بالفعل النهارده.', 'warning');
        this.updateDailyStatus();
        return;
      }
      this.state.coins += reward.amount;
      this.profile.coins = this.state.coins;
      const claims = JSON.parse(localStorage.getItem('skillme_daily_claims') || '{}');
      claims[this.user.id] = reward.dateKey;
      localStorage.setItem('skillme_daily_claims', JSON.stringify(claims));
      await this.db.saveProgress(this.user.id, { coins: this.state.coins });
      this.ui.updatePlayer(this.profile, this.user);
      this.updateDailyStatus();
      this.audio.reward();
      this.ui.showToast(`+${reward.amount} coins daily reward`, 'success');
    });

    document.getElementById('spinBtn').addEventListener('click', async () => {
      const now = Date.now();
      if (now < this.spinCooldownUntil) {
        const secs = Math.ceil((this.spinCooldownUntil - now) / 1000);
        this.ui.showToast(`السبين هيرجع بعد ${secs} ثانية.`, 'warning');
        return;
      }
      const reward = this.spinWheel();
      this.spinCooldownUntil = now + 30000;
      await this.applySpinReward(reward);
    });

    document.getElementById('refreshBoardBtn').addEventListener('click', () => this.refreshLeaderboards());
    document.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((item) => item.classList.remove('active'));
        tab.classList.add('active');
        this.boardView = tab.dataset.board;
        this.refreshLeaderboards(false);
      });
    });
  }

  async refreshLeaderboards(fetchRemote = true) {
    if (fetchRemote) this.boards = await this.db.getLeaderboards();
    if (!this.boards) this.boards = { global: [], daily: [] };
    this.ui.renderLeaderboard(this.boards[this.boardView] || []);
  }

  updateDailyStatus() {
    const key = new Date().toISOString().slice(0, 10);
    const claims = JSON.parse(localStorage.getItem('skillme_daily_claims') || '{}');
    this.ui.setDailyReady(claims[this.user?.id] !== key);
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = window.innerWidth * this.dpr;
    this.canvas.height = window.innerHeight * this.dpr;
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.center = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    this.pointer = { x: this.center.x, y: this.center.y - 160 };
    this.objectRadius = Math.max(15, Math.min(window.innerWidth, window.innerHeight) * 0.032);
    this.chainSpacing = this.objectRadius * 1.72;

    if (this.currentLevelConfig) {
      this.geometry = createLevelGeometry(this.currentLevelConfig, window.innerWidth, window.innerHeight);
    }
    this.stars = this.createStars();
  }

  createStars() {
    return Array.from({ length: 28 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: rand(0.8, 2.2),
      a: rand(0.15, 0.55)
    }));
  }

  startMode(mode) {
    this.mode = mode;
    this.roundNumber = 0;
    this.inGame = true;
    this.isPaused = false;
    this.pendingAction = 'resume';
    this.resetState();

    if (mode === 'classic') {
      this.levelIndex = this.profile.level || 1;
      this.state.modeLabel = 'Classic';
    } else if (mode === 'challenge') {
      this.levelIndex = Math.max(1, (this.profile.level || 1) - 1);
      this.state.modeLabel = 'Challenge';
      this.state.challengeTimer = 90;
    } else {
      this.levelIndex = Math.max(1, this.profile.level || 1);
      this.state.modeLabel = 'Endless';
    }

    this.state.level = this.levelIndex;
    this.ui.showGame();
    this.loadLevel();
    this.audio.ensure();
  }

  loadLevel() {
    this.currentLevelConfig = LEVELS[(this.levelIndex - 1) % LEVELS.length];
    this.geometry = createLevelGeometry(this.currentLevelConfig, window.innerWidth, window.innerHeight);
    this.state.level = this.levelIndex;
    this.state.chainSpeed = this.currentLevelConfig.speed;
    this.state.currentName = OBJECT_MAP.get(this.currentType)?.name || 'Football';
    this.state.nextName = OBJECT_MAP.get(this.nextType)?.name || 'Basketball';
    this.spawnQueue();
    this.spawnChain();
    this.projectiles.length = 0;
    this.particles.length = 0;
    this.state.freezeTimer = 0;
    this.ui.updateHUD(this.hudState());
  }

  spawnQueue() {
    this.currentType = createProjectileType(this.levelIndex);
    this.nextType = createProjectileType(this.levelIndex);
    this.state.currentName = OBJECT_MAP.get(this.currentType)?.name || 'Football';
    this.state.nextName = OBJECT_MAP.get(this.nextType)?.name || 'Basketball';
  }

  spawnChain() {
    const pool = REGULAR_OBJECTS.slice(0, clamp(5 + Math.floor((this.levelIndex - 1) / 5), 5, REGULAR_OBJECTS.length));
    const length = this.currentLevelConfig.baseChainLength + (this.mode === 'endless' ? this.roundNumber * 2 : 0);
    const headStart = Math.min(this.geometry.path.totalLength * 0.35, 240 + length * this.chainSpacing * 0.35);
    this.chain = [];
    let previous = null;
    for (let i = 0; i < length; i += 1) {
      let type = choice(pool).id;
      if (previous && previous.type === type && i % 3 === 0) {
        type = choice(pool.filter((item) => item.id !== previous.type)).id;
      }
      const progress = headStart - i * this.chainSpacing;
      this.chain.push({ type, progress, flash: 0 });
      previous = this.chain[this.chain.length - 1];
    }
  }

  hudState() {
    return {
      score: this.state.score,
      coins: this.state.coins,
      currentName: OBJECT_MAP.get(this.currentType)?.name || this.currentType,
      nextName: OBJECT_MAP.get(this.nextType)?.name || this.nextType,
      multiplier: this.getScoreMultiplier(),
      level: this.state.level,
      modeLabel: this.mode === 'challenge' ? `Challenge • ${Math.max(0, this.state.challengeTimer).toFixed(0)}s` : this.state.modeLabel
    };
  }

  onPointerMove(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = event.clientX - rect.left;
    this.pointer.y = event.clientY - rect.top;
    this.aimAngle = angleBetween(this.center.x, this.center.y, this.pointer.x, this.pointer.y);
  }

  shoot() {
    if (!this.inGame || this.isPaused) return;
    const radius = this.objectRadius * 0.94;
    this.projectiles.push({
      x: this.center.x + Math.cos(this.aimAngle) * (this.objectRadius + 8),
      y: this.center.y + Math.sin(this.aimAngle) * (this.objectRadius + 8),
      vx: Math.cos(this.aimAngle) * 720,
      vy: Math.sin(this.aimAngle) * 720,
      type: this.currentType,
      radius,
      alive: true,
      bounced: false,
      teleported: false
    });
    this.audio.shoot();
    this.currentType = this.nextType;
    this.nextType = createProjectileType(this.levelIndex);
    this.ui.updateHUD(this.hudState());
  }

  swapShot() {
    if (!this.inGame) return;
    [this.currentType, this.nextType] = [this.nextType, this.currentType];
    this.ui.updateHUD(this.hudState());
    this.ui.showToast('Swap!', 'success');
  }

  togglePause() {
    if (!this.inGame) return;
    this.isPaused = !this.isPaused;
    if (this.isPaused) {
      this.pendingAction = 'resume';
      this.ui.showOverlay('Paused', 'الخروج المؤقت آمن. كمل لما تبقى جاهز.', 'Resume', 'Menu');
    } else {
      this.ui.hideOverlay();
    }
  }

  openMenuConfirm() {
    if (!this.inGame) return;
    this.isPaused = true;
    this.pendingAction = 'menu';
    this.ui.showOverlay('Return to menu?', 'هتخسر التقدم الحالي في الجولة.', 'Menu', 'Resume');
  }

  handleOverlayPrimary() {
    if (this.pendingAction === 'menu') {
      this.returnToMenu();
      return;
    }
    this.isPaused = false;
    this.ui.hideOverlay();
  }

  handleOverlaySecondary() {
    if (this.pendingAction === 'menu') {
      this.isPaused = false;
      this.pendingAction = 'resume';
      this.ui.hideOverlay();
      return;
    }
    this.returnToMenu();
  }

  async returnToMenu() {
    this.inGame = false;
    this.isPaused = false;
    if (this.user?.id) {
      this.profile.coins = this.state.coins;
      this.profile.highScore = Math.max(this.profile.highScore || 0, this.state.score || 0);
      await this.db.saveProgress(this.user.id, {
        coins: this.profile.coins,
        highScore: this.profile.highScore,
        score: Math.max(this.profile.score || 0, this.state.score || 0),
        level: this.profile.level || 1
      });
    }
    this.ui.hideOverlay();
    this.ui.showMenu();
    this.ui.updatePlayer(this.profile, this.user);
    this.refreshLeaderboards(false);
  }

  async applySpinReward(reward) {
    if (reward.kind === 'coins') {
      this.state.coins += reward.amount;
      this.profile.coins = this.state.coins;
      await this.db.saveProgress(this.user.id, { coins: this.state.coins });
      this.ui.updatePlayer(this.profile, this.user);
      this.ui.setSpinResult(`Lucky spin: +${reward.amount} coins`);
      this.ui.showToast(`+${reward.amount} coins from the wheel!`, 'success');
    }
    if (reward.kind === 'freeze') {
      this.inventory.freezeCharges += 1;
      this.ui.setSpinResult('Lucky spin: +1 freeze power saved for your next run');
      this.ui.showToast('Freeze booster unlocked.', 'success');
    }
    if (reward.kind === 'boost') {
      this.inventory.scoreBoostTimer = 16;
      this.ui.setSpinResult('Lucky spin: 16s score boost armed');
      this.ui.showToast('Score boost armed for your next run.', 'success');
    }
    this.audio.reward();
  }

  spinWheel() {
    const rewards = [
      { kind: 'coins', amount: 25 },
      { kind: 'coins', amount: 50 },
      { kind: 'coins', amount: 75 },
      { kind: 'coins', amount: 120 },
      { kind: 'freeze', amount: 1 },
      { kind: 'boost', amount: 1 }
    ];
    return choice(rewards);
  }

  getScoreMultiplier() {
    const comboBoost = this.state.combo > 0 ? 1 + Math.min(2.8, this.state.combo * 0.28) : 1;
    const booster = this.inventory.scoreBoostTimer > 0 ? 1.4 : 1;
    return comboBoost * booster;
  }

  update(dt, ts) {
    if (!this.inGame || this.isPaused || !this.geometry.path) return;

    this.state.comboTimer = Math.max(0, this.state.comboTimer - dt);
    if (this.state.comboTimer === 0) this.state.combo = 0;
    this.state.freezeTimer = Math.max(0, this.state.freezeTimer - dt);
    this.inventory.scoreBoostTimer = Math.max(0, this.inventory.scoreBoostTimer - dt);

    if (this.mode === 'challenge') {
      this.state.challengeTimer -= dt;
      if (this.state.challengeTimer <= 0) {
        this.finishRun('Time up');
        return;
      }
    }

    this.updateChain(dt, ts);
    this.updateProjectiles(dt);
    this.updateParticles(dt);

    if (this.chain.length === 0) {
      if (this.mode === 'classic') {
        this.completeClassicLevel();
      } else {
        this.roundNumber += 1;
        this.levelIndex = Math.min(LEVELS.length, this.levelIndex + 1);
        this.currentLevelConfig = LEVELS[(this.levelIndex - 1) % LEVELS.length];
        this.geometry = createLevelGeometry(this.currentLevelConfig, window.innerWidth, window.innerHeight);
        this.state.level = this.levelIndex;
        this.state.chainSpeed = this.currentLevelConfig.speed + this.roundNumber * 3;
        this.spawnChain();
        this.spawnQueue();
        this.ui.showToast('New wave!', 'success');
      }
    }

    this.ui.updateHUD(this.hudState());
  }

  updateChain(dt, ts) {
    const speedFactor = this.state.freezeTimer > 0 ? 0.08 : 1;
    if (!this.chain.length) return;

    this.chain[0].progress += this.state.chainSpeed * speedFactor * dt;
    for (let i = 1; i < this.chain.length; i += 1) {
      const target = this.chain[i - 1].progress - this.chainSpacing;
      const current = this.chain[i].progress;
      const delta = target - current;
      this.chain[i].progress += delta * Math.min(1, dt * 8.5);
      this.chain[i].flash = Math.max(0, this.chain[i].flash - dt * 2.4);
    }

    if (this.chain[0].progress >= this.geometry.path.totalLength - this.objectRadius) {
      this.finishRun('The chain reached the goal');
      return;
    }

    for (const node of this.chain) {
      node.pos = samplePath(this.geometry.path, node.progress, ts, this.currentLevelConfig.movingPath);
    }
  }

  updateProjectiles(dt) {
    for (const shot of this.projectiles) {
      if (!shot.alive) continue;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;

      this.handlePortalCollision(shot);
      this.handleWallCollision(shot);

      const nodeIndex = this.findProjectileHit(shot);
      if (nodeIndex !== -1) {
        this.resolveProjectileImpact(shot, nodeIndex);
        shot.alive = false;
        continue;
      }

      const nearPath = projectToNearestPath(this.geometry.path, shot.x, shot.y);
      if (OBJECT_MAP.get(shot.type)?.special && nearPath.dist < this.objectRadius * 0.92 && this.chain.length) {
        const index = this.findInsertIndex(nearPath.progress);
        this.resolveProjectileImpact(shot, clamp(index, 0, this.chain.length - 1));
        shot.alive = false;
        continue;
      }

      if (
        shot.x < -40 ||
        shot.y < -40 ||
        shot.x > window.innerWidth + 40 ||
        shot.y > window.innerHeight + 40
      ) {
        shot.alive = false;
      }
    }

    this.projectiles = this.projectiles.filter((shot) => shot.alive);
  }

  handleWallCollision(shot) {
    for (const wall of this.geometry.walls) {
      if (
        shot.x + shot.radius > wall.x &&
        shot.x - shot.radius < wall.x + wall.w &&
        shot.y + shot.radius > wall.y &&
        shot.y - shot.radius < wall.y + wall.h
      ) {
        if (!shot.bounced) {
          shot.vx *= -0.82;
          shot.vy *= -0.82;
          shot.bounced = true;
          this.spawnParticles(shot.x, shot.y, 6, '#f59e0b');
        } else {
          shot.alive = false;
        }
        return;
      }
    }
  }

  handlePortalCollision(shot) {
    for (const pair of this.geometry.portals) {
      const distA = Math.hypot(shot.x - pair.a.x, shot.y - pair.a.y);
      if (!shot.teleported && distA < pair.a.r) {
        shot.x = pair.b.x;
        shot.y = pair.b.y;
        shot.teleported = true;
        this.spawnParticles(shot.x, shot.y, 8, '#a855f7');
        return;
      }
      const distB = Math.hypot(shot.x - pair.b.x, shot.y - pair.b.y);
      if (!shot.teleported && distB < pair.b.r) {
        shot.x = pair.a.x;
        shot.y = pair.a.y;
        shot.teleported = true;
        this.spawnParticles(shot.x, shot.y, 8, '#a855f7');
        return;
      }
    }
  }

  findProjectileHit(shot) {
    for (let i = 0; i < this.chain.length; i += 1) {
      const node = this.chain[i];
      if (!node.pos) continue;
      if (Math.hypot(shot.x - node.pos.x, shot.y - node.pos.y) <= this.objectRadius * 1.35) {
        return i;
      }
    }
    return -1;
  }

  findInsertIndex(progress) {
    const index = this.chain.findIndex((node) => node.progress < progress);
    return index === -1 ? this.chain.length : index;
  }

  resolveProjectileImpact(shot, hitIndex) {
    const meta = OBJECT_MAP.get(shot.type);
    const target = this.chain[clamp(hitIndex, 0, this.chain.length - 1)];
    const impactPoint = target?.pos || { x: shot.x, y: shot.y };

    if (meta?.special) {
      if (shot.type === 'rainbow' && target) {
        const fauxShot = { ...shot, type: target.type };
        this.insertRegular(fauxShot, hitIndex);
      } else {
        this.applySpecial(shot.type, hitIndex, impactPoint);
      }
      this.audio.hit();
      return;
    }

    this.insertRegular(shot, hitIndex);
    this.audio.hit();
  }

  insertRegular(shot, hitIndex) {
    const projection = projectToNearestPath(this.geometry.path, shot.x, shot.y);
    const index = this.findInsertIndex(projection.progress);
    const insertAt = clamp(index, 0, this.chain.length);
    const progress = projection.progress;
    this.chain.splice(insertAt, 0, { type: shot.type, progress, flash: 1 });

    if (insertAt > 0) {
      this.chain[insertAt].progress = Math.min(this.chain[insertAt].progress, this.chain[insertAt - 1].progress - this.chainSpacing * 0.78);
    }
    if (insertAt < this.chain.length - 1) {
      this.chain[insertAt + 1].progress = Math.min(this.chain[insertAt + 1].progress, this.chain[insertAt].progress - this.chainSpacing);
    }

    this.spawnParticles(shot.x, shot.y, 8, OBJECT_MAP.get(shot.type)?.colors?.[0] || '#22d3ee');
    this.scanAndCollapse(insertAt);
  }

  applySpecial(type, hitIndex, impactPoint) {
    if (!this.chain.length) return;

    if (type === 'bomb') {
      const start = Math.max(0, hitIndex - 2);
      const count = Math.min(5, this.chain.length - start);
      const removed = this.chain.splice(start, count);
      this.rewardClear(removed.length, impactPoint, true);
      this.spawnParticles(impactPoint.x, impactPoint.y, 20, '#ef4444');
      this.scanAndCollapse(start);
      return;
    }

    if (type === 'ice') {
      this.state.freezeTimer = 3.2;
      this.spawnParticles(impactPoint.x, impactPoint.y, 16, '#67e8f9');
      this.ui.showToast('Ice Ball! Chain frozen.', 'success');
      return;
    }

    if (type === 'fire') {
      const start = clamp(hitIndex, 0, this.chain.length - 1);
      const count = Math.min(6, this.chain.length - start);
      const removed = this.chain.splice(start, count);
      this.rewardClear(removed.length, impactPoint, true);
      this.spawnParticles(impactPoint.x, impactPoint.y, 18, '#f97316');
      this.scanAndCollapse(start);
      return;
    }

    if (type === 'portal') {
      const from = Math.max(0, hitIndex - 4);
      const to = Math.min(this.chain.length - 1, hitIndex + 1);
      for (let i = from; i <= to; i += 1) {
        this.chain[i].progress = Math.max(0, this.chain[i].progress - this.chainSpacing * 1.4);
      }
      this.spawnParticles(impactPoint.x, impactPoint.y, 18, '#8b5cf6');
      this.ui.showToast('Portal! Line pushed back.', 'success');
    }
  }

  scanAndCollapse(pivot = 0) {
    let removedSomething = false;
    let startIndex = Math.max(0, pivot - 1);
    let endIndex = Math.min(this.chain.length - 1, pivot + 1);

    do {
      removedSomething = false;
      let i = Math.max(0, startIndex);
      while (i < this.chain.length) {
        let j = i + 1;
        while (j < this.chain.length && this.chain[j].type === this.chain[i].type) j += 1;
        const streak = j - i;
        if (streak >= 3) {
          const removed = this.chain.splice(i, streak);
          const focus = removed[(removed.length / 2) | 0]?.pos || samplePath(this.geometry.path, removed[0]?.progress || 0);
          this.rewardClear(streak, focus, false);
          this.spawnParticles(focus.x, focus.y, 14 + streak * 2, OBJECT_MAP.get(removed[0].type)?.colors?.[0] || '#22d3ee');
          startIndex = Math.max(0, i - 1);
          endIndex = Math.min(this.chain.length - 1, i + 1);
          removedSomething = true;
          break;
        }
        i = j;
      }
    } while (removedSomething);
  }

  rewardClear(count, point, special) {
    if (count <= 0) return;
    this.state.combo = this.state.comboTimer > 0 ? this.state.combo + 1 : 1;
    this.state.comboTimer = 2.2;
    const multiplier = this.getScoreMultiplier();
    const scoreGain = Math.round((special ? 65 : 50) * count * multiplier);
    const coinGain = Math.max(1, Math.floor(count / 2) + (special ? 1 : 0));
    this.state.score += scoreGain;
    this.state.coins += coinGain;
    this.profile.coins = this.state.coins;
    this.spawnFloatingText(point.x, point.y, `+${scoreGain}`);
    this.ui.showCombo(multiplier);
    this.audio.combo();
  }

  spawnFloatingText(x, y, text) {
    this.particles.push({ x, y, vx: rand(-10, 10), vy: rand(-60, -28), life: 0.75, ttl: 0.75, color: '#f8fafc', text, size: 18 });
  }

  spawnParticles(x, y, amount, color) {
    for (let i = 0; i < amount; i += 1) {
      const ang = rand(0, Math.PI * 2);
      const speed = rand(20, 180);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: rand(0.35, 0.8),
        ttl: rand(0.35, 0.8),
        color,
        size: rand(2, 6)
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 40 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  async completeClassicLevel() {
    this.inGame = false;
    const bonus = 35 + this.levelIndex * 3;
    this.state.coins += bonus;
    this.profile.coins = this.state.coins;
    this.profile.level = Math.min(LEVELS.length, Math.max(this.profile.level || 1, this.levelIndex + 1));
    this.profile.highScore = Math.max(this.profile.highScore || 0, this.state.score);

    await Promise.all([
      this.db.saveProgress(this.user.id, {
        coins: this.state.coins,
        level: this.profile.level,
        score: this.state.score,
        highScore: this.profile.highScore
      }),
      this.db.submitScore(this.user, {
        score: this.state.score,
        highScore: this.profile.highScore,
        mode: this.mode,
        level: this.levelIndex,
        unlockLevel: this.profile.level
      })
    ]);

    this.ui.updatePlayer(this.profile, this.user);
    this.ui.showOverlay('Level cleared!', `+${bonus} coins. Ready for level ${this.profile.level}?`, 'Next Level', 'Menu');
    this.pendingAction = 'nextLevel';
    this.isPaused = true;
    this.inGame = true;
    await this.refreshLeaderboards();
  }

  async finishRun(reason) {
    if (!this.inGame) return;
    this.inGame = false;
    this.isPaused = true;
    this.profile.coins = this.state.coins;
    this.profile.highScore = Math.max(this.profile.highScore || 0, this.state.score);
    this.profile.level = Math.max(this.profile.level || 1, this.levelIndex);

    await Promise.all([
      this.db.saveProgress(this.user.id, {
        coins: this.state.coins,
        score: this.state.score,
        level: this.profile.level,
        highScore: this.profile.highScore
      }),
      this.db.submitScore(this.user, {
        score: this.state.score,
        highScore: this.profile.highScore,
        mode: this.mode,
        level: this.levelIndex,
        unlockLevel: this.profile.level
      })
    ]);

    this.audio.fail();
    this.ui.updatePlayer(this.profile, this.user);
    this.ui.showOverlay('Run ended', `${reason}. Final score: ${Math.floor(this.state.score)}`, 'Retry', 'Menu');
    this.pendingAction = 'retry';
    await this.refreshLeaderboards();
  }

  render(ts) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    const bg = ctx.createLinearGradient(0, 0, 0, window.innerHeight);
    bg.addColorStop(0, '#0b1730');
    bg.addColorStop(1, '#06101d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, window.innerWidth, window.innerHeight);

    for (const star of this.stars) {
      ctx.fillStyle = `rgba(255,255,255,${star.a})`;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.geometry.path) {
      this.drawPath(ts);
      this.drawGoal();
      this.drawObstacles();
      this.drawChain(ts);
      this.drawProjectiles();
      this.drawShooter(ts);
      this.drawParticles();
    }
  }

  drawPath(ts) {
    const ctx = this.ctx;
    const points = this.geometry.path.points;
    ctx.save();
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    points.forEach((point, index) => {
      const wobble = this.currentLevelConfig.movingPath
        ? samplePath(this.geometry.path, this.geometry.path.progresses[index], ts, true)
        : point;
      if (index === 0) ctx.moveTo(wobble.x, wobble.y);
      else ctx.lineTo(wobble.x, wobble.y);
    });
    ctx.stroke();

    ctx.lineWidth = 6;
    const stroke = ctx.createLinearGradient(0, 0, window.innerWidth, window.innerHeight);
    stroke.addColorStop(0, 'rgba(34,211,238,0.8)');
    stroke.addColorStop(1, 'rgba(139,92,246,0.65)');
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.restore();
  }

  drawGoal() {
    const ctx = this.ctx;
    const endPoint = samplePath(this.geometry.path, this.geometry.path.totalLength);
    ctx.save();
    ctx.translate(endPoint.x, endPoint.y);
    ctx.fillStyle = 'rgba(239,68,68,0.18)';
    ctx.beginPath();
    ctx.arc(0, 0, this.objectRadius * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(239,68,68,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, this.objectRadius * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawObstacles() {
    const ctx = this.ctx;
    for (const wall of this.geometry.walls) {
      ctx.fillStyle = 'rgba(245,158,11,0.16)';
      ctx.strokeStyle = 'rgba(245,158,11,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(wall.x, wall.y, wall.w, wall.h, 10);
      ctx.fill();
      ctx.stroke();
    }

    for (const pair of this.geometry.portals) {
      for (const portal of [pair.a, pair.b]) {
        ctx.strokeStyle = 'rgba(168,85,247,0.9)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(portal.x, portal.y, portal.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(236,72,153,0.65)';
        ctx.beginPath();
        ctx.arc(portal.x, portal.y, portal.r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  drawChain(ts) {
    for (const node of this.chain) {
      node.pos = samplePath(this.geometry.path, node.progress, ts, this.currentLevelConfig.movingPath);
      drawObject(this.ctx, node.type, node.pos.x, node.pos.y, this.objectRadius, ts * 0.001 + node.progress * 0.004);
      if (node.flash > 0) {
        this.ctx.strokeStyle = `rgba(255,255,255,${node.flash * 0.55})`;
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(node.pos.x, node.pos.y, this.objectRadius + 4, 0, Math.PI * 2);
        this.ctx.stroke();
      }
    }
  }

  drawProjectiles() {
    const ctx = this.ctx;
    for (const shot of this.projectiles) {
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, shot.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
      drawObject(ctx, shot.type, shot.x, shot.y, shot.radius, Math.atan2(shot.vy, shot.vx));
    }
  }

  drawShooter(ts) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(this.center.x, this.center.y);

    const aimX = Math.cos(this.aimAngle) * 44;
    const aimY = Math.sin(this.aimAngle) * 44;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(aimX, aimY);
    ctx.stroke();

    const ring = ctx.createRadialGradient(0, 0, 4, 0, 0, this.objectRadius * 2.6);
    ring.addColorStop(0, 'rgba(34,211,238,0.32)');
    ring.addColorStop(1, 'rgba(34,211,238,0)');
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(0, 0, this.objectRadius * 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, this.objectRadius * 1.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34,211,238,0.82)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawObject(ctx, this.currentType, 0, 0, this.objectRadius, ts * 0.002);
    drawObject(ctx, this.nextType, this.objectRadius * 2.2, this.objectRadius * 1.55, this.objectRadius * 0.72, -ts * 0.002, 0.95);

    if (this.inventory.freezeCharges > 0) {
      ctx.fillStyle = 'rgba(103,232,249,0.18)';
      ctx.beginPath();
      ctx.arc(-this.objectRadius * 2.1, this.objectRadius * 1.45, this.objectRadius * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '700 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`F${this.inventory.freezeCharges}`, -this.objectRadius * 2.1, this.objectRadius * 1.55);
    }

    ctx.restore();
  }

  drawParticles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      const alpha = clamp(p.life / p.ttl, 0, 1);
      if (p.text) {
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.font = `900 ${p.size || 18}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.fillStyle = p.color.startsWith('#') ? hexToRgba(p.color, alpha) : p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (p.size || 4) * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  async handleNextAction() {
    if (this.pendingAction === 'retry') {
      this.ui.hideOverlay();
      this.isPaused = false;
      this.startMode(this.mode);
      return;
    }
    if (this.pendingAction === 'nextLevel') {
      this.levelIndex = this.profile.level;
      this.ui.hideOverlay();
      this.isPaused = false;
      this.inGame = true;
      this.resetState();
      this.state.coins = this.profile.coins || 0;
      this.state.score = 0;
      this.state.modeLabel = 'Classic';
      this.loadLevel();
      return;
    }
  }

  loop(ts) {
    if (!this.lastTime) this.lastTime = ts;
    const dt = Math.min(0.033, (ts - this.lastTime) / 1000);
    this.lastTime = ts;

    this.update(dt, ts);
    this.render(ts);

    requestAnimationFrame((time) => this.loop(time));
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }
}

function hexToRgba(hex, alpha = 1) {
  const value = hex.replace('#', '');
  const bigint = parseInt(value, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const app = new SkillMeApp();
app.boot();

const originalPrimary = app.handleOverlayPrimary.bind(app);
app.handleOverlayPrimary = function handleOverlayPrimaryPatched() {
  if (this.pendingAction === 'nextLevel' || this.pendingAction === 'retry') {
    this.handleNextAction();
    return;
  }
  originalPrimary();
};
