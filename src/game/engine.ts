import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { ParticleSystem } from './particles';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import { buildGreenhouseTrack, type BuiltTrack, type TrackSample } from './track';
import {
  type CameraMode,
  CHARACTER_SPECS,
  type CharacterId,
  computeMedal,
  type GameMode,
  type GamePhase,
  type HudSnapshot,
  loadSaveData,
  type MedalTier,
  persistSaveData,
  type SaveData,
  type SurfaceType,
  TRACK_SPECS,
  type TrackId,
  VEHICLE_SPECS,
  type VehicleId,
} from './types';
import { createRcVehicle, type RcVehicleRig } from './vehicles';

interface RacerState {
  id: string;
  name: string;
  color: string;
  isPlayer: boolean;
  rig: RcVehicleRig;
  s: number;
  lateral: number;
  lateralVel: number;
  headingOffset: number; // angle relative to track tangent
  speed: number;
  height: number; // height above track surface
  vy: number;
  pitch: number;
  roll: number;
  suspOffset: number;
  suspVel: number;
  airTime: number;
  airPitch: number;
  wheelSpin: number;
  steerVisual: number;
  antPitch: number;
  antPitchVel: number;
  antRoll: number;
  antRollVel: number;
  nitro: number;
  boostTimer: number;
  isBoosting: boolean;
  surface: SurfaceType;
  prevSurface: SurfaceType;
  lap: number;
  totalS: number; // monotonic progress for race standings
  finishTimeMs: number | null;
  aiBaseSpeedRatio: number;
  aiTargetLane: number;
  aiLaneTimer: number;
  bonkCooldown: number;
}

export interface InputState {
  throttle: boolean;
  brake: boolean;
  left: boolean;
  right: boolean;
  turbo: boolean;
  jumpPressed: boolean;
}

export class GreenhouseGameEngine {
  private readonly container: HTMLElement;
  private readonly onHud: (snap: HudSnapshot) => void;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly textures: ProceduralTextureSet;
  private readonly particles: ParticleSystem;
  private readonly sound: SoundEngine;

  private track: BuiltTrack;
  private racers: RacerState[] = [];
  private saveData: SaveData;

  private phase: GamePhase = 'menu';
  private mode: GameMode = 'race';
  private trackId: TrackId;
  private vehicleId: VehicleId;
  private characterId: CharacterId;
  private cameraMode: CameraMode = 'chase';

  private powerCharge = 80; // Starts near ready so player experiences brother powers early!
  private powerTimer = 0;
  private chalkBridgeMesh: THREE.Group;
  private chalkBridgeS = -1;
  private chalkBridgeLat = 0;
  private chalkBridgeUsed = false;
  private magnifierBeam: THREE.Mesh;
  private tomatoRings: THREE.Mesh[] = [];

  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private raceTimeMs = 0;
  private lapStartMs = 0;
  private currentBestLapMs: number | null = null;
  private seedsThisRace = 0;
  private combo = 0;
  private comboTimer = 0;
  private isNewRecord = false;
  private lastMedal: MedalTier = 'none';
  private calloutId = 0;
  private callout: HudSnapshot['callout'] = null;
  private calloutTimer = 0;

  private screenShake = 0;
  private splashTick = 0;
  private hudTick = 0;
  private elapsed = 0;
  private lastTs = 0;
  private frameId = 0;
  private disposed = false;

  // Reusable math helpers (zero GC inside animation loop)
  private readonly _sample: TrackSample = {
    position: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    width: 8,
    surface: 'wood',
    rampHeight: 0,
    slopeY: 0,
  };
  private readonly _camTargetPos = new THREE.Vector3();
  private readonly _camLookAt = new THREE.Vector3();
  private readonly _camSmoothPos = new THREE.Vector3(0, 4, 8);
  private readonly _camSmoothLook = new THREE.Vector3(0, 1, -4);
  private readonly _forward = new THREE.Vector3();
  private readonly _worldPos = new THREE.Vector3();
  private readonly _worldQuat = new THREE.Quaternion();
  private readonly _euler = new THREE.Euler(0, 0, 0, 'YXZ');

  private input: InputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    turbo: false,
    jumpPressed: false,
  };

  private touchInput: Partial<InputState> = {};
  private touchSteer = 0;

  constructor(container: HTMLElement, onHud: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHud = onHud;
    this.saveData = loadSaveData();
    this.trackId = this.saveData.lastTrack;
    this.vehicleId = this.saveData.lastVehicle;
    this.characterId = this.saveData.lastCharacter;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    // Handle WebGL context loss gracefully
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xcde3c4); // Sunlit misty botanical greenhouse horizon
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xcde3c4, 0.0085);

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      360,
    );

    // Procedural Studio PMREM environment for chrome, glossy tomatoes & clearcoat car paint
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Balanced warm-sun vs cool-greenhouse-sky 3-point lighting rig
    const hemi = new THREE.HemisphereLight(0xd9f2e6, 0x5d4329, 0.95);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff0c7, 2.15);
    this.sunLight.position.set(34, 52, 26);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 135;
    this.sunLight.shadow.camera.left = -36;
    this.sunLight.shadow.camera.right = 36;
    this.sunLight.shadow.camera.top = 36;
    this.sunLight.shadow.camera.bottom = -36;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0xc2f0ff, 0.6);
    rimLight.position.set(-40, 22, -35);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.particles = new ParticleSystem(this.scene);
    this.sound = new SoundEngine(this.saveData.muted);

    this.track = buildGreenhouseTrack(this.trackId, this.textures);
    this.scene.add(this.track.group);

    // João's conjured 3D Magical Green Chalk Bridge / Ramp
    this.chalkBridgeMesh = new THREE.Group();
    const chalkMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.88,
      roughness: 0.3,
    });
    const rampDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 9.5), chalkMat);
    rampDeck.position.set(0, 0.85, 0);
    rampDeck.rotation.x = 0.2;
    this.chalkBridgeMesh.add(rampDeck);
    for (const sx of [-1.78, 1.78]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.45, 9.5), chalkMat);
      rail.position.set(sx, 1.12, 0);
      rail.rotation.x = 0.2;
      this.chalkBridgeMesh.add(rail);
    }
    this.chalkBridgeMesh.visible = false;
    this.scene.add(this.chalkBridgeMesh);

    // Ryan's glowing Magnifying Glass Explorer Beam cone
    const beamGeo = new THREE.ConeGeometry(4.2, 16, 18, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -8);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.magnifierBeam = new THREE.Mesh(beamGeo, beamMat);
    this.magnifierBeam.position.set(0, 0.65, -0.5);
    this.magnifierBeam.visible = false;
    this.scene.add(this.magnifierBeam);

    this.rebuildTomatoRings();

    this.spawnRacers();
    this.snapCameraForMenu();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private rebuildTomatoRings(): void {
    for (const ring of this.tomatoRings) {
      this.scene.remove(ring);
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    }
    this.tomatoRings = [];
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const tom of this.track.tomatoes) {
      const rGeo = new THREE.RingGeometry(tom.radius * 1.15, tom.radius * 1.48, 22);
      rGeo.rotateX(-Math.PI / 2);
      const rMesh = new THREE.Mesh(rGeo, ringMat.clone());
      rMesh.visible = false;
      this.scene.add(rMesh);
      this.tomatoRings.push(rMesh);
    }
    ringMat.dispose();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.sound.unlock();

    if (code === 'KeyW' || code === 'ArrowUp') this.input.throttle = true;
    if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = true;
    if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = true;
    if (code === 'KeyD' || code === 'ArrowRight') this.input.right = true;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') this.input.turbo = true;
    if ((code === 'KeyQ' || code === 'KeyF') && !e.repeat) this.activatePower();
    if (code === 'Space' && !e.repeat) this.input.jumpPressed = true;
    if (code === 'KeyC' && !e.repeat) this.cycleCamera();
    if (code === 'KeyR' && !e.repeat && (this.phase === 'playing' || this.phase === 'countdown')) {
      this.respawnPlayer();
    }
    if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
    }
    if (code === 'KeyM' && !e.repeat) this.toggleMute();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') this.input.throttle = false;
    if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = false;
    if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = false;
    if (code === 'KeyD' || code === 'ArrowRight') this.input.right = false;
    if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') this.input.turbo = false;
  };

  public setTouchControl(key: keyof InputState, pressed: boolean): void {
    this.sound.unlock();
    if (key === 'jumpPressed') {
      if (pressed) this.input.jumpPressed = true;
      return;
    }
    this.touchInput[key] = pressed;
  }

  public setTouchSteer(val: number): void {
    this.sound.unlock();
    this.touchSteer = THREE.MathUtils.clamp(val, -1, 1);
  }

  public clearInputs = (): void => {
    this.input.throttle = false;
    this.input.brake = false;
    this.input.left = false;
    this.input.right = false;
    this.input.turbo = false;
    this.input.jumpPressed = false;
    this.touchInput = {};
    this.touchSteer = 0;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.clearInputs();
  };

  private clearRacers(): void {
    for (const r of this.racers) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
    }
    this.racers = [];
  }

  private spawnRacers(): void {
    this.clearRacers();
    const isRace = this.mode === 'race' && this.phase !== 'menu';

    const playerRig = createRcVehicle(this.vehicleId, this.textures, undefined, undefined, this.characterId);
    this.scene.add(playerRig.root);

    const gridOffset = isRace ? -2.2 : 0;
    const player: RacerState = {
      id: 'player',
      name: CHARACTER_SPECS[this.characterId].name,
      color: VEHICLE_SPECS[this.vehicleId].primaryColor,
      isPlayer: true,
      rig: playerRig,
      s: (this.track.length + 0.5) % this.track.length,
      lateral: isRace ? -1.4 : 0,
      lateralVel: 0,
      headingOffset: 0,
      speed: 0,
      height: 0,
      vy: 0,
      pitch: 0,
      roll: 0,
      suspOffset: 0,
      suspVel: 0,
      airTime: 0,
      airPitch: 0,
      wheelSpin: 0,
      steerVisual: 0,
      antPitch: 0,
      antPitchVel: 0,
      antRoll: 0,
      antRollVel: 0,
      nitro: 55,
      boostTimer: 0,
      isBoosting: false,
      surface: 'wood',
      prevSurface: 'wood',
      lap: 1,
      totalS: 0,
      finishTimeMs: null,
      aiBaseSpeedRatio: 1,
      aiTargetLane: 0,
      aiLaneTimer: 1,
      bonkCooldown: 0,
    };
    this.racers.push(player);

    if (isRace) {
      const brotherId: CharacterId = this.characterId === 'ryan' ? 'joao' : 'ryan';
      const brotherSpec = CHARACTER_SPECS[brotherId];
      const aiDefs: Array<{
        id: string;
        name: string;
        model: VehicleId;
        color: string;
        cap: number;
        char?: CharacterId;
        lat: number;
        sOff: number;
        spd: number;
      }> = [
        {
          id: 'brother',
          name: brotherSpec.name,
          model: brotherId === 'ryan' ? 'buggy' : 'cobra',
          color: brotherId === 'ryan' ? '#d93829' : '#10b981',
          cap: 0xfacc15,
          char: brotherId,
          lat: 1.5,
          sOff: 1.6,
          spd: 0.91,
        },
        { id: 'ai2', name: 'Brotinho', model: 'cobra', color: '#22a36a', cap: 0xffffff, lat: -1.5, sOff: 3.6 + gridOffset, spd: 0.85 },
        { id: 'ai3', name: 'Girassol', model: 'pickup', color: '#f59e0b', cap: 0x1e293b, lat: 1.5, sOff: 5.4 + gridOffset, spd: 0.81 },
      ];
      for (const a of aiDefs) {
        const rig = createRcVehicle(a.model, this.textures, a.color, a.cap, a.char);
        this.scene.add(rig.root);
        this.racers.push({
          id: a.id,
          name: a.name,
          color: a.color,
          isPlayer: false,
          rig,
          s: (a.sOff + this.track.length) % this.track.length,
          lateral: a.lat,
          lateralVel: 0,
          headingOffset: 0,
          speed: 0,
          height: 0,
          vy: 0,
          pitch: 0,
          roll: 0,
          suspOffset: 0,
          suspVel: 0,
          airTime: 0,
          airPitch: 0,
          wheelSpin: 0,
          steerVisual: 0,
          antPitch: 0,
          antPitchVel: 0,
          antRoll: 0,
          antRollVel: 0,
          nitro: 40,
          boostTimer: 0,
          isBoosting: false,
          surface: 'wood',
          prevSurface: 'wood',
          lap: 1,
          totalS: a.sOff,
          finishTimeMs: null,
          aiBaseSpeedRatio: a.spd,
          aiTargetLane: a.lat,
          aiLaneTimer: 1.5 + Math.random() * 2,
          bonkCooldown: 0,
        });
      }
    }

    for (const r of this.racers) {
      this.syncRacerTransform(r, 0.016);
    }
  }

  private resetCollectibles(): void {
    for (const seed of this.track.seeds) {
      seed.collected = false;
      seed.respawnTimer = 0;
      seed.mesh.visible = true;
    }
  }

  public selectVehicle(id: VehicleId): void {
    if (this.vehicleId === id) return;
    this.vehicleId = id;
    this.saveData.lastVehicle = id;
    persistSaveData(this.saveData);
    this.spawnRacers();
    this.emitHud();
  }

  public selectCharacter(id: CharacterId): void {
    if (this.characterId === id) return;
    this.characterId = id;
    this.saveData.lastCharacter = id;
    persistSaveData(this.saveData);
    this.spawnRacers();
    this.emitHud();
  }

  public activatePower(): void {
    if (this.phase !== 'playing' || this.powerCharge < 100 || this.powerTimer > 0) return;
    const p = this.racers[0];
    if (!p) return;

    this.sound.unlock();
    this.powerCharge = 0;

    if (this.characterId === 'ryan') {
      // Ryan: Olho de Aventureiro — reveals danger rings, magnets seeds & sharpens speed!
      this.powerTimer = 6.5;
      p.boostTimer = Math.max(p.boostTimer, 1.4);
      this.sound.playPickup();
      this.sound.playTurbo();
      this.particles.emitBurst(p.rig.root.position.x, p.rig.root.position.y + 0.6, p.rig.root.position.z, 0xfde047, 18, 5.5);
      this.triggerCallout('Olho de Aventureiro!', 'gold');
    } else {
      // João: Giz Mágico — draws a real glowing green chalk bridge ramp directly ahead!
      this.powerTimer = 4.5;
      this.chalkBridgeS = (p.s + 8.5) % this.track.length;
      this.chalkBridgeLat = p.lateral;
      this.chalkBridgeUsed = false;

      const sp = this.track.sampleAtS(this.chalkBridgeS, this._sample);
      const pos = sp.position.clone().addScaledVector(sp.right, this.chalkBridgeLat);
      this.chalkBridgeMesh.position.copy(pos);
      const yaw = Math.atan2(-sp.tangent.x, -sp.tangent.z);
      this.chalkBridgeMesh.rotation.set(0, yaw, 0);
      this.chalkBridgeMesh.visible = true;

      this.sound.playJump(true);
      this.sound.playPickup();
      this.particles.emitBurst(pos.x, pos.y + 1.0, pos.z, 0x22c55e, 22, 6.2);
      this.triggerCallout('Giz Mágico!', 'green');
    }
    this.emitHud();
  }

  private applyTrackAtmosphere(id: TrackId): void {
    const isSunset = id === 'orquidario';
    const sky = isSunset ? 0xf2c299 : id === 'jardim' ? 0xbce0d8 : 0xcde3c4;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.FogExp2(sky, isSunset ? 0.0092 : 0.0085);
    this.sunLight.color.setHex(isSunset ? 0xffcf88 : 0xfff0c7);
    this.sunLight.intensity = isSunset ? 2.35 : 2.15;
  }

  public selectTrack(id: TrackId): void {
    if (this.trackId === id) return;
    this.trackId = id;
    this.saveData.lastTrack = id;
    persistSaveData(this.saveData);
    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = buildGreenhouseTrack(id, this.textures);
    this.scene.add(this.track.group);
    this.applyTrackAtmosphere(id);
    this.rebuildTomatoRings();
    this.spawnRacers();
    this.snapCameraForMenu();
    this.emitHud();
  }

  public selectMode(mode: GameMode): void {
    this.mode = mode;
    this.emitHud();
  }

  public launchRace(opts: {
    mode: GameMode;
    trackId: TrackId;
    vehicleId: VehicleId;
    characterId: CharacterId;
  }): void {
    const trackChanged = opts.trackId !== this.trackId;
    this.mode = opts.mode;
    this.trackId = opts.trackId;
    this.vehicleId = opts.vehicleId;
    this.characterId = opts.characterId;
    this.saveData.lastTrack = opts.trackId;
    this.saveData.lastVehicle = opts.vehicleId;
    this.saveData.lastCharacter = opts.characterId;
    persistSaveData(this.saveData);
    if (trackChanged) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = buildGreenhouseTrack(opts.trackId, this.textures);
      this.scene.add(this.track.group);
      this.rebuildTomatoRings();
    }
    this.applyTrackAtmosphere(opts.trackId);
    this.startRace();
  }

  public startRace(): void {
    this.sound.unlock();
    this.resetCollectibles();
    this.phase = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownInt = 4;
    this.raceTimeMs = 0;
    this.lapStartMs = 0;
    this.currentBestLapMs = null;
    this.seedsThisRace = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.powerCharge = 80;
    this.powerTimer = 0;
    this.chalkBridgeMesh.visible = false;
    this.magnifierBeam.visible = false;
    for (const r of this.tomatoRings) r.visible = false;
    this.isNewRecord = false;
    this.lastMedal = 'none';
    this.callout = null;
    this.spawnRacers();
    this.snapCameraBehindPlayer();
    this.sound.setDrivingActive(true);
    this.emitHud();
  }

  public returnToMenu(): void {
    this.phase = 'menu';
    this.sound.setDrivingActive(false);
    this.spawnRacers();
    this.snapCameraForMenu();
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.clearInputs();
      this.phase = 'paused';
      this.sound.setDrivingActive(false);
      this.emitHud();
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
      this.sound.setDrivingActive(true);
      this.lastTs = performance.now();
      this.emitHud();
    }
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'macro', 'high'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.triggerCallout(
      this.cameraMode === 'chase' ? 'Câmera Clássica' : this.cameraMode === 'macro' ? 'Câmera Macro RC' : 'Câmera Alta',
      'blue',
    );
    this.emitHud();
  }

  public toggleMute(): void {
    this.saveData.muted = !this.saveData.muted;
    this.sound.setMuted(this.saveData.muted);
    persistSaveData(this.saveData);
    this.emitHud();
  }

  public respawnPlayer(): void {
    const p = this.racers[0];
    if (!p) return;
    p.lateral = 0;
    p.lateralVel = 0;
    p.headingOffset = 0;
    p.height = 1.1;
    p.vy = 0;
    p.speed = Math.min(p.speed, 8);
    p.airPitch = 0;
    this.triggerCallout('Na pista!', 'blue');
  }

  private triggerCallout(text: string, tone: 'gold' | 'green' | 'blue' | 'red'): void {
    this.calloutId++;
    this.callout = { id: this.calloutId, text, tone };
    this.calloutTimer = 1.15;
  }

  private snapCameraForMenu(): void {
    const p = this.racers[0];
    if (!p) return;
    this.track.sampleAtS(p.s, this._sample);
    this._camSmoothPos.copy(this._sample.position).add(new THREE.Vector3(3.8, 2.3, 4.8));
    this._camSmoothLook.copy(this._sample.position).add(new THREE.Vector3(0, 0.75, 0));
    this.camera.position.copy(this._camSmoothPos);
    this.camera.lookAt(this._camSmoothLook);
  }

  private snapCameraBehindPlayer(): void {
    const p = this.racers[0];
    if (!p) return;
    this.track.sampleAtS(p.s, this._sample);
    this._camSmoothPos
      .copy(this._sample.position)
      .addScaledVector(this._sample.tangent, -5.8)
      .add(new THREE.Vector3(0, 2.9, 0));
    this._camSmoothLook.copy(this._sample.position).addScaledVector(this._sample.tangent, 6);
    this.camera.position.copy(this._camSmoothPos);
    this.camera.lookAt(this._camSmoothLook);
  }

  private updatePlayer(p: RacerState, dt: number): void {
    const spec = VEHICLE_SPECS[this.vehicleId];
    const th = this.input.throttle || Boolean(this.touchInput.throttle);
    const br = this.input.brake || Boolean(this.touchInput.brake);
    const lt = this.input.left || Boolean(this.touchInput.left);
    const rt = this.input.right || Boolean(this.touchInput.right);
    const turboBtn = this.input.turbo || Boolean(this.touchInput.turbo);

    const kbdSteer = (lt ? 1 : 0) - (rt ? 1 : 0);
    const steerInput = THREE.MathUtils.clamp(kbdSteer - this.touchSteer, -1, 1);
    p.steerVisual = THREE.MathUtils.damp(p.steerVisual, steerInput * 0.45, 11, dt);

    // Surface properties
    const sInfo = this.track.getSurfaceAt(p.s, p.lateral);
    p.prevSurface = p.surface;
    p.surface = p.height > 0.25 ? p.surface : sInfo.surface;

    const onGround = p.height <= 0.05 && p.vy <= 0.1;

    // Entering water puddle splash burst & audio
    if (onGround && p.surface === 'water' && p.prevSurface !== 'water' && p.speed > 4) {
      this.sound.playSplash();
      this.particles.emitWaterSplash(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z, 0, 0, 10);
    }

    // Driving over green turbo boost pad!
    if (onGround && sInfo.surface === 'boost' && p.boostTimer < 0.35) {
      p.boostTimer = 1.25;
      p.nitro = Math.min(100, p.nitro + 18);
      this.sound.playTurbo();
      this.triggerCallout('Turbo!', 'green');
    }

    // Manual Nitro activation
    const wantsNitro = turboBtn && p.nitro > 4;
    if (wantsNitro) {
      if (!p.isBoosting) this.sound.playTurbo();
      p.nitro = Math.max(0, p.nitro - dt * 36);
      p.isBoosting = true;
    } else if (p.boostTimer > 0) {
      p.boostTimer = Math.max(0, p.boostTimer - dt);
      p.isBoosting = true;
    } else {
      p.isBoosting = false;
      p.nitro = Math.min(100, p.nitro + dt * 4.5);
    }

    const charSpec = CHARACTER_SPECS[this.characterId];
    const ryanPowerActive = this.characterId === 'ryan' && this.powerTimer > 0;

    // Power charge grows passively + faster when collecting golden seeds
    if (this.powerTimer > 0) {
      this.powerTimer = Math.max(0, this.powerTimer - dt);
      if (this.powerTimer <= 0) {
        this.chalkBridgeMesh.visible = false;
        this.magnifierBeam.visible = false;
        for (const ring of this.tomatoRings) ring.visible = false;
      }
    } else {
      this.powerCharge = Math.min(100, this.powerCharge + dt * 9.5);
    }

    // Speed & surface drag
    const surfaceMaxMult =
      sInfo.surface === 'water' ? 0.84 : sInfo.surface === 'mud' ? 0.88 : 1.0;
    const effectiveMax =
      (spec.maxSpeed + (p.isBoosting ? spec.turboPower + charSpec.turboBonus : 0) + (ryanPowerActive ? 4.5 : 0)) *
      surfaceMaxMult;

    if (onGround) {
      if (th || p.isBoosting) {
        const boostAccel = p.isBoosting ? spec.accel * 1.45 : spec.accel;
        p.speed = Math.min(effectiveMax, p.speed + boostAccel * dt);
      } else if (br) {
        p.speed = Math.max(-9, p.speed - spec.accel * 1.45 * dt);
      } else {
        const drag = sInfo.surface === 'mud' ? 10 : sInfo.surface === 'water' ? 11.5 : 7.2;
        if (Math.abs(p.speed) < drag * dt) p.speed = 0;
        else p.speed -= Math.sign(p.speed) * drag * dt;
      }
      // Subtle steering friction
      if (Math.abs(steerInput) > 0 && p.speed > 10 && !p.isBoosting) {
        p.speed -= (sInfo.surface === 'mud' ? 2.4 : 1.0) * dt;
      }
    } else {
      // Mild air drag & mid-air nose trim!
      p.speed *= Math.max(0.95, 1 - dt * 0.14);
      if (th) p.airPitch = THREE.MathUtils.damp(p.airPitch, -0.28, 4, dt);
      else if (br) p.airPitch = THREE.MathUtils.damp(p.airPitch, 0.28, 4, dt);
      else p.airPitch = THREE.MathUtils.damp(p.airPitch, 0, 2.5, dt);
    }

    // Steering & arcade drift feel (lower grip in mud!)
    const speedFactor = THREE.MathUtils.clamp(Math.abs(p.speed) / 8, 0, 1);
    const reverseSign = p.speed >= -0.2 ? 1 : -1;
    const gripFactor = sInfo.surface === 'mud' ? 0.78 : sInfo.surface === 'water' ? 0.85 : 1.0;
    const turnRate =
      spec.steerRate *
      charSpec.handlingBonus *
      (ryanPowerActive ? 1.12 : 1.0) *
      (onGround ? 1 : 0.42) *
      gripFactor *
      speedFactor;

    p.headingOffset += steerInput * turnRate * reverseSign * dt;
    // Gentle self-centering toward track forward so steering feels super crisp & forgiving
    const recenterStrength = onGround ? 1.55 : 0.9;
    if (Math.abs(steerInput) < 0.1) {
      p.headingOffset = THREE.MathUtils.damp(p.headingOffset, 0, recenterStrength, dt);
    }
    p.headingOffset = THREE.MathUtils.clamp(p.headingOffset, -1.2, 1.2);

    // Move along spline coordinates
    const ds = Math.cos(p.headingOffset) * p.speed * dt;
    const dLat = -Math.sin(p.headingOffset) * p.speed * dt;
    const prevS = p.s;
    p.s = ((p.s + ds) % this.track.length + this.track.length) % this.track.length;
    p.totalS += ds;
    p.lateral += dLat;

    // Gentle wooden curb bounce (no frustrating hard stops!)
    const maxLat = sInfo.width * 0.5 - p.rig.halfWidth * 0.82;
    if (Math.abs(p.lateral) > maxLat) {
      p.lateral = Math.sign(p.lateral) * maxLat;
      p.headingOffset *= 0.35;
      p.speed *= 0.92;
      p.roll += Math.sign(p.lateral) * -0.14;
      if (p.speed > 6 && this.splashTick % 3 === 0) {
        this.particles.emitDust(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z, 2);
      }
    }

    // Yellow ramp launch!
    const spNow = this.track.sampleAtS(p.s, this._sample);
    if (onGround && p.prevSurface === 'ramp' && spNow.surface !== 'ramp' && p.speed > 8) {
      p.vy = Math.min(13.5, 6.2 + p.speed * 0.24);
      p.height = 0.2;
      p.airTime = 0;
      p.airPitch = 0.18;
      this.sound.playJump(true);
      this.triggerCallout('Voo!', 'gold');
    }

    // João's conjured Magical Chalk Bridge ramp launch!
    if (
      this.characterId === 'joao' &&
      this.chalkBridgeMesh.visible &&
      !this.chalkBridgeUsed &&
      onGround
    ) {
      const dsB = Math.abs(p.s - this.chalkBridgeS);
      if (Math.min(dsB, this.track.length - dsB) < 4.8 && Math.abs(p.lateral - this.chalkBridgeLat) < 2.6) {
        this.chalkBridgeUsed = true;
        p.vy = 11.4;
        p.height = 0.35;
        p.airTime = 0;
        p.boostTimer = Math.max(p.boostTimer, 2.0);
        p.nitro = Math.min(100, p.nitro + 25);
        this.sound.playJump(true);
        this.sound.playTurbo();
        this.particles.emitBurst(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z, 0x4ade80, 20, 6.2);
        this.triggerCallout('Ponte Mágica!', 'green');
      }
    }

    // Manual RC Hop (Space)
    if (this.input.jumpPressed && onGround) {
      p.vy = 6.8;
      p.height = 0.1;
      p.airTime = 0;
      this.sound.playJump(false);
    }
    this.input.jumpPressed = false;

    // Vertical gravity & landing suspension thump
    if (p.height > 0 || p.vy > 0) {
      p.vy -= 21.5 * dt;
      p.height += p.vy * dt;
      p.airTime += dt;
      if (p.height <= 0) {
        p.height = 0;
        const hardDrop = p.vy < -5.5;
        p.suspVel -= Math.min(4.2, Math.abs(p.vy) * 0.35);
        const cleanLanding = p.airTime > 0.55 && Math.abs(p.airPitch) < 0.22;
        if (cleanLanding) {
          p.boostTimer = Math.max(p.boostTimer, 0.95);
          p.nitro = Math.min(100, p.nitro + 18);
          this.triggerCallout('Aterrissagem Perfeita!', 'gold');
          this.particles.emitBurst(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z, 0xfacc15, 14, 5.2);
          this.screenShake = Math.max(this.screenShake, 0.18);
        } else if (hardDrop) {
          this.screenShake = Math.max(this.screenShake, 0.12);
          this.particles.emitDust(p.rig.root.position.x, p.rig.root.position.y, p.rig.root.position.z, 6);
        }
        if (hardDrop || p.airTime > 0.25) {
          this.sound.playLanding(cleanLanding);
        }
        p.vy = 0;
        p.airTime = 0;
        p.airPitch = 0;
      }
    }

    // Suspension & body lean physics
    const targetPitch = onGround
      ? (th || p.isBoosting ? -0.055 : br ? 0.065 : 0) - spNow.slopeY * 0.4
      : p.airPitch - p.vy * 0.025;
    const targetRoll = -steerInput * Math.min(0.16, Math.abs(p.speed) * 0.006);
    p.pitch = THREE.MathUtils.damp(p.pitch, targetPitch, 9, dt);
    p.roll = THREE.MathUtils.damp(p.roll, targetRoll, 9, dt);

    // Lap counting (crossing s = 0 forward)
    if (prevS > this.track.length * 0.78 && p.s < this.track.length * 0.22 && ds > 0) {
      const lapDuration = this.raceTimeMs - this.lapStartMs;
      this.lapStartMs = this.raceTimeMs;
      if (this.currentBestLapMs === null || lapDuration < this.currentBestLapMs) {
        this.currentBestLapMs = lapDuration;
      }
      const totalLaps = TRACK_SPECS[this.trackId].laps;
      if (p.lap >= totalLaps) {
        p.finishTimeMs = this.raceTimeMs;
        this.handleRaceFinish(p);
      } else {
        p.lap++;
        this.sound.playLapFanfare(false);
        this.triggerCallout(p.lap === totalLaps ? 'Volta Final!' : `Volta ${p.lap}/${totalLaps}`, 'gold');
      }
    }

    // Surface particle emissions
    this.splashTick++;
    if (onGround && p.speed > 3.5) {
      const wp = p.rig.root.position;
      if (p.surface === 'water') {
        this.particles.emitWaterSplash(wp.x, wp.y, wp.z, -spNow.tangent.x * 2.5, -spNow.tangent.z * 2.5, 4);
      } else if (p.surface === 'mud' && this.splashTick % 2 === 0) {
        this.particles.emitMudSpray(wp.x, wp.y, wp.z, -spNow.tangent.x * 3, -spNow.tangent.z * 3, 3);
      } else if (this.splashTick % 5 === 0 && Math.abs(steerInput) > 0) {
        this.particles.emitDust(wp.x, wp.y, wp.z, 1);
      }
    }

    if (p.bonkCooldown > 0) p.bonkCooldown -= dt;

    // Update Web Audio engine whine & surface noise
    this.sound.update(Math.abs(p.speed) / spec.maxSpeed, !onGround, p.surface, p.isBoosting);
  }

  private updateAiRacer(r: RacerState, playerTotalS: number, dt: number): void {
    const sInfo = this.track.getSurfaceAt(r.s, r.lateral);
    r.surface = sInfo.surface;

    // Rubber-banding keeps the pack close and thrilling!
    const delta = r.totalS - playerTotalS;
    let rubberMult = 1.0;
    if (delta > 32) rubberMult = 0.87;
    else if (delta < -26) rubberMult = 1.13;

    const targetSpeed = 24.5 * r.aiBaseSpeedRatio * rubberMult * (sInfo.surface === 'mud' ? 0.9 : 1);
    r.speed = THREE.MathUtils.damp(r.speed, targetSpeed, 2.5, dt);

    // Periodic lane weaving + avoiding rolling tomatoes
    r.aiLaneTimer -= dt;
    if (r.aiLaneTimer <= 0) {
      r.aiLaneTimer = 1.6 + Math.random() * 2.2;
      r.aiTargetLane = (Math.random() - 0.5) * (sInfo.width - 2.6);
    }

    for (const tom of this.track.tomatoes) {
      const dsAhead = ((tom.s - r.s) + this.track.length) % this.track.length;
      if (dsAhead > 0 && dsAhead < 14 && Math.abs(tom.lateralOffset - r.lateral) < tom.radius + 1.1) {
        r.aiTargetLane = tom.lateralOffset > 0 ? -sInfo.width * 0.28 : sInfo.width * 0.28;
      }
    }

    const latDiff = r.aiTargetLane - r.lateral;
    r.lateral += THREE.MathUtils.clamp(latDiff * 2.2, -5.5, 5.5) * dt;
    const maxLat = sInfo.width * 0.5 - 0.9;
    r.lateral = THREE.MathUtils.clamp(r.lateral, -maxLat, maxLat);
    r.headingOffset = THREE.MathUtils.damp(r.headingOffset, -latDiff * 0.14, 6, dt);
    r.steerVisual = THREE.MathUtils.damp(r.steerVisual, THREE.MathUtils.clamp(latDiff * 0.18, -0.4, 0.4), 7, dt);

    const prevS = r.s;
    const ds = r.speed * dt;
    r.s = (r.s + ds) % this.track.length;
    r.totalS += ds;

    // AI ramp hops
    const spNow = this.track.sampleAtS(r.s, this._sample);
    if (r.height <= 0.05 && r.prevSurface === 'ramp' && spNow.surface !== 'ramp') {
      r.vy = 7.2 + r.speed * 0.18;
      r.height = 0.2;
    }
    r.prevSurface = spNow.surface;

    if (r.height > 0 || r.vy > 0) {
      r.vy -= 21 * dt;
      r.height += r.vy * dt;
      if (r.height <= 0) {
        r.height = 0;
        r.vy = 0;
      }
    }

    if (prevS > this.track.length * 0.78 && r.s < this.track.length * 0.22) {
      const totalLaps = TRACK_SPECS[this.trackId].laps;
      if (r.lap >= totalLaps && r.finishTimeMs === null) {
        r.finishTimeMs = this.raceTimeMs;
      } else {
        r.lap++;
      }
    }

    r.pitch = THREE.MathUtils.damp(r.pitch, -spNow.slopeY * 0.35, 8, dt);
    r.roll = THREE.MathUtils.damp(r.roll, -r.headingOffset * 0.25, 8, dt);
  }

  private updateObstaclesAndPickups(dt: number): void {
    const p = this.racers[0];
    if (!p) return;

    const ryanActive = this.characterId === 'ryan' && this.powerTimer > 0 && this.phase === 'playing';
    this.magnifierBeam.visible = ryanActive;
    if (ryanActive) {
      this.magnifierBeam.position.copy(p.rig.root.position);
      this.magnifierBeam.quaternion.copy(p.rig.root.quaternion);
      this.magnifierBeam.position.y += 0.55;
    }

    // Giant rolling tomatoes oscillate smoothly across lanes
    for (let ti = 0; ti < this.track.tomatoes.length; ti++) {
      const tom = this.track.tomatoes[ti];
      tom.lateralOffset = Math.sin(this.elapsed * tom.speed + tom.phase) * tom.amplitude;
      const sp = this.track.sampleAtS(tom.s, this._sample);
      const maxAmp = Math.max(0.5, sp.width * 0.5 - tom.radius * 0.9);
      tom.lateralOffset = THREE.MathUtils.clamp(tom.lateralOffset, -maxAmp, maxAmp);

      tom.pos.copy(sp.position).addScaledVector(sp.right, tom.lateralOffset);
      tom.pos.y += tom.radius * 0.82;
      tom.mesh.position.copy(tom.pos);
      tom.mesh.rotation.z = -tom.lateralOffset * 0.95;

      // Ryan's Olho de Aventureiro warning rings highlight hazards ahead!
      const ring = this.tomatoRings[ti];
      if (ring) {
        ring.visible = ryanActive;
        if (ryanActive) {
          ring.position.set(tom.pos.x, sp.position.y + 0.14, tom.pos.z);
          const sc = 1.0 + Math.sin(this.elapsed * 8 + ti) * 0.12;
          ring.scale.setScalar(sc);
        }
      }

      if (tom.wobble > 0) {
        tom.wobble = Math.max(0, tom.wobble - dt * 3.5);
        const sq = 1 + Math.sin(tom.wobble * 16) * 0.2 * tom.wobble;
        tom.mesh.scale.set(sq, 1 / sq, sq);
      } else {
        tom.mesh.scale.set(1, 1, 1);
      }

      if (tom.hitCooldown > 0) tom.hitCooldown -= dt;

      // Player vs rolling tomato collision
      if (this.phase === 'playing' && tom.hitCooldown <= 0 && p.bonkCooldown <= 0 && p.height < tom.radius * 1.45) {
        const dx = p.rig.root.position.x - tom.pos.x;
        const dz = p.rig.root.position.z - tom.pos.z;
        const minDist = tom.radius + 0.72;
        if (dx * dx + dz * dz < minDist * minDist) {
          tom.hitCooldown = 0.8;
          tom.wobble = 1.0;
          p.bonkCooldown = 0.55;
          p.speed *= 0.52;
          p.vy = Math.max(p.vy, 3.6);
          p.height = Math.max(p.height, 0.12);
          p.lateral += p.lateral >= tom.lateralOffset ? 0.65 : -0.65;
          this.screenShake = Math.max(this.screenShake, 0.34);
          this.sound.playBonk();
          this.particles.emitBurst(tom.pos.x, tom.pos.y, tom.pos.z, 0xe53322, 16, 6.2);
          this.triggerCallout('Tomataço!', 'red');
          this.combo = 0;
        }
      }
    }

    // Golden seeds / dewdrops collectibles (Ryan's Olho de Aventureiro magnets them!)
    const magnetRangeSq = ryanActive ? 74 : CHARACTER_SPECS[this.characterId].seedMagnetBonus * 2.25;
    for (const seed of this.track.seeds) {
      if (seed.collected) {
        seed.respawnTimer -= dt;
        if (seed.respawnTimer <= 0) {
          seed.collected = false;
          seed.mesh.visible = true;
        }
        continue;
      }
      seed.mesh.rotation.y = this.elapsed * 2.6 + seed.s * 0.2;
      seed.mesh.position.y = seed.pos.y + Math.sin(this.elapsed * 3.8 + seed.s) * 0.18;

      if (this.phase === 'playing') {
        const dx = p.rig.root.position.x - seed.pos.x;
        const dy = p.rig.root.position.y + 0.45 - seed.mesh.position.y;
        const dz = p.rig.root.position.z - seed.pos.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (ryanActive && distSq < magnetRangeSq && distSq > 2.2) {
          // Pull visual slightly toward Ryan when magnified
          seed.mesh.position.lerp(p.rig.root.position, Math.min(1, dt * 8));
        }
        if (distSq < (ryanActive ? 9.5 : 2.25 * CHARACTER_SPECS[this.characterId].seedMagnetBonus)) {
          seed.collected = true;
          seed.respawnTimer = 11;
          seed.mesh.visible = false;
          this.seedsThisRace++;
          this.saveData.totalSeeds++;
          this.combo++;
          this.comboTimer = 2.6;
          p.nitro = Math.min(100, p.nitro + 12);
          if (this.powerTimer <= 0) {
            this.powerCharge = Math.min(100, this.powerCharge + 10);
          }
          this.sound.playPickup();
          this.particles.emitBurst(seed.pos.x, seed.mesh.position.y, seed.pos.z, 0xfacc15, 9, 4.0);
        }
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Gentle breeze sway on hanging terracotta planters
    for (const hp of this.track.hangingPlanters) {
      hp.group.rotation.z = Math.sin(this.elapsed * 0.9 + hp.phase) * 0.055;
      hp.group.rotation.x = Math.cos(this.elapsed * 0.7 + hp.phase) * 0.035;
    }

    // Scroll water caustics & boost pad chevrons
    this.textures.waterCaustics.offset.y -= dt * 0.42;
    this.textures.waterCaustics.offset.x += dt * 0.08;
    this.textures.boostPad.offset.y -= dt * 1.6;

    // Gentle shimmer on pouring watering can stream
    for (const st of this.track.streamMeshes) {
      st.mesh.scale.x = 0.92 + Math.sin(this.elapsed * 14) * 0.08;
      st.mesh.scale.z = 0.92 + Math.cos(this.elapsed * 12) * 0.08;
    }
  }

  private syncRacerTransform(r: RacerState, dt: number): void {
    const sp = this.track.sampleAtS(r.s, this._sample);
    this._worldPos.copy(sp.position).addScaledVector(sp.right, r.lateral);
    const groundY = this._worldPos.y;
    this._worldPos.y += r.height;
    r.rig.root.position.copy(this._worldPos);

    // Orient forward along track tangent (-Z is vehicle forward)
    const yaw = Math.atan2(-sp.tangent.x, -sp.tangent.z) + r.headingOffset;
    this._euler.set(r.pitch, yaw, r.roll, 'YXZ');
    this._worldQuat.setFromEuler(this._euler);
    r.rig.root.quaternion.copy(this._worldQuat);

    // Keep contact shadow grounded neatly right on the track below the jumping car
    r.rig.contactShadow.position.y = Math.max(0.03, groundY - this._worldPos.y + 0.04);
    const shadowScale = THREE.MathUtils.clamp(1 - r.height * 0.14, 0.45, 1.05);
    r.rig.contactShadow.scale.setScalar(shadowScale);
    (r.rig.contactShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.clamp(
      0.72 - r.height * 0.12,
      0.18,
      0.72,
    );

    // Spring suspension bounce on body
    const k = 120;
    const damp = 14;
    const acc = -k * r.suspOffset - damp * r.suspVel;
    r.suspVel += acc * dt;
    r.suspOffset += r.suspVel * dt;
    r.rig.bodyGroup.position.y = THREE.MathUtils.clamp(r.suspOffset, -0.14, 0.16);

    // Wheel spin & front wheel pivot steering
    r.wheelSpin -= (r.speed / r.rig.wheelRadius) * dt;
    for (const w of r.rig.wheelsSpin) {
      w.rotation.x = r.wheelSpin;
    }
    for (const pv of r.rig.wheelPivotsFront) {
      pv.rotation.y = r.steerVisual;
    }

    // Bobbing tiny driver head
    r.rig.driverHead.rotation.y = r.steerVisual * 0.9;
    r.rig.driverHead.rotation.z = -r.roll * 1.4;

    // Flexible spring-damper RC antenna whipping dynamically!
    const targetAntPitch = THREE.MathUtils.clamp(r.speed * 0.018 + (r.isBoosting ? 0.35 : 0), -0.35, 0.72);
    const targetAntRoll = THREE.MathUtils.clamp(-r.steerVisual * 0.85, -0.55, 0.55);
    r.antPitchVel += ((targetAntPitch - r.antPitch) * 65 - r.antPitchVel * 7) * dt;
    r.antRollVel += ((targetAntRoll - r.antRoll) * 65 - r.antRollVel * 7) * dt;
    r.antPitch += r.antPitchVel * dt;
    r.antRoll += r.antRollVel * dt;
    r.rig.antennaPivot.rotation.x = -r.antPitch;
    r.rig.antennaPivot.rotation.z = r.antRoll;
    r.rig.antennaUpper.rotation.x = -r.antPitch * 0.85;
    r.rig.antennaUpper.rotation.z = r.antRoll * 0.75;

    // Turbo tail flame flicker
    for (const fl of r.rig.turboFlames) {
      fl.visible = r.isBoosting && r.speed > 4;
      if (fl.visible) {
        fl.scale.set(1, 1, 0.75 + Math.random() * 0.65);
      }
    }

    // Active brother power aura & animated magnifying glass / green crayon prop
    const showPower = r.isPlayer && this.powerTimer > 0;
    r.rig.powerAura.visible = showPower;
    if (showPower) {
      const pulse = 1 + Math.sin(this.elapsed * 10) * 0.12;
      r.rig.powerAura.scale.setScalar(pulse);
      r.rig.powerAura.rotation.z = this.elapsed * 2.8;
    }
    if (r.rig.powerProp) {
      const lift = showPower ? 1.38 : 1.0;
      r.rig.powerProp.scale.setScalar(THREE.MathUtils.damp(r.rig.powerProp.scale.x, lift, 8, dt));
    }
  }

  private handleRaceFinish(p: RacerState): void {
    this.phase = 'finished';
    this.sound.setDrivingActive(false);
    this.sound.playLapFanfare(true);

    const key = `${this.trackId}_${this.mode}`;
    const prevBest = this.saveData.bestTimes[key];
    if (prevBest === undefined || p.finishTimeMs! < prevBest) {
      this.saveData.bestTimes[key] = p.finishTimeMs!;
      this.isNewRecord = true;
    }

    const spec = TRACK_SPECS[this.trackId];
    this.lastMedal = computeMedal(p.finishTimeMs!, spec.goldTimeMs, spec.silverTimeMs, spec.bronzeTimeMs);
    const medalRank: Record<MedalTier, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
    const prevMedal = this.saveData.medals[key] ?? 'none';
    if (medalRank[this.lastMedal] > medalRank[prevMedal]) {
      this.saveData.medals[key] = this.lastMedal;
    }

    if (this.mode === 'race') {
      const playerPos = this.getSortedRacers().findIndex((r) => r.isPlayer) + 1;
      if (playerPos === 1) {
        this.saveData.raceWins[this.trackId] = (this.saveData.raceWins[this.trackId] ?? 0) + 1;
      }
    }

    if (this.currentBestLapMs !== null) {
      const lapKey = this.trackId;
      if (this.saveData.bestLaps[lapKey] === undefined || this.currentBestLapMs < this.saveData.bestLaps[lapKey]) {
        this.saveData.bestLaps[lapKey] = this.currentBestLapMs;
      }
    }
    persistSaveData(this.saveData);
    this.emitHud();
  }

  private updateCamera(dt: number): void {
    const p = this.racers[0];
    if (!p) return;

    this.track.sampleAtS(p.s, this._sample);

    if (this.phase === 'menu') {
      // Showcase orbit starting toward front 3/4 view so Ryan/João's smiling faces & props shine!
      const angle = Math.PI + 0.55 + Math.sin(this.elapsed * 0.35) * 1.15;
      const dist = 4.3;
      const targetPos = p.rig.root.position;
      this._camTargetPos.set(
        targetPos.x + Math.sin(angle) * dist,
        targetPos.y + 1.85 + Math.sin(this.elapsed * 0.5) * 0.15,
        targetPos.z + Math.cos(angle) * dist,
      );
      this._camLookAt.set(targetPos.x, targetPos.y + 0.68, targetPos.z);
      this._camSmoothPos.lerp(this._camTargetPos, 1 - Math.exp(-3.5 * dt));
      this._camSmoothLook.lerp(this._camLookAt, 1 - Math.exp(-4.5 * dt));
      this.camera.position.copy(this._camSmoothPos);
      this.camera.lookAt(this._camSmoothLook);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 46, 3, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Dynamic chase camera presets matching toy-RC perspective from the reference video
    const backDist = this.cameraMode === 'macro' ? 3.9 : this.cameraMode === 'high' ? 8.2 : 5.7;
    const camHeight = this.cameraMode === 'macro' ? 1.85 : this.cameraMode === 'high' ? 4.8 : 2.75;
    const lookAhead = this.cameraMode === 'macro' ? 8.5 : 7.0;

    this._forward.copy(this._sample.tangent);
    this._camTargetPos
      .copy(p.rig.root.position)
      .addScaledVector(this._forward, -backDist)
      .add(new THREE.Vector3(0, camHeight, 0));

    this._camLookAt
      .copy(p.rig.root.position)
      .addScaledVector(this._forward, lookAhead)
      .add(new THREE.Vector3(0, 0.85, 0));

    const smoothK = this.phase === 'countdown' ? 6 : 8.5;
    this._camSmoothPos.lerp(this._camTargetPos, 1 - Math.exp(-smoothK * dt));
    this._camSmoothLook.lerp(this._camLookAt, 1 - Math.exp(-10.5 * dt));

    this.camera.position.copy(this._camSmoothPos);
    if (this.screenShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake = Math.max(0, this.screenShake - dt * 1.4);
    }
    this.camera.lookAt(this._camSmoothLook);

    // Subtle speed-based FOV widening + portrait aspect compensation for mobile phones
    const aspectBonus = this.camera.aspect < 1 ? Math.min(24, (1 - this.camera.aspect) * 40) : 0;
    const targetFov =
      58 + aspectBonus + THREE.MathUtils.clamp((p.speed / 30) * 14, 0, 14) + (p.isBoosting ? 7 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    this.camera.updateProjectionMatrix();

    // Keep shadow frustum centered neatly around the player car for crisp shadows everywhere
    this.sunLight.position.set(p.rig.root.position.x + 28, p.rig.root.position.y + 46, p.rig.root.position.z + 22);
    this.sunLight.target.position.copy(p.rig.root.position);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const cInt = Math.ceil(this.countdownTimer);
      if (cInt < this.lastCountdownInt && cInt >= 0) {
        this.lastCountdownInt = cInt;
        this.sound.playCountdown(cInt === 0);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'playing';
        this.triggerCallout('Vai!', 'green');
      }
    } else if (this.phase === 'playing') {
      this.raceTimeMs += dt * 1000;
      const p = this.racers[0];
      if (p) this.updatePlayer(p, dt);
      for (let i = 1; i < this.racers.length; i++) {
        this.updateAiRacer(this.racers[i], p?.totalS ?? 0, dt);
      }
    } else if (this.phase === 'finished') {
      // Gentle coast after finish line
      const p = this.racers[0];
      if (p) {
        p.speed *= Math.max(0.85, 1 - dt * 1.4);
        p.isBoosting = false;
        p.s = (p.s + p.speed * dt) % this.track.length;
      }
    }

    this.updateObstaclesAndPickups(dt);

    for (const r of this.racers) {
      this.syncRacerTransform(r, dt);
    }

    this.updateCamera(dt);
    const focus = this.racers[0]?.rig.root.position;
    this.particles.update(dt, this.elapsed, focus?.x ?? 0, focus?.z ?? 0);

    this.hudTick += dt;
    if (this.hudTick >= 0.065) {
      this.hudTick = 0;
      this.emitHud();
    }
  }

  private getSortedRacers(): RacerState[] {
    return [...this.racers].sort((a, b) => {
      if (a.finishTimeMs !== null && b.finishTimeMs !== null) return a.finishTimeMs - b.finishTimeMs;
      if (a.finishTimeMs !== null) return -1;
      if (b.finishTimeMs !== null) return 1;
      return b.totalS - a.totalS;
    });
  }

  private emitHud(): void {
    const p = this.racers[0];
    const sorted = this.getSortedRacers();
    const position = Math.max(1, sorted.findIndex((r) => r.isPlayer) + 1);

    this.onHud({
      phase: this.phase,
      mode: this.mode,
      trackId: this.trackId,
      vehicleId: this.vehicleId,
      characterId: this.characterId,
      cameraMode: this.cameraMode,
      countdown: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh: Math.round(Math.abs(p?.speed ?? 0) * 3.1),
      nitro: Math.round(p?.nitro ?? 0),
      powerCharge: Math.round(this.powerCharge),
      powerActive: this.powerTimer > 0,
      isBoosting: Boolean(p?.isBoosting),
      isAirborne: Boolean(p && p.height > 0.15),
      surface: p?.surface ?? 'wood',
      lap: p?.lap ?? 1,
      totalLaps: TRACK_SPECS[this.trackId].laps,
      position,
      totalRacers: this.racers.length,
      raceTimeMs: this.raceTimeMs,
      currentLapMs: this.raceTimeMs - this.lapStartMs,
      bestLapMs: this.currentBestLapMs,
      seeds: this.seedsThisRace,
      totalSeedsBanked: this.saveData.totalSeeds,
      combo: this.combo,
      wrongWay: Boolean(p && Math.abs(p.headingOffset) > 1.08 && p.speed > 4),
      progress: p ? p.s / this.track.length : 0,
      racerStandings: sorted.map((r) => ({
        name: r.name,
        color: r.color,
        isPlayer: r.isPlayer,
        finishTimeMs: r.finishTimeMs,
        progressTotal: r.totalS,
      })),
      callout: this.callout,
      isNewRecord: this.isNewRecord,
      medal: this.lastMedal,
      muted: this.saveData.muted,
      unlockedVehicles: ['cobra', 'buggy', 'pickup'],
      bestTimes: { ...this.saveData.bestTimes },
    });
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTs) / 1000));
    this.lastTs = now;

    if (this.phase !== 'paused') {
      this.stepSimulation(dt);
    }
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.clearRacers();
    this.track.dispose();
    for (const ring of this.tomatoRings) {
      this.scene.remove(ring);
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    }
    this.scene.remove(this.chalkBridgeMesh);
    this.scene.remove(this.magnifierBeam);
    this.magnifierBeam.geometry.dispose();
    (this.magnifierBeam.material as THREE.Material).dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
