import charactersJson from './characters.json';

export type VehicleId = 'cobra' | 'buggy' | 'pickup';
export type CharacterId = 'ryan' | 'joao';
export type TrackId = 'tomates' | 'jardim' | 'orquidario';
export type AdventureStageId = 'estufa' | 'riacho' | 'orquidario_adv';
export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold';
export type GameMode = 'race' | 'time_trial' | 'adventure' | 'bubbles' | 'defense';
export type GamePhase = 'menu' | 'countdown' | 'playing' | 'paused' | 'finished';
export type SurfaceType = 'wood' | 'bridge' | 'mud' | 'water' | 'ramp' | 'boost';
export type CameraMode = 'chase' | 'macro' | 'high';

export interface CharacterSpec {
  id: CharacterId;
  name: string;
  role: string;
  color: string;
  accentColor: string;
  shirtColor: string;
  vestColor: string;
  hairColor: string;
  pantsColor: string;
  heightScale: number;
  powerName: string;
  powerShort: string;
  powerDesc: string;
  powerGameplayDesc: string;
  stats: {
    smarts: number;
    speed: number;
    creativity: number;
  };
  portrait: {
    size: string;
    position: string;
  };
  bible: {
    outfit: string;
    accessories: string;
    hair: string;
  };
  handlingBonus: number;
  turboBonus: number;
  seedMagnetBonus: number;
}

export const CHARACTER_BIBLE = {
  title: charactersJson.title,
  version: charactersJson.version,
  keyArtUrl: charactersJson.assets.keyArtUrl,
  conceptSheetUrl: charactersJson.assets.conceptSheetUrl,
  consistencyRules: charactersJson.consistencyRules,
};

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  subtitle: string;
  primaryColor: string;
  accentColor: string;
  stats: {
    speed: number; // 1..5
    handling: number; // 1..5
    turbo: number; // 1..5
  };
  maxSpeed: number;
  accel: number;
  steerRate: number;
  turboPower: number;
  grip: number;
}

export interface TrackSpec {
  id: TrackId;
  name: string;
  shortName: string;
  subtitle: string;
  laps: number;
  lengthHint: string;
  difficulty: string;
  goldTimeMs: number;
  silverTimeMs: number;
  bronzeTimeMs: number;
}

export interface AdventureStageSpec {
  id: AdventureStageId;
  order: number;
  name: string;
  shortName: string;
  subtitle: string;
  difficulty: string;
  skyColor: number;
  sunColor: number;
  goldTimeMs: number;
  silverTimeMs: number;
  bronzeTimeMs: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  trackId: TrackId;
  vehicleId: VehicleId;
  characterId: CharacterId;
  cameraMode: CameraMode;
  countdown: number; // 3, 2, 1, 0 (Vai!)
  speedKmh: number;
  nitro: number; // 0..100
  powerCharge: number; // 0..100
  powerActive: boolean;
  isBoosting: boolean;
  isAirborne: boolean;
  surface: SurfaceType;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  raceTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  seeds: number;
  totalSeedsBanked: number;
  combo: number;
  wrongWay: boolean;
  progress: number; // 0..1 along current lap
  racerStandings: Array<{
    name: string;
    color: string;
    isPlayer: boolean;
    finishTimeMs: number | null;
    progressTotal: number;
  }>;
  callout: { id: number; text: string; tone: 'gold' | 'green' | 'blue' | 'red' } | null;
  isNewRecord: boolean;
  medal: MedalTier;
  muted: boolean;
  unlockedVehicles: VehicleId[];
  bestTimes: Record<string, number>;
}

export type VillainState = 'patrol' | 'chase' | 'stunned';

export interface AdventureHudSnapshot {
  phase: 'playing' | 'paused' | 'victory' | 'gameover';
  stageId: AdventureStageId;
  stageName: string;
  stageOrder: number;
  activeBrother: CharacterId;
  keysCollected: number;
  totalKeys: number;
  seedsCollected: number;
  totalSeeds: number;
  lives: number;
  maxLives: number;
  villainState: VillainState;
  villainName: string;
  elapsedMs: number;
  bestTimeMs: number | null;
  isNewRecord: boolean;
  medal: MedalTier;
  hasNextStage: boolean;
  clueRevealActive: boolean;
  hint: string;
  canUsePowerHere: boolean;
  powerLabel: string;
  callout: { id: number; text: string; tone: 'gold' | 'green' | 'blue' | 'red' } | null;
  muted: boolean;
  bridgesBuilt: number;
  totalBridges: number;
  cluesFound: number;
  totalClues: number;
}

export type BubbleColorId = 'red' | 'yellow' | 'green' | 'blue' | 'purple';

export interface BubbleColorSpec {
  id: BubbleColorId;
  name: string;
  fill: string;
  highlight: string;
  rim: string;
  dark: string;
}

export const BUBBLE_COLOR_LIST: BubbleColorId[] = ['red', 'yellow', 'green', 'blue', 'purple'];

export const BUBBLE_COLORS: Record<BubbleColorId, BubbleColorSpec> = {
  red: {
    id: 'red',
    name: 'Vermelho',
    fill: '#ef4444',
    highlight: '#fecaca',
    rim: '#fca5a5',
    dark: '#991b1b',
  },
  yellow: {
    id: 'yellow',
    name: 'Amarelo',
    fill: '#f59e0b',
    highlight: '#fef9c3',
    rim: '#fde047',
    dark: '#92400e',
  },
  green: {
    id: 'green',
    name: 'Verde',
    fill: '#22c55e',
    highlight: '#dcfce7',
    rim: '#86efac',
    dark: '#14532d',
  },
  blue: {
    id: 'blue',
    name: 'Azul',
    fill: '#0ea5e9',
    highlight: '#e0f2fe',
    rim: '#7dd3fc',
    dark: '#0c4a6e',
  },
  purple: {
    id: 'purple',
    name: 'Roxo',
    fill: '#a855f7',
    highlight: '#f3e8ff',
    rim: '#d8b4fe',
    dark: '#581c87',
  },
};

export const BUBBLE_MEDAL_TARGETS = {
  gold: 1100,
  silver: 600,
  bronze: 250,
};

export function computeBubbleMedal(score: number): MedalTier {
  if (score >= BUBBLE_MEDAL_TARGETS.gold) return 'gold';
  if (score >= BUBBLE_MEDAL_TARGETS.silver) return 'silver';
  if (score >= BUBBLE_MEDAL_TARGETS.bronze) return 'bronze';
  return 'none';
}

export interface BubbleHudSnapshot {
  phase: 'playing' | 'paused' | 'gameover';
  characterId: CharacterId;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  medal: MedalTier;
  lives: number;
  maxLives: number;
  level: number;
  combo: number;
  maxCombo: number;
  popped: number;
  seedsEarned: number;
  targetColor: BubbleColorId;
  targetProgress: number;
  targetGoal: number;
  freezeRemaining: number;
  powerCharge: number; // 0..100
  muted: boolean;
  callout: { id: number; text: string; tone: 'gold' | 'green' | 'blue' | 'red' } | null;
}

export type DefenseTurretType = 'ballista' | 'mortar' | 'frost';

export interface DefenseTurretSpec {
  id: DefenseTurretType;
  name: string;
  shortName: string;
  buildCost: number;
  upgradeCosts: [number, number, number]; // Lv1->2, Lv2->3, Lv3->4
  color: string;
  accent: string;
  desc: string;
}

export const DEFENSE_TURRETS: Record<DefenseTurretType, DefenseTurretSpec> = {
  ballista: {
    id: 'ballista',
    name: 'Balista Rápida',
    shortName: 'Balista',
    buildCost: 50,
    upgradeCosts: [60, 95, 145],
    color: '#d97706',
    accent: '#fde68a',
    desc: 'Rajada de flechas em gigantes',
  },
  mortar: {
    id: 'mortar',
    name: 'Canhão de Semente',
    shortName: 'Canhão',
    buildCost: 85,
    upgradeCosts: [90, 135, 190],
    color: '#dc2626',
    accent: '#fca5a5',
    desc: 'Explosão em área na horda',
  },
  frost: {
    id: 'frost',
    name: 'Torre de Gelo',
    shortName: 'Gelo',
    buildCost: 75,
    upgradeCosts: [80, 120, 170],
    color: '#0284c7',
    accent: '#bae6fd',
    desc: 'Desacelera a tropa inteira',
  },
};

export const DEFENSE_TOTAL_WAVES = 10;

export const DEFENSE_MEDAL_WAVES = {
  bronze: 3,
  silver: 6,
  gold: 10,
};

export function computeDefenseMedal(waveReached: number): MedalTier {
  if (waveReached >= DEFENSE_MEDAL_WAVES.gold) return 'gold';
  if (waveReached >= DEFENSE_MEDAL_WAVES.silver) return 'silver';
  if (waveReached >= DEFENSE_MEDAL_WAVES.bronze) return 'bronze';
  return 'none';
}

export interface DefenseSelectedPad {
  index: number;
  turretType: DefenseTurretType | null;
  level: number;
  upgradeCost: number | null;
  sellRefund: number;
}

export interface DefenseHudSnapshot {
  phase: 'playing' | 'paused' | 'victory' | 'gameover';
  characterId: CharacterId;
  wave: number;
  totalWaves: number;
  waveActive: boolean;
  nextWaveIn: number;
  enemiesRemaining: number;
  gold: number;
  lives: number;
  maxLives: number;
  kills: number;
  seedsEarned: number;
  bestWave: number;
  isNewRecord: boolean;
  medal: MedalTier;
  speedMultiplier: 1 | 2;
  powerCharge: number; // 0..100
  powerActive: boolean;
  selectedPad: DefenseSelectedPad | null;
  muted: boolean;
  callout: { id: number; text: string; tone: 'gold' | 'green' | 'blue' | 'red' } | null;
}

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  cobra: {
    id: 'cobra',
    name: 'Cobra Azul',
    subtitle: 'Roadster RC clássico',
    primaryColor: '#1d5cd6',
    accentColor: '#f5f7fb',
    stats: { speed: 4, handling: 4, turbo: 4 },
    maxSpeed: 28,
    accel: 24,
    steerRate: 2.35,
    turboPower: 12.5,
    grip: 1.0,
  },
  buggy: {
    id: 'buggy',
    name: 'Tomate Turbo',
    subtitle: 'Buggy de terra e lama',
    primaryColor: '#d93829',
    accentColor: '#facc15',
    stats: { speed: 3, handling: 5, turbo: 5 },
    maxSpeed: 26.5,
    accel: 26,
    steerRate: 2.75,
    turboPower: 14,
    grip: 1.18,
  },
  pickup: {
    id: 'pickup',
    name: 'Sol Amarelo',
    subtitle: 'Picape de alta velocidade',
    primaryColor: '#e6a817',
    accentColor: '#1f2937',
    stats: { speed: 5, handling: 3, turbo: 4 },
    maxSpeed: 30,
    accel: 21.5,
    steerRate: 2.1,
    turboPower: 13.5,
    grip: 0.92,
  },
};

export const CHARACTER_SPECS = charactersJson.characters as Record<CharacterId, CharacterSpec>;

export const TRACK_SPECS: Record<TrackId, TrackSpec> = {
  tomates: {
    id: 'tomates',
    name: 'Corredor dos Tomates',
    shortName: 'Tomates',
    subtitle: 'Pontes, poças d’água e regador gigante',
    laps: 3,
    lengthHint: '480m',
    difficulty: 'Clássica',
    goldTimeMs: 68000,
    silverTimeMs: 82000,
    bronzeTimeMs: 105000,
  },
  jardim: {
    id: 'jardim',
    name: 'Jardim Suspenso',
    shortName: 'Suspenso',
    subtitle: 'Rampas duplas, curvas rápidas e lamaçal',
    laps: 3,
    lengthHint: '560m',
    difficulty: 'Intermediária',
    goldTimeMs: 76000,
    silverTimeMs: 92000,
    bronzeTimeMs: 118000,
  },
  orquidario: {
    id: 'orquidario',
    name: 'Orquidário ao Entardecer',
    shortName: 'Orquidário',
    subtitle: 'Pôr do sol dourado, saltos longos e curvas fechadas',
    laps: 3,
    lengthHint: '640m',
    difficulty: 'Avançada',
    goldTimeMs: 84000,
    silverTimeMs: 102000,
    bronzeTimeMs: 128000,
  },
};

export const ADVENTURE_STAGE_LIST: AdventureStageId[] = ['estufa', 'riacho', 'orquidario_adv'];

export const ADVENTURE_STAGES: Record<AdventureStageId, AdventureStageSpec> = {
  estufa: {
    id: 'estufa',
    order: 1,
    name: 'Jardim da Estufa',
    shortName: 'Fase 1',
    subtitle: '3 chaves · Bosque de vasos, riacho e regador',
    difficulty: 'Fácil',
    skyColor: 0xcde3c4,
    sunColor: 0xfff1c9,
    goldTimeMs: 55000,
    silverTimeMs: 85000,
    bronzeTimeMs: 130000,
  },
  riacho: {
    id: 'riacho',
    order: 2,
    name: 'Riacho das Pontes',
    shortName: 'Fase 2',
    subtitle: '3 chaves · Canal central, ilhas e 3 pontes de giz',
    difficulty: 'Média',
    skyColor: 0xbae0da,
    sunColor: 0xfff5db,
    goldTimeMs: 65000,
    silverTimeMs: 98000,
    bronzeTimeMs: 145000,
  },
  orquidario_adv: {
    id: 'orquidario_adv',
    order: 3,
    name: 'Orquidário do Pôr do Sol',
    shortName: 'Fase 3',
    subtitle: '4 chaves · Desafio final em terraços dourados',
    difficulty: 'Difícil',
    skyColor: 0xf2c299,
    sunColor: 0xffd08a,
    goldTimeMs: 80000,
    silverTimeMs: 120000,
    bronzeTimeMs: 175000,
  },
};

export function computeMedal(
  timeMs: number,
  goldMs: number,
  silverMs: number,
  bronzeMs: number,
): MedalTier {
  if (timeMs <= goldMs) return 'gold';
  if (timeMs <= silverMs) return 'silver';
  if (timeMs <= bronzeMs) return 'bronze';
  return 'none';
}

export function isStageUnlocked(stageId: AdventureStageId, completed: AdventureStageId[]): boolean {
  if (stageId === 'estufa') return true;
  if (stageId === 'riacho') return completed.includes('estufa');
  return completed.includes('riacho');
}

export interface SaveData {
  totalSeeds: number;
  bestTimes: Record<string, number>;
  bestLaps: Record<string, number>;
  bestBubbleScore: number;
  bestDefenseWave: number;
  raceWins: Record<string, number>;
  adventureCompleted: AdventureStageId[];
  medals: Record<string, MedalTier>;
  muted: boolean;
  lastVehicle: VehicleId;
  lastCharacter: CharacterId;
  lastTrack: TrackId;
  lastStage: AdventureStageId;
}

const SAVE_KEY = 'mini_estufa_save_v1';

const DEFAULT_SAVE: SaveData = {
  totalSeeds: 0,
  bestTimes: {},
  bestLaps: {},
  bestBubbleScore: 0,
  bestDefenseWave: 0,
  raceWins: {},
  adventureCompleted: [],
  medals: {},
  muted: false,
  lastVehicle: 'cobra',
  lastCharacter: 'ryan',
  lastTrack: 'tomates',
  lastStage: 'estufa',
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const adventureCompleted = Array.isArray(parsed.adventureCompleted)
      ? (parsed.adventureCompleted.filter((s) => s in ADVENTURE_STAGES) as AdventureStageId[])
      : [];
    // Backfill Phase 1 completion if player already had a saved adventure_estufa record
    if (
      !adventureCompleted.includes('estufa') &&
      parsed.bestTimes &&
      typeof parsed.bestTimes['adventure_estufa'] === 'number'
    ) {
      adventureCompleted.push('estufa');
    }
    return {
      totalSeeds: typeof parsed.totalSeeds === 'number' ? parsed.totalSeeds : 0,
      bestTimes: parsed.bestTimes && typeof parsed.bestTimes === 'object' ? parsed.bestTimes : {},
      bestLaps: parsed.bestLaps && typeof parsed.bestLaps === 'object' ? parsed.bestLaps : {},
      bestBubbleScore: typeof parsed.bestBubbleScore === 'number' ? parsed.bestBubbleScore : 0,
      bestDefenseWave: typeof parsed.bestDefenseWave === 'number' ? parsed.bestDefenseWave : 0,
      raceWins: parsed.raceWins && typeof parsed.raceWins === 'object' ? parsed.raceWins : {},
      adventureCompleted,
      medals: parsed.medals && typeof parsed.medals === 'object' ? parsed.medals : {},
      muted: Boolean(parsed.muted),
      lastVehicle:
        parsed.lastVehicle && parsed.lastVehicle in VEHICLE_SPECS ? parsed.lastVehicle : 'cobra',
      lastCharacter:
        parsed.lastCharacter && parsed.lastCharacter in CHARACTER_SPECS ? parsed.lastCharacter : 'ryan',
      lastTrack: parsed.lastTrack && parsed.lastTrack in TRACK_SPECS ? parsed.lastTrack : 'tomates',
      lastStage:
        parsed.lastStage && parsed.lastStage in ADVENTURE_STAGES ? parsed.lastStage : 'estufa',
    };
  } catch {
    return { ...DEFAULT_SAVE };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export interface ChallengeStatus {
  id: string;
  title: string;
  desc: string;
  progress: number;
  target: number;
  done: boolean;
}

export function evaluateChallenges(save: SaveData): ChallengeStatus[] {
  const totalWins = Object.values(save.raceWins).reduce((sum, n) => sum + n, 0);
  const distinctTracksWon = Object.keys(save.raceWins).filter((k) => (save.raceWins[k] ?? 0) > 0).length;
  const goldCount = Object.values(save.medals).filter((m) => m === 'gold').length;
  const advDone = save.adventureCompleted.length;
  const seeds = save.totalSeeds;

  return [
    {
      id: 'first_win',
      title: 'Primeira Bandeirada',
      desc: 'Vença sua primeira corrida em 1º lugar.',
      progress: Math.min(1, totalWins),
      target: 1,
      done: totalWins >= 1,
    },
    {
      id: 'all_tracks',
      title: 'Rei da Estufa',
      desc: 'Vença pelo menos uma vez em cada uma das 3 pistas.',
      progress: Math.min(3, distinctTracksWon),
      target: 3,
      done: distinctTracksWon >= 3,
    },
    {
      id: 'adv_stage1',
      title: 'Caçador de Chaves',
      desc: 'Conclua a Fase 1 do modo Aventura.',
      progress: save.adventureCompleted.includes('estufa') ? 1 : 0,
      target: 1,
      done: save.adventureCompleted.includes('estufa'),
    },
    {
      id: 'adv_all',
      title: 'Irmãos Imbatíveis',
      desc: 'Complete todas as 3 fases do modo Aventura.',
      progress: Math.min(3, advDone),
      target: 3,
      done: advDone >= 3,
    },
    {
      id: 'gold_medal',
      title: 'Dupla de Ouro',
      desc: 'Conquiste uma medalha de Ouro em Tempo ou Aventura.',
      progress: Math.min(1, goldCount),
      target: 1,
      done: goldCount >= 1,
    },
    {
      id: 'seed_collector',
      title: 'Colheita Dourada',
      desc: 'Acumule 40 sementes douradas somando todos os modos.',
      progress: Math.min(40, seeds),
      target: 40,
      done: seeds >= 40,
    },
    {
      id: 'bubble_master',
      title: 'Mestre das Bolhas',
      desc: 'Alcance 600 pontos estourando bolhas coloridas subindo.',
      progress: Math.min(BUBBLE_MEDAL_TARGETS.silver, save.bestBubbleScore),
      target: BUBBLE_MEDAL_TARGETS.silver,
      done: save.bestBubbleScore >= BUBBLE_MEDAL_TARGETS.silver,
    },
    {
      id: 'canyon_defender',
      title: 'Guardião do Cânion',
      desc: 'Alcance a Onda 6 no modo Defesa.',
      progress: Math.min(DEFENSE_MEDAL_WAVES.silver, save.bestDefenseWave),
      target: DEFENSE_MEDAL_WAVES.silver,
      done: save.bestDefenseWave >= DEFENSE_MEDAL_WAVES.silver,
    },
  ];
}

export function formatTimeMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}
