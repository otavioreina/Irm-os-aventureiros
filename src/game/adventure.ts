import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { addBrotherHair, addBrotherTorsoGear, buildBrotherMaterials, createBrotherProp } from './brotherRig';
import { ParticleSystem } from './particles';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  ADVENTURE_STAGE_LIST,
  ADVENTURE_STAGES,
  type AdventureHudSnapshot,
  type AdventureStageId,
  CHARACTER_SPECS,
  type CharacterId,
  computeMedal,
  loadSaveData,
  type MedalTier,
  persistSaveData,
  type SaveData,
  type VillainState,
} from './types';
import { makeVillainRig, type VillainRig } from './villainRig';

interface PlatformBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  active: boolean;
  isRamp?: boolean;
  rampAxis?: 'x' | 'z';
  rampStart?: number;
  rampEnd?: number;
  rampLowY?: number;
  rampHighY?: number;
}

interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Group;
  armR: THREE.Group;
  prop: THREE.Group;
  aura: THREE.Mesh;
  shadow: THREE.Mesh;
}

interface ClueSpot {
  id: string;
  x: number;
  z: number;
  y: number;
  revealed: boolean;
  marker: THREE.Mesh;
  beacon: THREE.Mesh;
  targetKeyIdx: number;
}

interface ChalkSlot {
  id: string;
  x: number;
  z: number;
  y: number;
  built: boolean;
  outline: THREE.Group;
  solidMesh: THREE.Group;
  platform: PlatformBox;
  label: string;
}

interface GoldenKeyItem {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  unlocked: boolean;
  collected: boolean;
}

interface GardenSeed {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  collected: boolean;
}

interface RollingHazard {
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  y: number;
  amp: number;
  axis: 'x' | 'z';
  speed: number;
  phase: number;
  radius: number;
  pos: THREE.Vector3;
}

interface CharState {
  id: CharacterId;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  onGround: boolean;
  coyote: number;
  walkCycle: number;
  hitCooldown: number;
}

interface VillainEntity {
  rig: VillainRig;
  name: string;
  isAlpha: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: VillainState;
  waypoints: Array<[number, number]>;
  waypointIdx: number;
  patrolSpeed: number;
  chaseSpeed: number;
  detectRadius: number;
  stunTimer: number;
  retreatTimer: number;
  alertFlash: number;
  buzzCycle: number;
}

function makeFullBrother(id: CharacterId, contactShadow: THREE.Texture): CharacterRig {
  const isRyan = id === 'ryan';
  const spec = CHARACTER_SPECS[id];
  const root = new THREE.Group();
  const body = new THREE.Group();
  // Lock canonical height ratio from characters.json (Ryan 1.00, João 0.87)
  body.scale.setScalar(spec.heightScale);
  root.add(body);

  const mats = buildBrotherMaterials(id);
  const shoeMat = new THREE.MeshStandardMaterial({
    color: isRyan ? 0x6b3e22 : 0xf1f5f9,
    roughness: 0.72,
  });

  // Soft contact shadow grounded under shoes
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: contactShadow, transparent: true, depthWrite: false, opacity: 0.62 }),
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  // Power aura ring
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.18, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(spec.accentColor),
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  aura.position.y = 0.12;
  aura.visible = false;
  root.add(aura);

  // Legs + knee pads (Ryan) / colorful sneakers (João)
  const makeLeg = (sx: number) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.22), mats.pantsMat);
    leg.position.set(sx * 0.16, 0.28, 0);
    leg.castShadow = true;

    if (isRyan) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.08), mats.leatherMat);
      pad.position.set(0, 0.02, -0.12);
      leg.add(pad);
    }

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.15, 0.36), shoeMat);
    shoe.position.set(0, -0.21, -0.05);
    shoe.castShadow = true;
    if (!isRyan) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.06, 0.16),
        new THREE.MeshStandardMaterial({ color: sx < 0 ? 0xef4444 : 0x38bdf8, roughness: 0.45 }),
      );
      stripe.position.set(0, 0.02, -0.06);
      shoe.add(stripe);
    }
    leg.add(shoe);
    return leg;
  };
  const legL = makeLeg(-1);
  const legR = makeLeg(1);
  body.add(legL, legR);

  // Torso (red tee + brown vest/backpack for Ryan; paint-splattered shirt + bandolier for João)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.33, 0.62, 12), mats.shirtMat);
  torso.position.y = 0.78;
  torso.castShadow = true;
  body.add(torso);
  addBrotherTorsoGear(body, isRyan, 0.78, 1.0, mats);

  // Arms (+ fingerless gloves on Ryan)
  const makeArm = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.35, 0.98, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.34, 6, 8), mats.skinMat);
    arm.position.y = -0.2;
    arm.castShadow = true;
    pivot.add(arm);

    if (isRyan) {
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 8), mats.gloveMat);
      glove.position.y = -0.38;
      pivot.add(glove);
    }
    return pivot;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  body.add(armL, armR);

  // Signature prop in right hand matching the final 3D key art
  const prop = createBrotherProp(isRyan, 1.0, mats.goldMat);
  if (isRyan) {
    prop.position.set(0.05, -0.4, -0.14);
    prop.rotation.set(-0.55, 0.18, -0.2);
  } else {
    prop.position.set(0.04, -0.38, -0.14);
    prop.rotation.set(-0.88, 0.1, -0.18);
  }
  armR.add(prop);

  // Head + detailed expressive face + sculpted hair matching 3D key art
  const head = new THREE.Group();
  head.position.y = 1.15;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 16), mats.faceMat);
  skull.position.y = 0.24;
  skull.castShadow = true;
  head.add(skull);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mats.skinMat);
    ear.position.set(sx * 0.31, 0.22, 0.02);
    head.add(ear);
  }

  addBrotherHair(head, isRyan, 0.32, 0.24, mats.hairMat);
  body.add(head);

  return { root, body, head, legL, legR, armL, armR, prop, aura, shadow };
}

function makeGoldenKeyMesh(): THREE.Group {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    metalness: 0.85,
    roughness: 0.16,
    clearcoat: 1.0,
  });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 10, 20), goldMat);
  bow.position.y = 0.45;
  bow.castShadow = true;
  g.add(bow);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.72, 10), goldMat);
  shaft.position.y = -0.15;
  shaft.castShadow = true;
  g.add(shaft);

  for (const ty of [-0.3, -0.45]) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), goldMat);
    tooth.position.set(0.14, ty, 0);
    g.add(tooth);
  }
  return g;
}

function makeTomatoHazardMesh(textures: ProceduralTextureSet, r: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(r, 18, 16),
    new THREE.MeshPhysicalMaterial({ map: textures.tomatoSkin, roughness: 0.18, clearcoat: 0.9 }),
  );
  body.scale.set(1.06, 0.86, 1.06);
  body.castShadow = true;
  g.add(body);

  const calyxMat = new THREE.MeshStandardMaterial({ color: 0x3f7d20, roughness: 0.65 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.08, r * 0.1, r * 0.35, 7), calyxMat);
  stem.position.y = r * 0.92;
  g.add(stem);
  return g;
}

export class AdventureGameEngine {
  private readonly container: HTMLElement;
  private readonly onHud: (snap: AdventureHudSnapshot) => void;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly textures: ProceduralTextureSet;
  private readonly particles: ParticleSystem;
  private readonly sound: SoundEngine;
  private readonly isSoftwareGl: boolean;

  private saveData: SaveData;
  private readonly stageId: AdventureStageId;
  private phase: 'playing' | 'paused' | 'victory' | 'gameover' = 'playing';
  private activeId: CharacterId = 'ryan';
  private brothers!: Record<CharacterId, CharState>;
  private villain!: VillainEntity;
  private lives = 3;
  private readonly maxLives = 3;

  private platforms: PlatformBox[] = [];
  private waterBarriers: Array<{ minX: number; maxX: number; minZ: number; maxZ: number; slotIndex: number; pushToX: number }> = [];
  private clues: ClueSpot[] = [];
  private chalkSlots: ChalkSlot[] = [];
  private keys: GoldenKeyItem[] = [];
  private keyInitialUnlocked: boolean[] = [];
  private seeds: GardenSeed[] = [];
  private hazards: RollingHazard[] = [];

  private chestLid!: THREE.Group;
  private chestLockDots: THREE.Mesh[] = [];
  private chestPos = new THREE.Vector3(0, 0.35, 0);
  private streamMesh!: THREE.Mesh;
  private magnifierBeam!: THREE.Mesh;

  private elapsedMs = 0;
  private clueRevealTimer = 0;
  private isNewRecord = false;
  private lastMedal: MedalTier = 'none';
  private calloutId = 0;
  private callout: AdventureHudSnapshot['callout'] = null;
  private calloutTimer = 0;
  private screenShake = 0;

  private elapsed = 0;
  private lastTs = 0;
  private hudTick = 0;
  private frameId = 0;
  private disposed = false;

  private touchMode = false;
  private analogX = 0;
  private analogY = 0;
  private jumpBuffer = 0;

  private input = {
    up: false,
    down: false,
    left: false,
    right: false,
    jumpPressed: false,
  };

  private readonly _camPos = new THREE.Vector3(0, 9, 14);
  private readonly _camLook = new THREE.Vector3(0, 1, 0);
  private readonly _tmpV = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    initialBrother: CharacterId,
    onHud: (snap: AdventureHudSnapshot) => void,
    stageId: AdventureStageId = 'estufa',
  ) {
    this.container = container;
    this.onHud = onHud;
    this.saveData = loadSaveData();
    this.stageId = stageId;
    this.activeId = initialBrother;
    const stageSpec = ADVENTURE_STAGES[this.stageId];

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

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.isSoftwareGl, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(stageSpec.skyColor);
    this.scene.fog = new THREE.FogExp2(stageSpec.skyColor, 0.011);

    const initAspect =
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    const initFov = initAspect < 1 ? Math.min(78, 52 + (1 - initAspect) * 42) : 52;
    this.camera = new THREE.PerspectiveCamera(initFov, initAspect, 0.2, 260);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(
      this.stageId === 'orquidario_adv' ? 0xffe4c4 : 0xdaf4e7,
      0x5d4329,
      0.95,
    );
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(stageSpec.sunColor, this.stageId === 'orquidario_adv' ? 2.35 : 2.1);
    this.sunLight.position.set(24, 38, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 110;
    this.sunLight.shadow.camera.left = -32;
    this.sunLight.shadow.camera.right = 32;
    this.sunLight.shadow.camera.top = 32;
    this.sunLight.shadow.camera.bottom = -32;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rim = new THREE.DirectionalLight(0xc2f0ff, 0.55);
    rim.position.set(-28, 18, -24);
    this.scene.add(rim);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.particles = new ParticleSystem(this.scene);
    this.sound = new SoundEngine(this.saveData.muted);
    this.sound.unlock();

    this.buildGardenArena();
    this.spawnBrothers();
    this.spawnVillain();

    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.emitHud();
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private addPlatformBox(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    mat: THREE.Material,
    baseY = 0,
  ): PlatformBox {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, baseY + h * 0.5, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const box: PlatformBox = {
      minX: x - w * 0.5,
      maxX: x + w * 0.5,
      minZ: z - d * 0.5,
      maxZ: z + d * 0.5,
      topY: baseY + h,
      active: true,
    };
    this.platforms.push(box);
    return box;
  }

  private buildGardenArena(): void {
    // Rich greenhouse soil floor extending to horizon fog
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: this.textures.soilGround, roughness: 0.96 }),
    );
    floor.receiveShadow = true;
    this.scene.add(floor);

    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.woodTrack, roughness: 0.72 });
    const wallMat = new THREE.MeshStandardMaterial({ map: this.textures.woodWall, roughness: 0.82 });
    const terraMat = new THREE.MeshStandardMaterial({ map: this.textures.terracotta, roughness: 0.78 });
    const waterMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.waterCaustics,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.72,
      roughness: 0.08,
      clearcoat: 1.0,
    });
    const chalkMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.9,
      roughness: 0.3,
    });

    // Central wooden patio with the Treasure Chest!
    this.addPlatformBox(0, 0, 12, 12, 0.35, woodMat, 0);

    // Greenhouse Steel Arches overhead
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x6b7c6e, metalness: 0.65, roughness: 0.38 });
    for (let z = -34; z <= 34; z += 17) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(36, 0.42, 6, 30, Math.PI), trussMat);
      arch.position.set(0, 0, z);
      arch.scale.set(1, 0.65, 1);
      this.scene.add(arch);
    }

    // Natural perimeter planter walls & lush tomato vines framing the 52×52m garden
    const hedgeBorder = [
      [0, -25.5, 52, 2.4, 2.2],
      [0, 25.5, 52, 2.4, 2.2],
      [-25.5, 0, 2.4, 52, 2.2],
      [25.5, 0, 2.4, 52, 2.2],
    ];
    for (const [bx, bz, bw, bd, bh] of hedgeBorder) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), wallMat);
      wall.position.set(bx, bh * 0.5, bz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);
    }

    // Instanced garden tomato foliage & red clusters around the perimeter
    const leafGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const leafMat = new THREE.MeshStandardMaterial({
      map: this.textures.leafTexture,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.68,
    });
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 220);
    const tomGeo = new THREE.SphereGeometry(0.45, 10, 8);
    const tomMat = new THREE.MeshPhysicalMaterial({ color: 0xe53322, roughness: 0.2, clearcoat: 0.85 });
    const toms = new THREE.InstancedMesh(tomGeo, tomMat, 70);
    const dum = new THREE.Object3D();
    for (let i = 0; i < 220; i++) {
      const side = i % 4;
      const t = (Math.random() - 0.5) * 48;
      const x = side === 0 ? t : side === 1 ? t : side === 2 ? -27.5 : 27.5;
      const z = side === 0 ? -27.5 : side === 1 ? 27.5 : t;
      dum.position.set(x + (Math.random() - 0.5) * 1.5, 1.5 + Math.random() * 5.2, z + (Math.random() - 0.5) * 1.5);
      dum.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.5);
      dum.scale.setScalar(0.85 + Math.random() * 0.5);
      dum.updateMatrix();
      leaves.setMatrixAt(i, dum.matrix);
    }
    for (let i = 0; i < 70; i++) {
      const side = i % 4;
      const t = (Math.random() - 0.5) * 44;
      const x = side === 0 ? t : side === 1 ? t : side === 2 ? -26.5 : 26.5;
      const z = side === 0 ? -26.5 : side === 1 ? 26.5 : t;
      dum.position.set(x, 1.6 + Math.random() * 4.2, z);
      dum.rotation.set(0, 0, 0);
      dum.scale.set(1, 0.86, 1);
      dum.updateMatrix();
      toms.setMatrixAt(i, dum.matrix);
    }
    leaves.computeBoundingSphere();
    toms.computeBoundingSphere();
    this.scene.add(leaves, toms);

    // ─── TREASURE CHEST (Central Goal — unlocks when all 3 Golden Keys are found!) ───
    const chestGroup = new THREE.Group();
    chestGroup.position.copy(this.chestPos);
    const chestBaseMat = new THREE.MeshStandardMaterial({ color: 0x7a4419, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.25 });
    const chestBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.25, 1.6), chestBaseMat);
    chestBase.position.y = 0.62;
    chestBase.castShadow = true;
    chestGroup.add(chestBase);

    const chestBand = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 1.68), trimMat);
    chestBand.position.y = 0.6;
    chestGroup.add(chestBand);

    this.chestLid = new THREE.Group();
    this.chestLid.position.set(0, 1.22, -0.78);
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.52, 1.64), chestBaseMat);
    lidMesh.position.set(0, 0.26, 0.78);
    lidMesh.castShadow = true;
    this.chestLid.add(lidMesh);
    const lidTrim = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 1.7), trimMat);
    lidTrim.position.set(0, 0.28, 0.78);
    this.chestLid.add(lidTrim);
    chestGroup.add(this.chestLid);

    const totalKeyCount = this.stageId === 'orquidario_adv' ? 4 : 3;
    // Glowing lock slots showing key progress right on the chest!
    this.chestLockDots = [];
    for (let i = 0; i < totalKeyCount; i++) {
      const spread = (i - (totalKeyCount - 1) * 0.5) * 0.52;
      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 12, 10),
        new THREE.MeshStandardMaterial({
          color: 0x475569,
          emissive: 0x0f172a,
          emissiveIntensity: 0.2,
          roughness: 0.3,
        }),
      );
      dot.position.set(spread, 0.92, 0.84);
      chestGroup.add(dot);
      this.chestLockDots.push(dot);
    }
    this.scene.add(chestGroup);

    // ─── GIANT WATERING CAN landmark in all stages ───
    const metalMat = new THREE.MeshPhysicalMaterial({
      map: this.textures.galvanized,
      color: 0xbec7cd,
      metalness: 0.82,
      roughness: 0.3,
    });
    const can = new THREE.Group();
    can.position.set(this.stageId === 'riacho' ? -15 : -7.5, 0, -19.5);
    can.rotation.y = 0.25;
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.2, 5.4, 20), metalMat);
    belly.position.y = 2.7;
    belly.castShadow = true;
    can.add(belly);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 5.8, 10), metalMat);
    spout.position.set(4.1, 3.2, 1.0);
    spout.rotation.z = -0.85;
    spout.castShadow = true;
    can.add(spout);
    const streamGeo = new THREE.CylinderGeometry(0.65, 1.35, 5.2, 12, 1, true);
    this.streamMesh = new THREE.Mesh(
      streamGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xaee8ff,
        map: this.textures.waterCaustics,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.streamMesh.position.set(6.8, 2.2, 1.0);
    can.add(this.streamMesh);
    this.scene.add(can);

    // Helper: create bidirectional solid chalk ramp slot
    const makeChalkSlot = (
      id: string,
      x: number,
      z: number,
      w: number,
      d: number,
      axis: 'x' | 'z',
      dir: 1 | -1,
      lowY: number,
      highY: number,
      label: string,
    ): ChalkSlot => {
      const outline = new THREE.Group();
      outline.position.set(x, lowY + 0.08, z);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      });
      const border = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.45, 22).rotateX(-Math.PI / 2), ringMat);
      outline.add(border);
      this.scene.add(outline);

      const solidMesh = new THREE.Group();
      solidMesh.visible = false;
      const slopeLen = Math.hypot(axis === 'x' ? w : d, highY - lowY);
      const slopeAng = Math.atan2(highY - lowY, axis === 'x' ? w : d);
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'x' ? slopeLen : w, 0.28, axis === 'z' ? slopeLen : d),
        chalkMat,
      );
      deck.position.set(x, (lowY + highY) * 0.5, z);
      if (axis === 'x') deck.rotation.z = dir === 1 ? slopeAng : -slopeAng;
      else deck.rotation.x = dir === -1 ? slopeAng : -slopeAng;
      deck.castShadow = true;
      deck.receiveShadow = true;
      solidMesh.add(deck);
      this.scene.add(solidMesh);

      const rampStart = axis === 'x' ? (dir === 1 ? x - w * 0.5 : x + w * 0.5) : dir === -1 ? z + d * 0.5 : z - d * 0.5;
      const rampEnd = axis === 'x' ? (dir === 1 ? x + w * 0.5 : x - w * 0.5) : dir === -1 ? z - d * 0.5 : z + d * 0.5;
      const platform: PlatformBox = {
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        topY: highY,
        active: false,
        isRamp: true,
        rampAxis: axis,
        rampStart,
        rampEnd,
        rampLowY: lowY,
        rampHighY: highY,
      };
      this.platforms.push(platform);
      return { id, x, z, y: lowY, built: false, outline, solidMesh, platform, label };
    };

    const makeClue = (id: string, x: number, y: number, z: number, targetKeyIdx: number): ClueSpot => {
      const marker = new THREE.Mesh(
        new THREE.RingGeometry(1.0, 1.38, 22).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.42, side: THREE.DoubleSide }),
      );
      marker.position.set(x, y + 0.08, z);
      this.scene.add(marker);
      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.3, 6.5, 16, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beacon.position.set(x, y + 3.2, z);
      this.scene.add(beacon);
      return { id, x, y, z, revealed: false, marker, beacon, targetKeyIdx };
    };

    const addPotCluster = (coords: Array<[number, number, number]>, bushColor: number) => {
      for (const [px, pz, sc] of coords) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.3 * sc, 0.9 * sc, 2.0 * sc, 14), terraMat);
        pot.position.set(px, sc, pz);
        pot.castShadow = true;
        pot.receiveShadow = true;
        this.scene.add(pot);
        const bush = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.1 * sc, 0),
          new THREE.MeshStandardMaterial({ color: bushColor, roughness: 0.7 }),
        );
        bush.position.set(px, 2.2 * sc, pz);
        bush.castShadow = true;
        this.scene.add(bush);
      }
    };

    const addStream = (x: number, z: number, w: number, d: number, slotIndex: number, pushToX: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), waterMat);
      mesh.position.set(x, 0.08, z);
      this.scene.add(mesh);
      this.waterBarriers.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        slotIndex,
        pushToX,
      });
    };

    let keyCoords: Array<[string, number, number, number, boolean]> = [];
    let seedCoords: Array<[number, number, number]> = [];
    let hazSpecs: Array<[number, number, number, number, 'x' | 'z', number]> = [];

    if (this.stageId === 'estufa') {
      // ─── FASE 1: Jardim da Estufa ───
      addPotCluster(
        [
          [-15, -5, 1.3],
          [-18, 1, 1.5],
          [-14, 5, 1.15],
          [-20, -6, 1.25],
        ],
        0x4d992e,
      );
      addStream(11.5, 0, 5.6, 16, 0, 8.6);
      this.addPlatformBox(19.5, 0, 9.5, 12.5, 2.2, wallMat, 0);
      const terraceTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 12.6), woodMat);
      terraceTop.position.set(19.5, 2.24, 0);
      terraceTop.receiveShadow = true;
      this.scene.add(terraceTop);
      this.addPlatformBox(4, -18.5, 10.5, 7.2, 2.4, wallMat, 0);

      this.chalkSlots = [
        makeChalkSlot('bridge_east', 11.4, 0, 6.9, 3.6, 'x', 1, 0.05, 2.24, 'Ponte'),
        makeChalkSlot('stairs_north', 4.0, -11.4, 3.6, 7.2, 'z', -1, 0.05, 2.42, 'Escada'),
      ];
      this.clues = [
        makeClue('clue_west', -16.5, 0, -1.5, 0),
        makeClue('clue_north', 4.0, 2.4, -18.5, 2),
      ];
      keyCoords = [
        ['key_west', -16.5, 1.15, -1.5, false],
        ['key_east', 20.0, 3.35, 0, true],
        ['key_north', 4.0, 3.55, -18.5, false],
      ];
      seedCoords = [
        [-6.5, 0.9, 2], [-9.5, 0.9, 0], [-12.5, 0.9, -2], [-17, 0.9, -7],
        [6.8, 0.9, 0], [18.2, 3.1, -3.5], [21.2, 3.1, -2.5], [21.2, 3.1, 3.0],
        [18.2, 3.1, 3.5], [0, 0.9, -8.5], [0.5, 3.3, -18.2], [7.4, 3.3, -18.2],
      ];
      hazSpecs = [
        [0, -7.8, 0.92, 6.2, 'x', 1.1],
        [-8, 9.5, 0.92, 5.2, 'x', 0.95],
      ];
    } else if (this.stageId === 'riacho') {
      // ─── FASE 2: Riacho das Pontes ───
      addStream(-10.8, -2, 5.4, 15, 0, -8.0);
      addStream(10.8, -2, 5.4, 15, 1, 8.0);
      this.addPlatformBox(-18.5, -2, 8.5, 12, 2.0, wallMat, 0);
      this.addPlatformBox(18.5, -2, 8.5, 12, 2.0, wallMat, 0);
      this.addPlatformBox(0, -18.5, 12, 7.5, 2.4, wallMat, 0);
      addPotCluster(
        [
          [-16, 12, 1.3],
          [16, 12, 1.4],
          [-7, 15, 1.2],
        ],
        0x368c64,
      );

      this.chalkSlots = [
        makeChalkSlot('bridge_west', -10.8, -2, 7.0, 3.6, 'x', -1, 0.05, 2.04, 'Ponte Oeste'),
        makeChalkSlot('bridge_east', 10.8, -2, 7.0, 3.6, 'x', 1, 0.05, 2.04, 'Ponte Leste'),
        makeChalkSlot('stairs_north', 0, -11.2, 3.6, 7.2, 'z', -1, 0.05, 2.44, 'Escada Norte'),
      ];
      this.clues = [
        makeClue('clue_east', 18.5, 2.0, -2, 1),
        makeClue('clue_north', 0, 2.4, -18.5, 2),
      ];
      keyCoords = [
        ['key_west', -18.5, 3.15, -2, true],
        ['key_east', 18.5, 3.15, -2, false],
        ['key_north', 0, 3.55, -18.5, false],
      ];
      seedCoords = [
        [-6.5, 0.9, -2], [-18.5, 2.9, -5.5], [-18.5, 2.9, 1.8],
        [6.5, 0.9, -2], [18.5, 2.9, -5.5], [18.5, 2.9, 1.8],
        [-3.8, 3.3, -18.5], [3.8, 3.3, -18.5], [0, 0.9, -7.8],
        [-6, 0.9, 8.5], [0, 0.9, 11.5], [6, 0.9, 8.5],
        [-11, 0.9, 13.5], [11, 0.9, 13.5],
      ];
      hazSpecs = [
        [0, -6.5, 0.92, 6.2, 'x', 1.4],
        [-2.5, 9.8, 0.92, 6.0, 'x', 1.25],
        [2.5, 14.5, 0.92, 5.5, 'x', 1.5],
      ];
    } else {
      // ─── FASE 3: Orquidário do Pôr do Sol (4 Chaves!) ───
      addStream(10.8, 2, 5.4, 15, 0, 8.0);
      addStream(-10.8, -9, 5.4, 14, 1, -8.0);
      this.addPlatformBox(18.5, 2, 8.5, 12, 2.2, wallMat, 0);
      this.addPlatformBox(-18.5, -9, 8.5, 11, 2.4, wallMat, 0);
      this.addPlatformBox(0, -18.5, 11.5, 7.2, 2.6, wallMat, 0);
      addPotCluster(
        [
          [-14.5, 10, 1.35],
          [-20, 13, 1.55],
          [-15, 17, 1.25],
          [16, -15, 1.4],
        ],
        0x7f4f9e,
      );

      this.chalkSlots = [
        makeChalkSlot('bridge_east', 10.8, 2, 7.0, 3.6, 'x', 1, 0.05, 2.24, 'Ponte Leste'),
        makeChalkSlot('bridge_west', -10.8, -9, 7.0, 3.6, 'x', -1, 0.05, 2.44, 'Ponte Oeste'),
        makeChalkSlot('stairs_north', 0, -11.2, 3.6, 7.2, 'z', -1, 0.05, 2.64, 'Escada Dourada'),
      ];
      this.clues = [
        makeClue('clue_sw', -17, 0, 13, 0),
        makeClue('clue_east', 18.5, 2.2, 2, 1),
        makeClue('clue_north', 0, 2.6, -18.5, 3),
      ];
      keyCoords = [
        ['key_sw', -17, 1.15, 13, false],
        ['key_east', 18.5, 3.35, 2, false],
        ['key_west', -18.5, 3.55, -9, true],
        ['key_north', 0, 3.75, -18.5, false],
      ];
      seedCoords = [
        [-10, 0.9, 12], [-14, 0.9, 13.5], [-19, 0.9, 10], [-19.5, 0.9, 16],
        [7.2, 0.9, 2], [18.5, 3.1, -2.5], [18.5, 3.1, 6.2],
        [-7.2, 0.9, -9], [-18.5, 3.3, -12.5], [-18.5, 3.3, -5.5],
        [-4, 3.5, -18.5], [4, 3.5, -18.5], [0, 0.9, -7.8],
        [8, 0.9, 13.5], [14, 0.9, 13.5], [0, 0.9, 14.5],
      ];
      hazSpecs = [
        [0, -7.2, 0.92, 6.2, 'x', 1.65],
        [0, 9.6, 0.92, 6.8, 'x', 1.45],
        [-6.6, -1, 0.92, 5.4, 'z', 1.5],
        [6.6, -1, 0.92, 5.4, 'z', 1.55],
      ];
    }

    this.keyInitialUnlocked = keyCoords.map((k) => k[4]);
    this.keys = keyCoords.map(([id, x, y, z, unlocked]) => {
      const mesh = makeGoldenKeyMesh();
      mesh.position.set(x, y, z);
      mesh.visible = unlocked;
      this.scene.add(mesh);
      return { id, mesh, x, y, z, unlocked, collected: false };
    });

    const seedGeo = new THREE.OctahedronGeometry(0.42, 0);
    const seedMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      metalness: 0.78,
      roughness: 0.14,
    });
    this.seeds = seedCoords.map(([x, y, z]) => {
      const mesh = new THREE.Mesh(seedGeo, seedMat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      this.scene.add(mesh);
      return { mesh, x, y, z, collected: false };
    });

    this.hazards = hazSpecs.map(([bx, bz, r, amp, axis, spd], i) => {
      const mesh = makeTomatoHazardMesh(this.textures, r);
      mesh.position.set(bx, r * 0.85, bz);
      this.scene.add(mesh);
      return {
        mesh,
        baseX: bx,
        baseZ: bz,
        y: r * 0.85,
        amp,
        axis,
        speed: spd,
        phase: i * 1.65,
        radius: r,
        pos: new THREE.Vector3(bx, r * 0.85, bz),
      };
    });

    // Ryan's glowing magnifying search cone
    const beamGeo = new THREE.ConeGeometry(4.0, 9.5, 18, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -4.75);
    this.magnifierBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.magnifierBeam.visible = false;
    this.scene.add(this.magnifierBeam);
  }

  private spawnBrothers(): void {
    const ryanRig = makeFullBrother('ryan', this.textures.contactShadow);
    const joaoRig = makeFullBrother('joao', this.textures.contactShadow);
    this.scene.add(ryanRig.root, joaoRig.root);

    this.brothers = {
      ryan: {
        id: 'ryan',
        rig: ryanRig,
        x: -1.4,
        y: 0.35,
        z: 4.5,
        vy: 0,
        yaw: 0,
        onGround: true,
        coyote: 0.12,
        walkCycle: 0,
        hitCooldown: 0,
      },
      joao: {
        id: 'joao',
        rig: joaoRig,
        x: 1.4,
        y: 0.35,
        z: 4.5,
        vy: 0,
        yaw: 0,
        onGround: true,
        coyote: 0.12,
        walkCycle: 0,
        hitCooldown: 0,
      },
    };
    this.syncBrotherVisual(this.brothers.ryan, 0.016, false);
    this.syncBrotherVisual(this.brothers.joao, 0.016, false);
  }

  private getVillainSpawnConfig(): {
    name: string;
    isAlpha: boolean;
    startX: number;
    startZ: number;
    waypoints: Array<[number, number]>;
    patrolSpeed: number;
    chaseSpeed: number;
    detectRadius: number;
  } {
    if (this.stageId === 'estufa') {
      return {
        name: 'Besourão',
        isAlpha: false,
        startX: -10.5,
        startZ: -11.5,
        waypoints: [
          [-10.5, -11.5],
          [7.5, -9.0],
          [7.5, 11.5],
          [-12.0, 10.5],
        ],
        patrolSpeed: 3.1,
        chaseSpeed: 4.8,
        detectRadius: 11.5,
      };
    }
    if (this.stageId === 'riacho') {
      return {
        name: 'Besourão',
        isAlpha: false,
        startX: 0,
        startZ: -10.5,
        waypoints: [
          [-6.2, -10.5],
          [6.2, -10.5],
          [6.2, 11.5],
          [-6.2, 11.5],
        ],
        patrolSpeed: 3.55,
        chaseSpeed: 5.5,
        detectRadius: 13.0,
      };
    }
    return {
      name: 'Besourão Alfa',
      isAlpha: true,
      startX: 0,
      startZ: -11.2,
      waypoints: [
        [-7.2, -11.2],
        [7.2, -11.2],
        [8.5, 12.2],
        [-11.8, 12.2],
      ],
      patrolSpeed: 3.95,
      chaseSpeed: 6.2,
      detectRadius: 14.5,
    };
  }

  private spawnVillain(): void {
    const cfg = this.getVillainSpawnConfig();
    const rig = makeVillainRig(this.textures.contactShadow, cfg.isAlpha);
    this.scene.add(rig.root);
    this.villain = {
      rig,
      name: cfg.name,
      isAlpha: cfg.isAlpha,
      x: cfg.startX,
      y: 0,
      z: cfg.startZ,
      yaw: 0,
      state: 'patrol',
      waypoints: cfg.waypoints,
      waypointIdx: 1,
      patrolSpeed: cfg.patrolSpeed,
      chaseSpeed: cfg.chaseSpeed,
      detectRadius: cfg.detectRadius,
      stunTimer: 0,
      retreatTimer: 0,
      alertFlash: 0,
      buzzCycle: 0,
    };
    this.syncVillainVisual(0.016);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 1 ? Math.min(78, 52 + (1 - aspect) * 42) : 52;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const c = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(c)) {
      e.preventDefault();
    }
    this.sound.unlock();
    if (c === 'KeyW' || c === 'ArrowUp') this.input.up = true;
    if (c === 'KeyS' || c === 'ArrowDown') this.input.down = true;
    if (c === 'KeyA' || c === 'ArrowLeft') this.input.left = true;
    if (c === 'KeyD' || c === 'ArrowRight') this.input.right = true;
    if (c === 'Space' && !e.repeat) this.input.jumpPressed = true;
    if (c === 'Tab' && !e.repeat) this.swapBrother();
    if ((c === 'KeyQ' || c === 'KeyF' || c === 'KeyE') && !e.repeat) this.useBrotherPower();
    if (c === 'Escape' || c === 'KeyP') {
      if (this.phase === 'playing') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
    }
    if (c === 'KeyM' && !e.repeat) this.toggleMute();
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const c = e.code;
    if (c === 'KeyW' || c === 'ArrowUp') this.input.up = false;
    if (c === 'KeyS' || c === 'ArrowDown') this.input.down = false;
    if (c === 'KeyA' || c === 'ArrowLeft') this.input.left = false;
    if (c === 'KeyD' || c === 'ArrowRight') this.input.right = false;
  };

  public setTouchMode(enabled: boolean): void {
    if (this.touchMode === enabled) return;
    this.touchMode = enabled;
    this.emitHud();
  }

  public setMoveVector(x: number, y: number): void {
    this.sound.unlock();
    const len = Math.hypot(x, y);
    if (len > 1) {
      this.analogX = x / len;
      this.analogY = y / len;
    } else {
      this.analogX = x;
      this.analogY = y;
    }
  }

  public clearInputs = (): void => {
    this.input.up = false;
    this.input.down = false;
    this.input.left = false;
    this.input.right = false;
    this.input.jumpPressed = false;
    this.analogX = 0;
    this.analogY = 0;
    this.jumpBuffer = 0;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.clearInputs();
  };

  public setTouchControl(key: 'up' | 'down' | 'left' | 'right' | 'jumpPressed', pressed: boolean): void {
    this.sound.unlock();
    if (key === 'jumpPressed') {
      if (pressed) {
        this.input.jumpPressed = true;
        this.jumpBuffer = 0.14;
      }
      return;
    }
    this.input[key] = pressed;
  }

  public swapBrother(): void {
    if (this.phase !== 'playing') return;
    this.activeId = this.activeId === 'ryan' ? 'joao' : 'ryan';
    const b = this.brothers[this.activeId];
    this.sound.playPickup();
    this.particles.emitBurst(b.x, b.y + 0.8, b.z, this.activeId === 'ryan' ? 0xfacc15 : 0x4ade80, 10, 4.0);
    this.triggerCallout(this.activeId === 'ryan' ? 'Ryan — Lupa!' : 'João — Giz Mágico!', this.activeId === 'ryan' ? 'gold' : 'green');
    this.emitHud();
  }

  public setPaused(p: boolean): void {
    if (this.phase === 'victory' || this.phase === 'gameover') return;
    if (p) this.clearInputs();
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

  public restart(): void {
    this.phase = 'playing';
    this.elapsedMs = 0;
    this.lives = this.maxLives;
    this.isNewRecord = false;
    this.lastMedal = 'none';
    this.clueRevealTimer = 0;
    this.callout = null;

    this.brothers.ryan.x = -1.4;
    this.brothers.ryan.y = 0.35;
    this.brothers.ryan.z = 4.5;
    this.brothers.ryan.vy = 0;
    this.brothers.ryan.hitCooldown = 0;
    this.brothers.ryan.rig.root.visible = true;
    this.brothers.joao.x = 1.4;
    this.brothers.joao.y = 0.35;
    this.brothers.joao.z = 4.5;
    this.brothers.joao.vy = 0;
    this.brothers.joao.hitCooldown = 0;
    this.brothers.joao.rig.root.visible = true;

    const vCfg = this.getVillainSpawnConfig();
    this.villain.x = vCfg.startX;
    this.villain.y = 0;
    this.villain.z = vCfg.startZ;
    this.villain.yaw = 0;
    this.villain.state = 'patrol';
    this.villain.waypointIdx = 1;
    this.villain.stunTimer = 0;
    this.villain.retreatTimer = 1.2;
    this.villain.alertFlash = 0;
    this.syncVillainVisual(0.016);

    for (const cs of this.clues) {
      cs.revealed = false;
      cs.marker.visible = true;
      cs.beacon.visible = true;
    }
    for (const sl of this.chalkSlots) {
      sl.built = false;
      sl.outline.visible = true;
      sl.solidMesh.visible = false;
      sl.platform.active = false;
    }
    this.keys.forEach((k, i) => {
      const unlocked = Boolean(this.keyInitialUnlocked[i]);
      k.collected = false;
      k.unlocked = unlocked;
      k.mesh.visible = unlocked;
    });
    for (const s of this.seeds) {
      s.collected = false;
      s.mesh.visible = true;
    }
    this.chestLid.rotation.x = 0;
    for (const dot of this.chestLockDots) {
      (dot.material as THREE.MeshStandardMaterial).color.setHex(0x475569);
      (dot.material as THREE.MeshStandardMaterial).emissive.setHex(0x0f172a);
    }
    this.emitHud();
  }

  public useBrotherPower(): void {
    if (this.phase !== 'playing') return;
    const b = this.brothers[this.activeId];
    this.sound.unlock();

    if (this.activeId === 'ryan') {
      // Ryan's Olho de Aventureiro: sweep golden magnifying lens beam & reveal nearby clues!
      this.clueRevealTimer = 3.5;
      this.sound.playPickup();
      let foundAny = false;
      for (const clue of this.clues) {
        if (!clue.revealed) {
          const dist = Math.hypot(b.x - clue.x, b.z - clue.z);
          if (dist < 6.2 && Math.abs(b.y - clue.y) < 2.2) {
            clue.revealed = true;
            clue.marker.visible = false;
            clue.beacon.visible = false;
            const k = this.keys[clue.targetKeyIdx];
            if (k) {
              k.unlocked = true;
              k.mesh.visible = true;
              this.particles.emitBurst(k.x, k.y, k.z, 0xfde047, 22, 6.2);
            }
            this.sound.playLapFanfare(false);
            this.triggerCallout('Pista Revelada!', 'gold');
            foundAny = true;
          }
        }
      }
      // Check if Ryan's magnifying light dazzles & stuns the villain!
      const vDist = Math.hypot(b.x - this.villain.x, b.z - this.villain.z);
      if (this.villain.stunTimer <= 0 && vDist < 9.0) {
        this.stunVillain(4.6, `${this.villain.name} Ofuscado!`, 'gold', 0xfde047);
        foundAny = true;
      }
      if (!foundAny) {
        this.particles.emitBurst(b.x, b.y + 0.9, b.z, 0xfde047, 10, 3.8);
        this.triggerCallout('Buscando pistas...', 'gold');
      }
    } else {
      // João's Giz Mágico: draw the nearest chalk bridge or stairs right into solid 3D reality!
      let builtAny = false;
      for (const slot of this.chalkSlots) {
        if (!slot.built) {
          const dist = Math.hypot(b.x - slot.x, b.z - slot.z);
          if (dist < 8.5) {
            slot.built = true;
            slot.outline.visible = false;
            slot.solidMesh.visible = true;
            slot.platform.active = true;
            this.sound.playJump(true);
            this.sound.playPickup();
            this.particles.emitBurst(slot.x, slot.y + 1.2, slot.z, 0x22c55e, 26, 6.8);
            this.triggerCallout(`${slot.label} Desenhada!`, 'green');
            builtAny = true;
          }
        }
      }
      // Also allow João's Giz Mágico to trap/stun the villain nearby!
      const vDist = Math.hypot(b.x - this.villain.x, b.z - this.villain.z);
      if (this.villain.stunTimer <= 0 && vDist < 8.0) {
        this.stunVillain(4.6, `${this.villain.name} Preso no Giz!`, 'green', 0x4ade80);
        builtAny = true;
      }
      if (!builtAny) {
        this.particles.emitBurst(b.x, b.y + 0.9, b.z, 0x4ade80, 12, 4.0);
        this.triggerCallout('Chegue perto do contorno verde!', 'green');
      }
    }
    this.emitHud();
  }

  private stunVillain(
    duration: number,
    calloutText: string,
    tone: 'gold' | 'green',
    colorHex: number,
  ): void {
    this.villain.state = 'stunned';
    this.villain.stunTimer = duration;
    this.villain.alertFlash = 0;
    this.sound.playVillainStun();
    this.particles.emitBurst(
      this.villain.x,
      this.villain.y + 1.5,
      this.villain.z,
      colorHex,
      24,
      6.0,
    );
    this.triggerCallout(calloutText, tone);
  }

  private triggerCallout(text: string, tone: 'gold' | 'green' | 'blue' | 'red'): void {
    this.calloutId++;
    this.callout = { id: this.calloutId, text, tone };
    this.calloutTimer = 1.4;
  }

  private getFloorHeightAt(x: number, z: number, curY: number): number {
    let best = 0;
    for (const p of this.platforms) {
      if (!p.active) continue;
      if (x >= p.minX - 0.3 && x <= p.maxX + 0.3 && z >= p.minZ - 0.3 && z <= p.maxZ + 0.3) {
        let h = p.topY;
        if (p.isRamp && p.rampStart !== undefined && p.rampEnd !== undefined && p.rampLowY !== undefined && p.rampHighY !== undefined) {
          const val = p.rampAxis === 'x' ? x : z;
          const t = THREE.MathUtils.clamp((val - p.rampStart) / (p.rampEnd - p.rampStart), 0, 1);
          h = THREE.MathUtils.lerp(p.rampLowY, p.rampHighY, t);
        }
        // Only land on surfaces below or slightly above current feet (smooth climbing!)
        if (h <= curY + 0.72 && h > best) {
          best = h;
        }
      }
    }
    return best;
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;
    if (this.phase === 'playing') {
      this.elapsedMs += dt * 1000;
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.callout = null;
    }
    if (this.clueRevealTimer > 0) {
      this.clueRevealTimer = Math.max(0, this.clueRevealTimer - dt);
    }

    const active = this.brothers[this.activeId];
    const partner = this.brothers[this.activeId === 'ryan' ? 'joao' : 'ryan'];

    // Player movement — blends analog 360° touch stick seamlessly with WASD/Arrows
    const kbdX = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const kbdZ = (this.input.down ? 1 : 0) - (this.input.up ? 1 : 0);
    let mx = kbdX + this.analogX;
    let mz = kbdZ + this.analogY;
    const rawLen = Math.hypot(mx, mz);
    if (rawLen > 1) {
      mx /= rawLen;
      mz /= rawLen;
    }
    const moveMag = Math.min(1, rawLen);
    const moving = this.phase === 'playing' && moveMag > 0.04;
    const moveSpeed = 9.6 * moveMag;

    if (moving) {
      const dirLen = Math.hypot(mx, mz) || 1;
      const nx = mx / dirLen;
      const nz = mz / dirLen;
      active.x += nx * moveSpeed * dt;
      active.z += nz * moveSpeed * dt;
      const targetYaw = Math.atan2(-nx, -nz);
      let dyaw = targetYaw - active.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      active.yaw += dyaw * Math.min(1, dt * 14);
      active.walkCycle += dt * (7.5 + 6.0 * moveMag);
    } else {
      active.walkCycle = 0;
    }

    // Clamp to natural greenhouse garden perimeter
    active.x = THREE.MathUtils.clamp(active.x, -23.2, 23.2);
    active.z = THREE.MathUtils.clamp(active.z, -23.2, 23.2);

    // Keep player out of flooded water canals unless João drew the matching chalk bridge!
    for (const wb of this.waterBarriers) {
      if (this.chalkSlots[wb.slotIndex]?.built) continue;
      if (
        active.x > wb.minX &&
        active.x < wb.maxX &&
        active.z > wb.minZ &&
        active.z < wb.maxZ &&
        active.y < 1.2
      ) {
        active.x = wb.pushToX;
      }
    }

    // Coyote jump + input buffering so mobile taps always feel crisp
    if (active.onGround) active.coyote = 0.14;
    else active.coyote = Math.max(0, active.coyote - dt);

    if (this.input.jumpPressed) {
      this.jumpBuffer = 0.14;
      this.input.jumpPressed = false;
    } else {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    }

    if (this.jumpBuffer > 0 && active.coyote > 0 && this.phase === 'playing') {
      active.vy = 10.6;
      active.onGround = false;
      active.coyote = 0;
      this.jumpBuffer = 0;
      this.sound.playJump(false);
    }

    const floorY = this.getFloorHeightAt(active.x, active.z, active.y);
    active.vy -= 26 * dt;
    active.y += active.vy * dt;
    if (active.y <= floorY) {
      active.y = floorY;
      active.vy = 0;
      active.onGround = true;
    } else {
      active.onGround = false;
    }

    // Partner brother smoothly trots behind you!
    const dxP = active.x - partner.x;
    const dzP = active.z - partner.z;
    const distP = Math.hypot(dxP, dzP);
    if (distP > 2.4) {
      const fSpeed = Math.min(8.6, (distP - 2.0) * 3.8);
      partner.x += (dxP / distP) * fSpeed * dt;
      partner.z += (dzP / distP) * fSpeed * dt;
      partner.yaw = Math.atan2(-(dxP / distP), -(dzP / distP));
      partner.walkCycle += dt * 11;
    } else {
      partner.walkCycle = 0;
    }
    const pFloor = this.getFloorHeightAt(partner.x, partner.z, partner.y + 0.6);
    partner.y = THREE.MathUtils.damp(partner.y, pFloor, 9, dt);

    // Sync Ryan's golden magnifier search cone
    const showBeam = this.activeId === 'ryan' && this.clueRevealTimer > 0;
    this.magnifierBeam.visible = showBeam;
    if (showBeam) {
      this.magnifierBeam.position.set(active.x, active.y + 1.0, active.z);
      this.magnifierBeam.rotation.y = active.yaw;
    }

    // Animate clues & chalk outlines
    for (const clue of this.clues) {
      if (!clue.revealed) {
        const s = 1 + Math.sin(this.elapsed * 4.5) * 0.14;
        clue.marker.scale.setScalar(s);
        (clue.beacon.material as THREE.MeshBasicMaterial).opacity =
          this.activeId === 'ryan' ? 0.34 + Math.sin(this.elapsed * 5) * 0.1 : 0.14;
      }
    }
    for (const slot of this.chalkSlots) {
      if (!slot.built) {
        slot.outline.rotation.y = this.elapsed * 1.4;
        const s = 1 + Math.sin(this.elapsed * 4) * 0.1;
        slot.outline.scale.setScalar(s);
      }
    }

    // Update rolling tomato hazards
    if (active.hitCooldown > 0) active.hitCooldown = Math.max(0, active.hitCooldown - dt);
    for (const h of this.hazards) {
      const off = Math.sin(this.elapsed * h.speed + h.phase) * h.amp;
      h.pos.set(h.axis === 'x' ? h.baseX + off : h.baseX, h.y, h.axis === 'z' ? h.baseZ + off : h.baseZ);
      h.mesh.position.copy(h.pos);
      h.mesh.rotation.z = -off * 0.9;

      if (this.phase === 'playing' && active.hitCooldown <= 0 && active.y < 1.35) {
        const dist = Math.hypot(active.x - h.pos.x, active.z - h.pos.z);
        if (dist < h.radius + 0.52) {
          active.hitCooldown = 0.85;
          active.vy = 6.2;
          active.z += active.z >= h.pos.z ? 1.8 : -1.8;
          this.screenShake = 0.28;
          this.sound.playBonk();
          this.particles.emitBurst(h.pos.x, h.pos.y, h.pos.z, 0xe53322, 14, 5.2);
          this.triggerCallout('Ops! Pule sobre o tomate!', 'red');
        }
      }
    }

    // Update villain AI (patrol / chase / stunned)
    this.stepVillain(dt, active);

    // Collect Golden Keys
    let keysFound = 0;
    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i];
      if (k.collected) {
        keysFound++;
        continue;
      }
      if (!k.unlocked) continue;
      k.mesh.rotation.y = this.elapsed * 2.2 + i;
      k.mesh.position.y = k.y + Math.sin(this.elapsed * 3.5 + i) * 0.22;

      if (this.phase === 'playing') {
        const dist = Math.hypot(active.x - k.x, active.z - k.z);
        if (dist < 1.6 && Math.abs(active.y + 0.8 - k.y) < 2.0) {
          k.collected = true;
          k.mesh.visible = false;
          keysFound++;
          const dot = this.chestLockDots[i];
          if (dot) {
            (dot.material as THREE.MeshStandardMaterial).color.setHex(0xfacc15);
            (dot.material as THREE.MeshStandardMaterial).emissive.setHex(0xd97706);
          }
          this.sound.playLapFanfare(false);
          this.particles.emitBurst(k.x, k.y, k.z, 0xfacc15, 22, 6.0);
          this.triggerCallout(`Chave Dourada ${keysFound}/${this.keys.length}!`, 'gold');
          this.emitHud();
        }
      }
    }

    // Collect Golden Seeds
    for (const s of this.seeds) {
      if (s.collected) continue;
      s.mesh.rotation.y = this.elapsed * 2.8 + s.x;
      s.mesh.position.y = s.y + Math.sin(this.elapsed * 4 + s.z) * 0.16;
      if (this.phase === 'playing') {
        const dist = Math.hypot(active.x - s.x, active.z - s.z);
        if (dist < 1.35 && Math.abs(active.y + 0.8 - s.y) < 1.8) {
          s.collected = true;
          s.mesh.visible = false;
          this.saveData.totalSeeds++;
          persistSaveData(this.saveData);
          this.sound.playPickup();
          this.particles.emitBurst(s.x, s.y, s.z, 0xfacc15, 10, 4.2);
          this.emitHud();
        }
      }
    }

    // Unlock Treasure Chest Victory!
    if (this.phase === 'playing' && keysFound === this.keys.length) {
      const distChest = Math.hypot(active.x - this.chestPos.x, active.z - this.chestPos.z);
      if (distChest < 2.6) {
        this.phase = 'victory';
        this.sound.playLapFanfare(true);
        this.particles.emitBurst(0, 1.8, 0, 0xfacc15, 36, 7.5);
        const key = `adventure_${this.stageId}`;
        const prev = this.saveData.bestTimes[key];
        if (prev === undefined || this.elapsedMs < prev) {
          this.saveData.bestTimes[key] = this.elapsedMs;
          this.isNewRecord = true;
        }
        const stageSpec = ADVENTURE_STAGES[this.stageId];
        this.lastMedal = computeMedal(
          this.elapsedMs,
          stageSpec.goldTimeMs,
          stageSpec.silverTimeMs,
          stageSpec.bronzeTimeMs,
        );
        const rank: Record<MedalTier, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };
        if (rank[this.lastMedal] > rank[this.saveData.medals[key] ?? 'none']) {
          this.saveData.medals[key] = this.lastMedal;
        }
        if (!this.saveData.adventureCompleted.includes(this.stageId)) {
          this.saveData.adventureCompleted.push(this.stageId);
        }
        persistSaveData(this.saveData);
        this.emitHud();
      }
    }

    if (this.phase === 'victory') {
      this.chestLid.rotation.x = THREE.MathUtils.damp(this.chestLid.rotation.x, -1.65, 5, dt);
    }

    // Animate water stream & caustics
    this.textures.waterCaustics.offset.y -= dt * 0.38;
    this.streamMesh.scale.x = 0.92 + Math.sin(this.elapsed * 12) * 0.08;

    // Sync brothers
    this.syncBrotherVisual(active, dt, moving);
    this.syncBrotherVisual(partner, dt, distP > 2.4);

    // Smooth camera chase behind active brother (pulled back gently on portrait mobile)
    const portraitPull = this.camera.aspect < 0.85 ? (0.85 - this.camera.aspect) * 4.5 : 0;
    this._tmpV.set(active.x, active.y + 8.6 + portraitPull * 0.65, active.z + 12.6 + portraitPull);
    this._camPos.lerp(this._tmpV, 1 - Math.exp(-5.5 * dt));
    this._tmpV.set(active.x, active.y + 0.8, active.z - 1.2);
    this._camLook.lerp(this._tmpV, 1 - Math.exp(-7.5 * dt));
    this.camera.position.copy(this._camPos);
    if (this.screenShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake = Math.max(0, this.screenShake - dt * 1.4);
    }
    this.camera.lookAt(this._camLook);

    this.sunLight.position.set(active.x + 22, 36, active.z + 18);
    this.sunLight.target.position.set(active.x, 0, active.z);

    this.particles.update(dt, this.elapsed, active.x, active.z);

    this.hudTick += dt;
    if (this.hudTick >= 0.08) {
      this.hudTick = 0;
      this.emitHud();
    }
  }

  private syncBrotherVisual(b: CharState, dt: number, moving: boolean): void {
    b.rig.root.position.set(b.x, b.y, b.z);
    b.rig.root.rotation.y = b.yaw;

    const swing = moving ? Math.sin(b.walkCycle) * 0.58 : 0;
    const bob = moving ? Math.abs(Math.sin(b.walkCycle)) * 0.08 : Math.sin(this.elapsed * 2.5) * 0.025;
    b.rig.body.position.y = bob;
    b.rig.legL.rotation.x = swing;
    b.rig.legR.rotation.x = -swing;
    b.rig.armL.rotation.x = -swing * 0.7;
    b.rig.armR.rotation.x = moving ? swing * 0.45 : -0.15;

    const floorY = this.getFloorHeightAt(b.x, b.z, b.y);
    b.rig.shadow.position.y = Math.max(0.03, floorY - b.y + 0.04);

    const isFocused = b.id === this.activeId;
    if (isFocused && b.hitCooldown > 0.1) {
      b.rig.root.visible = Math.floor(this.elapsed * 18) % 2 === 0;
    } else {
      b.rig.root.visible = true;
    }
    const glow =
      (isFocused && b.id === 'ryan' && this.clueRevealTimer > 0) ||
      (isFocused && this.canUsePowerNear(b));
    b.rig.aura.visible = glow;
    if (glow) {
      b.rig.aura.scale.setScalar(1 + Math.sin(this.elapsed * 8) * 0.12);
    }
    b.rig.prop.scale.setScalar(THREE.MathUtils.damp(b.rig.prop.scale.x, glow ? 1.32 : 1.0, 9, dt));
  }

  private stepVillain(dt: number, active: CharState): void {
    const v = this.villain;
    if (v.alertFlash > 0) v.alertFlash = Math.max(0, v.alertFlash - dt);
    if (v.retreatTimer > 0) v.retreatTimer = Math.max(0, v.retreatTimer - dt);

    const distToPlayer = Math.hypot(active.x - v.x, active.z - v.z);

    if (this.phase === 'playing') {
      if (v.state === 'stunned') {
        v.stunTimer -= dt;
        if (v.stunTimer <= 0) {
          v.stunTimer = 0;
          v.state = 'patrol';
          v.retreatTimer = 1.0;
        }
      } else if (v.state === 'patrol') {
        const wp = v.waypoints[v.waypointIdx];
        const dx = wp[0] - v.x;
        const dz = wp[1] - v.z;
        const dWp = Math.hypot(dx, dz);
        if (dWp < 1.2) {
          v.waypointIdx = (v.waypointIdx + 1) % v.waypoints.length;
        } else {
          const nx = dx / dWp;
          const nz = dz / dWp;
          v.x += nx * v.patrolSpeed * dt;
          v.z += nz * v.patrolSpeed * dt;
          const targetYaw = Math.atan2(-nx, -nz);
          let dyaw = targetYaw - v.yaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          v.yaw += dyaw * Math.min(1, dt * 6);
        }

        if (v.retreatTimer <= 0 && active.hitCooldown <= 0 && distToPlayer < v.detectRadius) {
          v.state = 'chase';
          v.alertFlash = 1.15;
          this.sound.playVillainAlert();
          this.triggerCallout(`Cuidado! ${v.name} te viu!`, 'red');
          this.emitHud();
        }
      } else if (v.state === 'chase') {
        const dx = active.x - v.x;
        const dz = active.z - v.z;
        const d = Math.hypot(dx, dz) || 1;
        const nx = dx / d;
        const nz = dz / d;
        v.x += nx * v.chaseSpeed * dt;
        v.z += nz * v.chaseSpeed * dt;
        const targetYaw = Math.atan2(-nx, -nz);
        let dyaw = targetYaw - v.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        v.yaw += dyaw * Math.min(1, dt * 10);

        if (distToPlayer > v.detectRadius + 5.8) {
          v.state = 'patrol';
          this.triggerCallout(`Despistou o ${v.name}!`, 'blue');
          this.emitHud();
        } else if (active.hitCooldown <= 0) {
          const catchDist = v.isAlpha ? 1.62 : 1.38;
          if (d < catchDist && Math.abs(active.y - v.y) < 1.35) {
            this.handleVillainCatch(active);
          }
        }
      }
    }

    // Keep villain within garden perimeter and smoothly hovering over platforms
    v.x = THREE.MathUtils.clamp(v.x, -22.5, 22.5);
    v.z = THREE.MathUtils.clamp(v.z, -22.5, 22.5);
    const vFloor = this.getFloorHeightAt(v.x, v.z, Math.max(v.y + 0.8, 3.5));
    v.y = THREE.MathUtils.damp(v.y, vFloor, 6, dt);

    this.syncVillainVisual(dt);
  }

  private handleVillainCatch(active: CharState): void {
    const v = this.villain;
    this.lives = Math.max(0, this.lives - 1);
    active.hitCooldown = 2.4;
    this.screenShake = 0.48;
    this.sound.playVillainCatch();
    this.particles.emitBurst(active.x, active.y + 0.9, active.z, 0xef4444, 24, 6.4);

    if (this.lives <= 0) {
      this.phase = 'gameover';
      this.clearInputs();
      this.sound.playBonk();
      this.triggerCallout(`Pego pelo ${v.name}!`, 'red');
      this.emitHud();
      return;
    }

    // Knock brother gently back away from villain (or toward center patio if cornered)
    const dx = active.x - v.x;
    const dz = active.z - v.z;
    const d = Math.hypot(dx, dz) || 1;
    active.x = THREE.MathUtils.clamp(active.x + (dx / d) * 3.8, -22.2, 22.2);
    active.z = THREE.MathUtils.clamp(active.z + (dz / d) * 3.8, -22.2, 22.2);
    active.vy = 7.4;

    v.state = 'patrol';
    v.retreatTimer = 3.2;
    v.waypointIdx = (v.waypointIdx + 1) % v.waypoints.length;
    this.triggerCallout(`Pego! ${this.lives} ${this.lives === 1 ? 'coração' : 'corações'}!`, 'red');
    this.emitHud();
  }

  private syncVillainVisual(dt: number): void {
    const v = this.villain;
    v.rig.root.position.set(v.x, v.y, v.z);

    if (v.state === 'stunned') {
      v.rig.root.rotation.y += dt * 7.5;
      v.rig.body.position.y = Math.sin(this.elapsed * 9) * 0.08;
      v.rig.wingL.rotation.z = 0.12;
      v.rig.wingR.rotation.z = -0.12;
      v.rig.eyeMat.color.setHex(0x93c5fd);
      v.rig.eyeMat.emissive.setHex(0x38bdf8);
      v.rig.ringMat.color.setHex(0x38bdf8);
      v.rig.ringMat.opacity = 0.62;
      v.rig.alertGroup.visible = false;
      v.rig.stunHalo.visible = true;
      v.rig.stunHalo.rotation.y = this.elapsed * 6.5;
    } else {
      v.rig.root.rotation.y = v.yaw;
      const chasing = v.state === 'chase';
      v.buzzCycle += dt * (chasing ? 38 : 22);
      const bob = Math.sin(this.elapsed * (chasing ? 9.5 : 4.2)) * (chasing ? 0.16 : 0.09);
      v.rig.body.position.y = 0.12 + bob;

      const flap = Math.sin(v.buzzCycle) * (chasing ? 0.42 : 0.25);
      v.rig.wingL.rotation.z = flap;
      v.rig.wingR.rotation.z = -flap;

      v.rig.legs.forEach((leg, i) => {
        const phase = i % 2 === 0 ? 0 : Math.PI;
        leg.rotation.x = Math.sin(this.elapsed * (chasing ? 18 : 9) + phase) * 0.35;
      });

      if (chasing) {
        v.rig.eyeMat.color.setHex(0xff5252);
        v.rig.eyeMat.emissive.setHex(0xef4444);
        v.rig.ringMat.color.setHex(0xef4444);
        v.rig.ringMat.opacity = 0.62 + Math.sin(this.elapsed * 14) * 0.16;
        v.rig.alertGroup.visible = true;
        v.rig.alertGroup.rotation.y = -v.yaw;
        v.rig.alertGroup.position.y =
          (v.isAlpha ? 2.8 : 2.42) + Math.sin(this.elapsed * 12) * 0.1;
        v.rig.alertGroup.scale.setScalar(v.alertFlash > 0 ? 1.25 : 0.92);
      } else {
        v.rig.eyeMat.color.setHex(0xfde047);
        v.rig.eyeMat.emissive.setHex(0xf59e0b);
        v.rig.ringMat.color.setHex(0xf59e0b);
        v.rig.ringMat.opacity = 0.38;
        v.rig.alertGroup.visible = false;
      }
      v.rig.stunHalo.visible = false;
    }

    const floorY = this.getFloorHeightAt(v.x, v.z, Math.max(v.y + 0.8, 3.5));
    v.rig.shadow.position.y = Math.max(0.03, floorY - v.y + 0.04);
    v.rig.ring.position.y = Math.max(0.08, floorY - v.y + 0.09);
  }

  private canUsePowerNear(b: CharState): boolean {
    if (this.villain && this.villain.stunTimer <= 0) {
      const vDist = Math.hypot(b.x - this.villain.x, b.z - this.villain.z);
      if (vDist < (b.id === 'ryan' ? 9.0 : 8.0)) return true;
    }
    if (b.id === 'ryan') {
      return this.clues.some((c) => !c.revealed && Math.hypot(b.x - c.x, b.z - c.z) < 6.2);
    }
    return this.chalkSlots.some((s) => !s.built && Math.hypot(b.x - s.x, b.z - s.z) < 8.5);
  }

  private computeHint(): string {
    if (this.villain?.state === 'chase') {
      const b = this.brothers[this.activeId];
      const vDist = Math.hypot(b.x - this.villain.x, b.z - this.villain.z);
      if (vDist < (this.activeId === 'ryan' ? 9.0 : 8.0)) {
        return this.activeId === 'ryan'
          ? this.touchMode
            ? `Toque na Lupa para ofuscar o ${this.villain.name}!`
            : `Aperte Q para ofuscar o ${this.villain.name} com a Lupa!`
          : this.touchMode
            ? `Toque no Giz para prender o ${this.villain.name}!`
            : `Aperte Q para prender o ${this.villain.name} com o Giz!`;
      }
      return `Corra ou pule sobre o ${this.villain.name}! Lupa e Giz atordoam ele.`;
    }
    const keysFound = this.keys.filter((k) => k.collected).length;
    if (keysFound === this.keys.length) {
      return 'Todas as chaves! Corram até o Baú do Tesouro no centro!';
    }
    const b = this.brothers[this.activeId];
    if (this.clues.some((c) => !c.revealed && Math.hypot(b.x - c.x, b.z - c.z) < 6.5)) {
      return this.activeId === 'ryan'
        ? this.touchMode
          ? 'Toque na Lupa para revelar a chave!'
          : 'Aperte Q para revelar a chave com a Lupa!'
        : this.touchMode
          ? 'Toque em Trocar para usar a Lupa do Ryan!'
          : 'Troque para o Ryan (Tab) para usar a Lupa aqui!';
    }
    if (this.chalkSlots.some((s) => !s.built && Math.hypot(b.x - s.x, b.z - s.z) < 8.8)) {
      return this.activeId === 'joao'
        ? this.touchMode
          ? 'Toque no Giz Mágico para criar a passagem!'
          : 'Aperte Q para desenhar a passagem mágica!'
        : this.touchMode
          ? 'Toque em Trocar para usar o Giz do João!'
          : 'Troque para o João (Tab) para desenhar com o Giz Mágico!';
    }
    const remaining = this.keys.length - keysFound;
    if (this.stageId === 'estufa') {
      return `Faltam ${remaining} chave(s): use a Lupa no brilho dourado e fuja do ${this.villain.name}!`;
    }
    if (this.stageId === 'riacho') {
      return `Riacho das Pontes · Faltam ${remaining} chave(s)! Desvie do ${this.villain.name}.`;
    }
    return `Orquidário · Faltam ${remaining} chave(s): cuidado com o ${this.villain.name}!`;
  }

  private emitHud(): void {
    const spec = ADVENTURE_STAGES[this.stageId];
    const hasNextStage = spec.order < ADVENTURE_STAGE_LIST.length;
    this.onHud({
      phase: this.phase,
      stageId: this.stageId,
      stageName: spec.name,
      stageOrder: spec.order,
      activeBrother: this.activeId,
      keysCollected: this.keys.filter((k) => k.collected).length,
      totalKeys: this.keys.length,
      seedsCollected: this.seeds.filter((s) => s.collected).length,
      totalSeeds: this.seeds.length,
      lives: this.lives,
      maxLives: this.maxLives,
      villainState: this.villain?.state ?? 'patrol',
      villainName: this.villain?.name ?? 'Besourão',
      elapsedMs: this.elapsedMs,
      bestTimeMs: this.saveData.bestTimes[`adventure_${this.stageId}`] ?? null,
      isNewRecord: this.isNewRecord,
      medal: this.lastMedal,
      hasNextStage,
      clueRevealActive: this.clueRevealTimer > 0,
      hint: this.computeHint(),
      canUsePowerHere: this.canUsePowerNear(this.brothers[this.activeId]),
      powerLabel:
        this.activeId === 'ryan'
          ? this.touchMode
            ? 'Lupa'
            : 'Lupa (Q)'
          : this.touchMode
            ? 'Giz Mágico'
            : 'Giz Mágico (Q)',
      callout: this.callout,
      muted: this.saveData.muted,
      bridgesBuilt: this.chalkSlots.filter((s) => s.built).length,
      totalBridges: this.chalkSlots.length,
      cluesFound: this.clues.filter((c) => c.revealed).length,
      totalClues: this.clues.length,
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
        if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
        else {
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

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.particles.dispose();
    this.textures.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
