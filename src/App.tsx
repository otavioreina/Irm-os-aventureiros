/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpFromLine,
  Camera,
  CheckCircle2,
  Coins,
  Download,
  FastForward,
  Flag,
  Flame,
  Gamepad2,
  Heart,
  KeyRound,
  Lock,
  Maximize2,
  Medal,
  Minimize2,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  PlusSquare,
  RotateCcw,
  Search,
  Share,
  Shield,
  Snowflake,
  Sprout,
  Trash2,
  TrendingUp,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { TouchButton, triggerHaptic, VirtualJoystick } from './components/VirtualJoystick';
import { useFullscreen } from './hooks/useFullscreen';
import { usePWAInstall } from './hooks/usePWAInstall';
import { AdventureGameEngine } from './game/adventure';
import { BubbleGameEngine } from './game/bubbles';
import { CanyonDefenseEngine } from './game/defense';
import { GreenhouseGameEngine } from './game/engine';
import {
  ADVENTURE_STAGE_LIST,
  ADVENTURE_STAGES,
  type AdventureHudSnapshot,
  type AdventureStageId,
  BUBBLE_COLORS,
  BUBBLE_MEDAL_TARGETS,
  type BubbleHudSnapshot,
  CHARACTER_BIBLE,
  CHARACTER_SPECS,
  type CharacterId,
  DEFENSE_TOTAL_WAVES,
  DEFENSE_TURRETS,
  type DefenseHudSnapshot,
  type DefenseTurretType,
  evaluateChallenges,
  formatTimeMs,
  type GameMode,
  type HudSnapshot,
  isStageUnlocked,
  loadSaveData,
  type MedalTier,
  persistSaveData,
  type SaveData,
  type SurfaceType,
  TRACK_SPECS,
  type TrackId,
  VEHICLE_SPECS,
  type VehicleId,
} from './game/types';

const CHARACTER_LIST: CharacterId[] = ['ryan', 'joao'];
const VEHICLE_LIST: VehicleId[] = ['cobra', 'buggy', 'pickup'];
const TRACK_LIST: TrackId[] = ['tomates', 'jardim', 'orquidario'];

const MEDAL_LABEL: Record<MedalTier, string> = {
  gold: 'Ouro',
  silver: 'Prata',
  bronze: 'Bronze',
  none: '',
};

const MEDAL_COLOR: Record<MedalTier, string> = {
  gold: '#facc15',
  silver: '#cbd5e1',
  bronze: '#d97706',
  none: '#6b7280',
};

function getNextMedalTarget(
  medal: MedalTier,
  goldMs: number,
  silverMs: number,
  bronzeMs: number,
): { label: string; timeMs: number } | null {
  if (medal === 'gold') return null;
  if (medal === 'silver') return { label: 'Ouro', timeMs: goldMs };
  if (medal === 'bronze') return { label: 'Prata', timeMs: silverMs };
  return { label: 'Bronze', timeMs: bronzeMs };
}

const SURFACE_LABELS: Record<SurfaceType, string> = {
  wood: 'Madeira',
  bridge: 'Ponte Dupla',
  mud: 'Terra & Lama',
  water: 'Poça d’Água',
  ramp: 'Rampa',
  boost: 'Turbo',
};

const INITIAL_HUD: HudSnapshot = {
  phase: 'countdown',
  mode: 'race',
  trackId: 'tomates',
  vehicleId: 'cobra',
  characterId: 'ryan',
  cameraMode: 'chase',
  countdown: 3,
  speedKmh: 0,
  nitro: 55,
  powerCharge: 80,
  powerActive: false,
  isBoosting: false,
  isAirborne: false,
  surface: 'wood',
  lap: 1,
  totalLaps: 3,
  position: 1,
  totalRacers: 4,
  raceTimeMs: 0,
  currentLapMs: 0,
  bestLapMs: null,
  seeds: 0,
  totalSeedsBanked: 0,
  combo: 0,
  wrongWay: false,
  progress: 0,
  racerStandings: [],
  callout: null,
  isNewRecord: false,
  medal: 'none',
  muted: false,
  unlockedVehicles: ['cobra', 'buggy', 'pickup'],
  bestTimes: {},
};

const INITIAL_ADVENTURE_HUD: AdventureHudSnapshot = {
  phase: 'playing',
  stageId: 'estufa',
  stageName: ADVENTURE_STAGES.estufa.name,
  stageOrder: 1,
  activeBrother: 'ryan',
  keysCollected: 0,
  totalKeys: 3,
  seedsCollected: 0,
  totalSeeds: 12,
  lives: 3,
  maxLives: 3,
  villainState: 'patrol',
  villainName: 'Besourão',
  elapsedMs: 0,
  bestTimeMs: null,
  isNewRecord: false,
  medal: 'none',
  hasNextStage: true,
  clueRevealActive: false,
  hint: 'Oeste (Vasos): leve Ryan até o brilho dourado e aperte Q.',
  canUsePowerHere: false,
  powerLabel: 'Lupa (Q)',
  callout: null,
  muted: false,
  bridgesBuilt: 0,
  totalBridges: 2,
  cluesFound: 0,
  totalClues: 2,
};

const INITIAL_BUBBLE_HUD: BubbleHudSnapshot = {
  phase: 'playing',
  characterId: 'ryan',
  score: 0,
  bestScore: 0,
  isNewRecord: false,
  medal: 'none',
  lives: 5,
  maxLives: 5,
  level: 1,
  combo: 0,
  maxCombo: 0,
  popped: 0,
  seedsEarned: 0,
  targetColor: 'red',
  targetProgress: 0,
  targetGoal: 4,
  freezeRemaining: 0,
  powerCharge: 55,
  muted: false,
  callout: null,
};

const INITIAL_DEFENSE_HUD: DefenseHudSnapshot = {
  phase: 'playing',
  characterId: 'ryan',
  wave: 1,
  totalWaves: DEFENSE_TOTAL_WAVES,
  waveActive: true,
  nextWaveIn: 0,
  enemiesRemaining: 0,
  gold: 130,
  lives: 12,
  maxLives: 12,
  kills: 0,
  seedsEarned: 0,
  bestWave: 0,
  isNewRecord: false,
  medal: 'none',
  speedMultiplier: 1,
  powerCharge: 55,
  powerActive: false,
  selectedPad: null,
  muted: false,
  callout: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GreenhouseGameEngine | null>(null);
  const advEngineRef = useRef<AdventureGameEngine | null>(null);
  const bubbleEngineRef = useRef<BubbleGameEngine | null>(null);
  const defenseEngineRef = useRef<CanyonDefenseEngine | null>(null);

  const [saveSnapshot, setSaveSnapshot] = useState<SaveData>(() => loadSaveData());
  const [activeExperience, setActiveExperience] = useState<'cover' | 'racing' | 'adventure' | 'bubbles' | 'defense'>('cover');
  const [menuMode, setMenuMode] = useState<GameMode>('race');
  const [menuCharacter, setMenuCharacter] = useState<CharacterId>(() => loadSaveData().lastCharacter);
  const [menuVehicle, setMenuVehicle] = useState<VehicleId>(() => loadSaveData().lastVehicle);
  const [menuTrack, setMenuTrack] = useState<TrackId>(() => loadSaveData().lastTrack);
  const [menuStage, setMenuStage] = useState<AdventureStageId>(() => {
    const s = loadSaveData();
    return isStageUnlocked(s.lastStage, s.adventureCompleted) ? s.lastStage : 'estufa';
  });

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [advHud, setAdvHud] = useState<AdventureHudSnapshot>(INITIAL_ADVENTURE_HUD);
  const [bubbleHud, setBubbleHud] = useState<BubbleHudSnapshot>(INITIAL_BUBBLE_HUD);
  const [defenseHud, setDefenseHud] = useState<DefenseHudSnapshot>(INITIAL_DEFENSE_HUD);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [touchOverride, setTouchOverride] = useState<boolean | null>(null);
  const [showCardsModal, setShowCardsModal] = useState(false);
  const [showChallengesModal, setShowChallengesModal] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installGuideReason, setInstallGuideReason] = useState<'install' | 'fullscreen'>('install');
  const [modalTab, setModalTab] = useState<'keyart' | 'bible' | 'concept'>('keyart');

  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const { isInstalled, isIOS, isOnline, hasNativePrompt, install } = usePWAInstall();

  const handleToggleFullscreen = useCallback(async () => {
    const result = await toggleFullscreen();
    if (result === 'fallback') {
      setInstallGuideReason('fullscreen');
      setShowInstallGuide(true);
    }
  }, [toggleFullscreen]);

  const handleInstallClick = useCallback(async () => {
    const outcome = await install();
    if (outcome === 'guide') {
      setInstallGuideReason('install');
      setShowInstallGuide(true);
    }
  }, [install]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(pointer: coarse)');
    const compute = () => {
      const coarse = Boolean(mq?.matches);
      const touchApi = 'ontouchstart' in window || (navigator.maxTouchPoints ?? 0) > 0;
      const narrow = window.innerWidth <= 900;
      setIsTouchDevice(coarse || touchApi || narrow);
    };
    compute();
    mq?.addEventListener?.('change', compute);
    window.addEventListener('resize', compute);
    return () => {
      mq?.removeEventListener?.('change', compute);
      window.removeEventListener('resize', compute);
    };
  }, []);

  const showTouchControls = touchOverride ?? isTouchDevice;

  useEffect(() => {
    advEngineRef.current?.setTouchMode(showTouchControls);
  }, [showTouchControls, activeExperience]);

  // Mount exactly one WebGL engine ONLY while playing Racing or Adventure.
  // The Cover screen stays instant, crisp, and battery-friendly on both mobile & web.
  useEffect(() => {
    if (activeExperience === 'cover') return;
    const el = mountRef.current;
    if (!el) return;

    if (activeExperience === 'racing') {
      const engine = new GreenhouseGameEngine(el, (snap) => {
        setHud(snap);
      });
      engineRef.current = engine;
      engine.launchRace({
        mode:
          menuMode === 'adventure' || menuMode === 'bubbles' || menuMode === 'defense'
            ? 'race'
            : menuMode,
        trackId: menuTrack,
        vehicleId: menuVehicle,
        characterId: menuCharacter,
      });
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    }

    if (activeExperience === 'bubbles') {
      const bub = new BubbleGameEngine(el, menuCharacter, (snap) => {
        setBubbleHud(snap);
      });
      bubbleEngineRef.current = bub;
      return () => {
        bub.dispose();
        bubbleEngineRef.current = null;
      };
    }

    if (activeExperience === 'defense') {
      const def = new CanyonDefenseEngine(el, menuCharacter, (snap) => {
        setDefenseHud(snap);
      });
      defenseEngineRef.current = def;
      return () => {
        def.dispose();
        defenseEngineRef.current = null;
      };
    }

    const adv = new AdventureGameEngine(
      el,
      menuCharacter,
      (snap) => {
        setAdvHud(snap);
      },
      menuStage,
    );
    advEngineRef.current = adv;
    adv.setTouchMode(showTouchControls);
    return () => {
      adv.dispose();
      advEngineRef.current = null;
    };
  }, [activeExperience, menuCharacter, menuMode, menuTrack, menuVehicle, menuStage]);

  const currentBestKey =
    menuMode === 'adventure' ? `adventure_${menuStage}` : `${menuTrack}_${menuMode}`;
  const savedBestTime =
    menuMode === 'bubbles' || menuMode === 'defense'
      ? undefined
      : saveSnapshot.bestTimes[currentBestKey];
  const challenges = evaluateChallenges(saveSnapshot);
  const doneChallenges = challenges.filter((c) => c.done).length;

  const handleToggleCoverMute = () => {
    const next = { ...saveSnapshot, muted: !saveSnapshot.muted };
    persistSaveData(next);
    setSaveSnapshot(next);
  };

  const handleSelectCharacter = (cid: CharacterId) => {
    setMenuCharacter(cid);
    const next = { ...saveSnapshot, lastCharacter: cid };
    persistSaveData(next);
    setSaveSnapshot(next);
  };

  const handleSelectVehicle = (vid: VehicleId) => {
    setMenuVehicle(vid);
    const next = { ...saveSnapshot, lastVehicle: vid };
    persistSaveData(next);
    setSaveSnapshot(next);
  };

  const handleSelectTrack = (tid: TrackId) => {
    setMenuTrack(tid);
    const next = { ...saveSnapshot, lastTrack: tid };
    persistSaveData(next);
    setSaveSnapshot(next);
  };

  const handleSelectStage = (sid: AdventureStageId) => {
    if (!isStageUnlocked(sid, saveSnapshot.adventureCompleted)) return;
    setMenuStage(sid);
    const next = { ...saveSnapshot, lastStage: sid };
    persistSaveData(next);
    setSaveSnapshot(next);
  };

  const handleNextAdventureStage = () => {
    const idx = ADVENTURE_STAGE_LIST.indexOf(advHud.stageId);
    const nextStageId = ADVENTURE_STAGE_LIST[idx + 1];
    if (!nextStageId) {
      returnToCover();
      return;
    }
    const freshSave = loadSaveData();
    const updated = { ...freshSave, lastStage: nextStageId };
    persistSaveData(updated);
    setSaveSnapshot(updated);
    setAdvHud({
      ...INITIAL_ADVENTURE_HUD,
      stageId: nextStageId,
      stageName: ADVENTURE_STAGES[nextStageId].name,
      stageOrder: ADVENTURE_STAGES[nextStageId].order,
      hasNextStage: idx + 1 < ADVENTURE_STAGE_LIST.length - 1,
      activeBrother: menuCharacter,
      muted: updated.muted,
    });
    setMenuStage(nextStageId);
  };

  const handlePrimaryPlay = () => {
    if (menuMode === 'adventure') {
      const stageSpec = ADVENTURE_STAGES[menuStage];
      setAdvHud({
        ...INITIAL_ADVENTURE_HUD,
        stageId: menuStage,
        stageName: stageSpec.name,
        stageOrder: stageSpec.order,
        hasNextStage: stageSpec.order < ADVENTURE_STAGE_LIST.length,
        activeBrother: menuCharacter,
        muted: saveSnapshot.muted,
      });
      setActiveExperience('adventure');
    } else if (menuMode === 'bubbles') {
      setBubbleHud({
        ...INITIAL_BUBBLE_HUD,
        characterId: menuCharacter,
        bestScore: saveSnapshot.bestBubbleScore,
        muted: saveSnapshot.muted,
      });
      setActiveExperience('bubbles');
    } else if (menuMode === 'defense') {
      setDefenseHud({
        ...INITIAL_DEFENSE_HUD,
        characterId: menuCharacter,
        bestWave: saveSnapshot.bestDefenseWave,
        muted: saveSnapshot.muted,
      });
      setActiveExperience('defense');
    } else {
      setHud({
        ...INITIAL_HUD,
        mode: menuMode,
        trackId: menuTrack,
        vehicleId: menuVehicle,
        characterId: menuCharacter,
        muted: saveSnapshot.muted,
      });
      setActiveExperience('racing');
    }
  };

  const returnToCover = () => {
    const latest = loadSaveData();
    setSaveSnapshot(latest);
    if (!isStageUnlocked(menuStage, latest.adventureCompleted)) {
      setMenuStage('estufa');
    }
    setActiveExperience('cover');
  };

  const handleTouch = useCallback(
    (
      key: 'throttle' | 'brake' | 'left' | 'right' | 'turbo' | 'jumpPressed',
      pressed: boolean,
    ) => {
      engineRef.current?.setTouchControl(key, pressed);
    },
    [],
  );

  const handleRaceSteer = useCallback((x: number) => {
    engineRef.current?.setTouchSteer(x);
  }, []);

  const handleAdvJoystick = useCallback((x: number, y: number) => {
    advEngineRef.current?.setMoveVector(x, y);
  }, []);

  const handleAdvJump = useCallback((pressed: boolean) => {
    advEngineRef.current?.setTouchControl('jumpPressed', pressed);
  }, []);

  const handleToggleTouchControls = useCallback(() => {
    setTouchOverride((prev) => !(prev ?? isTouchDevice));
  }, [isTouchDevice]);

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#162214] text-[#f7f4ec]">
      {/* Dedicated isolated WebGL canvas container (only populated during gameplay) */}
      <div
        ref={mountRef}
        className={`absolute inset-0 h-full w-full ${activeExperience === 'cover' ? 'hidden' : 'block'}`}
      />

      {/* ─── FULL-FRAME RESPONSIVE COVER SCREEN (OS IRMÃOS AVENTUREIROS) ─── */}
      {activeExperience === 'cover' && (
        <div className="relative flex h-dvh w-full flex-col overflow-hidden">
          {/* Ambient softly blurred backdrop so any screen aspect feels rich & edge-to-edge */}
          <img
            src={CHARACTER_BIBLE.keyArtUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-lg"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 38%, rgba(22,34,20,0.12) 0%, rgba(12,20,11,0.72) 100%)',
            }}
          />

          {/* Compact Top Bar with safe-area padding */}
          <header
            className="relative z-10 flex shrink-0 items-center justify-between gap-2 px-3 sm:px-6"
            style={{
              paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
              paddingBottom: '0.5rem',
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <h1
                className="truncate text-lg font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)] sm:text-2xl"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Mini Estufa
              </h1>
              {!isOnline && (
                <span
                  title="Sem internet — modo offline ativo"
                  className="flex h-6 items-center gap-1 rounded-md border border-amber-300/40 bg-amber-950/80 px-1.5 text-[10px] font-semibold text-amber-200"
                >
                  <WifiOff className="h-3 w-3" />
                  <span className="hidden sm:inline">Offline</span>
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => setShowChallengesModal(true)}
                aria-label="Desafios"
                className="flex h-8 items-center gap-1 rounded-lg border border-white/20 px-2 text-xs font-semibold text-[#f7f4ec] transition-colors hover:border-white/40 whitespace-nowrap sm:h-9 sm:gap-1.5 sm:px-2.5"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Medal className="h-3.5 w-3.5 text-[#facc15]" />
                <span className="hidden sm:inline">Desafios</span>
                <span className="font-mono text-[10px] tabular-nums text-[#fde68a] sm:text-[11px]">
                  {doneChallenges}/{challenges.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowCardsModal(true)}
                aria-label="Fichas"
                className="flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border border-white/20 text-xs font-semibold text-[#f7f4ec] transition-colors hover:border-white/40 whitespace-nowrap sm:h-9 sm:w-auto sm:px-2.5"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Users className="h-3.5 w-3.5 text-[#facc15]" />
                <span className="hidden sm:inline">Fichas</span>
              </button>
              <div
                className="hidden h-9 items-center gap-1.5 rounded-lg border border-white/20 px-2.5 text-xs font-semibold text-[#f7f4ec] whitespace-nowrap min-[460px]:flex"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Sprout className="h-3.5 w-3.5 text-[#facc15]" />
                <span className="font-mono tabular-nums">{saveSnapshot.totalSeeds}</span>
              </div>
              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  aria-label="Instalar aplicativo"
                  title="Instalar como app de tela cheia"
                  className="flex h-8 w-8 items-center justify-center gap-1.5 rounded-lg border border-[#4ade80]/55 text-xs font-semibold text-[#dcfce7] transition-colors hover:border-[#4ade80] whitespace-nowrap sm:h-9 sm:w-auto sm:px-2.5"
                  style={{ background: 'rgba(20, 52, 26, 0.9)' }}
                >
                  <Download className="h-3.5 w-3.5 text-[#4ade80]" />
                  <span className="hidden sm:inline">Instalar</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                title={isFullscreen ? 'Sair da tela cheia' : 'Jogar em tela cheia'}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors sm:h-9 sm:w-9 ${
                  isFullscreen
                    ? 'border-[#facc15]/60 text-[#facc15]'
                    : 'border-white/20 text-[#f7f4ec] hover:border-white/40'
                }`}
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleCoverMute}
                aria-label={saveSnapshot.muted ? 'Ativar som' : 'Silenciar'}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/20 text-[#f7f4ec] transition-colors hover:border-white/40 sm:h-9 sm:w-9"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                {saveSnapshot.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </header>

          {/* Hero Key Art — 100% uncropped on both portrait mobile AND widescreen web */}
          <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-3 py-1 sm:px-6 sm:py-2">
            <img
              src={CHARACTER_BIBLE.keyArtUrl}
              alt="Os Irmãos Aventureiros — Ryan e João"
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full rounded-2xl border border-white/20 object-contain shadow-[0_18px_50px_rgba(0,0,0,0.58)]"
            />
          </main>

          {/* Compact Responsive Bottom Dock (never overflows on mobile, sleek single row on web) */}
          <footer
            className="relative z-10 shrink-0 px-3 sm:px-6"
            style={{
              paddingTop: '0.5rem',
              paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
            }}
          >
            <div
              className="mx-auto w-full max-w-[1180px] max-h-[52dvh] overflow-y-auto rounded-2xl border border-white/15 p-3 shadow-[0_14px_38px_rgba(0,0,0,0.45)] sm:p-3.5"
              style={{ background: 'rgba(16, 25, 16, 0.92)' }}
            >
              {/* MOBILE / TABLET (< lg): ultra-compact grid, zero clipping */}
              <div className="flex flex-col gap-2.5 lg:hidden">
                {/* Mode selector */}
                <div className="grid grid-cols-5 gap-0.5 rounded-xl bg-black/30 p-1">
                  {(['race', 'time_trial', 'adventure', 'bubbles', 'defense'] as GameMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMenuMode(m)}
                      className={`rounded-lg py-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap sm:text-[11px] ${
                        menuMode === m
                          ? m === 'adventure'
                            ? 'bg-[#1f8f45] text-white'
                            : m === 'bubbles'
                              ? 'bg-[#0284c7] text-white'
                              : m === 'defense'
                                ? 'bg-[#b45309] text-white'
                                : 'bg-[#2e482c] text-white'
                          : 'text-[#b9ccb4]'
                      }`}
                    >
                      {m === 'race'
                        ? 'Corrida'
                        : m === 'time_trial'
                          ? 'Tempo'
                          : m === 'adventure'
                            ? 'Avent.'
                            : m === 'bubbles'
                              ? 'Bolhas'
                              : 'Defesa'}
                    </button>
                  ))}
                </div>

                {/* Brothers row */}
                <div className="grid grid-cols-2 gap-2">
                  {CHARACTER_LIST.map((cid) => {
                    const c = CHARACTER_SPECS[cid];
                    const active = menuCharacter === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => handleSelectCharacter(cid)}
                        className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition-colors ${
                          active ? 'bg-white/14 text-white' : 'border-white/10 bg-white/5 text-[#d4e0d0]'
                        }`}
                        style={{ borderColor: active ? c.color : undefined }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-8 w-8 shrink-0 rounded-md border border-white/15 bg-[#1e2b1d] bg-no-repeat"
                          style={{
                            backgroundImage: `url(${CHARACTER_BIBLE.keyArtUrl})`,
                            backgroundSize: c.portrait.size,
                            backgroundPosition: c.portrait.position,
                          }}
                        />
                        <span className="min-w-0 leading-tight">
                          <span className="block truncate text-xs font-bold">{c.name}</span>
                          <span className="block truncate text-[10px] text-[#b9ccb4]">
                            {c.powerShort}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Vehicle & Track OR Adventure Stages OR Bubbles Preview */}
                {menuMode === 'defense' ? (
                  <div className="flex flex-col items-center gap-1 rounded-xl border border-amber-300/25 bg-amber-950/35 px-3 py-2 text-center">
                    <p className="text-[11px] font-semibold text-amber-200">
                      Monte balistas, canhões e gelo para parar a horda no cânion!
                    </p>
                    <p className="text-[10px] text-[#cfe0cb]">
                      Melhor onda:{' '}
                      <span className="font-mono font-bold text-[#fde68a]">
                        {saveSnapshot.bestDefenseWave}/{DEFENSE_TOTAL_WAVES}
                      </span>
                      {' · '}
                      Toque nas bases para evoluir
                    </p>
                  </div>
                ) : menuMode === 'bubbles' ? (
                  <div className="flex flex-col items-center gap-1 rounded-xl border border-sky-300/20 bg-sky-950/35 px-3 py-2 text-center">
                    <p className="text-[11px] font-semibold text-sky-200">
                      Estoure as bolhas coloridas subindo e deslize o dedo para combos!
                    </p>
                    <p className="text-[10px] text-[#cfe0cb]">
                      Recorde:{' '}
                      <span className="font-mono font-bold text-[#fde68a]">
                        {saveSnapshot.bestBubbleScore} pts
                      </span>
                      {' · '}
                      Cor bônus vale 2× pontos
                    </p>
                  </div>
                ) : menuMode === 'adventure' ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/30 p-0.5">
                      {ADVENTURE_STAGE_LIST.map((sid) => {
                        const spec = ADVENTURE_STAGES[sid];
                        const unlocked = isStageUnlocked(sid, saveSnapshot.adventureCompleted);
                        const active = menuStage === sid;
                        const medal = saveSnapshot.medals[`adventure_${sid}`] ?? 'none';
                        return (
                          <button
                            key={sid}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectStage(sid)}
                            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-[#1f8f45] text-white'
                                : unlocked
                                  ? 'text-[#d4e0d0]'
                                  : 'text-[#73846f] opacity-70'
                            }`}
                          >
                            {!unlocked ? (
                              <Lock className="h-3 w-3 shrink-0" />
                            ) : medal !== 'none' ? (
                              <Medal
                                className="h-3 w-3 shrink-0"
                                style={{ color: MEDAL_COLOR[medal] }}
                              />
                            ) : null}
                            <span>{spec.shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="truncate text-center text-[11px] text-[#d9e7d5]">
                      {ADVENTURE_STAGES[menuStage].name} · {ADVENTURE_STAGES[menuStage].subtitle}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <div className="grid grid-cols-3 gap-1">
                      {VEHICLE_LIST.map((vid) => {
                        const spec = VEHICLE_SPECS[vid];
                        const active = menuVehicle === vid;
                        return (
                          <button
                            key={vid}
                            type="button"
                            onClick={() => handleSelectVehicle(vid)}
                            className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                              active
                                ? 'border-[#facc15] bg-white/12 text-white'
                                : 'border-white/10 bg-white/5 text-[#d4e0d0]'
                            }`}
                          >
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ background: spec.primaryColor }}
                            />
                            {spec.name.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-lg bg-black/30 p-0.5">
                      {TRACK_LIST.map((tid) => {
                        const active = menuTrack === tid;
                        const medal = saveSnapshot.medals[`${tid}_${menuMode}`] ?? 'none';
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => handleSelectTrack(tid)}
                            className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold whitespace-nowrap ${
                              active ? 'bg-[#2e482c] text-white' : 'text-[#b9ccb4]'
                            }`}
                          >
                            {medal !== 'none' && (
                              <Medal
                                className="h-2.5 w-2.5 shrink-0"
                                style={{ color: MEDAL_COLOR[medal] }}
                              />
                            )}
                            <span>{tid === 'orquidario' ? 'Orquíd.' : TRACK_SPECS[tid].shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Play Button */}
                <button
                  type="button"
                  onClick={handlePrimaryPlay}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] active:scale-[0.98]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Play className="h-4 w-4 fill-current" />
                  Jogar
                </button>

                {savedBestTime !== undefined && (
                  <p className="text-center font-mono text-[10px] tabular-nums text-[#fde68a]">
                    Recorde: {formatTimeMs(savedBestTime)}
                  </p>
                )}
              </div>

              {/* DESKTOP (lg+): sleek single horizontal row leaving maximum room for cover art */}
              <div className="hidden lg:flex lg:items-center lg:justify-between lg:gap-4">
                {/* Brothers */}
                <div className="flex items-center gap-1.5">
                  {CHARACTER_LIST.map((cid) => {
                    const c = CHARACTER_SPECS[cid];
                    const active = menuCharacter === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => handleSelectCharacter(cid)}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white/14 text-white'
                            : 'border-white/10 bg-white/5 text-[#d4e0d0] hover:border-white/30 hover:text-white'
                        }`}
                        style={{ borderColor: active ? c.color : undefined }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-8 w-8 shrink-0 rounded-md border border-white/15 bg-[#1e2b1d] bg-no-repeat"
                          style={{
                            backgroundImage: `url(${CHARACTER_BIBLE.keyArtUrl})`,
                            backgroundSize: c.portrait.size,
                            backgroundPosition: c.portrait.position,
                          }}
                        />
                        <span className="leading-tight">
                          <span className="block">{c.name}</span>
                          <span className="block text-[10px] font-normal text-[#b9ccb4]">
                            {c.powerShort}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Vehicle & Track OR Adventure Stages OR Bubbles Preview */}
                {menuMode === 'defense' ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-0.5 px-3 text-center">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-amber-200">Defesa do Cânion</span>
                      {(saveSnapshot.medals['defense'] ?? 'none') !== 'none' && (
                        <Medal
                          className="h-3.5 w-3.5"
                          style={{ color: MEDAL_COLOR[saveSnapshot.medals['defense'] ?? 'none'] }}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-[#d9e7d5]">
                      Balistas vs. horda e gigantes · Melhor onda:{' '}
                      <span className="font-mono font-bold text-[#fde68a]">
                        {saveSnapshot.bestDefenseWave}/{DEFENSE_TOTAL_WAVES}
                      </span>
                    </p>
                  </div>
                ) : menuMode === 'bubbles' ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-0.5 px-3 text-center">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-sky-200">Bolhas da Estufa</span>
                      {(saveSnapshot.medals['bubbles'] ?? 'none') !== 'none' && (
                        <Medal
                          className="h-3.5 w-3.5"
                          style={{ color: MEDAL_COLOR[saveSnapshot.medals['bubbles'] ?? 'none'] }}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-[#d9e7d5]">
                      Estoure cores subindo · Arraste para combos · Recorde:{' '}
                      <span className="font-mono font-bold text-[#fde68a]">
                        {saveSnapshot.bestBubbleScore} pts
                      </span>
                    </p>
                  </div>
                ) : menuMode === 'adventure' ? (
                  <div className="flex flex-1 flex-col items-center justify-center gap-1 px-2">
                    <div className="flex items-center gap-1 rounded-lg bg-black/30 p-1">
                      {ADVENTURE_STAGE_LIST.map((sid) => {
                        const spec = ADVENTURE_STAGES[sid];
                        const unlocked = isStageUnlocked(sid, saveSnapshot.adventureCompleted);
                        const active = menuStage === sid;
                        const medal = saveSnapshot.medals[`adventure_${sid}`] ?? 'none';
                        return (
                          <button
                            key={sid}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => handleSelectStage(sid)}
                            title={unlocked ? `${spec.name} (${spec.difficulty})` : 'Conclua a fase anterior para desbloquear'}
                            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#1f8f45] text-white'
                                : unlocked
                                  ? 'text-[#d4e0d0] hover:text-white'
                                  : 'cursor-not-allowed text-[#73846f] opacity-70'
                            }`}
                          >
                            {!unlocked ? (
                              <Lock className="h-3 w-3 shrink-0" />
                            ) : medal !== 'none' ? (
                              <Medal
                                className="h-3 w-3 shrink-0"
                                style={{ color: MEDAL_COLOR[medal] }}
                              />
                            ) : null}
                            <span>{spec.shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="truncate text-[11px] text-[#d9e7d5]">
                      <span className="font-semibold text-[#fde68a]">{ADVENTURE_STAGES[menuStage].name}</span>
                      {' · '}
                      {ADVENTURE_STAGES[menuStage].difficulty}
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1">
                      {VEHICLE_LIST.map((vid) => {
                        const spec = VEHICLE_SPECS[vid];
                        const active = menuVehicle === vid;
                        return (
                          <button
                            key={vid}
                            type="button"
                            onClick={() => handleSelectVehicle(vid)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active
                                ? 'border-[#facc15] bg-white/12 text-white'
                                : 'border-white/10 bg-white/5 text-[#d4e0d0] hover:border-white/30'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-white/40"
                              style={{ background: spec.primaryColor }}
                            />
                            {spec.name.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 rounded-lg bg-black/30 p-1">
                      {TRACK_LIST.map((tid) => {
                        const active = menuTrack === tid;
                        const medal = saveSnapshot.medals[`${tid}_${menuMode}`] ?? 'none';
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => handleSelectTrack(tid)}
                            className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              active ? 'bg-[#2e482c] text-white' : 'text-[#b9ccb4] hover:text-white'
                            }`}
                          >
                            {medal !== 'none' && (
                              <Medal
                                className="h-3 w-3 shrink-0"
                                style={{ color: MEDAL_COLOR[medal] }}
                              />
                            )}
                            <span>{TRACK_SPECS[tid].shortName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Mode + Play */}
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center gap-1 rounded-lg bg-black/30 p-1">
                    {(['race', 'time_trial', 'adventure', 'bubbles', 'defense'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMenuMode(m)}
                        className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          menuMode === m
                            ? m === 'adventure'
                              ? 'bg-[#1f8f45] text-white'
                              : m === 'bubbles'
                                ? 'bg-[#0284c7] text-white'
                                : m === 'defense'
                                  ? 'bg-[#b45309] text-white'
                                  : 'bg-[#2e482c] text-white'
                            : 'text-[#b9ccb4] hover:text-white'
                        }`}
                      >
                        {m === 'race'
                          ? 'Corrida'
                          : m === 'time_trial'
                            ? 'Tempo'
                            : m === 'adventure'
                              ? 'Aventura'
                              : m === 'bubbles'
                                ? 'Bolhas'
                                : 'Defesa'}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handlePrimaryPlay}
                    className="flex h-11 items-center gap-2 rounded-xl bg-[#f59e0b] px-6 text-sm font-bold text-[#1a1608] transition-transform hover:bg-[#fbbf24] active:scale-[0.97] whitespace-nowrap"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Jogar
                  </button>
                </div>
              </div>
            </div>
          </footer>
        </div>
      )}

      {/* ─── IN-GAME RACING HUD ─── */}
      {activeExperience === 'racing' && (hud.phase === 'countdown' || hud.phase === 'playing') && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between px-3 sm:px-5"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Top Row */}
          <div className="flex items-start justify-between gap-2">
            <div
              className="flex items-center gap-2.5 rounded-xl border border-white/15 px-3 py-2 sm:gap-4 sm:px-4 sm:py-2.5"
              style={{ background: 'rgba(16, 25, 16, 0.8)' }}
            >
              {hud.mode === 'race' && (
                <>
                  <div className="flex items-baseline gap-0.5">
                    <span className="font-mono text-xl font-extrabold leading-none tabular-nums text-[#facc15] sm:text-2xl">
                      {hud.position}º
                    </span>
                    <span className="text-[10px] font-medium text-[#b9ccb4] sm:text-xs">
                      /{hud.totalRacers}
                    </span>
                  </div>
                  <div className="h-5 w-px bg-white/15" />
                </>
              )}
              <div className="flex flex-col">
                <span className="text-[9px] font-medium text-[#b9ccb4] sm:text-[10px]">Volta</span>
                <span className="font-mono text-xs font-bold leading-tight tabular-nums text-white sm:text-sm">
                  {hud.lap}/{hud.totalLaps}
                </span>
              </div>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex flex-col">
                <span className="text-[9px] font-medium text-[#b9ccb4] sm:text-[10px]">Tempo</span>
                <span className="font-mono text-xs font-bold leading-tight tabular-nums text-white sm:text-sm">
                  {formatTimeMs(hud.raceTimeMs)}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
              <div
                className="hidden h-8 items-center gap-1 rounded-xl border border-white/15 px-2.5 text-xs font-semibold text-white min-[440px]:flex sm:h-9 sm:px-3"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Sprout className="h-3.5 w-3.5 text-[#facc15]" />
                <span className="font-mono tabular-nums">{hud.seeds}</span>
                {hud.combo > 1 && (
                  <span className="font-mono text-[10px] text-[#fde68a]">×{hud.combo}</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleToggleTouchControls}
                aria-label={showTouchControls ? 'Ocultar controles na tela' : 'Mostrar controles na tela'}
                title={showTouchControls ? 'Ocultar controles touch' : 'Mostrar controles touch'}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                  showTouchControls ? 'border-[#4ade80]/60 text-[#4ade80]' : 'border-white/15 text-[#eef6e9]'
                }`}
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Gamepad2 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCamera()}
                aria-label="Trocar câmera"
                title="Câmera (C)"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.respawnPlayer()}
                aria-label="Reposicionar"
                title="Reposicionar (R)"
                className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9]"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                  isFullscreen ? 'border-[#facc15]/60 text-[#facc15]' : 'border-white/15 text-[#eef6e9]'
                }`}
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar'}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(true)}
                aria-label="Pausar"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center Countdown / Callout */}
          <div className="relative flex flex-col items-center justify-center">
            {hud.phase === 'countdown' && hud.countdown > 0 && (
              <div
                className="font-extrabold text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
                style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(4rem, 14vw, 7.5rem)', lineHeight: 1 }}
              >
                {hud.countdown}
              </div>
            )}

            {hud.callout && (
              <div
                key={hud.callout.id}
                className="animate-callout absolute left-1/2 -top-20 whitespace-nowrap text-lg font-extrabold tracking-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] sm:text-2xl"
                style={{
                  fontFamily: 'var(--font-display)',
                  color:
                    hud.callout.tone === 'gold'
                      ? '#fde047'
                      : hud.callout.tone === 'green'
                        ? '#4ade80'
                        : hud.callout.tone === 'red'
                          ? '#fca5a5'
                          : '#93c5fd',
                }}
              >
                {hud.callout.text}
              </div>
            )}
          </div>

          {/* Bottom Row — analog steering & multi-touch pedals on mobile, clean hints on desktop */}
          <div className="flex items-end justify-between gap-2 sm:gap-4">
            {showTouchControls ? (
              <div className="pointer-events-auto flex flex-col items-start gap-2">
                {/* Compact Power Button above steering slider */}
                <TouchButton
                  onPressChange={(pressed) => {
                    if (pressed) engineRef.current?.activatePower();
                  }}
                  disabled={hud.powerCharge < 100 && !hud.powerActive}
                  ariaLabel="Ativar poder"
                  hapticMs={14}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold ${
                    hud.powerActive
                      ? 'border-[#fde047] bg-[#f59e0b]/90 text-[#1a1608]'
                      : hud.powerCharge >= 100
                        ? 'border-white/65 text-white ring-2 ring-[#facc15]/50'
                        : 'border-white/15 text-[#c7d7c2] opacity-85'
                  }`}
                  style={{
                    background:
                      hud.powerActive
                        ? undefined
                        : hud.powerCharge >= 100
                          ? CHARACTER_SPECS[hud.characterId].color
                          : 'rgba(16, 25, 16, 0.82)',
                  }}
                >
                  {hud.characterId === 'ryan' ? (
                    <Search className="h-3.5 w-3.5" />
                  ) : (
                    <Pencil className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {hud.powerActive
                      ? 'Ativo'
                      : `${CHARACTER_SPECS[hud.characterId].powerShort} ${hud.powerCharge}%`}
                  </span>
                </TouchButton>

                <VirtualJoystick
                  axisMode="x"
                  size={134}
                  knobSize={50}
                  accentColor={CHARACTER_SPECS[hud.characterId].color}
                  label="Volante analógico"
                  onChange={handleRaceSteer}
                />
              </div>
            ) : (
              <div
                className="hidden sm:flex items-center gap-2.5 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-medium text-[#d6e4d2]"
                style={{ background: 'rgba(16, 25, 16, 0.65)' }}
              >
                <span>WASD Dirigir</span>
                <span aria-hidden="true">·</span>
                <span>Espaço Pulo</span>
                <span aria-hidden="true">·</span>
                <span>Shift Turbo</span>
                <span aria-hidden="true">·</span>
                <span>Q Poder</span>
                <span aria-hidden="true">·</span>
                <span>C Câmera</span>
              </div>
            )}

            {/* Right Cluster */}
            <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-end sm:gap-3">
              {/* Compact Speedometer + Nitro */}
              <div
                className="min-w-[116px] rounded-xl border border-white/15 px-3 py-2 sm:min-w-[146px] sm:px-4 sm:py-2.5"
                style={{ background: 'rgba(16, 25, 16, 0.82)' }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-2xl font-bold leading-none tabular-nums sm:text-3xl ${
                      hud.isBoosting ? 'text-[#facc15]' : 'text-white'
                    }`}
                  >
                    {hud.speedKmh}
                  </span>
                  <span className="text-[10px] font-medium text-[#b9ccb4] sm:text-[11px]">km/h</span>
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <Flame
                    className={`h-3 w-3 shrink-0 ${
                      hud.isBoosting ? 'text-[#facc15]' : 'text-[#7fa377]'
                    }`}
                  />
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/12 sm:h-2">
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        width: `${hud.nitro}%`,
                        background: hud.isBoosting
                          ? 'linear-gradient(90deg, #f59e0b, #fde047)'
                          : 'linear-gradient(90deg, #16a34a, #4ade80)',
                      }}
                    />
                  </div>
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#c7d7c2] sm:text-[11px]">
                  <span>{SURFACE_LABELS[hud.surface]}</span>
                  {hud.isAirborne && <span className="font-semibold text-[#fde047]">No ar</span>}
                </div>
              </div>

              {!showTouchControls && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.activatePower()}
                  disabled={hud.powerCharge < 100 && !hud.powerActive}
                  className={`pointer-events-auto flex min-w-[84px] flex-col items-center justify-center rounded-xl border px-3 py-2 text-center transition-all ${
                    hud.powerActive
                      ? 'border-[#fde047] bg-[#f59e0b]/85 text-[#1a1608]'
                      : hud.powerCharge >= 100
                        ? 'border-white/55 text-white hover:scale-[1.04] active:scale-[0.97]'
                        : 'border-white/15 text-[#c7d7c2] opacity-85'
                  }`}
                  style={{
                    background:
                      hud.powerActive
                        ? undefined
                        : hud.powerCharge >= 100
                          ? CHARACTER_SPECS[hud.characterId].color
                          : 'rgba(16, 25, 16, 0.8)',
                  }}
                >
                  {hud.characterId === 'ryan' ? (
                    <Search className="h-4 w-4" />
                  ) : (
                    <Pencil className="h-4 w-4" />
                  )}
                  <span className="mt-1 text-[10px] font-bold leading-tight whitespace-nowrap">
                    {CHARACTER_SPECS[hud.characterId].powerShort} (Q)
                  </span>
                  <span className="font-mono text-[10px] tabular-nums opacity-90">
                    {hud.powerActive ? 'Ativo' : `${hud.powerCharge}%`}
                  </span>
                </button>
              )}

              {showTouchControls && (
                <div className="pointer-events-auto flex flex-col items-end gap-2">
                  <div className="flex items-center gap-2">
                    <TouchButton
                      onPressChange={(p) => handleTouch('brake', p)}
                      ariaLabel="Frear"
                      hapticMs={6}
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 text-white"
                      style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                    >
                      <ArrowDown className="h-5 w-5" />
                    </TouchButton>
                    <TouchButton
                      onPressChange={(p) => handleTouch('jumpPressed', p)}
                      ariaLabel="Pular"
                      hapticMs={10}
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-sky-300/50 text-sky-100"
                      style={{ background: 'rgba(14, 32, 48, 0.82)' }}
                    >
                      <ArrowUpFromLine className="h-4 w-4" />
                    </TouchButton>
                  </div>
                  <div className="flex items-end gap-2">
                    <TouchButton
                      onPressChange={(p) => handleTouch('turbo', p)}
                      ariaLabel="Turbo"
                      hapticMs={12}
                      className="flex h-12 w-12 items-center justify-center rounded-full border border-[#facc15]/60 text-[#facc15]"
                      style={{ background: 'rgba(34, 28, 10, 0.84)' }}
                    >
                      <Flame className="h-5 w-5" />
                    </TouchButton>
                    <TouchButton
                      onPressChange={(p) => handleTouch('throttle', p)}
                      ariaLabel="Acelerar"
                      hapticMs={6}
                      className="flex h-15 w-15 items-center justify-center rounded-full border-2 border-[#4ade80]/75 bg-[#16a34a]/88 text-white shadow-[0_6px_18px_rgba(0,0,0,0.4)]"
                    >
                      <ArrowUp className="h-7 w-7" />
                    </TouchButton>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY (RACING) */}
      {activeExperience === 'racing' && hud.phase === 'paused' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.6)' }}
        >
          <div
            className="max-h-[90dvh] w-full max-w-[340px] overflow-y-auto rounded-2xl border border-white/15 p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.45)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.95)' }}
          >
            <h2
              className="text-2xl font-bold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Corrida Pausada
            </h2>
            <p className="mt-1 text-xs text-[#b9ccb4]">
              {TRACK_SPECS[hud.trackId].name} · Volta {hud.lap}/{hud.totalLaps}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(false)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <Play className="h-4 w-4 fill-current" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="h-10 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Reiniciar corrida
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-10 rounded-xl text-sm font-medium text-[#b9ccb4] hover:text-white"
              >
                Voltar à capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINISH PODIUM OVERLAY (RACING) */}
      {activeExperience === 'racing' && hud.phase === 'finished' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.65)' }}
        >
          <div
            className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-white/15 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.5)] animate-fade-up sm:p-6"
            style={{ background: 'rgba(18, 28, 17, 0.96)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#b9ccb4]">
                  {TRACK_SPECS[hud.trackId].name}
                  {hud.isNewRecord ? ' · Novo recorde!' : ''}
                </p>
                <h2
                  className="mt-1 text-2xl font-extrabold text-white sm:text-3xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.mode === 'race'
                    ? hud.position === 1
                      ? '1º Lugar!'
                      : `${hud.position}º Lugar`
                    : 'Tempo Final'}
                </h2>
                {(() => {
                  const spec = TRACK_SPECS[hud.trackId];
                  const nextTarget = getNextMedalTarget(
                    hud.medal,
                    spec.goldTimeMs,
                    spec.silverTimeMs,
                    spec.bronzeTimeMs,
                  );
                  return (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      {hud.medal !== 'none' && (
                        <span
                          className="inline-flex items-center gap-1 font-bold"
                          style={{ color: MEDAL_COLOR[hud.medal] }}
                        >
                          <Medal className="h-3.5 w-3.5" />
                          Medalha de {MEDAL_LABEL[hud.medal]}
                        </span>
                      )}
                      {nextTarget && (
                        <span className="font-mono text-[11px] text-[#cfe0cb]">
                          Meta {nextTarget.label}: {formatTimeMs(nextTarget.timeMs)}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <Trophy
                className={`h-9 w-9 shrink-0 ${
                  hud.position === 1 || hud.medal === 'gold' || hud.isNewRecord
                    ? 'text-[#facc15]'
                    : 'text-[#9bb396]'
                }`}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-center">
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Total</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-white sm:text-base">
                  {formatTimeMs(hud.raceTimeMs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Melhor volta</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#fde68a] sm:text-base">
                  {hud.bestLapMs !== null ? formatTimeMs(hud.bestLapMs) : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Sementes</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#4ade80] sm:text-base">
                  +{hud.seeds}
                </div>
              </div>
            </div>

            {hud.mode === 'race' && hud.racerStandings.length > 0 && (
              <div className="mt-3.5 flex flex-col gap-1.5">
                {hud.racerStandings.map((r, i) => (
                  <div
                    key={r.name}
                    className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                      r.isPlayer ? 'bg-white/12 font-bold text-white' : 'bg-white/4 text-[#cfe0cb]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 font-mono tabular-nums text-[#facc15]">{i + 1}º</span>
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: r.color }}
                      />
                      <span>{r.name}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[#b9ccb4]">
                      {r.finishTimeMs !== null ? formatTimeMs(r.finishTimeMs) : 'Na pista'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startRace()}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <RotateCcw className="h-4 w-4" />
                Jogar novamente
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
              >
                Capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── ADVENTURE MODE HUD ─── */}
      {activeExperience === 'adventure' && advHud.phase === 'playing' && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between px-3 sm:px-5"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Top Row */}
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div
                className="flex items-center gap-2 rounded-xl border border-white/15 px-2.5 py-2 sm:gap-3.5 sm:px-4 sm:py-2.5"
                style={{ background: 'rgba(16, 25, 16, 0.82)' }}
              >
                <div className="flex items-center gap-1 text-[#d9e7d5]">
                  <Flag className="h-3.5 w-3.5 text-[#4ade80]" />
                  <span className="font-mono text-xs font-bold leading-none tabular-nums sm:text-sm">
                    F{advHud.stageOrder}
                  </span>
                </div>
                <div className="h-4 w-px bg-white/15" />
                <div className="flex items-center gap-1">
                  <KeyRound className="h-4 w-4 text-[#facc15]" />
                  <span className="font-mono text-sm font-bold leading-none tabular-nums text-white sm:text-base">
                    {advHud.keysCollected}/{advHud.totalKeys}
                  </span>
                </div>
                <div className="hidden h-4 w-px bg-white/15 sm:block" />
                <div className="hidden items-center gap-1 sm:flex">
                  <Sprout className="h-3.5 w-3.5 text-[#fde047]" />
                  <span className="font-mono text-xs font-bold leading-none tabular-nums text-white sm:text-sm">
                    {advHud.seedsCollected}/{advHud.totalSeeds}
                  </span>
                </div>
                <div className="h-4 w-px bg-white/15" />
                <div className="flex items-center gap-0.5" aria-label={`Vidas: ${advHud.lives}`}>
                  {Array.from({ length: advHud.maxLives }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                        i < advHud.lives
                          ? 'fill-[#ef4444] text-[#ef4444]'
                          : 'text-white/25'
                      }`}
                    />
                  ))}
                </div>
                <div className="hidden h-4 w-px bg-white/15 sm:block" />
                <span className="hidden font-mono text-xs font-bold leading-none tabular-nums text-[#eef6e9] sm:inline sm:text-sm">
                  {formatTimeMs(advHud.elapsedMs)}
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={handleToggleTouchControls}
                  aria-label={showTouchControls ? 'Ocultar controles na tela' : 'Mostrar controles na tela'}
                  title={showTouchControls ? 'Ocultar controles touch' : 'Mostrar controles touch'}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                    showTouchControls ? 'border-[#4ade80]/60 text-[#4ade80]' : 'border-white/15 text-[#eef6e9]'
                  }`}
                  style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                >
                  <Gamepad2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCardsModal(true)}
                  aria-label="Fichas dos personagens"
                  className="hidden h-8 items-center gap-1.5 rounded-xl border border-white/15 px-2.5 text-xs font-semibold text-[#eef6e9] min-[420px]:flex sm:h-9"
                  style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                >
                  <Users className="h-3.5 w-3.5 text-[#facc15]" />
                  <span className="hidden sm:inline">Fichas</span>
                </button>
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.restart()}
                  aria-label="Reiniciar aventura"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9]"
                  style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                  title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                    isFullscreen ? 'border-[#facc15]/60 text-[#facc15]' : 'border-white/15 text-[#eef6e9]'
                  }`}
                  style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.toggleMute()}
                  aria-label={advHud.muted ? 'Ativar som' : 'Silenciar'}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                  style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                >
                  {advHud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.setPaused(true)}
                  aria-label="Pausar"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                  style={{ background: 'rgba(16, 25, 16, 0.82)' }}
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex justify-center">
              <div
                className={`max-w-[92vw] rounded-lg border px-3 py-1 text-center text-[11px] font-medium sm:px-3.5 sm:py-1.5 sm:text-xs ${
                  advHud.villainState === 'chase'
                    ? 'border-red-400/60 text-red-100'
                    : advHud.villainState === 'stunned'
                      ? 'border-sky-300/55 text-sky-100'
                      : 'border-white/10 text-[#eef6e9]'
                }`}
                style={{
                  background:
                    advHud.villainState === 'chase'
                      ? 'rgba(84, 18, 22, 0.86)'
                      : advHud.villainState === 'stunned'
                        ? 'rgba(12, 58, 86, 0.84)'
                        : 'rgba(16, 25, 16, 0.74)',
                }}
              >
                {advHud.hint}
              </div>
            </div>
          </div>

          {/* Floating Event Callout */}
          <div className="relative flex flex-col items-center justify-center">
            {advHud.callout && (
              <div
                key={advHud.callout.id}
                className="animate-callout absolute left-1/2 -top-20 whitespace-nowrap text-lg font-extrabold tracking-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] sm:text-2xl"
                style={{
                  fontFamily: 'var(--font-display)',
                  color:
                    advHud.callout.tone === 'gold'
                      ? '#fde047'
                      : advHud.callout.tone === 'green'
                        ? '#4ade80'
                        : advHud.callout.tone === 'red'
                          ? '#fca5a5'
                          : '#93c5fd',
                }}
              >
                {advHud.callout.text}
              </div>
            )}
          </div>

          {/* Bottom Row — 360° analog VirtualJoystick + multi-touch action arc */}
          <div className="flex items-end justify-between gap-2 sm:gap-4">
            {showTouchControls ? (
              <div className="pointer-events-auto pb-1 pl-0.5">
                <VirtualJoystick
                  axisMode="xy"
                  size={132}
                  knobSize={52}
                  accentColor={CHARACTER_SPECS[advHud.activeBrother].color}
                  label={`Mover ${CHARACTER_SPECS[advHud.activeBrother].name}`}
                  onChange={handleAdvJoystick}
                />
              </div>
            ) : (
              <div
                className="hidden sm:flex items-center gap-2.5 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-medium text-[#d6e4d2]"
                style={{ background: 'rgba(16, 25, 16, 0.65)' }}
              >
                <span>WASD Mover</span>
                <span aria-hidden="true">·</span>
                <span>Espaço Pulo</span>
                <span aria-hidden="true">·</span>
                <span>Tab Trocar Irmão</span>
                <span aria-hidden="true">·</span>
                <span>Q Poder</span>
              </div>
            )}

            <div className="pointer-events-auto flex flex-col items-end gap-2 sm:flex-row sm:items-end sm:gap-2.5">
              {/* Brother Swap Button (instant TouchButton on touch, crisp button on desktop) */}
              <TouchButton
                onPressChange={(pressed) => {
                  if (pressed) advEngineRef.current?.swapBrother();
                }}
                ariaLabel="Trocar de irmão"
                hapticMs={12}
                className="flex items-center gap-2 rounded-xl border border-white/25 px-2.5 py-1.5 text-left hover:border-white/45 sm:py-2"
                style={{ background: 'rgba(16, 25, 16, 0.86)' }}
              >
                <div className="flex items-center -space-x-1.5">
                  {CHARACTER_LIST.map((cid) => {
                    const isActive = advHud.activeBrother === cid;
                    return (
                      <span
                        key={cid}
                        aria-hidden="true"
                        className={`h-7 w-7 shrink-0 rounded-md border-2 bg-[#1e2b1d] bg-no-repeat transition-transform sm:h-8 sm:w-8 ${
                          isActive ? 'z-10 scale-105' : 'scale-90 opacity-55'
                        }`}
                        style={{
                          backgroundImage: `url(${CHARACTER_BIBLE.keyArtUrl})`,
                          backgroundSize: CHARACTER_SPECS[cid].portrait.size,
                          backgroundPosition: CHARACTER_SPECS[cid].portrait.position,
                          borderColor: isActive ? CHARACTER_SPECS[cid].color : 'rgba(255,255,255,0.2)',
                        }}
                      />
                    );
                  })}
                </div>
                <span className="leading-tight">
                  <span className="block text-[11px] font-bold text-white sm:text-xs">
                    {CHARACTER_SPECS[advHud.activeBrother].name}
                  </span>
                  <span className="block text-[9px] text-[#b9ccb4] sm:text-[10px]">
                    {showTouchControls ? 'Trocar' : 'Trocar (Tab)'}
                  </span>
                </span>
              </TouchButton>

              <div className="flex items-end gap-2.5">
                {showTouchControls && (
                  <TouchButton
                    onPressChange={handleAdvJump}
                    ariaLabel="Pular"
                    hapticMs={10}
                    className="flex h-14 w-14 flex-col items-center justify-center rounded-full border-2 border-white/30 text-white shadow-[0_6px_16px_rgba(0,0,0,0.38)]"
                    style={{ background: 'rgba(16, 25, 16, 0.86)' }}
                  >
                    <ArrowUpFromLine className="h-5 w-5" />
                    <span className="mt-0.5 text-[9px] font-bold leading-none">Pular</span>
                  </TouchButton>
                )}

                <TouchButton
                  onPressChange={(pressed) => {
                    if (pressed) {
                      triggerHaptic(14);
                      advEngineRef.current?.useBrotherPower();
                    }
                  }}
                  ariaLabel={advHud.powerLabel}
                  hapticMs={0}
                  className={
                    showTouchControls
                      ? `flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 text-center shadow-[0_6px_20px_rgba(0,0,0,0.45)] ${
                          advHud.canUsePowerHere
                            ? 'border-[#facc15] text-white ring-2 ring-[#facc15]/65'
                            : 'border-white/30 text-[#eef6e9]'
                        }`
                      : `flex h-12 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap sm:h-[52px] sm:px-3.5 ${
                          advHud.canUsePowerHere
                            ? 'border-[#facc15] text-white ring-2 ring-[#facc15]/55'
                            : 'border-white/20 text-[#eef6e9] hover:border-white/40'
                        }`
                  }
                  style={{
                    background:
                      advHud.canUsePowerHere || showTouchControls
                        ? CHARACTER_SPECS[advHud.activeBrother].color
                        : 'rgba(16, 25, 16, 0.85)',
                    opacity: showTouchControls && !advHud.canUsePowerHere ? 0.88 : 1,
                  }}
                >
                  {advHud.activeBrother === 'ryan' ? (
                    <Search className={showTouchControls ? 'h-5 w-5 shrink-0' : 'h-4 w-4 shrink-0'} />
                  ) : (
                    <Pencil className={showTouchControls ? 'h-5 w-5 shrink-0' : 'h-4 w-4 shrink-0'} />
                  )}
                  <span
                    className={
                      showTouchControls
                        ? 'mt-0.5 text-[9px] font-bold leading-tight'
                        : ''
                    }
                  >
                    {showTouchControls
                      ? advHud.activeBrother === 'ryan'
                        ? 'Lupa'
                        : 'Giz'
                      : advHud.powerLabel}
                  </span>
                </TouchButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADVENTURE PAUSE OVERLAY */}
      {activeExperience === 'adventure' && advHud.phase === 'paused' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.6)' }}
        >
          <div
            className="max-h-[90dvh] w-full max-w-[340px] overflow-y-auto rounded-2xl border border-white/15 p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.45)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.95)' }}
          >
            <h2
              className="text-2xl font-bold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Aventura Pausada
            </h2>
            <p className="mt-1 text-xs text-[#b9ccb4]">
              {advHud.stageName} · Chaves {advHud.keysCollected}/{advHud.totalKeys} · Sementes {advHud.seedsCollected}/{advHud.totalSeeds}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => advEngineRef.current?.setPaused(false)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <Play className="h-4 w-4 fill-current" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => advEngineRef.current?.restart()}
                className="h-10 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Reiniciar aventura
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-10 rounded-xl text-sm font-medium text-[#b9ccb4] hover:text-white"
              >
                Voltar à capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADVENTURE VICTORY OVERLAY */}
      {activeExperience === 'adventure' && advHud.phase === 'victory' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.65)' }}
        >
          <div
            className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-white/15 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.5)] animate-fade-up sm:p-6"
            style={{ background: 'rgba(18, 28, 17, 0.96)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#b9ccb4]">
                  Fase {advHud.stageOrder} · {advHud.stageName}
                  {advHud.isNewRecord ? ' · Novo recorde!' : ''}
                </p>
                <h2
                  className="mt-1 text-2xl font-extrabold text-white sm:text-3xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Tesouro Descoberto!
                </h2>
                {(() => {
                  const spec = ADVENTURE_STAGES[advHud.stageId];
                  const nextTarget = getNextMedalTarget(
                    advHud.medal,
                    spec.goldTimeMs,
                    spec.silverTimeMs,
                    spec.bronzeTimeMs,
                  );
                  return (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      {advHud.medal !== 'none' && (
                        <span
                          className="inline-flex items-center gap-1 font-bold"
                          style={{ color: MEDAL_COLOR[advHud.medal] }}
                        >
                          <Medal className="h-3.5 w-3.5" />
                          Medalha de {MEDAL_LABEL[advHud.medal]}
                        </span>
                      )}
                      {nextTarget && (
                        <span className="font-mono text-[11px] text-[#cfe0cb]">
                          Meta {nextTarget.label}: {formatTimeMs(nextTarget.timeMs)}
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
              <Trophy className="h-9 w-9 shrink-0 text-[#facc15]" />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-center">
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Tempo</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-white sm:text-base">
                  {formatTimeMs(advHud.elapsedMs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Chaves</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#fde68a] sm:text-base">
                  {advHud.keysCollected}/{advHud.totalKeys}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Sementes</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#4ade80] sm:text-base">
                  {advHud.seedsCollected}/{advHud.totalSeeds}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#cfe0cb]">
              <span>Pistas da Lupa: {advHud.cluesFound}/{advHud.totalClues}</span>
              <span aria-hidden="true">·</span>
              <span>Passagens de Giz: {advHud.bridgesBuilt}/{advHud.totalBridges}</span>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {advHud.hasNextStage ? (
                <>
                  <button
                    type="button"
                    onClick={handleNextAdventureStage}
                    className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] px-4 text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Próxima fase
                  </button>
                  <button
                    type="button"
                    onClick={() => advEngineRef.current?.restart()}
                    className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-sm font-semibold text-white hover:bg-white/10"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Repetir
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.restart()}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Jogar novamente
                </button>
              )}
              <button
                type="button"
                onClick={returnToCover}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
              >
                Capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADVENTURE GAME OVER OVERLAY */}
      {activeExperience === 'adventure' && advHud.phase === 'gameover' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.72)' }}
        >
          <div
            className="max-h-[90dvh] w-full max-w-[380px] overflow-y-auto rounded-2xl border border-red-400/30 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.55)] animate-fade-up"
            style={{ background: 'rgba(24, 18, 22, 0.96)' }}
          >
            <p className="text-xs font-semibold text-red-300">
              Fase {advHud.stageOrder} · {advHud.stageName}
            </p>
            <h2
              className="mt-1 text-2xl font-extrabold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Pego pelo {advHud.villainName}!
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#e6d5dc]">
              Use a <strong className="text-[#fde047]">Lupa do Ryan</strong> ou o{' '}
              <strong className="text-[#4ade80]">Giz do João</strong> perto dele para atordoá-lo e escapar com as chaves!
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 border-y border-white/10 py-3">
              <div>
                <div className="text-[11px] text-[#c7b3bc]">Chaves</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#fde68a]">
                  {advHud.keysCollected}/{advHud.totalKeys}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#c7b3bc]">Sementes</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#4ade80]">
                  {advHud.seedsCollected}/{advHud.totalSeeds}
                </div>
              </div>
            </div>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => advEngineRef.current?.restart()}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <RotateCcw className="h-4 w-4" />
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
              >
                Capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── BUBBLES MODE HUD ─── */}
      {activeExperience === 'bubbles' && bubbleHud.phase === 'playing' && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between px-3 sm:px-5"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Top Row */}
          <div className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div
                className="flex items-center gap-2 rounded-xl border border-white/15 px-2.5 py-2 sm:gap-3.5 sm:px-3.5"
                style={{ background: 'rgba(16, 25, 16, 0.84)' }}
              >
                <div className="flex flex-col leading-none">
                  <span className="text-[9px] font-medium text-[#b9ccb4]">Pontos</span>
                  <span className="font-mono text-base font-extrabold tabular-nums text-white sm:text-xl">
                    {bubbleHud.score}
                  </span>
                </div>
                <div className="h-5 w-px bg-white/15" />
                <div className="flex items-center gap-0.5" aria-label={`Vidas: ${bubbleHud.lives}`}>
                  {Array.from({ length: bubbleHud.maxLives }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${
                        i < bubbleHud.lives
                          ? 'fill-[#ef4444] text-[#ef4444]'
                          : 'text-white/25'
                      }`}
                    />
                  ))}
                </div>
                <div className="hidden h-5 w-px bg-white/15 sm:block" />
                <span className="hidden font-mono text-xs font-bold tabular-nums text-[#fde68a] sm:inline">
                  N{bubbleHud.level}
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
                <div
                  className="flex h-8 items-center gap-1 rounded-xl border border-white/15 px-2 text-xs font-semibold text-white sm:h-9 sm:px-2.5"
                  style={{ background: 'rgba(16, 25, 16, 0.84)' }}
                >
                  <Sprout className="h-3.5 w-3.5 text-[#facc15]" />
                  <span className="font-mono tabular-nums">{bubbleHud.seedsEarned}</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                  title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                    isFullscreen ? 'border-[#facc15]/60 text-[#facc15]' : 'border-white/15 text-[#eef6e9]'
                  }`}
                  style={{ background: 'rgba(16, 25, 16, 0.84)' }}
                >
                  {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => bubbleEngineRef.current?.toggleMute()}
                  aria-label={bubbleHud.muted ? 'Ativar som' : 'Silenciar'}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                  style={{ background: 'rgba(16, 25, 16, 0.84)' }}
                >
                  {bubbleHud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => bubbleEngineRef.current?.setPaused(true)}
                  aria-label="Pausar"
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] sm:h-9 sm:w-9"
                  style={{ background: 'rgba(16, 25, 16, 0.84)' }}
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Target Bonus Color indicator + Freeze badge */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <div
                className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5"
                style={{ background: 'rgba(16, 25, 16, 0.84)' }}
              >
                <span
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 rounded-full border-2 border-white/80 shadow-inner"
                  style={{
                    background: `radial-gradient(circle at 32% 30%, ${BUBBLE_COLORS[bubbleHud.targetColor].highlight}, ${BUBBLE_COLORS[bubbleHud.targetColor].fill} 62%, ${BUBBLE_COLORS[bubbleHud.targetColor].dark})`,
                  }}
                />
                <span className="text-[11px] font-bold text-white sm:text-xs">
                  Bônus 2×: {BUBBLE_COLORS[bubbleHud.targetColor].name}
                </span>
                <span className="font-mono text-[10px] font-semibold tabular-nums text-[#fde68a]">
                  {bubbleHud.targetProgress}/{bubbleHud.targetGoal}
                </span>
              </div>

              {bubbleHud.freezeRemaining > 0 && (
                <div
                  className="flex items-center gap-1 rounded-xl border border-sky-300/60 px-2.5 py-1.5 text-[11px] font-bold text-sky-100"
                  style={{ background: 'rgba(12, 74, 110, 0.85)' }}
                >
                  <Snowflake className="h-3.5 w-3.5" />
                  <span className="font-mono tabular-nums">
                    {bubbleHud.freezeRemaining.toFixed(1)}s
                  </span>
                </div>
              )}

              {bubbleHud.combo >= 3 && (
                <div
                  className="rounded-xl border border-[#facc15]/60 px-2.5 py-1.5 font-mono text-[11px] font-bold tabular-nums text-[#fde047]"
                  style={{ background: 'rgba(42, 32, 10, 0.84)' }}
                >
                  Combo {bubbleHud.combo}×
                </div>
              )}
            </div>
          </div>

          {/* Center Callout */}
          <div className="relative flex flex-col items-center justify-center">
            {bubbleHud.callout && (
              <div
                key={bubbleHud.callout.id}
                className="animate-callout absolute left-1/2 -top-16 whitespace-nowrap text-lg font-extrabold tracking-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] sm:text-2xl"
                style={{
                  fontFamily: 'var(--font-display)',
                  color:
                    bubbleHud.callout.tone === 'gold'
                      ? '#fde047'
                      : bubbleHud.callout.tone === 'green'
                        ? '#4ade80'
                        : bubbleHud.callout.tone === 'red'
                          ? '#fca5a5'
                          : '#93c5fd',
                }}
              >
                {bubbleHud.callout.text}
              </div>
            )}
          </div>

          {/* Bottom Row: Compact tip + Brother Power Button */}
          <div className="flex items-end justify-between gap-2">
            <div
              className="rounded-lg border border-white/15 px-2.5 py-1 text-[10px] font-medium text-[#e4f0e0] sm:px-3 sm:py-1.5 sm:text-[11px]"
              style={{ background: 'rgba(16, 25, 16, 0.72)' }}
            >
              {showTouchControls
                ? 'Toque ou arraste para estourar bolhas!'
                : 'Clique ou arraste nas bolhas · Espaço/Q Poder'}
            </div>

            <TouchButton
              onPressChange={(pressed) => {
                if (pressed) bubbleEngineRef.current?.activatePower();
              }}
              disabled={bubbleHud.powerCharge < 100}
              ariaLabel="Ativar poder nas bolhas"
              hapticMs={14}
              className={`pointer-events-auto flex h-14 min-w-[74px] flex-col items-center justify-center rounded-2xl border-2 px-3 text-center shadow-[0_6px_18px_rgba(0,0,0,0.4)] ${
                bubbleHud.powerCharge >= 100
                  ? 'border-[#facc15] text-white ring-2 ring-[#facc15]/60'
                  : 'border-white/20 text-[#d4e0d0] opacity-85'
              }`}
              style={{
                background:
                  bubbleHud.powerCharge >= 100
                    ? CHARACTER_SPECS[bubbleHud.characterId].color
                    : 'rgba(16, 25, 16, 0.85)',
              }}
            >
              {bubbleHud.characterId === 'ryan' ? (
                <Search className="h-4 w-4" />
              ) : (
                <Pencil className="h-4 w-4" />
              )}
              <span className="mt-0.5 text-[10px] font-bold leading-none">
                {bubbleHud.characterId === 'ryan' ? 'Lupa' : 'Giz'}
              </span>
              <span className="font-mono text-[9px] tabular-nums opacity-90">
                {bubbleHud.powerCharge >= 100 ? 'Pronto!' : `${bubbleHud.powerCharge}%`}
              </span>
            </TouchButton>
          </div>
        </div>
      )}

      {/* BUBBLES PAUSE OVERLAY */}
      {activeExperience === 'bubbles' && bubbleHud.phase === 'paused' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.6)' }}
        >
          <div
            className="max-h-[90dvh] w-full max-w-[340px] overflow-y-auto rounded-2xl border border-white/15 p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.45)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.95)' }}
          >
            <h2
              className="text-2xl font-bold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Bolhas Pausadas
            </h2>
            <p className="mt-1 text-xs text-[#b9ccb4]">
              {bubbleHud.score} pontos · Nível {bubbleHud.level} · {bubbleHud.popped} estouradas
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => bubbleEngineRef.current?.setPaused(false)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <Play className="h-4 w-4 fill-current" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => bubbleEngineRef.current?.restart()}
                className="h-10 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Reiniciar bolhas
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-10 rounded-xl text-sm font-medium text-[#b9ccb4] hover:text-white"
              >
                Voltar à capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BUBBLES GAME OVER OVERLAY */}
      {activeExperience === 'bubbles' && bubbleHud.phase === 'gameover' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.65)' }}
        >
          <div
            className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-white/15 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.5)] animate-fade-up sm:p-6"
            style={{ background: 'rgba(18, 28, 17, 0.96)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#b9ccb4]">
                  Bolhas da Estufa
                  {bubbleHud.isNewRecord ? ' · Novo recorde!' : ''}
                </p>
                <h2
                  className="mt-1 text-2xl font-extrabold text-white sm:text-3xl"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {bubbleHud.score} pontos
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                  {bubbleHud.medal !== 'none' && (
                    <span
                      className="inline-flex items-center gap-1 font-bold"
                      style={{ color: MEDAL_COLOR[bubbleHud.medal] }}
                    >
                      <Medal className="h-3.5 w-3.5" />
                      Medalha de {MEDAL_LABEL[bubbleHud.medal]}
                    </span>
                  )}
                  {bubbleHud.medal !== 'gold' && (
                    <span className="font-mono text-[11px] text-[#cfe0cb]">
                      Meta{' '}
                      {bubbleHud.medal === 'silver'
                        ? `Ouro: ${BUBBLE_MEDAL_TARGETS.gold}`
                        : bubbleHud.medal === 'bronze'
                          ? `Prata: ${BUBBLE_MEDAL_TARGETS.silver}`
                          : `Bronze: ${BUBBLE_MEDAL_TARGETS.bronze}`}
                    </span>
                  )}
                </div>
              </div>
              <Trophy
                className={`h-9 w-9 shrink-0 ${
                  bubbleHud.medal === 'gold' || bubbleHud.isNewRecord
                    ? 'text-[#facc15]'
                    : 'text-[#9bb396]'
                }`}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-center">
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Recorde</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-white sm:text-base">
                  {bubbleHud.bestScore}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Combo máx.</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#fde68a] sm:text-base">
                  {bubbleHud.maxCombo}×
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Sementes</div>
                <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#4ade80] sm:text-base">
                  +{bubbleHud.seedsEarned}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-center gap-3 text-xs text-[#cfe0cb]">
              <span>Estouradas: {bubbleHud.popped}</span>
              <span aria-hidden="true">·</span>
              <span>Nível alcançado: {bubbleHud.level}</span>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => bubbleEngineRef.current?.restart()}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <RotateCcw className="h-4 w-4" />
                Jogar novamente
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
              >
                Capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── CANYON DEFENSE MODE HUD ─── */}
      {activeExperience === 'defense' && defenseHud.phase === 'playing' && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between px-3 sm:px-5"
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
          }}
        >
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-2">
            <div
              className="flex items-center gap-2 rounded-xl border border-amber-300/25 px-2.5 py-2 sm:gap-3 sm:px-3.5"
              style={{ background: 'rgba(28, 18, 10, 0.86)' }}
            >
              <div className="flex flex-col leading-none">
                <span className="text-[9px] font-medium text-amber-200/80">Onda</span>
                <span className="font-mono text-sm font-extrabold tabular-nums text-white sm:text-base">
                  {defenseHud.wave}/{defenseHud.totalWaves}
                </span>
              </div>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex items-center gap-1">
                <Shield className="h-3.5 w-3.5 text-[#ef4444]" />
                <span className="font-mono text-sm font-bold tabular-nums text-white">
                  {defenseHud.lives}
                </span>
              </div>
              <div className="h-5 w-px bg-white/15" />
              <div className="flex items-center gap-1">
                <Coins className="h-4 w-4 text-[#fde047]" />
                <span className="font-mono text-sm font-extrabold tabular-nums text-[#fde047] sm:text-base">
                  {defenseHud.gold}
                </span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                onClick={() => defenseEngineRef.current?.toggleSpeed()}
                aria-label="Alternar velocidade"
                title="Velocidade"
                className={`flex h-8 items-center gap-1 rounded-xl border px-2 text-xs font-bold sm:h-9 sm:px-2.5 ${
                  defenseHud.speedMultiplier === 2
                    ? 'border-[#facc15]/70 text-[#fde047]'
                    : 'border-white/20 text-[#f5efe6]'
                }`}
                style={{ background: 'rgba(28, 18, 10, 0.86)' }}
              >
                <FastForward className="h-3.5 w-3.5" />
                <span>{defenseHud.speedMultiplier}×</span>
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className={`flex h-8 w-8 items-center justify-center rounded-xl border sm:h-9 sm:w-9 ${
                  isFullscreen ? 'border-[#facc15]/60 text-[#facc15]' : 'border-white/20 text-[#f5efe6]'
                }`}
                style={{ background: 'rgba(28, 18, 10, 0.86)' }}
              >
                {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => defenseEngineRef.current?.toggleMute()}
                aria-label={defenseHud.muted ? 'Ativar som' : 'Silenciar'}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 text-[#f5efe6] sm:h-9 sm:w-9"
                style={{ background: 'rgba(28, 18, 10, 0.86)' }}
              >
                {defenseHud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => defenseEngineRef.current?.setPaused(true)}
                aria-label="Pausar"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 text-[#f5efe6] sm:h-9 sm:w-9"
                style={{ background: 'rgba(28, 18, 10, 0.86)' }}
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center Callout */}
          <div className="relative flex flex-col items-center justify-center">
            {defenseHud.callout && (
              <div
                key={defenseHud.callout.id}
                className="animate-callout absolute left-1/2 -top-16 whitespace-nowrap text-base font-extrabold tracking-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.8)] sm:text-2xl"
                style={{
                  fontFamily: 'var(--font-display)',
                  color:
                    defenseHud.callout.tone === 'gold'
                      ? '#fde047'
                      : defenseHud.callout.tone === 'green'
                        ? '#4ade80'
                        : defenseHud.callout.tone === 'red'
                          ? '#fca5a5'
                          : '#93c5fd',
                }}
              >
                {defenseHud.callout.text}
              </div>
            )}
          </div>

          {/* Bottom Bar: Build/Upgrade panel when pad selected + Wave Rush + Hero Power */}
          <div className="flex items-end justify-between gap-2">
            <div className="pointer-events-auto min-w-0 flex-1">
              {defenseHud.selectedPad ? (
                defenseHud.selectedPad.turretType === null ? (
                  <div
                    className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-2xl border border-amber-300/35 p-1.5"
                    style={{ background: 'rgba(24, 15, 9, 0.94)' }}
                  >
                    {(['ballista', 'mortar', 'frost'] as DefenseTurretType[]).map((tid) => {
                      const spec = DEFENSE_TURRETS[tid];
                      const affordable = defenseHud.gold >= spec.buildCost;
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => defenseEngineRef.current?.buildOnSelected(tid)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                            affordable
                              ? 'border-white/25 bg-white/10 text-white active:scale-[0.97]'
                              : 'border-white/10 bg-white/5 text-white/45'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ background: spec.color }}
                          />
                          <span className="leading-tight">
                            <span className="block text-[11px] font-bold">{spec.shortName}</span>
                            <span className="block font-mono text-[10px] text-[#fde047]">
                              {spec.buildCost} ouro
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => defenseEngineRef.current?.clearSelection()}
                      aria-label="Fechar painel"
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white/80"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div
                    className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300/35 px-3 py-2"
                    style={{ background: 'rgba(24, 15, 9, 0.94)' }}
                  >
                    <div className="leading-tight">
                      <div className="text-xs font-bold text-white">
                        {DEFENSE_TURRETS[defenseHud.selectedPad.turretType].shortName} · Nv.
                        {defenseHud.selectedPad.level}
                      </div>
                      <div className="text-[10px] text-amber-200/80">
                        {DEFENSE_TURRETS[defenseHud.selectedPad.turretType].desc}
                      </div>
                    </div>
                    {defenseHud.selectedPad.upgradeCost !== null ? (
                      <button
                        type="button"
                        onClick={() => defenseEngineRef.current?.upgradeSelected()}
                        className={`flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold ${
                          defenseHud.gold >= defenseHud.selectedPad.upgradeCost
                            ? 'bg-[#f59e0b] text-[#1a1608]'
                            : 'bg-white/10 text-white/45'
                        }`}
                      >
                        <TrendingUp className="h-3.5 w-3.5" />
                        <span>Evoluir {defenseHud.selectedPad.upgradeCost}</span>
                      </button>
                    ) : (
                      <span className="rounded-lg bg-amber-400/20 px-2 py-1 text-[10px] font-bold text-[#fde047]">
                        Máx.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => defenseEngineRef.current?.sellSelected()}
                      className="flex h-9 items-center gap-1 rounded-xl border border-red-400/35 bg-red-950/50 px-2.5 text-[11px] font-semibold text-red-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>+{defenseHud.selectedPad.sellRefund}</span>
                    </button>
                  </div>
                )
              ) : !defenseHud.waveActive && defenseHud.wave < defenseHud.totalWaves ? (
                <button
                  type="button"
                  onClick={() => defenseEngineRef.current?.callNextWaveNow()}
                  className="flex h-10 items-center gap-1.5 rounded-xl bg-[#f59e0b] px-3.5 text-xs font-extrabold text-[#1a1608] shadow-[0_6px_16px_rgba(0,0,0,0.4)]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>
                    Onda {defenseHud.wave + 1} ({Math.ceil(defenseHud.nextWaveIn)}s) +15
                  </span>
                </button>
              ) : (
                <div
                  className="inline-flex rounded-lg border border-white/15 px-2.5 py-1.5 text-[10px] font-medium text-[#f1e5d3] sm:text-[11px]"
                  style={{ background: 'rgba(24, 15, 9, 0.78)' }}
                >
                  Toque em uma base de pedra para construir ou evoluir
                </div>
              )}
            </div>

            <TouchButton
              onPressChange={(pressed) => {
                if (pressed) defenseEngineRef.current?.activatePower();
              }}
              disabled={defenseHud.powerCharge < 100}
              ariaLabel="Ativar poder"
              hapticMs={14}
              className={`pointer-events-auto flex h-14 min-w-[74px] shrink-0 flex-col items-center justify-center rounded-2xl border-2 px-3 text-center shadow-[0_6px_18px_rgba(0,0,0,0.42)] ${
                defenseHud.powerActive
                  ? 'border-[#fde047] text-[#1a1608]'
                  : defenseHud.powerCharge >= 100
                    ? 'border-[#facc15] text-white ring-2 ring-[#facc15]/60'
                    : 'border-white/20 text-[#e4d5c0] opacity-85'
              }`}
              style={{
                background: defenseHud.powerActive
                  ? '#facc15'
                  : defenseHud.powerCharge >= 100
                    ? CHARACTER_SPECS[defenseHud.characterId].color
                    : 'rgba(28, 18, 10, 0.88)',
              }}
            >
              {defenseHud.characterId === 'ryan' ? (
                <Search className="h-4 w-4" />
              ) : (
                <Pencil className="h-4 w-4" />
              )}
              <span className="mt-0.5 text-[10px] font-bold leading-none">
                {defenseHud.characterId === 'ryan' ? 'Lupa' : 'Giz'}
              </span>
              <span className="font-mono text-[9px] tabular-nums opacity-90">
                {defenseHud.powerActive
                  ? 'Ativo!'
                  : defenseHud.powerCharge >= 100
                    ? 'Pronto!'
                    : `${defenseHud.powerCharge}%`}
              </span>
            </TouchButton>
          </div>
        </div>
      )}

      {/* CANYON DEFENSE PAUSE OVERLAY */}
      {activeExperience === 'defense' && defenseHud.phase === 'paused' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 14, 8, 0.65)' }}
        >
          <div
            className="max-h-[90dvh] w-full max-w-[340px] overflow-y-auto rounded-2xl border border-amber-300/25 p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.48)] animate-fade-up"
            style={{ background: 'rgba(26, 18, 12, 0.96)' }}
          >
            <h2
              className="text-2xl font-bold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Defesa Pausada
            </h2>
            <p className="mt-1 text-xs text-amber-100/75">
              Onda {defenseHud.wave}/{defenseHud.totalWaves} · {defenseHud.kills} derrotados ·{' '}
              {defenseHud.gold} ouro
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => defenseEngineRef.current?.setPaused(false)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <Play className="h-4 w-4 fill-current" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => defenseEngineRef.current?.restart()}
                className="h-10 rounded-xl border border-white/15 bg-white/5 text-sm font-semibold text-white hover:bg-white/10"
              >
                Reiniciar batalha
              </button>
              <button
                type="button"
                onClick={returnToCover}
                className="h-10 rounded-xl text-sm font-medium text-amber-100/75 hover:text-white"
              >
                Voltar à capa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANYON DEFENSE VICTORY / GAMEOVER OVERLAY */}
      {activeExperience === 'defense' &&
        (defenseHud.phase === 'victory' || defenseHud.phase === 'gameover') && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center p-4"
            style={{ background: 'rgba(10, 12, 8, 0.72)' }}
          >
            <div
              className="max-h-[92dvh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-amber-300/30 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.55)] animate-fade-up sm:p-6"
              style={{ background: 'rgba(26, 18, 12, 0.97)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-amber-200/80">
                    Defesa do Cânion
                    {defenseHud.isNewRecord ? ' · Novo recorde!' : ''}
                  </p>
                  <h2
                    className="mt-1 text-2xl font-extrabold text-white sm:text-3xl"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {defenseHud.phase === 'victory'
                      ? 'Cânion Protegido!'
                      : `Onda ${defenseHud.wave}`}
                  </h2>
                  {defenseHud.medal !== 'none' && (
                    <span
                      className="mt-1 inline-flex items-center gap-1 text-xs font-bold"
                      style={{ color: MEDAL_COLOR[defenseHud.medal] }}
                    >
                      <Medal className="h-3.5 w-3.5" />
                      Medalha de {MEDAL_LABEL[defenseHud.medal]}
                    </span>
                  )}
                </div>
                <Trophy
                  className={`h-9 w-9 shrink-0 ${
                    defenseHud.phase === 'victory' || defenseHud.medal !== 'none'
                      ? 'text-[#facc15]'
                      : 'text-[#9a8670]'
                  }`}
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 border-y border-white/10 py-3 text-center">
                <div>
                  <div className="text-[11px] text-amber-100/70">Recorde</div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-white sm:text-base">
                    Onda {defenseHud.bestWave}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-amber-100/70">Derrotados</div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#fde68a] sm:text-base">
                    {defenseHud.kills}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-amber-100/70">Sementes</div>
                  <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-[#4ade80] sm:text-base">
                    +{defenseHud.seedsEarned}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => defenseEngineRef.current?.restart()}
                  className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
                >
                  <RotateCcw className="h-4 w-4" />
                  Jogar novamente
                </button>
                <button
                  type="button"
                  onClick={returnToCover}
                  className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
                >
                  Capa
                </button>
              </div>
            </div>
          </div>
        )}

      {/* CHARACTERS GALLERY MODAL */}
      {showCardsModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
          style={{ background: 'rgba(10, 18, 10, 0.78)' }}
          onClick={() => setShowCardsModal(false)}
        >
          <div
            className="relative max-h-[92dvh] w-full max-w-[780px] overflow-y-auto rounded-2xl border border-white/20 p-3.5 shadow-[0_24px_64px_rgba(0,0,0,0.6)] animate-fade-up sm:p-4"
            style={{ background: 'rgba(18, 28, 17, 0.97)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 pr-9">
              <div className="flex flex-col">
                <h2
                  className="text-base font-bold text-white sm:text-lg"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {CHARACTER_BIBLE.title}
                </h2>
                <span className="text-[11px] text-[#b9ccb4]">
                  Fichas dos personagens
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-black/30 p-1">
                {([
                  ['keyart', 'Pôster'],
                  ['bible', 'Personagens'],
                  ['concept', 'Ilustração 2D'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setModalTab(id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      modalTab === id ? 'bg-[#2e482c] text-white' : 'text-[#b9ccb4] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCardsModal(false)}
              aria-label="Fechar fichas"
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white hover:bg-black/70"
            >
              <X className="h-4 w-4" />
            </button>

            {modalTab === 'keyart' && (
              <img
                src={CHARACTER_BIBLE.keyArtUrl}
                alt="Os Irmãos Aventureiros — Arte Final 3D"
                referrerPolicy="no-referrer"
                className="max-h-[70dvh] w-full rounded-xl object-contain"
              />
            )}

            {modalTab === 'concept' && (
              <img
                src={CHARACTER_BIBLE.conceptSheetUrl}
                alt="Os Irmãos Aventureiros — Rascunho 2D"
                referrerPolicy="no-referrer"
                className="max-h-[70dvh] w-full rounded-xl bg-[#fdebc2] object-contain"
              />
            )}

            {modalTab === 'bible' && (
              <div className="flex flex-col gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  {CHARACTER_LIST.map((cid) => {
                    const c = CHARACTER_SPECS[cid];
                    return (
                      <div
                        key={cid}
                        className="rounded-xl border border-white/12 bg-white/5 p-3.5"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="h-14 w-14 shrink-0 rounded-xl border-2 bg-[#1e2b1d] bg-no-repeat"
                            style={{
                              backgroundImage: `url(${CHARACTER_BIBLE.keyArtUrl})`,
                              backgroundSize: c.portrait.size,
                              backgroundPosition: c.portrait.position,
                              borderColor: c.color,
                            }}
                          />
                          <div>
                            <h3
                              className="text-base font-bold text-white"
                              style={{ fontFamily: 'var(--font-display)' }}
                            >
                              {c.name}
                            </h3>
                            <p className="text-[11px] text-[#c5d6bf]">{c.role}</p>
                          </div>
                        </div>

                        <div className="mt-3 space-y-1.5 border-y border-white/10 py-2.5 text-xs">
                          {([
                            ['Esperteza', c.stats.smarts],
                            ['Velocidade', c.stats.speed],
                            ['Criatividade', c.stats.creativity],
                          ] as const).map(([label, val]) => (
                            <div key={label} className="flex items-center justify-between gap-2">
                              <span className="text-[#c5d6bf]">{label}</span>
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((dot) => (
                                  <span
                                    key={dot}
                                    className="h-2 w-4 rounded-sm"
                                    style={{
                                      background:
                                        dot <= val ? c.color : 'rgba(255,255,255,0.12)',
                                    }}
                                  />
                                ))}
                                <span className="ml-1 font-mono text-[11px] tabular-nums text-white">
                                  {val}/5
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-2.5 space-y-1 text-[11px] leading-snug text-[#d6e4d2]">
                          <p>
                            <span className="font-semibold text-white">Poder ({c.powerName}):</span>{' '}
                            {c.powerDesc}
                          </p>
                          <p>
                            <span className="font-semibold text-white">Roupa:</span> {c.bible.outfit}
                          </p>
                          <p>
                            <span className="font-semibold text-white">Acessórios:</span> {c.bible.accessories}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* CHALLENGES & MEDALS MODAL */}
      {showChallengesModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-3 sm:p-4"
          style={{ background: 'rgba(10, 18, 10, 0.78)' }}
          onClick={() => setShowChallengesModal(false)}
        >
          <div
            className="relative max-h-[92dvh] w-full max-w-[600px] overflow-y-auto rounded-2xl border border-white/20 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.6)] animate-fade-up sm:p-5"
            style={{ background: 'rgba(18, 28, 17, 0.97)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3.5 pr-9">
              <h2
                className="text-lg font-bold text-white"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Desafios &amp; Medalhas
              </h2>
              <p className="text-xs text-[#b9ccb4]">
                {doneChallenges} de {challenges.length} desafios concluídos · {saveSnapshot.totalSeeds} sementes acumuladas
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowChallengesModal(false)}
              aria-label="Fechar desafios"
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white hover:bg-black/70"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="grid gap-2 sm:grid-cols-2">
              {challenges.map((ch) => {
                const pct = Math.round((ch.progress / Math.max(1, ch.target)) * 100);
                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-3 ${
                      ch.done
                        ? 'border-[#4ade80]/45 bg-[#1a331d]/70'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-bold text-white">{ch.title}</h3>
                      {ch.done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ade80]" />
                      ) : (
                        <span className="font-mono text-[10px] tabular-nums text-[#b9ccb4]">
                          {ch.progress}/{ch.target}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-[#c5d6bf]">{ch.desc}</p>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-[width] duration-200"
                        style={{
                          width: `${pct}%`,
                          background: ch.done ? '#4ade80' : '#f59e0b',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 border-t border-white/10 pt-3.5">
              <h3 className="mb-2 text-xs font-semibold text-[#fde68a]">Melhores medalhas por pista e fase</h3>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-3">
                {TRACK_LIST.map((tid) => {
                  const mRace = saveSnapshot.medals[`${tid}_race`] ?? 'none';
                  const mTime = saveSnapshot.medals[`${tid}_time_trial`] ?? 'none';
                  const rank: Record<MedalTier, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
                  const best = rank[mRace] >= rank[mTime] ? mRace : mTime;
                  return (
                    <div
                      key={tid}
                      className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5"
                    >
                      <span className="truncate text-[#e6efe2]">{TRACK_SPECS[tid].shortName}</span>
                      <span
                        className="inline-flex shrink-0 items-center gap-1 font-semibold"
                        style={{ color: MEDAL_COLOR[best] }}
                      >
                        <Medal className="h-3 w-3" />
                        {best === 'none' ? '—' : MEDAL_LABEL[best]}
                      </span>
                    </div>
                  );
                })}
                {ADVENTURE_STAGE_LIST.map((sid) => {
                  const best = saveSnapshot.medals[`adventure_${sid}`] ?? 'none';
                  return (
                    <div
                      key={sid}
                      className="flex items-center justify-between gap-1.5 rounded-lg border border-white/10 bg-white/4 px-2.5 py-1.5"
                    >
                      <span className="truncate text-[#e6efe2]">{ADVENTURE_STAGES[sid].shortName}</span>
                      <span
                        className="inline-flex shrink-0 items-center gap-1 font-semibold"
                        style={{ color: MEDAL_COLOR[best] }}
                      >
                        <Medal className="h-3 w-3" />
                        {best === 'none' ? '—' : MEDAL_LABEL[best]}
                      </span>
                    </div>
                  );
                })}
                {(() => {
                  const best = saveSnapshot.medals['bubbles'] ?? 'none';
                  return (
                    <div className="flex items-center justify-between gap-1.5 rounded-lg border border-sky-300/20 bg-sky-950/30 px-2.5 py-1.5">
                      <span className="truncate text-[#e6efe2]">Bolhas</span>
                      <span
                        className="inline-flex shrink-0 items-center gap-1 font-semibold"
                        style={{ color: MEDAL_COLOR[best] }}
                      >
                        <Medal className="h-3 w-3" />
                        {best === 'none' ? '—' : MEDAL_LABEL[best]}
                      </span>
                    </div>
                  );
                })()}
                {(() => {
                  const best = saveSnapshot.medals['defense'] ?? 'none';
                  return (
                    <div className="flex items-center justify-between gap-1.5 rounded-lg border border-amber-300/25 bg-amber-950/30 px-2.5 py-1.5">
                      <span className="truncate text-[#e6efe2]">Defesa</span>
                      <span
                        className="inline-flex shrink-0 items-center gap-1 font-semibold"
                        style={{ color: MEDAL_COLOR[best] }}
                      >
                        <Medal className="h-3 w-3" />
                        {best === 'none' ? '—' : MEDAL_LABEL[best]}
                      </span>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* INSTALL AS FULLSCREEN APP GUIDE MODAL */}
      {showInstallGuide && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.8)' }}
          onClick={() => setShowInstallGuide(false)}
        >
          <div
            className="relative w-full max-w-[380px] rounded-2xl border border-white/20 p-5 shadow-[0_24px_64px_rgba(0,0,0,0.65)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              aria-label="Fechar guia"
              className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white hover:bg-black/70"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <img
                src="/pwa-192x192.png"
                alt="Mini Estufa"
                className="h-12 w-12 shrink-0 rounded-xl border border-white/20 object-cover"
              />
              <div>
                <h2
                  className="text-base font-bold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {installGuideReason === 'fullscreen'
                    ? 'Jogar em Tela Cheia'
                    : 'Instalar Mini Estufa'}
                </h2>
                <p className="text-[11px] text-[#b9ccb4]">
                  Abre sem barra do navegador, igual aplicativo
                </p>
              </div>
            </div>

            {hasNativePrompt ? (
              <div className="mt-4 space-y-3">
                <p className="text-xs leading-relaxed text-[#dce8d8]">
                  Adicione o jogo na tela inicial do celular para abrir direto em tela cheia, sem botões do navegador.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const out = await install();
                    if (out === 'accepted') setShowInstallGuide(false);
                  }}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
                >
                  <Download className="h-4 w-4" />
                  Instalar agora
                </button>
              </div>
            ) : isIOS ? (
              <ol className="mt-4 space-y-2.5 text-xs leading-snug text-[#e2ece0]">
                <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#0284c7]/25 text-sky-300">
                    <Share className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    No Safari, toque no botão <strong className="text-white">Compartilhar</strong> na barra inferior.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#16a34a]/25 text-[#4ade80]">
                    <PlusSquare className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    Escolha <strong className="text-white">Adicionar à Tela de Início</strong> e depois abra pelo ícone criado.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2.5 text-xs leading-snug text-[#e2ece0]">
                <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f59e0b]/25 text-[#fde047]">
                    <MoreVertical className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    Toque no menu <strong className="text-white">⋮</strong> do navegador no canto superior direito.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/5 p-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#16a34a]/25 text-[#4ade80]">
                    <Download className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    Toque em <strong className="text-white">Instalar aplicativo</strong> ou <strong className="text-white">Adicionar à tela inicial</strong> para abrir em tela cheia.
                  </span>
                </li>
                {installGuideReason === 'fullscreen' && (
                  <p className="text-[11px] leading-snug text-[#b9ccb4]">
                    Dica: se estiver vendo esta página dentro de outro aplicativo, abra o link direto no Chrome ou Safari.
                  </p>
                )}
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="mt-4 h-10 w-full rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
