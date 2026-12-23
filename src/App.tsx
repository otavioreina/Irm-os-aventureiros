/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Flame,
  KeyRound,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { AdventureGameEngine } from './game/adventure';
import { GreenhouseGameEngine } from './game/engine';
import {
  type AdventureHudSnapshot,
  CHARACTER_BIBLE,
  CHARACTER_SPECS,
  type CharacterId,
  formatTimeMs,
  type GameMode,
  type HudSnapshot,
  type SurfaceType,
  TRACK_SPECS,
  type TrackId,
  VEHICLE_SPECS,
  type VehicleId,
} from './game/types';

const CHARACTER_LIST: CharacterId[] = ['ryan', 'joao'];

const SURFACE_LABELS: Record<SurfaceType, string> = {
  wood: 'Madeira',
  bridge: 'Ponte Dupla',
  mud: 'Terra & Lama',
  water: 'Poça d’Água',
  ramp: 'Rampa',
  boost: 'Turbo',
};

const VEHICLE_LIST: VehicleId[] = ['cobra', 'buggy', 'pickup'];
const TRACK_LIST: TrackId[] = ['tomates', 'jardim'];

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  mode: 'race',
  trackId: 'tomates',
  vehicleId: 'cobra',
  characterId: 'ryan',
  cameraMode: 'chase',
  countdown: 0,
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
  totalRacers: 1,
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
  muted: false,
  unlockedVehicles: ['cobra', 'buggy', 'pickup'],
  bestTimes: {},
};

const INITIAL_ADVENTURE_HUD: AdventureHudSnapshot = {
  phase: 'playing',
  activeBrother: 'ryan',
  keysCollected: 0,
  totalKeys: 3,
  seedsCollected: 0,
  totalSeeds: 12,
  elapsedMs: 0,
  bestTimeMs: null,
  isNewRecord: false,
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

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GreenhouseGameEngine | null>(null);
  const advEngineRef = useRef<AdventureGameEngine | null>(null);
  const [activeExperience, setActiveExperience] = useState<'racing' | 'adventure'>('racing');
  const [adventureStartBrother, setAdventureStartBrother] = useState<CharacterId>('ryan');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [advHud, setAdvHud] = useState<AdventureHudSnapshot>(INITIAL_ADVENTURE_HUD);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [showCardsModal, setShowCardsModal] = useState(false);
  const [modalTab, setModalTab] = useState<'keyart' | 'bible' | 'concept'>('keyart');

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window),
    );
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    if (activeExperience === 'racing') {
      const engine = new GreenhouseGameEngine(el, (snap) => {
        setHud(snap);
      });
      engineRef.current = engine;
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } else {
      const adv = new AdventureGameEngine(el, adventureStartBrother, (snap) => {
        setAdvHud(snap);
      });
      advEngineRef.current = adv;
      return () => {
        adv.dispose();
        advEngineRef.current = null;
      };
    }
  }, [activeExperience, adventureStartBrother]);

  const currentBestKey =
    hud.mode === 'adventure' ? 'adventure_estufa' : `${hud.trackId}_${hud.mode}`;
  const savedBestTime = hud.bestTimes[currentBestKey];

  const handleTouch = (
    key: 'throttle' | 'brake' | 'left' | 'right' | 'turbo' | 'jumpPressed',
    pressed: boolean,
  ) => {
    engineRef.current?.setTouchControl(key, pressed);
  };

  const handleAdvTouch = (
    key: 'up' | 'down' | 'left' | 'right' | 'jumpPressed',
    pressed: boolean,
  ) => {
    advEngineRef.current?.setTouchControl(key, pressed);
  };

  const handlePrimaryPlay = () => {
    if (hud.mode === 'adventure') {
      setAdventureStartBrother(hud.characterId);
      setAdvHud({ ...INITIAL_ADVENTURE_HUD, activeBrother: hud.characterId, muted: hud.muted });
      setActiveExperience('adventure');
    } else {
      engineRef.current?.startRace();
    }
  };

  const returnFromAdventureToMenu = () => {
    setActiveExperience('racing');
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#233221] text-[#f7f4ec]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* MENU / GARAGE OVERLAY — 100% unobstructed center showcasing the live 3D RC car */}
      {activeExperience === 'racing' && hud.phase === 'menu' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-5 sm:p-7">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-4">
            <div className="pointer-events-auto">
              <h1
                className="font-bold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(12,24,10,0.65)]"
                style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(2rem, 4.4vw, 3.35rem)', lineHeight: 1 }}
              >
                Mini Estufa
              </h1>
              <p className="mt-1.5 text-sm font-medium text-[#eef6e9] drop-shadow-[0_1px_6px_rgba(12,24,10,0.7)]">
                {hud.mode === 'adventure'
                  ? 'Aventura em dupla na estufa · Pistas, pontes e caça ao tesouro'
                  : 'Corrida RC em estufa gigante · Obstáculos em escala macro'}
              </p>
            </div>

            <div className="pointer-events-auto flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowCardsModal(true)}
                className="flex h-10 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-semibold text-[#f7f4ec] transition-colors hover:border-white/35 focus-visible:outline-2 focus-visible:outline-[#facc15] whitespace-nowrap shrink-0"
                style={{ background: 'rgba(18, 28, 17, 0.78)' }}
              >
                <Users className="h-3.5 w-3.5 text-[#facc15]" />
                Fichas
              </button>
              <div
                className="flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-[#f7f4ec]"
                style={{ background: 'rgba(18, 28, 17, 0.78)' }}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#facc15]" />
                <span className="font-mono tabular-nums">{hud.totalSeedsBanked}</span>
                <span className="hidden sm:inline text-[#c5d6bf]">sementes</span>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar'}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 text-[#f7f4ec] transition-colors hover:border-white/35 focus-visible:outline-2 focus-visible:outline-[#facc15]"
                style={{ background: 'rgba(18, 28, 17, 0.78)' }}
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Unified Compact Bottom Dock */}
          <div className="pointer-events-auto mx-auto w-full max-w-[1040px] animate-fade-up">
            <div
              className="flex flex-col gap-3 rounded-2xl border border-white/15 p-3.5 shadow-[0_14px_38px_rgba(0,0,0,0.38)] lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:p-4"
              style={{ background: 'rgba(16, 25, 16, 0.88)' }}
            >
              {/* Brother Character Selector: Ryan & João */}
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-medium text-[#b9ccb4]">Irmão</span>
                <div className="flex items-center gap-1.5">
                  {CHARACTER_LIST.map((cid) => {
                    const c = CHARACTER_SPECS[cid];
                    const active = hud.characterId === cid;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => engineRef.current?.selectCharacter(cid)}
                        className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#facc15] ${
                          active
                            ? 'bg-white/14 text-white'
                            : 'border-white/10 bg-white/5 text-[#d4e0d0] hover:border-white/25 hover:text-white'
                        }`}
                        style={{ borderColor: active ? c.color : undefined }}
                      >
                        <span
                          aria-hidden="true"
                          className="h-8 w-8 rounded-md bg-[#1e2b1d] bg-no-repeat shrink-0 border border-white/15"
                          style={{
                            backgroundImage: `url(${CHARACTER_BIBLE.keyArtUrl})`,
                            backgroundSize: c.portrait.size,
                            backgroundPosition: c.portrait.position,
                          }}
                        />
                        <span className="flex flex-col leading-tight">
                          <span>{c.name}</span>
                          <span className="text-[10px] font-normal text-[#b9ccb4]">
                            {c.powerShort}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vehicle & Track Selectors (Racing / Time Trial) OR Adventure Summary */}
              {hud.mode === 'adventure' ? (
                <div className="flex flex-1 flex-col gap-1 lg:px-2">
                  <span className="text-[11px] font-medium text-[#fde68a]">
                    Caça ao Tesouro na Estufa
                  </span>
                  <p className="text-xs leading-snug text-[#d9e7d5]">
                    Explore a pé e alterne entre Ryan (Lupa) e João (Giz Mágico) para abrir o baú com 3 chaves douradas.
                  </p>
                </div>
              ) : (
                <>
                  {/* Vehicle Selector */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[#b9ccb4]">Carrinho</span>
                    <div className="flex items-center gap-1.5">
                      {VEHICLE_LIST.map((vid) => {
                        const spec = VEHICLE_SPECS[vid];
                        const active = hud.vehicleId === vid;
                        return (
                          <button
                            key={vid}
                            type="button"
                            onClick={() => engineRef.current?.selectVehicle(vid)}
                            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#facc15] ${
                              active
                                ? 'border-[#facc15] bg-white/12 text-white'
                                : 'border-white/10 bg-white/5 text-[#d4e0d0] hover:border-white/25 hover:text-white'
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-white/40 shrink-0"
                              style={{ background: spec.primaryColor }}
                            />
                            {spec.name.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Track Selector */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[#b9ccb4]">Pista</span>
                    <div className="flex items-center gap-1 rounded-lg bg-black/25 p-1">
                      {TRACK_LIST.map((tid) => {
                        const t = TRACK_SPECS[tid];
                        const active = hud.trackId === tid;
                        return (
                          <button
                            key={tid}
                            type="button"
                            onClick={() => engineRef.current?.selectTrack(tid)}
                            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'bg-[#2e482c] text-white'
                                : 'text-[#b9ccb4] hover:text-white'
                            }`}
                          >
                            {t.id === 'tomates' ? 'Tomates' : 'Suspenso'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* Mode Selector & Primary Play Action */}
              <div className="flex flex-wrap items-end gap-2.5 sm:flex-nowrap">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-medium text-[#b9ccb4]">Modo</span>
                  <div className="flex items-center gap-1 rounded-lg bg-black/25 p-1">
                    {(['race', 'time_trial', 'adventure'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => engineRef.current?.selectMode(m)}
                        className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          hud.mode === m
                            ? m === 'adventure'
                              ? 'bg-[#1f8f45] text-white'
                              : 'bg-[#2e482c] text-white'
                            : 'text-[#b9ccb4] hover:text-white'
                        }`}
                      >
                        {m === 'race' ? 'Corrida' : m === 'time_trial' ? 'Tempo' : 'Aventura'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Primary Play Action */}
                <button
                  type="button"
                  onClick={handlePrimaryPlay}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] px-6 text-sm font-bold text-[#1a1608] transition-transform hover:bg-[#fbbf24] active:scale-[0.97] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  <Play className="h-4 w-4 fill-current" />
                  Jogar
                </button>
              </div>
            </div>

            {/* Unboxed subtle metadata line showing active brother power */}
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-[#eef6e9] drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)]">
              {hud.mode === 'adventure' ? (
                <>
                  <span>Liderar com {CHARACTER_SPECS[hud.characterId].name}</span>
                  <span aria-hidden="true">·</span>
                  <span>Tab troca entre irmãos a qualquer momento</span>
                  <span aria-hidden="true">·</span>
                  <span>Q ativa Lupa ou Giz Mágico</span>
                </>
              ) : (
                <>
                  <span>{CHARACTER_SPECS[hud.characterId].name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{CHARACTER_SPECS[hud.characterId].powerName}: {CHARACTER_SPECS[hud.characterId].powerGameplayDesc}</span>
                </>
              )}
              {savedBestTime !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#fde68a]">
                    Recorde {formatTimeMs(savedBestTime)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME MINIMAL HUD (RACING / TIME TRIAL) */}
      {activeExperience === 'racing' && (hud.phase === 'countdown' || hud.phase === 'playing') && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-4">
            {/* Race Stats — crisp compact translucent bar */}
            <div
              className="flex items-center gap-4 rounded-xl border border-white/15 px-4 py-2.5"
              style={{ background: 'rgba(16, 25, 16, 0.78)' }}
            >
              {hud.mode === 'race' && (
                <div className="flex items-baseline gap-1">
                  <span
                    className="text-2xl font-extrabold leading-none text-[#facc15] font-mono tabular-nums"
                  >
                    {hud.position}º
                  </span>
                  <span className="text-xs font-medium text-[#b9ccb4]">/{hud.totalRacers}</span>
                </div>
              )}
              <div className="h-6 w-px bg-white/15" />
              <div className="flex flex-col">
                <span className="text-[10px] font-medium text-[#b9ccb4]">Volta</span>
                <span className="font-mono text-sm font-bold leading-tight tabular-nums text-white">
                  {hud.lap}/{hud.totalLaps}
                </span>
              </div>
              <div className="h-6 w-px bg-white/15" />
              <div className="flex flex-col">
                <span className="text-[10px] font-medium text-[#b9ccb4]">Tempo</span>
                <span className="font-mono text-sm font-bold leading-tight tabular-nums text-white">
                  {formatTimeMs(hud.raceTimeMs)}
                </span>
              </div>
            </div>

            {/* Top-Right: Seeds + Utility Icons */}
            <div className="pointer-events-auto flex items-center gap-2">
              <div
                className="flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-white"
                style={{ background: 'rgba(16, 25, 16, 0.78)' }}
              >
                <Sparkles className="h-3.5 w-3.5 text-[#facc15]" />
                <span className="font-mono tabular-nums">{hud.seeds}</span>
                {hud.combo > 1 && (
                  <span className="font-mono text-[11px] text-[#fde68a]">×{hud.combo}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.cycleCamera()}
                aria-label="Trocar câmera"
                title="Câmera (C)"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                style={{ background: 'rgba(16, 25, 16, 0.78)' }}
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.respawnPlayer()}
                aria-label="Voltar para a pista"
                title="Reposicionar (R)"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                style={{ background: 'rgba(16, 25, 16, 0.78)' }}
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={hud.muted ? 'Ativar som' : 'Silenciar'}
                title="Som (M)"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                style={{ background: 'rgba(16, 25, 16, 0.78)' }}
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setPaused(true)}
                aria-label="Pausar"
                title="Pausar (Esc)"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                style={{ background: 'rgba(16, 25, 16, 0.78)' }}
              >
                <Pause className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center Countdown / Dynamic Event Callout */}
          <div className="relative flex flex-col items-center justify-center">
            {hud.phase === 'countdown' && hud.countdown > 0 && (
              <div
                className="font-extrabold text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
                style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(4.5rem, 12vw, 7.5rem)', lineHeight: 1 }}
              >
                {hud.countdown}
              </div>
            )}

            {hud.callout && (
              <div
                key={hud.callout.id}
                className="animate-callout absolute left-1/2 -top-24 whitespace-nowrap text-xl font-extrabold tracking-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] sm:text-2xl"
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

          {/* Bottom Row: Key hints (desktop) / Touch controls (mobile) + Speedometer/Nitro */}
          <div className="flex items-end justify-between gap-4">
            {/* Desktop minimal key hint OR Touch Steering Pad */}
            {isTouchDevice ? (
              <div className="pointer-events-auto flex items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={() => handleTouch('left', true)}
                  onPointerUp={() => handleTouch('left', false)}
                  onPointerLeave={() => handleTouch('left', false)}
                  onPointerCancel={() => handleTouch('left', false)}
                  aria-label="Virar à esquerda"
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.72)' }}
                >
                  <ChevronLeft className="h-7 w-7" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => handleTouch('right', true)}
                  onPointerUp={() => handleTouch('right', false)}
                  onPointerLeave={() => handleTouch('right', false)}
                  onPointerCancel={() => handleTouch('right', false)}
                  aria-label="Virar à direita"
                  className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.72)' }}
                >
                  <ChevronRight className="h-7 w-7" />
                </button>
              </div>
            ) : (
              <div
                className="hidden sm:flex items-center gap-2.5 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] font-medium text-[#d6e4d2]"
                style={{ background: 'rgba(16, 25, 16, 0.62)' }}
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

            {/* Right Side: Touch Pedals (mobile) + Speedometer & Nitro */}
            <div className="flex items-end gap-3">
              {isTouchDevice && (
                <div className="pointer-events-auto flex items-end gap-2">
                  <button
                    type="button"
                    onPointerDown={() => handleTouch('brake', true)}
                    onPointerUp={() => handleTouch('brake', false)}
                    onPointerLeave={() => handleTouch('brake', false)}
                    onPointerCancel={() => handleTouch('brake', false)}
                    aria-label="Frear"
                    className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 text-white active:scale-95"
                    style={{ background: 'rgba(16, 25, 16, 0.72)' }}
                  >
                    <ArrowDown className="h-5 w-5" />
                  </button>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onPointerDown={() => handleTouch('turbo', true)}
                      onPointerUp={() => handleTouch('turbo', false)}
                      onPointerLeave={() => handleTouch('turbo', false)}
                      onPointerCancel={() => handleTouch('turbo', false)}
                      aria-label="Turbo"
                      className="flex h-11 w-14 items-center justify-center rounded-xl border border-[#facc15]/50 text-[#facc15] active:scale-95"
                      style={{ background: 'rgba(32, 26, 10, 0.78)' }}
                    >
                      <Flame className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => handleTouch('throttle', true)}
                      onPointerUp={() => handleTouch('throttle', false)}
                      onPointerLeave={() => handleTouch('throttle', false)}
                      onPointerCancel={() => handleTouch('throttle', false)}
                      aria-label="Acelerar"
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#4ade80]/55 bg-[#16a34a]/80 text-white active:scale-95"
                    >
                      <ArrowUp className="h-7 w-7" />
                    </button>
                  </div>
                </div>
              )}

              {/* Brother Signature Power Button (Q / Click / Tap) */}
              <button
                type="button"
                onClick={() => engineRef.current?.activatePower()}
                disabled={hud.powerCharge < 100 && !hud.powerActive}
                className={`pointer-events-auto flex flex-col items-center justify-center rounded-xl border px-3 py-2 text-center transition-all min-w-[82px] ${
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

              {/* Compact Speedometer + Nitro */}
              <div
                className="min-w-[146px] rounded-xl border border-white/15 px-4 py-2.5"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`font-mono text-3xl font-bold leading-none tabular-nums ${
                      hud.isBoosting ? 'text-[#facc15]' : 'text-white'
                    }`}
                  >
                    {hud.speedKmh}
                  </span>
                  <span className="text-[11px] font-medium text-[#b9ccb4]">km/h</span>
                </div>

                {/* Nitro Bar */}
                <div className="mt-2 flex items-center gap-2">
                  <Flame
                    className={`h-3.5 w-3.5 shrink-0 ${
                      hud.isBoosting ? 'text-[#facc15]' : 'text-[#7fa377]'
                    }`}
                  />
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/12">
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

                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#c7d7c2]">
                  <span>{SURFACE_LABELS[hud.surface]}</span>
                  {hud.isAirborne && <span className="font-semibold text-[#fde047]">No ar</span>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY (RACING) */}
      {activeExperience === 'racing' && hud.phase === 'paused' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-5"
          style={{ background: 'rgba(10, 18, 10, 0.56)' }}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl border border-white/15 p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.45)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.94)' }}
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
                onClick={() => engineRef.current?.returnToMenu()}
                className="h-10 rounded-xl text-sm font-medium text-[#b9ccb4] hover:text-white"
              >
                Voltar ao início
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINISH PODIUM OVERLAY (RACING) */}
      {activeExperience === 'racing' && hud.phase === 'finished' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-5"
          style={{ background: 'rgba(10, 18, 10, 0.62)' }}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-white/15 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.5)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.95)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#b9ccb4]">
                  {TRACK_SPECS[hud.trackId].name}
                  {hud.isNewRecord ? ' · Novo recorde!' : ''}
                </p>
                <h2
                  className="mt-1 text-3xl font-extrabold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {hud.mode === 'race'
                    ? hud.position === 1
                      ? '1º Lugar!'
                      : `${hud.position}º Lugar`
                    : 'Tempo Final'}
                </h2>
              </div>
              <Trophy
                className={`h-9 w-9 shrink-0 ${
                  hud.position === 1 || hud.isNewRecord ? 'text-[#facc15]' : 'text-[#9bb396]'
                }`}
              />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 border-y border-white/10 py-3.5 text-center">
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Total</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-white">
                  {formatTimeMs(hud.raceTimeMs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Melhor volta</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#fde68a]">
                  {hud.bestLapMs !== null ? formatTimeMs(hud.bestLapMs) : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Sementes</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#4ade80]">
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
                onClick={() => engineRef.current?.returnToMenu()}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
              >
                Garagem
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ─── ADVENTURE MODE HUD (CAÇA AO TESOURO NA ESTUFA) ─── */}
      {activeExperience === 'adventure' && advHud.phase === 'playing' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
          {/* Top Row */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-4">
              {/* Progress Bar: Keys, Seeds, Timer */}
              <div
                className="flex items-center gap-4 rounded-xl border border-white/15 px-4 py-2.5"
                style={{ background: 'rgba(16, 25, 16, 0.8)' }}
              >
                <div className="flex items-center gap-1.5">
                  <KeyRound className="h-4 w-4 text-[#facc15]" />
                  <span className="font-mono text-base font-bold leading-none tabular-nums text-white">
                    {advHud.keysCollected}/{advHud.totalKeys}
                  </span>
                </div>
                <div className="h-5 w-px bg-white/15" />
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#fde047]" />
                  <span className="font-mono text-sm font-bold leading-none tabular-nums text-white">
                    {advHud.seedsCollected}/{advHud.totalSeeds}
                  </span>
                </div>
                <div className="h-5 w-px bg-white/15" />
                <span className="font-mono text-sm font-bold leading-none tabular-nums text-[#eef6e9]">
                  {formatTimeMs(advHud.elapsedMs)}
                </span>
              </div>

              {/* Top-Right Utility Actions */}
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCardsModal(true)}
                  aria-label="Fichas dos personagens"
                  title="Fichas"
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-white/15 px-2.5 text-xs font-semibold text-[#eef6e9] hover:border-white/40"
                  style={{ background: 'rgba(16, 25, 16, 0.8)' }}
                >
                  <Users className="h-3.5 w-3.5 text-[#facc15]" />
                  <span className="hidden sm:inline">Fichas</span>
                </button>
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.restart()}
                  aria-label="Reiniciar aventura"
                  title="Reiniciar"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                  style={{ background: 'rgba(16, 25, 16, 0.8)' }}
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.toggleMute()}
                  aria-label={advHud.muted ? 'Ativar som' : 'Silenciar'}
                  title="Som (M)"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                  style={{ background: 'rgba(16, 25, 16, 0.8)' }}
                >
                  {advHud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => advEngineRef.current?.setPaused(true)}
                  aria-label="Pausar"
                  title="Pausar (Esc)"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 text-[#eef6e9] hover:border-white/40"
                  style={{ background: 'rgba(16, 25, 16, 0.8)' }}
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Subtle 1-line Contextual Objective Hint */}
            <div className="flex justify-center">
              <div
                className="rounded-lg border border-white/10 px-3.5 py-1.5 text-center text-xs font-medium text-[#eef6e9]"
                style={{ background: 'rgba(16, 25, 16, 0.72)' }}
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
                className="animate-callout absolute left-1/2 -top-24 whitespace-nowrap text-xl font-extrabold tracking-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] sm:text-2xl"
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

          {/* Bottom Row */}
          <div className="flex items-end justify-between gap-4">
            {/* Desktop Key Hints OR Touch Directional Pad */}
            {isTouchDevice ? (
              <div className="pointer-events-auto grid grid-cols-3 gap-1.5">
                <div />
                <button
                  type="button"
                  onPointerDown={() => handleAdvTouch('up', true)}
                  onPointerUp={() => handleAdvTouch('up', false)}
                  onPointerLeave={() => handleAdvTouch('up', false)}
                  onPointerCancel={() => handleAdvTouch('up', false)}
                  aria-label="Mover para frente"
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.76)' }}
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
                <div />
                <button
                  type="button"
                  onPointerDown={() => handleAdvTouch('left', true)}
                  onPointerUp={() => handleAdvTouch('left', false)}
                  onPointerLeave={() => handleAdvTouch('left', false)}
                  onPointerCancel={() => handleAdvTouch('left', false)}
                  aria-label="Mover para esquerda"
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.76)' }}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => handleAdvTouch('down', true)}
                  onPointerUp={() => handleAdvTouch('down', false)}
                  onPointerLeave={() => handleAdvTouch('down', false)}
                  onPointerCancel={() => handleAdvTouch('down', false)}
                  aria-label="Mover para trás"
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.76)' }}
                >
                  <ArrowDown className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={() => handleAdvTouch('right', true)}
                  onPointerUp={() => handleAdvTouch('right', false)}
                  onPointerLeave={() => handleAdvTouch('right', false)}
                  onPointerCancel={() => handleAdvTouch('right', false)}
                  aria-label="Mover para direita"
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.76)' }}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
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

            {/* Right Controls: Jump (touch) + Swap Brother (Tab) + Power (Q) */}
            <div className="pointer-events-auto flex items-end gap-2.5">
              {isTouchDevice && (
                <button
                  type="button"
                  onPointerDown={() => handleAdvTouch('jumpPressed', true)}
                  onPointerUp={() => handleAdvTouch('jumpPressed', false)}
                  onPointerCancel={() => handleAdvTouch('jumpPressed', false)}
                  aria-label="Pular"
                  className="flex h-14 px-4 items-center justify-center rounded-2xl border border-white/25 text-xs font-bold text-white active:scale-95"
                  style={{ background: 'rgba(16, 25, 16, 0.8)' }}
                >
                  Pular
                </button>
              )}

              {/* Brother Swap Button (Tab) */}
              <button
                type="button"
                onClick={() => advEngineRef.current?.swapBrother()}
                aria-label="Trocar de irmão"
                className="flex items-center gap-2 rounded-xl border border-white/20 px-2.5 py-2 text-left transition-colors hover:border-white/45 active:scale-[0.97]"
                style={{ background: 'rgba(16, 25, 16, 0.84)' }}
              >
                <div className="flex items-center -space-x-1.5">
                  {CHARACTER_LIST.map((cid) => {
                    const isActive = advHud.activeBrother === cid;
                    return (
                      <span
                        key={cid}
                        aria-hidden="true"
                        className={`h-8 w-8 rounded-md bg-white bg-no-repeat shrink-0 border-2 transition-transform ${
                          isActive ? 'z-10 scale-105' : 'opacity-55 scale-90'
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
                <span className="flex flex-col leading-tight">
                  <span className="text-xs font-bold text-white">
                    {CHARACTER_SPECS[advHud.activeBrother].name}
                  </span>
                  <span className="text-[10px] text-[#b9ccb4]">Trocar (Tab)</span>
                </span>
              </button>

              {/* Active Brother Power Button (Q) */}
              <button
                type="button"
                onClick={() => advEngineRef.current?.useBrotherPower()}
                className={`flex h-[52px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 ${
                  advHud.canUsePowerHere
                    ? 'border-[#fde047] text-white shadow-[0_0_20px_rgba(250,204,21,0.45)]'
                    : 'border-white/20 text-[#eef6e9] hover:border-white/40'
                }`}
                style={{
                  background: advHud.canUsePowerHere
                    ? CHARACTER_SPECS[advHud.activeBrother].color
                    : 'rgba(16, 25, 16, 0.84)',
                }}
              >
                {advHud.activeBrother === 'ryan' ? (
                  <Search className="h-4 w-4 shrink-0" />
                ) : (
                  <Pencil className="h-4 w-4 shrink-0" />
                )}
                <span>{advHud.powerLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADVENTURE PAUSE OVERLAY */}
      {activeExperience === 'adventure' && advHud.phase === 'paused' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-5"
          style={{ background: 'rgba(10, 18, 10, 0.56)' }}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl border border-white/15 p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.45)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.94)' }}
          >
            <h2
              className="text-2xl font-bold text-white"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Aventura Pausada
            </h2>
            <p className="mt-1 text-xs text-[#b9ccb4]">
              Chaves {advHud.keysCollected}/{advHud.totalKeys} · Sementes {advHud.seedsCollected}/{advHud.totalSeeds}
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
                onClick={returnFromAdventureToMenu}
                className="h-10 rounded-xl text-sm font-medium text-[#b9ccb4] hover:text-white"
              >
                Voltar ao início
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADVENTURE VICTORY OVERLAY */}
      {activeExperience === 'adventure' && advHud.phase === 'victory' && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-5"
          style={{ background: 'rgba(10, 18, 10, 0.62)' }}
        >
          <div
            className="w-full max-w-[420px] rounded-2xl border border-white/15 p-6 shadow-[0_24px_60px_rgba(0,0,0,0.5)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.95)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#b9ccb4]">
                  Caça ao Tesouro na Estufa
                  {advHud.isNewRecord ? ' · Novo recorde!' : ''}
                </p>
                <h2
                  className="mt-1 text-3xl font-extrabold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Tesouro Descoberto!
                </h2>
              </div>
              <Trophy className="h-9 w-9 shrink-0 text-[#facc15]" />
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 border-y border-white/10 py-3.5 text-center">
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Tempo</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-white">
                  {formatTimeMs(advHud.elapsedMs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Chaves</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#fde68a]">
                  {advHud.keysCollected}/{advHud.totalKeys}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#b9ccb4]">Sementes</div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#4ade80]">
                  {advHud.seedsCollected}/{advHud.totalSeeds}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-center gap-4 text-xs text-[#cfe0cb]">
              <span>Pistas da Lupa: {advHud.cluesFound}/{advHud.totalClues}</span>
              <span aria-hidden="true">·</span>
              <span>Passagens de Giz: {advHud.bridgesBuilt}/{advHud.totalBridges}</span>
            </div>

            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => advEngineRef.current?.restart()}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#f59e0b] text-sm font-bold text-[#1a1608] hover:bg-[#fbbf24]"
              >
                <RotateCcw className="h-4 w-4" />
                Jogar novamente
              </button>
              <button
                type="button"
                onClick={returnFromAdventureToMenu}
                className="h-11 rounded-xl border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white hover:bg-white/10"
              >
                Menu inicial
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CHARACTER BIBLE & ARTWORK MODAL backed by characters.json */}
      {showCardsModal && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-4"
          style={{ background: 'rgba(10, 18, 10, 0.76)' }}
          onClick={() => setShowCardsModal(false)}
        >
          <div
            className="relative w-full max-w-[780px] overflow-hidden rounded-2xl border border-white/20 p-4 shadow-[0_24px_64px_rgba(0,0,0,0.6)] animate-fade-up"
            style={{ background: 'rgba(18, 28, 17, 0.96)' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header & Tabs */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 pr-10">
              <div className="flex flex-col">
                <h2
                  className="text-lg font-bold text-white"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {CHARACTER_BIBLE.title}
                </h2>
                <span className="text-[11px] text-[#b9ccb4]">
                  Fonte única padronizada (characters.json · v{CHARACTER_BIBLE.version})
                </span>
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-black/30 p-1">
                {([
                  ['keyart', 'Arte Final 3D'],
                  ['bible', 'Ficha Técnica'],
                  ['concept', 'Rascunho 2D'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setModalTab(id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
              className="absolute right-3.5 top-3.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/40 text-white hover:bg-black/65"
            >
              <X className="h-4 w-4" />
            </button>

            {modalTab === 'keyart' && (
              <img
                src={CHARACTER_BIBLE.keyArtUrl}
                alt="Os Irmãos Aventureiros — Arte Final 3D"
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-full rounded-xl object-contain"
              />
            )}

            {modalTab === 'concept' && (
              <img
                src={CHARACTER_BIBLE.conceptSheetUrl}
                alt="Os Irmãos Aventureiros — Rascunho 2D"
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-full rounded-xl bg-[#fdebc2] object-contain"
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
                            <p className="mt-0.5 text-[10px] font-mono text-[#fde68a]">
                              Altura relativa: {Math.round(c.heightScale * 100)}%
                            </p>
                          </div>
                        </div>

                        {/* Canonical Locked Stats */}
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

                <div className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2 text-[11px] text-[#c5d6bf]">
                  <span className="font-semibold text-[#fde68a]">Regras de consistência:</span>{' '}
                  {CHARACTER_BIBLE.consistencyRules.relativeHeight} {CHARACTER_BIBLE.consistencyRules.silhouette}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
