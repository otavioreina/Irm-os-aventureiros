import { triggerHaptic } from '../components/VirtualJoystick';
import { SoundEngine } from './audio';
import {
  BUBBLE_COLOR_LIST,
  BUBBLE_COLORS,
  type BubbleColorId,
  type BubbleHudSnapshot,
  type CharacterId,
  computeBubbleMedal,
  loadSaveData,
  type MedalTier,
  persistSaveData,
  type SaveData,
} from './types';

type BubbleKind = 'normal' | 'gold' | 'freeze' | 'bomb';

interface RisingBubble {
  id: number;
  x: number;
  y: number;
  baseX: number;
  r: number;
  vy: number;
  wobbleAmp: number;
  wobbleFreq: number;
  wobblePhase: number;
  color: BubbleColorId;
  kind: BubbleKind;
  popped: boolean;
  scaleAnim: number;
}

interface PopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

interface PopRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  alpha: number;
}

interface FloatingScore {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface AmbientMote {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
}

export class BubbleGameEngine {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly onHud: (snap: BubbleHudSnapshot) => void;
  private readonly sound: SoundEngine;
  private readonly characterId: CharacterId;

  private saveData: SaveData;
  private width = 1;
  private height = 1;
  private dpr = 1;

  private phase: 'playing' | 'paused' | 'gameover' = 'playing';
  private score = 0;
  private bestScore = 0;
  private isNewRecord = false;
  private lastMedal: MedalTier = 'none';
  private lives = 5;
  private readonly maxLives = 5;
  private level = 1;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private popped = 0;
  private seedsEarned = 0;

  private targetColor: BubbleColorId = 'red';
  private targetProgress = 0;
  private targetGoal = 4;

  private freezeTimer = 0;
  private powerCharge = 55;
  private spawnTimer = 0.25;
  private elapsed = 0;
  private shakeTimer = 0;
  private shakeStrength = 0;

  private nextBubbleId = 1;
  private bubbles: RisingBubble[] = [];
  private particles: PopParticle[] = [];
  private rings: PopRing[] = [];
  private floats: FloatingScore[] = [];
  private motes: AmbientMote[] = [];

  private calloutId = 0;
  private callout: BubbleHudSnapshot['callout'] = null;
  private calloutTimer = 0;

  private pointerDown = false;
  private lastPoppedPointerIds = new Set<number>();

  private frameId = 0;
  private lastTs = 0;
  private hudTick = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    characterId: CharacterId,
    onHud: (snap: BubbleHudSnapshot) => void,
  ) {
    this.container = container;
    this.characterId = characterId;
    this.onHud = onHud;
    this.saveData = loadSaveData();
    this.bestScore = this.saveData.bestBubbleScore;
    this.sound = new SoundEngine(this.saveData.muted);
    this.sound.unlock();

    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    this.canvas.style.webkitUserSelect = 'none';
    this.canvas.style.userSelect = 'none';
    container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível.');
    this.ctx = ctx;

    this.handleResize();
    this.initAmbientMotes();
    this.pickInitialWave();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);

    this.emitHud();
    this.lastTs = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private initAmbientMotes(): void {
    this.motes = [];
    for (let i = 0; i < 24; i++) {
      this.motes.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        r: 1.5 + Math.random() * 2.8,
        vy: 8 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private pickInitialWave(): void {
    this.targetColor = BUBBLE_COLOR_LIST[Math.floor(Math.random() * BUBBLE_COLOR_LIST.length)];
    for (let i = 0; i < 5; i++) {
      const b = this.createBubble(true);
      b.y = this.height * (0.48 + i * 0.12);
      if (i === 1) b.color = this.targetColor;
      this.bubbles.push(b);
    }
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    this.width = Math.max(280, this.container.clientWidth || window.innerWidth);
    this.height = Math.max(360, this.container.clientHeight || window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  };

  private handleContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden && this.phase === 'playing') {
      this.setPaused(true);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
    } else if ((e.code === 'KeyQ' || e.code === 'Space') && !e.repeat && this.phase === 'playing') {
      e.preventDefault();
      this.activatePower();
    } else if (e.code === 'KeyM' && !e.repeat) {
      this.toggleMute();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.pointerDown = true;
    this.lastPoppedPointerIds.clear();
    this.tryPopAt(e.clientX, e.clientY);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || this.phase !== 'playing') return;
    this.tryPopAt(e.clientX, e.clientY);
  };

  private handlePointerUp = (): void => {
    this.pointerDown = false;
    this.lastPoppedPointerIds.clear();
  };

  private tryPopAt(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    // Generous touch padding so small thumbs pop moving bubbles effortlessly
    const hitPad = 14;

    // Iterate top-most (last drawn) bubble first
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      if (b.popped || this.lastPoppedPointerIds.has(b.id)) continue;
      const dist = Math.hypot(px - b.x, py - b.y);
      if (dist <= b.r + hitPad) {
        this.lastPoppedPointerIds.add(b.id);
        this.popBubble(b, true);
        return;
      }
    }
  }

  private popBubble(b: RisingBubble, fromPlayer: boolean): void {
    if (b.popped) return;
    b.popped = true;
    this.popped++;

    const isTarget = b.color === this.targetColor;
    const colorSpec = BUBBLE_COLORS[b.color];

    // Update combo
    if (fromPlayer) {
      this.combo++;
      this.comboTimer = 2.0;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    }

    // Scoring
    const comboMult = Math.min(4, 1 + Math.floor((this.combo - 1) / 4));
    let pts = 10;
    let label = '+10';
    let labelColor = '#ffffff';

    if (b.kind === 'gold') {
      pts = 35 * comboMult;
      label = `+${pts} · +1`;
      labelColor = '#fde047';
      this.seedsEarned++;
      this.saveData.totalSeeds++;
      persistSaveData(this.saveData);
      this.powerCharge = Math.min(100, this.powerCharge + 18);
      this.sound.playPickup();
      triggerHaptic(14);
      this.triggerCallout('Bolha Dourada!', 'gold');
    } else if (b.kind === 'freeze') {
      pts = 25 * comboMult;
      label = 'Gelo!';
      labelColor = '#7dd3fc';
      this.freezeTimer = Math.max(this.freezeTimer, 4.5);
      this.powerCharge = Math.min(100, this.powerCharge + 14);
      this.sound.playBubblePop(this.combo, true);
      triggerHaptic(14);
      this.triggerCallout('Bolhas em Câmera Lenta!', 'blue');
    } else if (b.kind === 'bomb') {
      pts = 25 * comboMult;
      label = 'Combo!';
      labelColor = '#86efac';
      this.powerCharge = Math.min(100, this.powerCharge + 20);
      this.sound.playBubblePop(this.combo + 2, true);
      triggerHaptic(20);
      this.shakeTimer = 0.22;
      this.shakeStrength = 6;
      const chainColor = b.color;
      let chained = 0;
      for (const other of this.bubbles) {
        if (!other.popped && other.color === chainColor && other.id !== b.id) {
          this.popBubble(other, false);
          chained++;
        }
      }
      if (chained > 0) {
        pts += chained * 15;
        this.triggerCallout(`Explosão ${colorSpec.name}! ×${chained + 1}`, 'green');
      }
    } else if (isTarget) {
      pts = 20 * comboMult;
      label = comboMult > 1 ? `+${pts} ×${comboMult}` : `+${pts}`;
      labelColor = '#fde047';
      this.targetProgress++;
      this.powerCharge = Math.min(100, this.powerCharge + 12);
      this.sound.playBubblePop(this.combo, true);
      triggerHaptic(9);

      if (this.targetProgress >= this.targetGoal) {
        this.targetProgress = 0;
        this.score += 40;
        this.rotateTargetColor();
        this.triggerCallout(`Cor Bônus: ${BUBBLE_COLORS[this.targetColor].name}!`, 'gold');
      }
    } else {
      pts = 10 * comboMult;
      label = `+${pts}`;
      this.powerCharge = Math.min(100, this.powerCharge + 4);
      this.sound.playBubblePop(this.combo, false);
      triggerHaptic(6);
    }

    this.score += pts;

    // Level progression every 14 popped bubbles
    const nextLevel = 1 + Math.floor(this.popped / 14);
    if (nextLevel > this.level) {
      this.level = nextLevel;
      this.triggerCallout(`Nível ${this.level}!`, 'green');
      this.sound.playLapFanfare(false);
    }

    // Spawn ring shockwave + color splash droplets
    const ringColor = b.kind === 'gold' ? '#facc15' : b.kind === 'freeze' ? '#7dd3fc' : colorSpec.rim;
    this.rings.push({
      x: b.x,
      y: b.y,
      r: b.r * 0.65,
      maxR: b.r * 1.9,
      color: ringColor,
      alpha: 0.9,
    });

    const pCount = b.kind === 'normal' ? 10 : 18;
    for (let i = 0; i < pCount; i++) {
      const ang = (Math.PI * 2 * i) / pCount + (Math.random() - 0.5) * 0.35;
      const spd = 70 + Math.random() * 145;
      this.particles.push({
        x: b.x + Math.cos(ang) * (b.r * 0.45),
        y: b.y + Math.sin(ang) * (b.r * 0.45),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        r: 3 + Math.random() * 5,
        color: i % 3 === 0 ? '#ffffff' : b.kind === 'gold' ? '#facc15' : b.kind === 'freeze' ? '#bae6fd' : colorSpec.fill,
        alpha: 1,
        life: 0,
        maxLife: 0.38 + Math.random() * 0.25,
      });
    }

    this.floats.push({
      x: b.x,
      y: b.y - 6,
      vy: -58,
      text: label,
      color: labelColor,
      life: 0,
      maxLife: 0.72,
      scale: isTarget || b.kind !== 'normal' ? 1.15 : 0.95,
    });

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveData.bestBubbleScore = this.bestScore;
      this.isNewRecord = true;
    }

    this.emitHud();
  }

  private rotateTargetColor(): void {
    const candidates = BUBBLE_COLOR_LIST.filter((c) => c !== this.targetColor);
    this.targetColor = candidates[Math.floor(Math.random() * candidates.length)];
  }

  public activatePower(): void {
    if (this.phase !== 'playing' || this.powerCharge < 100) return;
    this.sound.unlock();
    this.powerCharge = 0;
    triggerHaptic(18);
    this.shakeTimer = 0.25;
    this.shakeStrength = 5;

    if (this.characterId === 'ryan') {
      // Ryan's Lupa: pops every bubble matching the bonus color!
      let count = 0;
      for (const b of this.bubbles) {
        if (!b.popped && (b.color === this.targetColor || b.kind === 'gold')) {
          this.popBubble(b, true);
          count++;
        }
      }
      this.sound.playLapFanfare(false);
      this.triggerCallout(
        count > 0 ? `Lupa do Ryan! ${count} bolhas!` : 'Lupa do Ryan ativada!',
        'gold',
      );
    } else {
      // João's Giz Mágico: freezes rising bubbles & paints 3 random bubbles into Gold!
      this.freezeTimer = Math.max(this.freezeTimer, 5.0);
      const normals = this.bubbles.filter((b) => !b.popped && b.kind === 'normal');
      for (let i = 0; i < Math.min(3, normals.length); i++) {
        const idx = Math.floor(Math.random() * normals.length);
        const picked = normals.splice(idx, 1)[0];
        picked.kind = 'gold';
        picked.scaleAnim = 1.35;
        this.rings.push({
          x: picked.x,
          y: picked.y,
          r: picked.r * 0.6,
          maxR: picked.r * 1.8,
          color: '#facc15',
          alpha: 0.9,
        });
      }
      this.sound.playLapFanfare(false);
      this.triggerCallout('Giz Mágico! +Bolhas Douradas!', 'green');
    }
    this.emitHud();
  }

  private createBubble(initial = false): RisingBubble {
    const isNarrow = this.width < 540;
    const minR = isNarrow ? 25 : 29;
    const maxR = isNarrow ? 39 : 46;
    const r = minR + Math.random() * (maxR - minR);
    const pad = r + 14;
    const baseX = pad + Math.random() * Math.max(40, this.width - pad * 2);

    const roll = Math.random();
    let kind: BubbleKind = 'normal';
    if (!initial) {
      if (roll < 0.08) kind = 'gold';
      else if (roll < 0.14) kind = 'freeze';
      else if (roll < 0.2) kind = 'bomb';
    }

    // Bias slightly toward the active bonus color so combos stay exciting
    const color =
      Math.random() < 0.34
        ? this.targetColor
        : BUBBLE_COLOR_LIST[Math.floor(Math.random() * BUBBLE_COLOR_LIST.length)];

    const baseSpeed = (isNarrow ? 64 : 74) + (this.level - 1) * 11;
    const speedVariance = 0.8 + Math.random() * 0.45;

    return {
      id: this.nextBubbleId++,
      x: baseX,
      y: this.height + r + 10,
      baseX,
      r,
      vy: baseSpeed * speedVariance,
      wobbleAmp: 12 + Math.random() * 20,
      wobbleFreq: 1.4 + Math.random() * 1.4,
      wobblePhase: Math.random() * Math.PI * 2,
      color,
      kind,
      popped: false,
      scaleAnim: 1,
    };
  }

  public setPaused(p: boolean): void {
    if (this.phase === 'gameover') return;
    this.phase = p ? 'paused' : 'playing';
    this.pointerDown = false;
    this.lastTs = performance.now();
    this.emitHud();
  }

  public toggleMute(): void {
    this.saveData.muted = !this.saveData.muted;
    this.sound.setMuted(this.saveData.muted);
    persistSaveData(this.saveData);
    this.emitHud();
  }

  public restart(): void {
    this.phase = 'playing';
    this.score = 0;
    this.bestScore = this.saveData.bestBubbleScore;
    this.isNewRecord = false;
    this.lastMedal = 'none';
    this.lives = this.maxLives;
    this.level = 1;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.popped = 0;
    this.seedsEarned = 0;
    this.targetProgress = 0;
    this.freezeTimer = 0;
    this.powerCharge = 55;
    this.spawnTimer = 0.2;
    this.callout = null;
    this.bubbles = [];
    this.particles = [];
    this.rings = [];
    this.floats = [];
    this.pointerDown = false;
    this.lastPoppedPointerIds.clear();
    this.pickInitialWave();
    this.lastTs = performance.now();
    this.emitHud();
  }

  private triggerCallout(text: string, tone: 'gold' | 'green' | 'blue' | 'red'): void {
    this.calloutId++;
    this.callout = { id: this.calloutId, text, tone };
    this.calloutTimer = 1.3;
  }

  private endGame(): void {
    this.phase = 'gameover';
    this.pointerDown = false;
    this.lastMedal = computeBubbleMedal(this.score);
    const rank: Record<MedalTier, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
    if (rank[this.lastMedal] > rank[this.saveData.medals['bubbles'] ?? 'none']) {
      this.saveData.medals['bubbles'] = this.lastMedal;
    }
    if (this.score >= this.saveData.bestBubbleScore) {
      this.saveData.bestBubbleScore = this.score;
    }
    persistSaveData(this.saveData);
    this.sound.playBonk();
    this.emitHud();
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Spawn rising bubbles faster on higher levels
    const spawnInterval = Math.max(0.36, 0.92 - (this.level - 1) * 0.065);
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.bubbles.length < 22) {
      this.spawnTimer = spawnInterval * (0.78 + Math.random() * 0.42);
      this.bubbles.push(this.createBubble(false));
    }

    // Ambient sunlit pollen motes
    for (const m of this.motes) {
      m.y -= m.vy * dt;
      m.x += Math.sin(this.elapsed * 0.8 + m.phase) * 10 * dt;
      if (m.y < -10) {
        m.y = this.height + 10;
        m.x = Math.random() * this.width;
      }
    }

    // Move bubbles upward
    const speedFactor = this.freezeTimer > 0 ? 0.36 : 1.0;
    for (const b of this.bubbles) {
      if (b.popped) continue;
      b.y -= b.vy * speedFactor * dt;
      b.x = b.baseX + Math.sin(this.elapsed * b.wobbleFreq + b.wobblePhase) * b.wobbleAmp;
      b.x = Math.min(this.width - b.r - 6, Math.max(b.r + 6, b.x));
      if (b.scaleAnim > 1) {
        b.scaleAnim = Math.max(1, b.scaleAnim - dt * 2.2);
      }

      // Escaped top edge
      if (b.y + b.r < -6) {
        b.popped = true;
        if (b.kind === 'normal' && this.phase === 'playing') {
          this.lives = Math.max(0, this.lives - 1);
          this.combo = 0;
          this.shakeTimer = 0.16;
          this.shakeStrength = 4;
          triggerHaptic(16);
          this.triggerCallout('Bolha escapou!', 'red');
          if (this.lives <= 0) {
            this.endGame();
            return;
          }
        }
      }
    }
    this.bubbles = this.bubbles.filter((b) => !b.popped);

    // Update shockwave rings
    for (const rg of this.rings) {
      rg.r += (rg.maxR - rg.r) * Math.min(1, dt * 11);
      rg.alpha -= dt * 2.6;
    }
    this.rings = this.rings.filter((rg) => rg.alpha > 0.02);

    // Update soap droplets
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    // Update floating score texts
    for (const f of this.floats) {
      f.life += dt;
      f.y += f.vy * dt;
    }
    this.floats = this.floats.filter((f) => f.life < f.maxLife);

    this.hudTick += dt;
    if (this.hudTick >= 0.09) {
      this.hudTick = 0;
      this.emitHud();
    }
  }

  private drawBackground(ctx: CanvasRenderingContext2D): void {
    const w = this.width;
    const h = this.height;

    // Warm sunlit greenhouse gradient (tinted subtly cool during Freeze)
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (this.freezeTimer > 0) {
      grad.addColorStop(0, '#bae6fd');
      grad.addColorStop(0.55, '#9ed5cd');
      grad.addColorStop(1, '#315745');
    } else {
      grad.addColorStop(0, '#d7ebc8');
      grad.addColorStop(0.55, '#a8cf98');
      grad.addColorStop(1, '#355c31');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle arched steel greenhouse ribs in background
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(2, w * 0.006);
    const archCount = 3;
    for (let i = 0; i < archCount; i++) {
      const rx = w * (0.34 + i * 0.16);
      const ry = h * (0.58 + i * 0.14);
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.96, rx, ry, 0, Math.PI, 0, false);
      ctx.stroke();
    }
    ctx.restore();

    // Soft distant leafy silhouettes along left & right edges
    ctx.save();
    ctx.fillStyle = 'rgba(34, 72, 34, 0.22)';
    const sway = Math.sin(this.elapsed * 0.7) * 6;
    for (let i = 0; i < 6; i++) {
      const ly = h * (0.22 + i * 0.14);
      const lr = Math.min(w, h) * (0.09 + (i % 2) * 0.03);
      ctx.beginPath();
      ctx.ellipse(sway, ly, lr * 1.15, lr * 0.58, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(w - sway, ly + 22, lr * 1.15, lr * 0.58, -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Ambient pollen motes drifting softly upward
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 210, 0.42)';
    for (const m of this.motes) {
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Warm wooden greenhouse sill at bottom edge
    const ledgeH = 18;
    const ledgeGrad = ctx.createLinearGradient(0, h - ledgeH, 0, h);
    ledgeGrad.addColorStop(0, '#8c5a32');
    ledgeGrad.addColorStop(1, '#5c381c');
    ctx.fillStyle = ledgeGrad;
    ctx.fillRect(0, h - ledgeH, w, ledgeH);
  }

  private drawBubbleShapeIcon(ctx: CanvasRenderingContext2D, b: RisingBubble): void {
    const r = b.r;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = Math.max(1.8, r * 0.07);

    if (b.kind === 'gold') {
      // Seed diamond emblem
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.36);
      ctx.lineTo(r * 0.28, 0);
      ctx.lineTo(0, r * 0.36);
      ctx.lineTo(-r * 0.28, 0);
      ctx.closePath();
      ctx.fill();
    } else if (b.kind === 'freeze') {
      // Crisp 6-spoke frost cross
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.38);
        ctx.lineTo(0, r * 0.38);
        ctx.stroke();
        ctx.restore();
      }
    } else if (b.kind === 'bomb') {
      // Concentric blast target ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Subtle botanical/shape mark for extra readability on each color
      if (b.color === 'yellow') {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.color === 'green') {
        ctx.rotate(-0.5);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.26, r * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (b.color === 'purple') {
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.22);
        ctx.lineTo(r * 0.2, 0);
        ctx.lineTo(0, r * 0.22);
        ctx.lineTo(-r * 0.2, 0);
        ctx.closePath();
        ctx.stroke();
      } else if (b.color === 'blue') {
        ctx.beginPath();
        ctx.arc(0, r * 0.08, r * 0.22, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawBubble(ctx: CanvasRenderingContext2D, b: RisingBubble): void {
    const spec = BUBBLE_COLORS[b.color];
    const r = b.r * b.scaleAnim;
    const isTarget = b.kind === 'normal' && b.color === this.targetColor;

    ctx.save();

    // Soft outer halo for bonus target color or special bubbles
    if (isTarget || b.kind !== 'normal') {
      ctx.beginPath();
      ctx.arc(b.x, b.y, r + 5 + Math.sin(this.elapsed * 7 + b.id) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle =
        b.kind === 'gold'
          ? 'rgba(250, 204, 21, 0.85)'
          : b.kind === 'freeze'
            ? 'rgba(186, 230, 253, 0.88)'
            : b.kind === 'bomb'
              ? 'rgba(255, 255, 255, 0.82)'
              : 'rgba(254, 240, 138, 0.72)';
      ctx.lineWidth = isTarget ? 3 : 3.2;
      ctx.stroke();
    }

    // Main glossy sphere gradient
    const g = ctx.createRadialGradient(
      b.x - r * 0.34,
      b.y - r * 0.34,
      r * 0.08,
      b.x,
      b.y,
      r,
    );

    if (b.kind === 'gold') {
      g.addColorStop(0, '#fef9c3');
      g.addColorStop(0.45, '#facc15');
      g.addColorStop(0.88, '#d97706');
      g.addColorStop(1, '#92400e');
    } else if (b.kind === 'freeze') {
      g.addColorStop(0, '#f0f9ff');
      g.addColorStop(0.5, '#7dd3fc');
      g.addColorStop(0.9, '#0284c7');
      g.addColorStop(1, '#0c4a6e');
    } else {
      g.addColorStop(0, spec.highlight);
      g.addColorStop(0.38, spec.fill);
      g.addColorStop(0.86, spec.dark);
      g.addColorStop(1, spec.rim);
    }

    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    // Rim sheen stroke
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.stroke();

    // Inner emblem
    this.drawBubbleShapeIcon(ctx, b);

    // Curved specular gloss highlight top-left
    ctx.beginPath();
    ctx.ellipse(b.x - r * 0.32, b.y - r * 0.32, r * 0.25, r * 0.13, -0.68, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.fill();

    // Tiny secondary reflection bottom-right
    ctx.beginPath();
    ctx.arc(b.x + r * 0.36, b.y + r * 0.38, r * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.fill();

    ctx.restore();
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    if (this.shakeTimer > 0) {
      const sx = (Math.random() - 0.5) * this.shakeStrength * 2;
      const sy = (Math.random() - 0.5) * this.shakeStrength * 2;
      ctx.translate(sx, sy);
    }

    this.drawBackground(ctx);

    // Draw expanding pop shockwaves
    for (const rg of this.rings) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, rg.alpha);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    // Draw rising bubbles
    for (const b of this.bubbles) {
      this.drawBubble(ctx, b);
    }

    // Draw flying splash droplets
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw floating score popups
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floats) {
      const alpha = Math.max(0, 1 - f.life / f.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(18 * f.scale)}px "Outfit", system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 25, 14, 0.78)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private emitHud(): void {
    this.onHud({
      phase: this.phase,
      characterId: this.characterId,
      score: this.score,
      bestScore: this.bestScore,
      isNewRecord: this.isNewRecord,
      medal: this.lastMedal,
      lives: this.lives,
      maxLives: this.maxLives,
      level: this.level,
      combo: this.combo,
      maxCombo: this.maxCombo,
      popped: this.popped,
      seedsEarned: this.seedsEarned,
      targetColor: this.targetColor,
      targetProgress: this.targetProgress,
      targetGoal: this.targetGoal,
      freezeRemaining: this.freezeTimer,
      powerCharge: Math.round(this.powerCharge),
      muted: this.saveData.muted,
      callout: this.callout,
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    if (this.phase === 'playing') {
      this.stepSimulation(dt);
    }
    this.render();
    this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.sound.dispose();
    if (this.canvas.parentNode === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
