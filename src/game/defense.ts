import { triggerHaptic } from '../components/VirtualJoystick';
import { SoundEngine } from './audio';
import {
  type CharacterId,
  computeDefenseMedal,
  DEFENSE_TOTAL_WAVES,
  DEFENSE_TURRETS,
  type DefenseHudSnapshot,
  type DefenseTurretType,
  loadSaveData,
  type MedalTier,
  persistSaveData,
  type SaveData,
} from './types';

interface Vec2 {
  x: number;
  y: number;
}

type EnemyKind = 'grunt' | 'runner' | 'brute' | 'boss';

interface Enemy {
  id: number;
  kind: EnemyKind;
  dist: number; // distance along path spline in px
  laneOffset: number; // -1..+1 relative to lane width
  baseSpeed: number;
  hp: number;
  maxHp: number;
  reward: number;
  radius: number;
  slowTimer: number;
  hitFlash: number;
  bobPhase: number;
  x: number;
  y: number;
  angle: number;
  dead: boolean;
}

interface Turret {
  type: DefenseTurretType;
  level: number; // 1..4
  angle: number;
  cooldown: number;
  recoil: number;
  totalSpent: number;
  rangePx: number;
}

interface BuildPad {
  nx: number;
  ny: number;
  x: number;
  y: number;
  turret: Turret | null;
}

interface Projectile {
  kind: 'bolt' | 'mortar' | 'frost';
  x: number;
  y: number;
  vx: number;
  vy: number;
  prevX: number;
  prevY: number;
  targetId: number;
  damage: number;
  splashRadius: number;
  crit: boolean;
  life: number;
  targetX: number;
  targetY: number;
  startX: number;
  startY: number;
  progress: number;
  duration: number;
}

interface HitPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

interface GoldCoin {
  x: number;
  y: number;
  z: number; // vertical bounce height
  vx: number;
  vy: number;
  vz: number;
  value: number;
  age: number;
  magnetized: boolean;
  spin: number;
}

interface FloatingNum {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

interface WaveGroup {
  kind: EnemyKind;
  count: number;
  interval: number;
  hpMult: number;
  speedMult: number;
  reward: number;
}

function catmullRom(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildWaveGroups(wave: number): WaveGroup[] {
  const hpScale = 1 + (wave - 1) * 0.28;
  const groups: WaveGroup[] = [];

  if (wave === 1) {
    // Immediate dense crimson march + 3 iconic Giant Armored Brutes (just like the recording!)
    groups.push(
      { kind: 'grunt', count: 24, interval: 0.14, hpMult: 0.85, speedMult: 1.0, reward: 2 },
      { kind: 'brute', count: 3, interval: 0.95, hpMult: 0.9, speedMult: 0.92, reward: 22 },
      { kind: 'grunt', count: 36, interval: 0.11, hpMult: 0.95, speedMult: 1.04, reward: 2 },
    );
    return groups;
  }

  groups.push({
    kind: 'grunt',
    count: Math.min(90, 26 + wave * 9),
    interval: Math.max(0.068, 0.12 - wave * 0.005),
    hpMult: hpScale,
    speedMult: 1 + Math.min(0.28, wave * 0.024),
    reward: 2,
  });

  if (wave >= 3) {
    groups.push({
      kind: 'runner',
      count: 10 + wave * 4,
      interval: 0.095,
      hpMult: hpScale * 0.78,
      speedMult: 1.38,
      reward: 3,
    });
  }

  groups.push({
    kind: 'brute',
    count: Math.min(9, 2 + Math.floor(wave * 0.85)),
    interval: 0.82,
    hpMult: hpScale * 1.15,
    speedMult: 0.96,
    reward: 24 + wave * 2,
  });

  if (wave % 4 === 0 || wave === DEFENSE_TOTAL_WAVES) {
    groups.push({
      kind: 'boss',
      count: wave === DEFENSE_TOTAL_WAVES ? 2 : 1,
      interval: 2.2,
      hpMult: hpScale * 1.35,
      speedMult: 0.85,
      reward: 90,
    });
  }

  groups.push({
    kind: 'grunt',
    count: Math.min(96, 22 + wave * 7),
    interval: Math.max(0.06, 0.105 - wave * 0.004),
    hpMult: hpScale * 1.05,
    speedMult: 1.06,
    reward: 2,
  });

  return groups;
}

export class CanyonDefenseEngine {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly bgCtx: CanvasRenderingContext2D;
  private readonly onHud: (snap: DefenseHudSnapshot) => void;
  private readonly sound: SoundEngine;
  private readonly characterId: CharacterId;

  private saveData: SaveData;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private isPortrait = true;
  private unitScale = 1;

  private pathPoints: Vec2[] = [];
  private pathCumLen: number[] = [];
  private totalPathLen = 1;
  private laneWidth = 42;
  private pads: BuildPad[] = [];
  private selectedPadIndex: number | null = null;
  private gatePos: Vec2 = { x: 0, y: 0 };
  private spawnPos: Vec2 = { x: 0, y: 0 };

  private phase: 'playing' | 'paused' | 'victory' | 'gameover' = 'playing';
  private wave = 1;
  private waveActive = false;
  private nextWaveTimer = 1.6;
  private spawnQueue: WaveGroup[] = [];
  private currentGroupIdx = 0;
  private currentGroupSpawned = 0;
  private spawnCooldown = 0;
  private laneCycle = 0;

  private gold = 130;
  private lives = 12;
  private readonly maxLives = 12;
  private kills = 0;
  private seedsEarned = 0;
  private bestWave = 0;
  private isNewRecord = false;
  private lastMedal: MedalTier = 'none';
  private speedMultiplier: 1 | 2 = 1;

  private powerCharge = 55;
  private powerActiveTimer = 0;
  private chalkBarrierTimer = 0;
  private chalkBarrierDist = 0;

  private nextEnemyId = 1;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private puffs: HitPuff[] = [];
  private coins: GoldCoin[] = [];
  private floaters: FloatingNum[] = [];

  private elapsed = 0;
  private shakeTimer = 0;
  private shakeMag = 0;
  private calloutId = 0;
  private callout: DefenseHudSnapshot['callout'] = null;
  private calloutTimer = 0;
  private gateHitFlash = 0;

  private frameId = 0;
  private lastTs = 0;
  private hudTick = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    characterId: CharacterId,
    onHud: (snap: DefenseHudSnapshot) => void,
  ) {
    this.container = container;
    this.characterId = characterId;
    this.onHud = onHud;
    this.saveData = loadSaveData();
    this.bestWave = this.saveData.bestDefenseWave;
    this.sound = new SoundEngine(this.saveData.muted);
    this.sound.unlock();

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block h-full w-full touch-none select-none';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;

    this.bgCanvas = document.createElement('canvas');
    const bctx = this.bgCanvas.getContext('2d');
    if (!bctx) throw new Error('Canvas 2D de fundo indisponível');
    this.bgCtx = bctx;

    container.appendChild(this.canvas);

    this.handleResize();
    this.initStartingDefense();
    this.startWave(1);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);

    this.emitHud();
    this.lastTs = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private initStartingDefense(): void {
    // Pre-build 2 Lv1 Ballistas right on the front bends so volley action begins immediately!
    const startIndices = [0, 1, 2];
    for (let i = 0; i < startIndices.length; i++) {
      const p = this.pads[startIndices[i]];
      if (p && i < 2) {
        p.turret = {
          type: 'ballista',
          level: 1,
          angle: Math.PI,
          cooldown: i * 0.12,
          recoil: 0,
          totalSpent: DEFENSE_TURRETS.ballista.buildCost,
          rangePx: this.computeTurretRange('ballista', 1),
        };
      }
    }
    this.selectedPadIndex = null;
  }

  private computeTurretRange(type: DefenseTurretType, level: number): number {
    const base = type === 'ballista' ? 2.45 : type === 'mortar' ? 2.9 : 2.35;
    return (base + (level - 1) * 0.24) * this.laneWidth * 1.48;
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(300, this.container.clientWidth || window.innerWidth);
    const h = Math.max(360, this.container.clientHeight || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.isPortrait = w / h < 0.92;
    this.unitScale = Math.min(Math.max(Math.min(w, h) / 420, 0.72), 1.48);

    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    this.bgCanvas.width = this.canvas.width;
    this.bgCanvas.height = this.canvas.height;

    this.rebuildPathAndPads();
    this.renderCanyonBackground();
  };

  private rebuildPathAndPads(): void {
    const w = this.width;
    const h = this.height;
    this.laneWidth = this.isPortrait
      ? Math.max(46, Math.min(82, w * 0.17))
      : Math.max(52, Math.min(88, h * 0.135));

    // Normalized S-curve control points matched to portrait recording & widescreen desktop
    const rawControls: Array<[number, number]> = this.isPortrait
      ? [
          [0.14, -0.05],
          [0.18, 0.22],
          [0.24, 0.56],
          [0.54, 0.64],
          [0.64, 0.34],
          [0.39, 0.22],
          [0.28, 0.34],
          [0.44, 0.68],
          [0.86, 0.74],
          [0.98, 0.88],
        ]
      : [
          [-0.04, 0.26],
          [0.16, 0.24],
          [0.26, 0.66],
          [0.46, 0.72],
          [0.52, 0.3],
          [0.72, 0.26],
          [0.8, 0.68],
          [1.03, 0.64],
        ];

    const ctrlPts: Vec2[] = rawControls.map(([nx, ny]) => ({ x: nx * w, y: ny * h }));
    const sampled: Vec2[] = [];
    const stepsPerSeg = 22;

    for (let i = 0; i < ctrlPts.length - 1; i++) {
      const p0 = ctrlPts[Math.max(0, i - 1)];
      const p1 = ctrlPts[i];
      const p2 = ctrlPts[i + 1];
      const p3 = ctrlPts[Math.min(ctrlPts.length - 1, i + 2)];
      for (let s = 0; s < stepsPerSeg; s++) {
        sampled.push(catmullRom(p0, p1, p2, p3, s / stepsPerSeg));
      }
    }
    sampled.push(ctrlPts[ctrlPts.length - 1]);

    this.pathPoints = sampled;
    this.pathCumLen = [0];
    let total = 0;
    for (let i = 1; i < sampled.length; i++) {
      total += Math.hypot(sampled[i].x - sampled[i - 1].x, sampled[i].y - sampled[i - 1].y);
      this.pathCumLen.push(total);
    }
    this.totalPathLen = Math.max(1, total);
    this.spawnPos = sampled[0];
    this.gatePos = sampled[sampled.length - 1];

    const padCoords: Array<[number, number]> = this.isPortrait
      ? [
          [0.46, 0.43],
          [0.74, 0.5],
          [0.74, 0.25],
          [0.14, 0.72],
          [0.42, 0.79],
          [0.82, 0.37],
          [0.58, 0.14],
          [0.64, 0.85],
        ]
      : [
          [0.36, 0.44],
          [0.64, 0.48],
          [0.33, 0.18],
          [0.16, 0.54],
          [0.54, 0.52],
          [0.66, 0.15],
          [0.58, 0.82],
          [0.86, 0.42],
        ];

    const prevTurrets = this.pads.map((p) => p.turret);
    this.pads = padCoords.map(([nx, ny], i) => {
      const turret = prevTurrets[i] ?? null;
      if (turret) turret.rangePx = this.computeTurretRange(turret.type, turret.level);
      return {
        nx,
        ny,
        x: nx * w,
        y: ny * h,
        turret,
      };
    });
  }

  private samplePath(dist: number): { x: number; y: number; angle: number; nx: number; ny: number } {
    const d = Math.max(0, Math.min(this.totalPathLen - 0.1, dist));
    let lo = 0;
    let hi = this.pathCumLen.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.pathCumLen[mid] <= d) lo = mid;
      else hi = mid;
    }
    const segStart = this.pathCumLen[lo];
    const segEnd = this.pathCumLen[hi];
    const t = segEnd > segStart ? (d - segStart) / (segEnd - segStart) : 0;
    const a = this.pathPoints[lo];
    const b = this.pathPoints[hi];
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x,
      y,
      angle: Math.atan2(dy, dx),
      nx: -dy / len,
      ny: dx / len,
    };
  }

  private tracePath(ctx: CanvasRenderingContext2D, offsetX = 0, offsetY = 0): void {
    if (this.pathPoints.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(this.pathPoints[0].x + offsetX, this.pathPoints[0].y + offsetY);
    for (let i = 1; i < this.pathPoints.length; i++) {
      ctx.lineTo(this.pathPoints[i].x + offsetX, this.pathPoints[i].y + offsetY);
    }
  }

  private renderCanyonBackground(): void {
    const ctx = this.bgCtx;
    const w = this.width;
    const h = this.height;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Sunlit canyon floor base gradient (warm ochre/terracotta from recording)
    const baseGrad = ctx.createLinearGradient(0, 0, w * 0.85, h);
    baseGrad.addColorStop(0, '#c88b4b');
    baseGrad.addColorStop(0.5, '#b6783d');
    baseGrad.addColorStop(1, '#985c2d');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle sunlit ambient wash
    const sunWash = ctx.createRadialGradient(w * 0.18, h * 0.15, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    sunWash.addColorStop(0, 'rgba(255, 232, 185, 0.25)');
    sunWash.addColorStop(0.6, 'rgba(255, 210, 145, 0.04)');
    sunWash.addColorStop(1, 'rgba(42, 22, 8, 0.35)');
    ctx.fillStyle = sunWash;
    ctx.fillRect(0, 0, w, h);

    // Scattered desert texture pebbles & wind ripples
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 190; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const pr = 1.2 + rand() * 4.2;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(92, 48, 20, 0.18)' : 'rgba(244, 206, 152, 0.18)';
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.4, pr * 0.8, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Outer canyon rocky rim embankment hugging the S-curve
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Cast drop shadow under cliffs
    this.tracePath(ctx, 10, 14);
    ctx.strokeStyle = 'rgba(44, 21, 8, 0.48)';
    ctx.lineWidth = this.laneWidth * 1.66;
    ctx.stroke();

    // Dark brown outer cliff wall
    this.tracePath(ctx, 0, 2);
    ctx.strokeStyle = '#5e361a';
    ctx.lineWidth = this.laneWidth * 1.56;
    ctx.stroke();

    // Sunlit sandstone ridge rim
    this.tracePath(ctx, -2, -2);
    ctx.strokeStyle = '#d9a468';
    ctx.lineWidth = this.laneWidth * 1.4;
    ctx.stroke();

    // Recessed inner canyon cliff bevel
    this.tracePath(ctx, 3, 5);
    ctx.strokeStyle = '#794823';
    ctx.lineWidth = this.laneWidth * 1.18;
    ctx.stroke();

    // Packed marching road sand surface
    this.tracePath(ctx, 0, 0);
    ctx.strokeStyle = '#cf9658';
    ctx.lineWidth = this.laneWidth * 1.04;
    ctx.stroke();

    // Subtle wheel/footstep lane sheen down the center
    this.tracePath(ctx, 0, 0);
    ctx.strokeStyle = 'rgba(255, 226, 178, 0.2)';
    ctx.lineWidth = this.laneWidth * 0.56;
    ctx.stroke();

    // March direction chevrons faintly etched on the sand
    ctx.save();
    for (let d = 55; d < this.totalPathLen - 45; d += 92) {
      const pt = this.samplePath(d);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.strokeStyle = 'rgba(110, 62, 26, 0.24)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(5, 0);
      ctx.lineTo(-6, 8);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // 3. Decorative cacti & rock boulders placed away from path and turret pads
    const isClear = (x: number, y: number, minClear: number): boolean => {
      for (let i = 0; i < this.pathPoints.length; i += 3) {
        const p = this.pathPoints[i];
        if (Math.hypot(x - p.x, y - p.y) < this.laneWidth * 0.95 + minClear) return false;
      }
      for (const pad of this.pads) {
        if (Math.hypot(x - pad.x, y - pad.y) < 42 + minClear) return false;
      }
      return true;
    };

    for (let i = 0; i < 26; i++) {
      const cx = (0.06 + rand() * 0.88) * w;
      const cy = (0.08 + rand() * 0.84) * h;
      if (!isClear(cx, cy, 18)) continue;
      if (rand() > 0.42) {
        this.drawCactus(ctx, cx, cy, (0.75 + rand() * 0.55) * this.unitScale);
      } else {
        this.drawBoulder(ctx, cx, cy, (8 + rand() * 11) * this.unitScale);
      }
    }

    // 4. Outpost timber gate near exit
    const gp = this.samplePath(this.totalPathLen - 28);
    ctx.save();
    ctx.translate(gp.x, gp.y);
    ctx.rotate(gp.angle);
    ctx.fillStyle = 'rgba(35, 16, 6, 0.45)';
    ctx.fillRect(-10, -this.laneWidth * 0.65, 22, this.laneWidth * 1.3);
    ctx.fillStyle = '#5c381b';
    ctx.fillRect(-6, -this.laneWidth * 0.62, 12, 16);
    ctx.fillRect(-6, this.laneWidth * 0.62 - 16, 12, 16);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -this.laneWidth * 0.54, 4.5, 0, Math.PI * 2);
    ctx.arc(0, this.laneWidth * 0.54, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCactus(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    // Cast shadow
    ctx.fillStyle = 'rgba(42, 20, 8, 0.34)';
    ctx.beginPath();
    ctx.ellipse(6, 5, 11, 7, -0.25, 0, Math.PI * 2);
    ctx.fill();
    // Main stem & arms
    ctx.strokeStyle = '#3b6a2c';
    ctx.lineWidth = 8.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(-8, -3);
    ctx.lineTo(-8, -10);
    ctx.moveTo(0, -7);
    ctx.lineTo(8, -7);
    ctx.lineTo(8, -13);
    ctx.stroke();
    // Sunlit green highlight
    ctx.strokeStyle = '#6ba34e';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-1.5, 4);
    ctx.lineTo(-1.5, -13);
    ctx.stroke();
    ctx.restore();
  }

  private drawBoulder(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(42, 20, 8, 0.34)';
    ctx.beginPath();
    ctx.ellipse(5, 5, r * 1.15, r * 0.78, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8b5731';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.74, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c58f58';
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.2, r * 0.52, r * 0.32, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private startWave(waveNum: number): void {
    this.wave = waveNum;
    this.waveActive = true;
    this.spawnQueue = buildWaveGroups(waveNum);
    this.currentGroupIdx = 0;
    this.currentGroupSpawned = 0;
    this.spawnCooldown = 0.2;
    this.triggerCallout(
      waveNum === 1
        ? 'Onda 1 · Defenda o Cânion!'
        : waveNum % 4 === 0
          ? `Onda ${waveNum} · Titã Chegando!`
          : `Onda ${waveNum}`,
      waveNum % 4 === 0 ? 'red' : 'gold',
    );
    this.emitHud();
  }

  public callNextWaveNow(): void {
    if (this.phase !== 'playing' || this.waveActive) return;
    if (this.wave < DEFENSE_TOTAL_WAVES) {
      this.gold += 15;
      this.triggerCallout('+15 Ouro · Adiantou onda!', 'gold');
      this.startWave(this.wave + 1);
    }
  }

  public toggleSpeed(): void {
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
    this.emitHud();
  }

  public setPaused(p: boolean): void {
    if (this.phase === 'victory' || this.phase === 'gameover') return;
    this.phase = p ? 'paused' : 'playing';
    this.lastTs = performance.now();
    this.emitHud();
  }

  public toggleMute(): void {
    this.saveData.muted = !this.saveData.muted;
    this.sound.setMuted(this.saveData.muted);
    persistSaveData(this.saveData);
    this.emitHud();
  }

  public activatePower(): void {
    if (this.phase !== 'playing' || this.powerCharge < 100) return;
    this.sound.unlock();
    this.powerCharge = 0;
    triggerHaptic(18);

    if (this.characterId === 'ryan') {
      // Ryan's Lupa Solar: doubles fire rate & adds critical hits on all turrets for 5.5s!
      this.powerActiveTimer = 5.5;
      this.sound.playLapFanfare(false);
      this.triggerCallout('Lupa Solar! 2× Velocidade!', 'gold');
    } else {
      // João's Giz Mágico: drops a glowing green chalk barrier slowing & hurting the front horde!
      let frontDist = 0;
      for (const e of this.enemies) {
        if (!e.dead && e.dist > frontDist) frontDist = e.dist;
      }
      this.chalkBarrierDist = Math.min(this.totalPathLen - 40, Math.max(90, frontDist + 24));
      this.chalkBarrierTimer = 4.6;
      const bp = this.samplePath(this.chalkBarrierDist);
      for (const e of this.enemies) {
        if (Math.abs(e.dist - this.chalkBarrierDist) < 95) {
          e.slowTimer = Math.max(e.slowTimer, 4.2);
          this.damageEnemy(e, e.kind === 'brute' || e.kind === 'boss' ? 22 : 12, true);
        }
      }
      this.emitPuffBurst(bp.x, bp.y, '#4ade80', 18);
      this.sound.playBuildTurret();
      this.triggerCallout('Giz Mágico! Horda Travada!', 'green');
    }
    this.emitHud();
  }

  public buildOnSelected(type: DefenseTurretType): void {
    if (this.selectedPadIndex === null || this.phase !== 'playing') return;
    const pad = this.pads[this.selectedPadIndex];
    if (!pad || pad.turret) return;
    const spec = DEFENSE_TURRETS[type];
    if (this.gold < spec.buildCost) {
      this.triggerCallout('Ouro insuficiente!', 'red');
      return;
    }
    this.gold -= spec.buildCost;
    pad.turret = {
      type,
      level: 1,
      angle: Math.PI,
      cooldown: 0.15,
      recoil: 0,
      totalSpent: spec.buildCost,
      rangePx: this.computeTurretRange(type, 1),
    };
    this.emitPuffBurst(pad.x, pad.y, spec.accent, 12);
    this.sound.playBuildTurret();
    triggerHaptic(12);
    this.triggerCallout(`${spec.shortName} Construída!`, 'green');
    this.emitHud();
  }

  public upgradeSelected(): void {
    if (this.selectedPadIndex === null || this.phase !== 'playing') return;
    const pad = this.pads[this.selectedPadIndex];
    if (!pad?.turret || pad.turret.level >= 4) return;
    const spec = DEFENSE_TURRETS[pad.turret.type];
    const cost = spec.upgradeCosts[pad.turret.level - 1];
    if (this.gold < cost) {
      this.triggerCallout(`Faltam ${cost - this.gold} de ouro!`, 'red');
      return;
    }
    this.gold -= cost;
    pad.turret.level++;
    pad.turret.totalSpent += cost;
    pad.turret.rangePx = this.computeTurretRange(pad.turret.type, pad.turret.level);
    this.emitPuffBurst(pad.x, pad.y, '#fde047', 16);
    this.sound.playBuildTurret();
    triggerHaptic(14);
    this.triggerCallout(`${spec.shortName} Nível ${pad.turret.level}!`, 'gold');
    this.emitHud();
  }

  public sellSelected(): void {
    if (this.selectedPadIndex === null || this.phase !== 'playing') return;
    const pad = this.pads[this.selectedPadIndex];
    if (!pad?.turret) return;
    const refund = Math.round(pad.turret.totalSpent * 0.65);
    this.gold += refund;
    this.emitPuffBurst(pad.x, pad.y, '#facc15', 10);
    pad.turret = null;
    this.selectedPadIndex = null;
    this.sound.playCoinCollect();
    this.triggerCallout(`+${refund} ouro`, 'gold');
    this.emitHud();
  }

  public clearSelection(): void {
    this.selectedPadIndex = null;
    this.emitHud();
  }

  public restart(): void {
    this.phase = 'playing';
    this.wave = 1;
    this.waveActive = false;
    this.enemies = [];
    this.projectiles = [];
    this.puffs = [];
    this.coins = [];
    this.floaters = [];
    this.gold = 130;
    this.lives = this.maxLives;
    this.kills = 0;
    this.seedsEarned = 0;
    this.isNewRecord = false;
    this.lastMedal = 'none';
    this.powerCharge = 55;
    this.powerActiveTimer = 0;
    this.chalkBarrierTimer = 0;
    this.selectedPadIndex = null;
    this.gateHitFlash = 0;
    this.pads.forEach((p) => {
      p.turret = null;
    });
    this.initStartingDefense();
    this.startWave(1);
    this.emitHud();
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.selectedPadIndex !== null && e.code === 'Escape') {
        this.selectedPadIndex = null;
        this.emitHud();
      } else if (this.phase === 'playing') {
        this.setPaused(true);
      } else if (this.phase === 'paused') {
        this.setPaused(false);
      }
    }
    if ((e.code === 'Space' || e.code === 'KeyQ') && !e.repeat) {
      this.activatePower();
    }
    if (e.code === 'KeyM' && !e.repeat) this.toggleMute();
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Check turret pads (generous touch radius for mobile thumbs!)
    const hitR = 38 * this.unitScale;
    let found: number | null = null;
    let bestD = Infinity;
    for (let i = 0; i < this.pads.length; i++) {
      const d = Math.hypot(px - this.pads[i].x, py - this.pads[i].y);
      if (d <= hitR && d < bestD) {
        bestD = d;
        found = i;
      }
    }

    if (found !== null) {
      // Quick double-tap upgrade on already selected affordable turret
      if (this.selectedPadIndex === found && this.pads[found].turret) {
        this.upgradeSelected();
        return;
      }
      this.selectedPadIndex = found;
      triggerHaptic(8);
      this.emitHud();
    } else if (this.selectedPadIndex !== null) {
      this.selectedPadIndex = null;
      this.emitHud();
    }
  };

  private triggerCallout(text: string, tone: 'gold' | 'green' | 'blue' | 'red'): void {
    this.calloutId++;
    this.callout = { id: this.calloutId, text, tone };
    this.calloutTimer = 1.5;
  }

  private spawnEnemy(kind: EnemyKind, hpMult: number, speedMult: number, reward: number): void {
    const lane = ((this.laneCycle++) % 3) - 1; // -1, 0, +1 dense triple-column march!
    const isLarge = kind === 'brute' || kind === 'boss';
    const laneOffset = isLarge ? (Math.random() - 0.5) * 0.28 : lane * 0.62 + (Math.random() - 0.5) * 0.16;

    const baseHp =
      kind === 'grunt'
        ? 14
        : kind === 'runner'
          ? 11
          : kind === 'brute'
            ? 68
            : 230;
    const baseSpeed =
      kind === 'grunt'
        ? 56
        : kind === 'runner'
          ? 84
          : kind === 'brute'
            ? 43
            : 34;
    const radius =
      (kind === 'grunt' ? 8.5 : kind === 'runner' ? 7.8 : kind === 'brute' ? 19 : 27) *
      this.unitScale;

    const hp = Math.round(baseHp * hpMult);
    const pt = this.samplePath(0);
    this.enemies.push({
      id: this.nextEnemyId++,
      kind,
      dist: 0,
      laneOffset,
      baseSpeed: baseSpeed * speedMult * (this.totalPathLen / 720),
      hp,
      maxHp: hp,
      reward,
      radius,
      slowTimer: 0,
      hitFlash: 0,
      bobPhase: Math.random() * Math.PI * 2,
      x: pt.x,
      y: pt.y,
      angle: pt.angle,
      dead: false,
    });
  }

  private damageEnemy(e: Enemy, amount: number, crit: boolean): void {
    if (e.dead) return;
    e.hp -= amount;
    e.hitFlash = 0.09;

    // Soft pink/coral hit spark matching the recording
    if (Math.random() < (e.kind === 'brute' || e.kind === 'boss' ? 0.55 : 0.7)) {
      this.emitPuffBurst(
        e.x + (Math.random() - 0.5) * e.radius,
        e.y + (Math.random() - 0.5) * e.radius,
        crit ? '#fde047' : '#ff9eb5',
        e.kind === 'boss' ? 2 : 1,
      );
    }

    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      this.kills++;
      this.powerCharge = Math.min(100, this.powerCharge + (e.kind === 'brute' ? 9 : e.kind === 'boss' ? 24 : 1.1));

      if (e.kind === 'brute' || e.kind === 'boss') {
        const coinCount = e.kind === 'boss' ? 18 : 11;
        const perCoin = Math.max(1, Math.round(e.reward / coinCount));
        for (let i = 0; i < coinCount; i++) {
          this.spawnCoin(e.x, e.y, perCoin, true);
        }
        this.emitPuffBurst(e.x, e.y, '#ffb3c6', e.kind === 'boss' ? 22 : 13);
        this.shakeTimer = e.kind === 'boss' ? 0.3 : 0.16;
        this.shakeMag = e.kind === 'boss' ? 8 : 4;
        this.sound.playMortarBoom();
        this.floaters.push({
          x: e.x,
          y: e.y - 18,
          vy: -42,
          text: `+${e.reward}`,
          color: '#fde047',
          life: 0.9,
          maxLife: 0.9,
          size: e.kind === 'boss' ? 22 : 17,
        });
      } else {
        this.spawnCoin(e.x, e.y, e.reward, false);
        this.emitPuffBurst(e.x, e.y, '#ff8fab', 4);
      }
    }
  }

  private spawnCoin(x: number, y: number, value: number, burst: boolean): void {
    const ang = Math.random() * Math.PI * 2;
    const spd = burst ? 45 + Math.random() * 115 : 18 + Math.random() * 38;
    this.coins.push({
      x,
      y,
      z: 4,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: burst ? 115 + Math.random() * 85 : 55 + Math.random() * 45,
      value,
      age: 0,
      magnetized: false,
      spin: Math.random() * Math.PI * 2,
    });
  }

  private emitPuffBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 95;
      this.puffs.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: (4 + Math.random() * 6.5) * this.unitScale,
        color,
        life: 0.24 + Math.random() * 0.22,
        maxLife: 0.46,
      });
    }
  }

  private stepSimulation(rawDt: number): void {
    const dt = rawDt * this.speedMultiplier;
    this.elapsed += dt;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= rawDt;
      if (this.calloutTimer <= 0) this.callout = null;
    }
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - rawDt);
    if (this.gateHitFlash > 0) this.gateHitFlash = Math.max(0, this.gateHitFlash - rawDt * 2.5);
    if (this.powerActiveTimer > 0) this.powerActiveTimer = Math.max(0, this.powerActiveTimer - dt);
    if (this.chalkBarrierTimer > 0) this.chalkBarrierTimer = Math.max(0, this.chalkBarrierTimer - dt);

    // 1. Spawn marching formation
    if (this.waveActive && this.currentGroupIdx < this.spawnQueue.length) {
      this.spawnCooldown -= dt;
      while (this.spawnCooldown <= 0 && this.currentGroupIdx < this.spawnQueue.length) {
        const g = this.spawnQueue[this.currentGroupIdx];
        this.spawnEnemy(g.kind, g.hpMult, g.speedMult, g.reward);
        this.currentGroupSpawned++;
        this.spawnCooldown += g.interval;
        if (this.currentGroupSpawned >= g.count) {
          this.currentGroupIdx++;
          this.currentGroupSpawned = 0;
          this.spawnCooldown += 0.35;
        }
      }
    }

    // 2. Move enemies along curved canyon spline
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      let spd = e.baseSpeed * (e.slowTimer > 0 ? 0.52 : 1.0);
      if (this.chalkBarrierTimer > 0 && Math.abs(e.dist - this.chalkBarrierDist) < 42) {
        spd *= 0.25;
      }

      e.dist += spd * dt;
      e.bobPhase += dt * (e.kind === 'runner' ? 14 : e.kind === 'grunt' ? 10 : 6);

      if (e.dist >= this.totalPathLen - 16) {
        e.dead = true;
        const dmg = e.kind === 'boss' ? 4 : e.kind === 'brute' ? 2 : 1;
        this.lives = Math.max(0, this.lives - dmg);
        this.gateHitFlash = 1.0;
        this.shakeTimer = 0.24;
        this.shakeMag = 6;
        this.sound.playBonk();
        if (this.lives <= 0) {
          this.finishRun('gameover');
          return;
        }
      } else {
        const pt = this.samplePath(e.dist);
        const offsetPx = e.laneOffset * (this.laneWidth * 0.36);
        e.x = pt.x + pt.nx * offsetPx;
        e.y = pt.y + pt.ny * offsetPx;
        e.angle = pt.angle;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    // 3. Check wave completion
    if (
      this.waveActive &&
      this.currentGroupIdx >= this.spawnQueue.length &&
      this.enemies.length === 0
    ) {
      this.waveActive = false;
      const waveSeeds = this.wave >= 8 ? 5 : this.wave >= 4 ? 3 : 2;
      this.seedsEarned += waveSeeds;
      this.saveData.totalSeeds += waveSeeds;
      if (this.wave > this.saveData.bestDefenseWave) {
        this.saveData.bestDefenseWave = this.wave;
        this.bestWave = this.wave;
        this.isNewRecord = true;
      }
      const m = computeDefenseMedal(this.wave);
      const rank: Record<MedalTier, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
      if (rank[m] > rank[this.saveData.medals['defense'] ?? 'none']) {
        this.saveData.medals['defense'] = m;
      }
      this.lastMedal = m;
      persistSaveData(this.saveData);

      if (this.wave >= DEFENSE_TOTAL_WAVES) {
        this.finishRun('victory');
        return;
      }

      const bonusGold = 35 + this.wave * 10;
      this.gold += bonusGold;
      this.nextWaveTimer = 3.2;
      this.sound.playLapFanfare(false);
      this.triggerCallout(`Onda ${this.wave} Vencida! +${bonusGold} ouro · +${waveSeeds} sem.`, 'green');
      this.emitHud();
    } else if (!this.waveActive && this.phase === 'playing') {
      this.nextWaveTimer -= rawDt;
      if (this.nextWaveTimer <= 0) {
        this.startWave(this.wave + 1);
      }
    }

    // 4. Turret targeting & rapid multi-bolt volleys
    const solarBoost = this.powerActiveTimer > 0;
    for (const pad of this.pads) {
      const t = pad.turret;
      if (!t) continue;
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 6);
      t.cooldown -= dt * (solarBoost ? 1.95 : 1.0);

      // Prioritize Giant Brutes / frontmost enemies inside range
      let target: Enemy | null = null;
      let bestScore = -Infinity;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - pad.x, e.y - pad.y);
        if (d <= t.rangePx) {
          const score = e.dist + (e.kind === 'boss' ? 140 : e.kind === 'brute' ? 85 : 0);
          if (score > bestScore) {
            bestScore = score;
            target = e;
          }
        }
      }

      if (target) {
        const desiredAngle = Math.atan2(target.y - pad.y, target.x - pad.x);
        let da = desiredAngle - t.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        t.angle += da * Math.min(1, dt * 16);

        if (t.cooldown <= 0) {
          this.fireTurret(pad, t, target, solarBoost);
        }
      }
    }

    // 5. Update projectiles
    for (const p of this.projectiles) {
      p.life -= dt;
      if (p.kind === 'mortar') {
        p.progress += dt / p.duration;
        p.x = p.startX + (p.targetX - p.startX) * p.progress;
        p.y = p.startY + (p.targetY - p.startY) * p.progress;
        if (p.progress >= 1) {
          p.life = 0;
          this.emitPuffBurst(p.targetX, p.targetY, '#fb923c', 12);
          this.sound.playMortarBoom();
          for (const e of this.enemies) {
            if (!e.dead && Math.hypot(e.x - p.targetX, e.y - p.targetY) <= p.splashRadius) {
              this.damageEnemy(e, p.damage, p.crit);
            }
          }
        }
        continue;
      }

      p.prevX = p.x;
      p.prevY = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Check hit against target or any close enemy along bolt path
      let hit = false;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + 9) {
          this.damageEnemy(e, p.damage, p.crit);
          if (p.kind === 'frost') {
            e.slowTimer = Math.max(e.slowTimer, 2.3);
            this.emitPuffBurst(e.x, e.y, '#7dd3fc', 3);
          }
          hit = true;
          break;
        }
      }
      if (hit) p.life = 0;
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);

    // 6. Bouncing golden coins + smooth magnetic fly to top-left HUD coin bank
    for (const c of this.coins) {
      c.age += rawDt;
      c.spin += rawDt * 8;
      if (!c.magnetized) {
        c.vz -= 480 * rawDt;
        c.z += c.vz * rawDt;
        c.x += c.vx * rawDt;
        c.y += c.vy * rawDt;
        if (c.z <= 0) {
          c.z = 0;
          c.vz = -c.vz * 0.42;
          c.vx *= 0.6;
          c.vy *= 0.6;
        }
        if (c.age > 0.72) c.magnetized = true;
      } else {
        const tx = Math.min(182, this.width * 0.46);
        const ty = 28;
        const dx = tx - c.x;
        const dy = ty - c.y;
        const d = Math.hypot(dx, dy) || 1;
        const mSpd = 680 * rawDt;
        if (d <= mSpd + 14) {
          this.gold += c.value;
          this.sound.playCoinCollect();
          c.age = 99;
        } else {
          c.x += (dx / d) * mSpd;
          c.y += (dy / d) * mSpd;
          c.z *= 0.85;
        }
      }
    }
    this.coins = this.coins.filter((c) => c.age < 90);

    // 7. Particles & floaters
    for (const pf of this.puffs) {
      pf.life -= rawDt;
      pf.x += pf.vx * rawDt;
      pf.y += pf.vy * rawDt;
      pf.vx *= 0.91;
      pf.vy *= 0.91;
    }
    this.puffs = this.puffs.filter((pf) => pf.life > 0);

    for (const fl of this.floaters) {
      fl.life -= rawDt;
      fl.y += fl.vy * rawDt;
    }
    this.floaters = this.floaters.filter((fl) => fl.life > 0);
  }

  private fireTurret(pad: BuildPad, t: Turret, target: Enemy, solarBoost: boolean): void {
    t.recoil = 1.0;

    if (t.type === 'ballista') {
      const bolts = Math.min(5, t.level + 1); // Lv1: 2, Lv2: 3, Lv3: 4, Lv4: 5 rapid bolts!
      const dmg = (solarBoost ? 1.55 : 1.0) * (5 + (t.level - 1) * 2.2);
      t.cooldown = Math.max(0.18, 0.34 - (t.level - 1) * 0.045);
      const speed = 580;

      for (let i = 0; i < bolts; i++) {
        const spread = (i - (bolts - 1) * 0.5) * 0.085;
        const a = t.angle + spread;
        const muzzleX = pad.x + Math.cos(t.angle) * 18 * this.unitScale;
        const muzzleY = pad.y + Math.sin(t.angle) * 18 * this.unitScale;
        this.projectiles.push({
          kind: 'bolt',
          x: muzzleX,
          y: muzzleY,
          prevX: muzzleX,
          prevY: muzzleY,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          targetId: target.id,
          damage: dmg,
          splashRadius: 0,
          crit: solarBoost,
          life: 0.72,
          targetX: target.x,
          targetY: target.y,
          startX: muzzleX,
          startY: muzzleY,
          progress: 0,
          duration: 0.3,
        });
      }
      this.sound.playArrowShot();
    } else if (t.type === 'mortar') {
      t.cooldown = Math.max(0.75, 1.35 - (t.level - 1) * 0.16);
      const dmg = (solarBoost ? 1.55 : 1.0) * (19 + (t.level - 1) * 10);
      const splash = (48 + (t.level - 1) * 11) * this.unitScale;
      this.projectiles.push({
        kind: 'mortar',
        x: pad.x,
        y: pad.y,
        prevX: pad.x,
        prevY: pad.y,
        vx: 0,
        vy: 0,
        targetId: target.id,
        damage: dmg,
        splashRadius: splash,
        crit: solarBoost,
        life: 1.5,
        startX: pad.x,
        startY: pad.y,
        targetX: target.x,
        targetY: target.y,
        progress: 0,
        duration: 0.42,
      });
    } else {
      // Frost prism slows entire cluster
      t.cooldown = Math.max(0.32, 0.56 - (t.level - 1) * 0.06);
      const bolts = t.level >= 3 ? 3 : 2;
      const dmg = (solarBoost ? 1.5 : 1.0) * (4.5 + (t.level - 1) * 1.8);
      for (let i = 0; i < bolts; i++) {
        const spread = (i - (bolts - 1) * 0.5) * 0.16;
        const a = t.angle + spread;
        this.projectiles.push({
          kind: 'frost',
          x: pad.x + Math.cos(t.angle) * 16 * this.unitScale,
          y: pad.y + Math.sin(t.angle) * 16 * this.unitScale,
          prevX: pad.x,
          prevY: pad.y,
          vx: Math.cos(a) * 440,
          vy: Math.sin(a) * 440,
          targetId: target.id,
          damage: dmg,
          splashRadius: 0,
          crit: solarBoost,
          life: 0.72,
          targetX: target.x,
          targetY: target.y,
          startX: pad.x,
          startY: pad.y,
          progress: 0,
          duration: 0.35,
        });
      }
      this.sound.playArrowShot();
    }
  }

  private finishRun(mode: 'victory' | 'gameover'): void {
    this.phase = mode;
    const waveReached = mode === 'victory' ? DEFENSE_TOTAL_WAVES : Math.max(0, this.wave - 1);
    if (waveReached > this.saveData.bestDefenseWave) {
      this.saveData.bestDefenseWave = waveReached;
      this.bestWave = waveReached;
      this.isNewRecord = true;
    }
    const m = computeDefenseMedal(waveReached);
    const rank: Record<MedalTier, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
    if (rank[m] > rank[this.saveData.medals['defense'] ?? 'none']) {
      this.saveData.medals['defense'] = m;
    }
    this.lastMedal = m;
    persistSaveData(this.saveData);
    this.sound.playLapFanfare(mode === 'victory');
    this.emitHud();
  }

  private drawScene(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    let sx = 0;
    let sy = 0;
    if (this.shakeTimer > 0) {
      const m = this.shakeMag * (this.shakeTimer / 0.3);
      sx = (Math.random() - 0.5) * m * 2;
      sy = (Math.random() - 0.5) * m * 2;
    }
    ctx.save();
    ctx.translate(sx, sy);

    // 1. Pre-rendered sunlit canyon terrain
    ctx.drawImage(this.bgCanvas, 0, 0, this.width, this.height);

    // 2. João's active green Chalk Barrier on the path
    if (this.chalkBarrierTimer > 0) {
      const bp = this.samplePath(this.chalkBarrierDist);
      ctx.save();
      ctx.translate(bp.x, bp.y);
      ctx.rotate(bp.angle);
      const alpha = Math.min(0.85, this.chalkBarrierTimer * 0.45);
      ctx.fillStyle = `rgba(34, 197, 94, ${alpha * 0.32})`;
      ctx.fillRect(-34, -this.laneWidth * 0.55, 68, this.laneWidth * 1.1);
      ctx.strokeStyle = `rgba(74, 222, 128, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-32, -this.laneWidth * 0.52, 64, this.laneWidth * 1.04);
      ctx.restore();
    }

    // 3. Selected pad range circle
    if (this.selectedPadIndex !== null) {
      const sp = this.pads[this.selectedPadIndex];
      if (sp?.turret) {
        ctx.save();
        ctx.fillStyle = 'rgba(253, 224, 71, 0.1)';
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.turret.rangePx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Marching enemies sorted by Y so lower units overlap cleanly
    const sorted = this.enemies.slice().sort((a, b) => a.y - b.y);
    for (const e of sorted) {
      if (e.kind === 'grunt' || e.kind === 'runner') {
        this.drawSoldier(ctx, e);
      } else {
        this.drawBruteOrBoss(ctx, e);
      }
    }

    // 5. Stone gear build pads & rotating turrets
    for (let i = 0; i < this.pads.length; i++) {
      this.drawBuildPadAndTurret(ctx, this.pads[i], i === this.selectedPadIndex);
    }

    // 6. Projectiles (white-gold bolt tracers, arcing mortars, frost shards)
    for (const p of this.projectiles) {
      if (p.kind === 'mortar') {
        const arc = Math.sin(p.progress * Math.PI) * 58 * this.unitScale;
        ctx.fillStyle = 'rgba(30, 14, 6, 0.35)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 7, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(p.x, p.y - arc, 7.5 * this.unitScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(p.x - 2, p.y - arc - 2, 2.8 * this.unitScale, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'frost') {
        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.prevX, p.prevY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else {
        // Gleaming white/gold ballista bolt tracer (matches recording!)
        ctx.strokeStyle = p.crit ? '#fde047' : 'rgba(255, 252, 232, 0.96)';
        ctx.lineWidth = (p.crit ? 3.4 : 2.6) * this.unitScale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.prevX - p.vx * 0.018, p.prevY - p.vy * 0.018);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
    }

    // 7. Pink/coral pop puffs
    for (const pf of this.puffs) {
      const a = Math.max(0, pf.life / pf.maxLife);
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = pf.color;
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, pf.r * (1.25 - a * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 8. Bouncing golden coins
    for (const c of this.coins) {
      const squish = 0.62 + Math.abs(Math.cos(c.spin)) * 0.38;
      ctx.fillStyle = 'rgba(40, 20, 6, 0.32)';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y + 3, 5.2 * this.unitScale, 3 * this.unitScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(c.x, c.y - c.z * 0.42);
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 5.8 * this.unitScale * squish, 5.8 * this.unitScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.4 * this.unitScale * squish, 5.4 * this.unitScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Bold outlined HP numbers above Giant Brutes & Bosses (drawn crisp on top!)
    for (const e of sorted) {
      if (e.kind !== 'brute' && e.kind !== 'boss') continue;
      const fontSize = Math.round((e.kind === 'boss' ? 24 : 20) * this.unitScale);
      ctx.font = `800 ${fontSize}px "Outfit", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const label = `${Math.ceil(e.hp)}`;
      const tx = e.x;
      const ty = e.y - e.radius * 1.45;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(22, 12, 8, 0.92)';
      ctx.strokeText(label, tx, ty);
      ctx.fillStyle = e.kind === 'boss' ? '#fde047' : '#ffffff';
      ctx.fillText(label, tx, ty);
    }

    // 10. Floating coin reward popups
    for (const fl of this.floaters) {
      const a = Math.max(0, fl.life / fl.maxLife);
      ctx.globalAlpha = a;
      ctx.font = `800 ${fl.size}px "Outfit", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#1c1108';
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    // 11. Ryan's Lupa Solar golden buff shimmer across viewport
    if (this.powerActiveTimer > 0) {
      ctx.fillStyle = `rgba(250, 204, 21, ${0.08 + Math.sin(this.elapsed * 8) * 0.03})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 12. Red gate leak flash
    if (this.gateHitFlash > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${this.gateHitFlash * 0.28})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    ctx.restore();
  }

  private drawSoldier(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const r = e.radius;
    const bob = Math.abs(Math.sin(e.bobPhase)) * 2.2 * this.unitScale;
    ctx.save();
    ctx.translate(e.x, e.y);

    // Contact shadow
    ctx.fillStyle = 'rgba(32, 16, 8, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2, 4, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crimson/orange cape & armor body
    ctx.fillStyle =
      e.hitFlash > 0
        ? '#ffffff'
        : e.slowTimer > 0
          ? '#38bdf8'
          : e.kind === 'runner'
            ? '#f97316'
            : '#c82333';
    ctx.beginPath();
    ctx.ellipse(0, -bob, r * 0.92, r * 0.78, e.angle, 0, Math.PI * 2);
    ctx.fill();

    // Steel helmet crest
    ctx.fillStyle = e.hitFlash > 0 ? '#fff7ed' : e.slowTimer > 0 ? '#bae6fd' : '#e5e7eb';
    ctx.beginPath();
    ctx.arc(Math.cos(e.angle) * r * 0.15, -bob - r * 0.28, r * 0.52, 0, Math.PI * 2);
    ctx.fill();

    // Tiny crimson plume
    ctx.fillStyle = e.kind === 'runner' ? '#fde047' : '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -bob - r * 0.62, r * 0.24, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawBruteOrBoss(ctx: CanvasRenderingContext2D, e: Enemy): void {
    const r = e.radius;
    const bob = Math.abs(Math.sin(e.bobPhase)) * 3.5 * this.unitScale;
    const isBoss = e.kind === 'boss';
    ctx.save();
    ctx.translate(e.x, e.y);

    // Big dramatic shadow
    ctx.fillStyle = 'rgba(28, 12, 5, 0.44)';
    ctx.beginPath();
    ctx.ellipse(4, 7, r * 1.15, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flowing crimson cape behind brute
    ctx.fillStyle = e.hitFlash > 0 ? '#fecdd3' : isBoss ? '#7f1d1d' : '#a61c2b';
    ctx.beginPath();
    ctx.ellipse(
      -Math.cos(e.angle) * r * 0.35,
      -bob - r * 0.1,
      r * 0.96,
      r * 0.85,
      e.angle,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // Heavy armored steel shoulders
    ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.slowTimer > 0 ? '#7dd3fc' : '#64748b';
    ctx.beginPath();
    ctx.ellipse(0, -bob - r * 0.25, r * 0.95, r * 0.74, e.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isBoss ? '#facc15' : '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Helmet dome + horns / golden crown
    ctx.fillStyle = e.hitFlash > 0 ? '#fff' : '#94a3b8';
    ctx.beginPath();
    ctx.arc(0, -bob - r * 0.48, r * 0.56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isBoss ? '#facc15' : '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -bob - r * 0.82);
    ctx.lineTo(-r * 0.74, -bob - r * 1.18);
    ctx.lineTo(-r * 0.18, -bob - r * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.42, -bob - r * 0.82);
    ctx.lineTo(r * 0.74, -bob - r * 1.18);
    ctx.lineTo(r * 0.18, -bob - r * 0.94);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawBuildPadAndTurret(ctx: CanvasRenderingContext2D, pad: BuildPad, selected: boolean): void {
    const sc = this.unitScale;
    const baseR = 23 * sc;

    ctx.save();
    ctx.translate(pad.x, pad.y);

    // Contact shadow under stone gear pad
    ctx.fillStyle = 'rgba(34, 17, 7, 0.44)';
    ctx.beginPath();
    ctx.ellipse(3, 5, baseR * 1.08, baseR * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone gear teeth ring (matching the octagonal stone bases in the screen recording!)
    ctx.fillStyle = pad.turret ? '#7b7468' : '#6f5c47';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(-5 * sc, -baseR - 3.5 * sc, 10 * sc, 9 * sc);
      ctx.restore();
    }
    ctx.fillStyle = pad.turret ? '#9e9585' : '#8d755b';
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c4e3e';
    ctx.beginPath();
    ctx.arc(0, 0, baseR * 0.56, 0, Math.PI * 2);
    ctx.fill();

    if (!pad.turret) {
      // Subtle "+" build prompt on empty slot
      ctx.strokeStyle = this.gold >= 50 ? 'rgba(253, 224, 71, 0.92)' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3 * sc;
      ctx.beginPath();
      ctx.moveTo(-7 * sc, 0);
      ctx.lineTo(7 * sc, 0);
      ctx.moveTo(0, -7 * sc);
      ctx.lineTo(0, 7 * sc);
      ctx.stroke();
    } else {
      const t = pad.turret;
      ctx.save();
      ctx.rotate(t.angle);
      const kick = t.recoil * 4 * sc;
      ctx.translate(-kick, 0);

      if (t.type === 'ballista') {
        // Crossbow steel bow arms + wooden rail (exact visual of the recording!)
        ctx.strokeStyle = t.level >= 3 ? '#facc15' : '#cbd5e1';
        ctx.lineWidth = 4.6 * sc;
        ctx.beginPath();
        ctx.moveTo(4 * sc, -18 * sc);
        ctx.quadraticCurveTo(14 * sc, 0, 4 * sc, 18 * sc);
        ctx.stroke();

        // Bowstring pulling back on shot
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.6 * sc;
        ctx.beginPath();
        ctx.moveTo(4 * sc, -17 * sc);
        ctx.lineTo(-10 * sc + kick * 0.5, 0);
        ctx.lineTo(4 * sc, 17 * sc);
        ctx.stroke();

        // Wooden central carriage rail
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-13 * sc, -4.5 * sc, 31 * sc, 9 * sc);
        ctx.fillStyle = t.level >= 2 ? '#f59e0b' : '#b45309';
        ctx.fillRect(-6 * sc, -3 * sc, 21 * sc, 6 * sc);

        // Loaded gleaming arrow tip
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(22 * sc, 0);
        ctx.lineTo(14 * sc, -4 * sc);
        ctx.lineTo(14 * sc, 4 * sc);
        ctx.closePath();
        ctx.fill();
      } else if (t.type === 'mortar') {
        ctx.fillStyle = '#3f2e24';
        ctx.beginPath();
        ctx.arc(0, 0, 12 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = t.level >= 3 ? '#f59e0b' : '#991b1b';
        ctx.fillRect(-6 * sc, -7.5 * sc, 22 * sc, 15 * sc);
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(13 * sc, -6 * sc, 5 * sc, 12 * sc);
      } else {
        // Frost prism crystal turret
        ctx.fillStyle = '#0369a1';
        ctx.beginPath();
        ctx.arc(0, 0, 12.5 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(19 * sc, 0);
        ctx.lineTo(4 * sc, -9 * sc);
        ctx.lineTo(-9 * sc, 0);
        ctx.lineTo(4 * sc, 9 * sc);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Tiny level pips around lower rim
      for (let l = 0; l < t.level; l++) {
        const px = (l - (t.level - 1) * 0.5) * 7.5 * sc;
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(px, baseR * 0.72, 2.6 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Dotted white square upgrade reticle (`[ 60 ]` badge from the recording!)
    const spec = pad.turret ? DEFENSE_TURRETS[pad.turret.type] : null;
    const upgradeCost =
      pad.turret && pad.turret.level < 4 && spec
        ? spec.upgradeCosts[pad.turret.level - 1]
        : null;
    const canAffordUpgrade = upgradeCost !== null && this.gold >= upgradeCost;

    if (selected || (canAffordUpgrade && this.selectedPadIndex === null)) {
      const boxS = 29 * sc;
      ctx.save();
      ctx.strokeStyle = selected ? '#fde047' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = selected ? 2.8 : 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(-boxS, -boxS, boxS * 2, boxS * 2);
      ctx.setLineDash([]);

      if (upgradeCost !== null && !selected) {
        const label = `${upgradeCost}`;
        ctx.font = `800 ${Math.round(13 * sc)}px "Outfit", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(20, 18, 12, 0.82)';
        ctx.fillRect(-19 * sc, -11 * sc, 38 * sc, 21 * sc);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(label, 0, -0.5 * sc);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    if (this.phase === 'playing') {
      this.stepSimulation(dt);
    }
    this.drawScene();

    this.hudTick += dt;
    if (this.hudTick >= 0.08) {
      this.hudTick = 0;
      this.emitHud();
    }

    this.frameId = requestAnimationFrame(this.tick);
  };

  private emitHud(): void {
    let selectedPad: DefenseHudSnapshot['selectedPad'] = null;
    if (this.selectedPadIndex !== null && this.pads[this.selectedPadIndex]) {
      const p = this.pads[this.selectedPadIndex];
      if (p.turret) {
        const spec = DEFENSE_TURRETS[p.turret.type];
        selectedPad = {
          index: this.selectedPadIndex,
          turretType: p.turret.type,
          level: p.turret.level,
          upgradeCost: p.turret.level < 4 ? spec.upgradeCosts[p.turret.level - 1] : null,
          sellRefund: Math.round(p.turret.totalSpent * 0.65),
        };
      } else {
        selectedPad = {
          index: this.selectedPadIndex,
          turretType: null,
          level: 0,
          upgradeCost: null,
          sellRefund: 0,
        };
      }
    }

    let queuedLeft = 0;
    for (let i = this.currentGroupIdx; i < this.spawnQueue.length; i++) {
      queuedLeft +=
        this.spawnQueue[i].count - (i === this.currentGroupIdx ? this.currentGroupSpawned : 0);
    }

    this.onHud({
      phase: this.phase,
      characterId: this.characterId,
      wave: this.wave,
      totalWaves: DEFENSE_TOTAL_WAVES,
      waveActive: this.waveActive,
      nextWaveIn: Math.max(0, this.nextWaveTimer),
      enemiesRemaining: this.enemies.length + queuedLeft,
      gold: this.gold,
      lives: this.lives,
      maxLives: this.maxLives,
      kills: this.kills,
      seedsEarned: this.seedsEarned,
      bestWave: this.bestWave,
      isNewRecord: this.isNewRecord,
      medal: this.lastMedal,
      speedMultiplier: this.speedMultiplier,
      powerCharge: Math.round(this.powerCharge),
      powerActive: this.powerActiveTimer > 0 || this.chalkBarrierTimer > 0,
      selectedPad,
      muted: this.saveData.muted,
      callout: this.callout,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.sound.dispose();
    if (this.canvas.parentNode === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
