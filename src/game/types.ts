import charactersJson from './characters.json';

export type VehicleId = 'cobra' | 'buggy' | 'pickup';
export type CharacterId = 'ryan' | 'joao';
export type TrackId = 'tomates' | 'jardim';
export type GameMode = 'race' | 'time_trial' | 'adventure';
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
  subtitle: string;
  laps: number;
  lengthHint: string;
  difficulty: string;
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
  muted: boolean;
  unlockedVehicles: VehicleId[];
  bestTimes: Record<string, number>;
}

export interface AdventureHudSnapshot {
  phase: 'playing' | 'paused' | 'victory';
  activeBrother: CharacterId;
  keysCollected: number;
  totalKeys: number;
  seedsCollected: number;
  totalSeeds: number;
  elapsedMs: number;
  bestTimeMs: number | null;
  isNewRecord: boolean;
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
    subtitle: 'Pontes, poças d’água e regador gigante',
    laps: 3,
    lengthHint: '480m',
    difficulty: 'Clássica',
  },
  jardim: {
    id: 'jardim',
    name: 'Jardim Suspenso',
    subtitle: 'Rampas duplas, curvas rápidas e lamaçal',
    laps: 3,
    lengthHint: '560m',
    difficulty: 'Avançada',
  },
};

export interface SaveData {
  totalSeeds: number;
  bestTimes: Record<string, number>;
  bestLaps: Record<string, number>;
  muted: boolean;
  lastVehicle: VehicleId;
  lastCharacter: CharacterId;
  lastTrack: TrackId;
}

const SAVE_KEY = 'mini_estufa_save_v1';

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return {
        totalSeeds: 0,
        bestTimes: {},
        bestLaps: {},
        muted: false,
        lastVehicle: 'cobra',
        lastCharacter: 'ryan',
        lastTrack: 'tomates',
      };
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      totalSeeds: typeof parsed.totalSeeds === 'number' ? parsed.totalSeeds : 0,
      bestTimes: parsed.bestTimes && typeof parsed.bestTimes === 'object' ? parsed.bestTimes : {},
      bestLaps: parsed.bestLaps && typeof parsed.bestLaps === 'object' ? parsed.bestLaps : {},
      muted: Boolean(parsed.muted),
      lastVehicle:
        parsed.lastVehicle && parsed.lastVehicle in VEHICLE_SPECS ? parsed.lastVehicle : 'cobra',
      lastCharacter:
        parsed.lastCharacter && parsed.lastCharacter in CHARACTER_SPECS ? parsed.lastCharacter : 'ryan',
      lastTrack: parsed.lastTrack && parsed.lastTrack in TRACK_SPECS ? parsed.lastTrack : 'tomates',
    };
  } catch {
    return {
      totalSeeds: 0,
      bestTimes: {},
      bestLaps: {},
      muted: false,
      lastVehicle: 'cobra',
      lastCharacter: 'ryan',
      lastTrack: 'tomates',
    };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatTimeMs(ms: number): string {
  const clamped = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(clamped / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}
