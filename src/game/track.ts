import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { SurfaceType, TrackId } from './types';

export interface SurfaceZone {
  startU: number;
  endU: number;
  surface: SurfaceType;
  width: number;
  rampHeight?: number; // For yellow ramps
  waterSide?: 'left' | 'right' | 'full';
}

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  width: number;
  surface: SurfaceType;
  rampHeight: number;
  slopeY: number;
  waterSide?: 'left' | 'right' | 'full';
}

export interface TomatoObstacle {
  mesh: THREE.Group;
  s: number;
  baseOffset: number;
  lateralOffset: number;
  amplitude: number;
  speed: number;
  phase: number;
  radius: number;
  hitCooldown: number;
  wobble: number;
  pos: THREE.Vector3;
}

export interface SeedCollectible {
  mesh: THREE.Mesh;
  s: number;
  lateralOffset: number;
  heightOffset: number;
  collected: boolean;
  respawnTimer: number;
  pos: THREE.Vector3;
}

export interface WaterStreamAnim {
  mesh: THREE.Mesh;
  baseScaleY: number;
}

export interface HangingPlanter {
  group: THREE.Group;
  phase: number;
}

export interface BuiltTrack {
  id: TrackId;
  group: THREE.Group;
  length: number;
  zones: SurfaceZone[];
  tomatoes: TomatoObstacle[];
  seeds: SeedCollectible[];
  hangingPlanters: HangingPlanter[];
  waterMaterials: THREE.MeshPhysicalMaterial[];
  boostMaterial: THREE.MeshStandardMaterial;
  streamMeshes: WaterStreamAnim[];
  sampleAtS: (s: number, out?: TrackSample) => TrackSample;
  getSurfaceAt: (s: number, lateral: number) => { surface: SurfaceType; width: number; rampHeight: number; slopeY: number };
  dispose: () => void;
}

function getTrackDefinition(id: TrackId): { points: THREE.Vector3[]; zones: SurfaceZone[] } {
  if (id === 'tomates') {
    // Sweeping sunlit greenhouse loop featuring every signature zone from the reference
    const points = [
      new THREE.Vector3(0, 0.25, 0),
      new THREE.Vector3(0, 0.25, -42),
      new THREE.Vector3(10, 0.55, -84),
      new THREE.Vector3(38, 1.9, -112),
      new THREE.Vector3(78, 2.35, -108),
      new THREE.Vector3(104, 1.6, -78),
      new THREE.Vector3(102, 0.3, -34),
      new THREE.Vector3(96, 0.25, 14),
      new THREE.Vector3(104, 1.45, 58),
      new THREE.Vector3(82, 2.0, 96),
      new THREE.Vector3(42, 0.45, 102),
      new THREE.Vector3(10, 0.25, 74),
      new THREE.Vector3(-4, 0.25, 36),
    ];
    const zones: SurfaceZone[] = [
      { startU: 0.0, endU: 0.14, surface: 'wood', width: 8.6 },
      { startU: 0.14, endU: 0.25, surface: 'bridge', width: 6.4 },
      { startU: 0.25, endU: 0.35, surface: 'wood', width: 8.4 },
      { startU: 0.35, endU: 0.44, surface: 'water', width: 8.2, waterSide: 'left' },
      { startU: 0.44, endU: 0.49, surface: 'ramp', width: 7.4, rampHeight: 2.2 },
      { startU: 0.49, endU: 0.61, surface: 'bridge', width: 6.4 },
      { startU: 0.61, endU: 0.66, surface: 'water', width: 8.4, waterSide: 'full' },
      { startU: 0.66, endU: 0.82, surface: 'mud', width: 8.8 },
      { startU: 0.82, endU: 0.86, surface: 'boost', width: 8.4 },
      { startU: 0.86, endU: 1.0, surface: 'wood', width: 8.6 },
    ];
    return { points, zones };
  }

  if (id === 'jardim') {
    // 'jardim' — faster elevated greenhouse course with twin ramps, longer bridges, and wide mud drift
    const points = [
      new THREE.Vector3(0, 0.3, 0),
      new THREE.Vector3(0, 0.3, -48),
      new THREE.Vector3(-24, 1.4, -92),
      new THREE.Vector3(-70, 2.9, -112),
      new THREE.Vector3(-114, 2.2, -82),
      new THREE.Vector3(-124, 0.35, -30),
      new THREE.Vector3(-102, 0.25, 22),
      new THREE.Vector3(-112, 1.2, 74),
      new THREE.Vector3(-76, 2.8, 114),
      new THREE.Vector3(-26, 2.1, 108),
      new THREE.Vector3(16, 0.5, 76),
      new THREE.Vector3(14, 0.3, 36),
    ];
    const zones: SurfaceZone[] = [
      { startU: 0.0, endU: 0.1, surface: 'wood', width: 8.4 },
      { startU: 0.1, endU: 0.145, surface: 'ramp', width: 7.4, rampHeight: 2.5 },
      { startU: 0.145, endU: 0.29, surface: 'bridge', width: 6.2 },
      { startU: 0.29, endU: 0.34, surface: 'boost', width: 8.4 },
      { startU: 0.34, endU: 0.44, surface: 'water', width: 8.6, waterSide: 'full' },
      { startU: 0.44, endU: 0.59, surface: 'mud', width: 9.2 },
      { startU: 0.59, endU: 0.635, surface: 'ramp', width: 7.4, rampHeight: 2.4 },
      { startU: 0.635, endU: 0.77, surface: 'bridge', width: 6.2 },
      { startU: 0.77, endU: 0.85, surface: 'water', width: 8.4, waterSide: 'right' },
      { startU: 0.85, endU: 0.895, surface: 'boost', width: 8.4 },
      { startU: 0.895, endU: 1.0, surface: 'wood', width: 8.4 },
    ];
    return { points, zones };
  }

  // 'orquidario' — grand sunset championship circuit with triple jump ramps, sweeping double bridges & boosts
  const points = [
    new THREE.Vector3(0, 0.3, 0),
    new THREE.Vector3(0, 0.3, -52),
    new THREE.Vector3(28, 1.8, -104),
    new THREE.Vector3(86, 3.2, -124),
    new THREE.Vector3(136, 1.9, -86),
    new THREE.Vector3(124, 0.3, -24),
    new THREE.Vector3(82, 0.25, 10),
    new THREE.Vector3(114, 1.5, 58),
    new THREE.Vector3(130, 3.1, 108),
    new THREE.Vector3(78, 2.4, 134),
    new THREE.Vector3(22, 0.8, 106),
    new THREE.Vector3(-12, 0.3, 60),
    new THREE.Vector3(-8, 0.3, 28),
  ];
  const zones: SurfaceZone[] = [
    { startU: 0.0, endU: 0.08, surface: 'wood', width: 8.4 },
    { startU: 0.08, endU: 0.12, surface: 'boost', width: 8.2 },
    { startU: 0.12, endU: 0.165, surface: 'ramp', width: 7.4, rampHeight: 2.8 },
    { startU: 0.165, endU: 0.29, surface: 'bridge', width: 6.0 },
    { startU: 0.29, endU: 0.38, surface: 'water', width: 8.4, waterSide: 'full' },
    { startU: 0.38, endU: 0.48, surface: 'mud', width: 8.8 },
    { startU: 0.48, endU: 0.52, surface: 'ramp', width: 7.2, rampHeight: 2.6 },
    { startU: 0.52, endU: 0.63, surface: 'bridge', width: 6.0 },
    { startU: 0.63, endU: 0.675, surface: 'boost', width: 8.2 },
    { startU: 0.675, endU: 0.77, surface: 'water', width: 8.6, waterSide: 'left' },
    { startU: 0.77, endU: 0.82, surface: 'ramp', width: 7.4, rampHeight: 2.5 },
    { startU: 0.82, endU: 0.91, surface: 'mud', width: 8.6 },
    { startU: 0.91, endU: 1.0, surface: 'wood', width: 8.4 },
  ];
  return { points, zones };
}

function makeTomatoMesh(textures: ProceduralTextureSet, radius: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 18),
    new THREE.MeshPhysicalMaterial({
      map: textures.tomatoSkin,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  );
  body.scale.set(1.06, 0.86, 1.06);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Green calyx star & stem on top
  const calyxMat = new THREE.MeshStandardMaterial({ color: 0x3f7d20, roughness: 0.65 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.18, radius * 0.55, 5), calyxMat);
    leaf.position.set(Math.cos(a) * radius * 0.25, radius * 0.84, Math.sin(a) * radius * 0.25);
    leaf.rotation.z = -Math.PI * 0.42;
    leaf.rotation.y = -a;
    g.add(leaf);
  }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.08, radius * 0.1, radius * 0.38, 7), calyxMat);
  stem.position.set(0, radius * 0.96, 0);
  stem.rotation.z = 0.2;
  g.add(stem);

  return g;
}

function makeWateringCan(textures: ProceduralTextureSet): { group: THREE.Group; stream: WaterStreamAnim } {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshPhysicalMaterial({
    map: textures.galvanized,
    color: 0xbac4ca,
    metalness: 0.82,
    roughness: 0.32,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0x7d878e,
    metalness: 0.9,
    roughness: 0.28,
  });

  // Main cylindrical belly (LatheGeometry for realistic rim lip)
  const profile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(3.1, 0),
    new THREE.Vector2(3.35, 0.35),
    new THREE.Vector2(3.2, 5.2),
    new THREE.Vector2(2.85, 6.2),
    new THREE.Vector2(3.05, 6.45),
    new THREE.Vector2(2.7, 6.55),
    new THREE.Vector2(2.6, 5.5),
  ];
  const belly = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), metalMat);
  belly.castShadow = true;
  belly.receiveShadow = true;
  group.add(belly);

  // Decorative embossed rings
  for (const ry of [0.85, 4.9]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.26, 0.14, 8, 28), rimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    group.add(ring);
  }

  // Long angled spout pointing toward the track
  const spoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(2.8, 1.3, 0),
    new THREE.Vector3(5.6, 3.3, 0),
    new THREE.Vector3(7.4, 4.8, 0),
  ]);
  const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 14, 0.45, 10, false), metalMat);
  spout.castShadow = true;
  group.add(spout);

  // Rose sprinkler head
  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.48, 0.9, 14), rimMat);
  rose.position.set(7.75, 5.1, 0);
  rose.rotation.z = -0.78;
  rose.castShadow = true;
  group.add(rose);

  // Rear curved handle
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.1, 4.8, 0),
    new THREE.Vector3(-5.1, 3.9, 0),
    new THREE.Vector3(-5.0, 1.5, 0),
    new THREE.Vector3(-3.1, 1.0, 0),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 16, 0.24, 8, false), rimMat);
  handle.castShadow = true;
  group.add(handle);

  // Overhead arched handle
  const topHandle = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.22, 8, 20, Math.PI), rimMat);
  topHandle.position.set(0, 5.9, 0);
  topHandle.rotation.z = 0.08;
  topHandle.castShadow = true;
  group.add(topHandle);

  // Shimmering animated pouring water cone stream from the rose nozzle
  const streamGeo = new THREE.CylinderGeometry(0.75, 1.55, 7.2, 12, 1, true);
  const streamMat = new THREE.MeshPhysicalMaterial({
    color: 0xaee8ff,
    map: textures.waterCaustics,
    transparent: true,
    opacity: 0.48,
    roughness: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.position.set(9.1, 1.9, 0);
  streamMesh.rotation.z = 0.34;
  group.add(streamMesh);

  return {
    group,
    stream: { mesh: streamMesh, baseScaleY: 1 },
  };
}

function makeHangingPlanter(textures: ProceduralTextureSet): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ map: textures.terracotta, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3f2a18, roughness: 0.95 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb99a6b, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b8f29, roughness: 0.65 });

  // Ropes reaching up toward greenhouse truss
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 7.5, 6), ropeMat);
    rope.position.set(Math.cos(a) * 1.15, 3.6, Math.sin(a) * 1.15);
    rope.rotation.z = Math.cos(a) * 0.14;
    rope.rotation.x = -Math.sin(a) * 0.14;
    g.add(rope);
  }

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 0.95, 1.55, 16), potMat);
  pot.castShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.16, 8, 18), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.72;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CircleGeometry(1.36, 16), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.74;
  g.add(soil);

  // Lush trailing foliage clusters
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const r = i % 2 === 0 ? 1.15 : 0.6;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + (i % 3) * 0.12, 0), leafMat);
    bush.position.set(Math.cos(a) * r, 0.92 + (i % 2) * 0.28, Math.sin(a) * r);
    bush.scale.set(1.1, 0.85, 1.1);
    bush.castShadow = true;
    g.add(bush);
  }
  return g;
}

function makeTerracottaPot(textures: ProceduralTextureSet, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ map: textures.terracotta, roughness: 0.78 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2616, roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x52992e, roughness: 0.65 });

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(1.3 * scale, 0.88 * scale, 1.8 * scale, 14), potMat);
  pot.position.y = 0.9 * scale;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.28 * scale, 0.14 * scale, 8, 16), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.75 * scale;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CircleGeometry(1.18 * scale, 12), soilMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 1.74 * scale;
  g.add(soil);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62 * scale, 0), leafMat);
    tuft.position.set(Math.cos(a) * 0.45 * scale, 2.2 * scale, Math.sin(a) * 0.45 * scale);
    tuft.scale.set(1, 0.85, 1);
    tuft.castShadow = true;
    g.add(tuft);
  }
  return g;
}

export function buildGreenhouseTrack(id: TrackId, textures: ProceduralTextureSet): BuiltTrack {
  const def = getTrackDefinition(id);
  const curve = new THREE.CatmullRomCurve3(def.points, true, 'catmullrom', 0.48);
  const length = curve.getLength();
  const group = new THREE.Group();

  const zones = def.zones;
  const UP = new THREE.Vector3(0, 1, 0);

  const getZoneAtU = (u: number): SurfaceZone => {
    const uu = ((u % 1) + 1) % 1;
    for (const z of zones) {
      if (uu >= z.startU && uu < z.endU) return z;
    }
    return zones[0];
  };

  const getInterpolatedWidth = (u: number): number => {
    const uu = ((u % 1) + 1) % 1;
    const z = getZoneAtU(uu);
    const blend = 0.014;
    if (uu - z.startU < blend) {
      const prev = getZoneAtU(uu - blend);
      const t = THREE.MathUtils.smoothstep(uu - z.startU, 0, blend);
      return THREE.MathUtils.lerp(prev.width, z.width, t);
    }
    if (z.endU - uu < blend) {
      const next = getZoneAtU(uu + blend);
      const t = THREE.MathUtils.smoothstep(z.endU - uu, 0, blend);
      return THREE.MathUtils.lerp(next.width, z.width, t);
    }
    return z.width;
  };

  const getRampHeightAtU = (u: number): number => {
    const z = getZoneAtU(u);
    if (z.surface !== 'ramp' || !z.rampHeight) return 0;
    const t = THREE.MathUtils.clamp((u - z.startU) / (z.endU - z.startU), 0, 1);
    return t * z.rampHeight;
  };

  const sampleAtS = (s: number, out?: TrackSample): TrackSample => {
    const wrapped = ((s % length) + length) % length;
    const u = wrapped / length;
    const position = out ? out.position : new THREE.Vector3();
    const tangent = out ? out.tangent : new THREE.Vector3();
    const right = out ? out.right : new THREE.Vector3();
    const up = out ? out.up : new THREE.Vector3();

    curve.getPointAt(u, position);
    curve.getTangentAt(u, tangent).normalize();
    right.crossVectors(tangent, UP).normalize();
    up.crossVectors(right, tangent).normalize();

    const z = getZoneAtU(u);
    const width = getInterpolatedWidth(u);
    const rampHeight = getRampHeightAtU(u);
    position.y += rampHeight;

    // Approximate vertical slope
    const uNext = (u + 0.002) % 1;
    const yNext = curve.getPointAt(uNext).y + getRampHeightAtU(uNext);
    const slopeY = (yNext - position.y) / (0.002 * length);

    if (out) {
      out.width = width;
      out.surface = z.surface;
      out.rampHeight = rampHeight;
      out.slopeY = slopeY;
      out.waterSide = z.waterSide;
      return out;
    }
    return { position, tangent, right, up, width, surface: z.surface, rampHeight, slopeY, waterSide: z.waterSide };
  };

  const getSurfaceAt = (s: number, lateral: number) => {
    const sample = sampleAtS(s);
    if (sample.surface === 'water') {
      const half = sample.width * 0.5;
      if (sample.waterSide === 'left' && lateral > 0.35 && lateral < half) {
        return { surface: 'wood' as SurfaceType, width: sample.width, rampHeight: sample.rampHeight, slopeY: sample.slopeY };
      }
      if (sample.waterSide === 'right' && lateral < -0.35 && lateral > -half) {
        return { surface: 'wood' as SurfaceType, width: sample.width, rampHeight: sample.rampHeight, slopeY: sample.slopeY };
      }
    }
    return { surface: sample.surface, width: sample.width, rampHeight: sample.rampHeight, slopeY: sample.slopeY };
  };

  // Materials
  const surfaceMats: Record<SurfaceType, THREE.MeshStandardMaterial> = {
    wood: new THREE.MeshStandardMaterial({
      map: textures.woodTrack,
      bumpMap: textures.woodTrackBump,
      bumpScale: 0.05,
      roughness: 0.72,
      metalness: 0.04,
    }),
    bridge: new THREE.MeshStandardMaterial({
      map: textures.doublePlank,
      bumpMap: textures.doublePlankBump,
      bumpScale: 0.08,
      roughness: 0.78,
      metalness: 0.03,
    }),
    mud: new THREE.MeshStandardMaterial({
      map: textures.mudTrack,
      bumpMap: textures.mudTrackBump,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.02,
    }),
    water: new THREE.MeshStandardMaterial({
      map: textures.woodTrack,
      roughness: 0.42,
      metalness: 0.08,
    }),
    ramp: new THREE.MeshStandardMaterial({
      map: textures.yellowRamp,
      bumpMap: textures.yellowRampBump,
      bumpScale: 0.09,
      roughness: 0.45,
      metalness: 0.22,
    }),
    boost: new THREE.MeshStandardMaterial({
      map: textures.boostPad,
      emissive: new THREE.Color(0x16a34a),
      emissiveMap: textures.boostPad,
      emissiveIntensity: 0.9,
      roughness: 0.28,
      metalness: 0.35,
    }),
  };

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.woodWall,
    roughness: 0.82,
    metalness: 0.02,
  });

  const waterMaterials: THREE.MeshPhysicalMaterial[] = [];
  const waterOverlayMat = new THREE.MeshPhysicalMaterial({
    map: textures.waterCaustics,
    color: 0x99e0ff,
    transparent: true,
    opacity: 0.62,
    roughness: 0.08,
    metalness: 0.08,
    clearcoat: 1.0,
    depthWrite: false,
  });
  waterMaterials.push(waterOverlayMat);

  // Build ribbon segments per surface zone for clean UVs and distinct PBR materials
  const segCount = 260;
  const sidePositions: number[] = [];
  const sideUvs: number[] = [];
  const sideIndices: number[] = [];
  let sideVertOffset = 0;

  const zoneBuffers: Record<
    SurfaceType,
    { pos: number[]; uv: number[]; idx: number[]; offset: number }
  > = {
    wood: { pos: [], uv: [], idx: [], offset: 0 },
    bridge: { pos: [], uv: [], idx: [], offset: 0 },
    mud: { pos: [], uv: [], idx: [], offset: 0 },
    water: { pos: [], uv: [], idx: [], offset: 0 },
    ramp: { pos: [], uv: [], idx: [], offset: 0 },
    boost: { pos: [], uv: [], idx: [], offset: 0 },
  };

  const waterPositions: number[] = [];
  const waterUvs: number[] = [];
  const waterIndices: number[] = [];
  let waterVertOffset = 0;

  const sA = sampleAtS(0);
  const sB = sampleAtS(0);

  for (let i = 0; i < segCount; i++) {
    const u0 = i / segCount;
    const u1 = (i + 1) / segCount;
    const s0 = u0 * length;
    const s1 = u1 * length;
    sampleAtS(s0, sA);
    sampleAtS(s1, sB);

    const z = getZoneAtU(u0 + 0.0005);
    const surf = z.surface;
    const buf = zoneBuffers[surf];

    const half0 = sA.width * 0.5;
    const half1 = sB.width * 0.5;

    const pL0 = sA.position.clone().addScaledVector(sA.right, -half0);
    const pR0 = sA.position.clone().addScaledVector(sA.right, half0);
    const pL1 = sB.position.clone().addScaledVector(sB.right, -half1);
    const pR1 = sB.position.clone().addScaledVector(sB.right, half1);

    // Track top quad
    buf.pos.push(
      pL0.x, pL0.y, pL0.z,
      pR0.x, pR0.y, pR0.z,
      pL1.x, pL1.y, pL1.z,
      pR1.x, pR1.y, pR1.z,
    );
    const v0 = surf === 'ramp' ? (u0 - z.startU) / (z.endU - z.startU) : s0 * 0.13;
    const v1 = surf === 'ramp' ? (u1 - z.startU) / (z.endU - z.startU) : s1 * 0.13;
    buf.uv.push(0, v0, 1, v0, 0, v1, 1, v1);
    buf.idx.push(
      buf.offset, buf.offset + 2, buf.offset + 1,
      buf.offset + 1, buf.offset + 2, buf.offset + 3,
    );
    buf.offset += 4;

    // Raised wooden track skirt / planter walls so elevated bridges & ramps feel solid & chunky!
    const curbH = surf === 'ramp' || surf === 'bridge' ? 0.52 : 0.34;
    const baseDepth = -Math.max(0.55, sA.position.y + 0.15);
    for (const isLeft of [true, false]) {
      const top0 = isLeft ? pL0 : pR0;
      const top1 = isLeft ? pL1 : pR1;
      const outDir0 = sA.right.clone().multiplyScalar(isLeft ? -1 : 1);
      const outDir1 = sB.right.clone().multiplyScalar(isLeft ? -1 : 1);

      const curbTop0 = top0.clone().add(new THREE.Vector3(0, curbH, 0)).addScaledVector(outDir0, 0.18);
      const curbTop1 = top1.clone().add(new THREE.Vector3(0, curbH, 0)).addScaledVector(outDir1, 0.18);
      const bot0 = top0.clone().addScaledVector(outDir0, 0.32);
      bot0.y = Math.min(top0.y - 0.55, baseDepth + sA.position.y);
      const bot1 = top1.clone().addScaledVector(outDir1, 0.32);
      bot1.y = Math.min(top1.y - 0.55, baseDepth + sB.position.y);

      // Inner curb face (visible from chase cam)
      const inn0 = top0.clone().add(new THREE.Vector3(0, curbH, 0));
      const inn1 = top1.clone().add(new THREE.Vector3(0, curbH, 0));
      sidePositions.push(
        top0.x, top0.y - 0.02, top0.z,
        inn0.x, inn0.y, inn0.z,
        top1.x, top1.y - 0.02, top1.z,
        inn1.x, inn1.y, inn1.z,
      );
      sideUvs.push(s0 * 0.25, 0, s0 * 0.25, 0.4, s1 * 0.25, 0, s1 * 0.25, 0.4);
      if (isLeft) {
        sideIndices.push(
          sideVertOffset, sideVertOffset + 1, sideVertOffset + 2,
          sideVertOffset + 1, sideVertOffset + 3, sideVertOffset + 2,
        );
      } else {
        sideIndices.push(
          sideVertOffset, sideVertOffset + 2, sideVertOffset + 1,
          sideVertOffset + 1, sideVertOffset + 2, sideVertOffset + 3,
        );
      }
      sideVertOffset += 4;

      // Top rim cap
      sidePositions.push(
        inn0.x, inn0.y, inn0.z,
        curbTop0.x, curbTop0.y, curbTop0.z,
        inn1.x, inn1.y, inn1.z,
        curbTop1.x, curbTop1.y, curbTop1.z,
      );
      sideUvs.push(s0 * 0.25, 0.4, s0 * 0.25, 0.55, s1 * 0.25, 0.4, s1 * 0.25, 0.55);
      if (isLeft) {
        sideIndices.push(
          sideVertOffset, sideVertOffset + 1, sideVertOffset + 2,
          sideVertOffset + 1, sideVertOffset + 3, sideVertOffset + 2,
        );
      } else {
        sideIndices.push(
          sideVertOffset, sideVertOffset + 2, sideVertOffset + 1,
          sideVertOffset + 1, sideVertOffset + 2, sideVertOffset + 3,
        );
      }
      sideVertOffset += 4;

      // Outer support wall dropping down to greenhouse soil
      sidePositions.push(
        curbTop0.x, curbTop0.y, curbTop0.z,
        bot0.x, -0.1, bot0.z,
        curbTop1.x, curbTop1.y, curbTop1.z,
        bot1.x, -0.1, bot1.z,
      );
      sideUvs.push(s0 * 0.25, 0, s0 * 0.25, 1, s1 * 0.25, 0, s1 * 0.25, 1);
      if (isLeft) {
        sideIndices.push(
          sideVertOffset, sideVertOffset + 1, sideVertOffset + 2,
          sideVertOffset + 1, sideVertOffset + 3, sideVertOffset + 2,
        );
      } else {
        sideIndices.push(
          sideVertOffset, sideVertOffset + 2, sideVertOffset + 1,
          sideVertOffset + 1, sideVertOffset + 2, sideVertOffset + 3,
        );
      }
      sideVertOffset += 4;
    }

    // Flooded shimmering water puddle layer (offset slightly above wood so zero Z-fighting)
    if (surf === 'water') {
      const lFrac = z.waterSide === 'right' ? -0.1 : -1;
      const rFrac = z.waterSide === 'left' ? 0.1 : 1;
      const wpL0 = sA.position.clone().addScaledVector(sA.right, lFrac * half0);
      const wpR0 = sA.position.clone().addScaledVector(sA.right, rFrac * half0);
      const wpL1 = sB.position.clone().addScaledVector(sB.right, lFrac * half1);
      const wpR1 = sB.position.clone().addScaledVector(sB.right, rFrac * half1);
      waterPositions.push(
        wpL0.x, wpL0.y + 0.06, wpL0.z,
        wpR0.x, wpR0.y + 0.06, wpR0.z,
        wpL1.x, wpL1.y + 0.06, wpL1.z,
        wpR1.x, wpR1.y + 0.06, wpR1.z,
      );
      waterUvs.push(0, s0 * 0.18, 1, s0 * 0.18, 0, s1 * 0.18, 1, s1 * 0.18);
      waterIndices.push(
        waterVertOffset, waterVertOffset + 2, waterVertOffset + 1,
        waterVertOffset + 1, waterVertOffset + 2, waterVertOffset + 3,
      );
      waterVertOffset += 4;
    }
  }

  for (const key of Object.keys(zoneBuffers) as SurfaceType[]) {
    const b = zoneBuffers[key];
    if (b.pos.length === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setIndex(b.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, surfaceMats[key]);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3));
  sideGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sideUvs, 2));
  sideGeo.setIndex(sideIndices);
  sideGeo.computeVertexNormals();
  const sideMesh = new THREE.Mesh(sideGeo, wallMat);
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;
  group.add(sideMesh);

  if (waterPositions.length > 0) {
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
    wGeo.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
    wGeo.setIndex(waterIndices);
    wGeo.computeVertexNormals();
    const wMesh = new THREE.Mesh(wGeo, waterOverlayMat);
    wMesh.receiveShadow = true;
    group.add(wMesh);
  }

  // Expansive rich potting-soil greenhouse floor (no floating island!)
  const floorGeo = new THREE.PlaneGeometry(460, 460);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.soilGround,
    roughness: 0.96,
    metalness: 0.0,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -0.05;
  floor.receiveShadow = true;
  group.add(floor);

  // Start / Finish Wooden Archway Banner
  const startSample = sampleAtS(0);
  const archGroup = new THREE.Group();
  archGroup.position.copy(startSample.position);
  const archYaw = Math.atan2(startSample.tangent.x, startSample.tangent.z);
  archGroup.rotation.y = archYaw;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x7c4f28, roughness: 0.85 });
  const postHalf = startSample.width * 0.5 + 0.65;
  for (const sx of [-postHalf, postHalf]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.8, 10), postMat);
    post.position.set(sx, 3.3, 0);
    post.castShadow = true;
    archGroup.add(post);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(postHalf * 2 + 1.2, 0.52, 0.52), postMat);
  cross.position.set(0, 6.45, 0);
  cross.castShadow = true;
  archGroup.add(cross);

  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(postHalf * 1.92, 1.45),
    new THREE.MeshStandardMaterial({ map: textures.finishBanner, side: THREE.DoubleSide, roughness: 0.6 }),
  );
  banner.position.set(0, 5.4, 0);
  banner.castShadow = true;
  archGroup.add(banner);
  group.add(archGroup);

  // Giant Greenhouse Steel Arch Structure overhead (sunlit skylight trusses!)
  const trussMat = new THREE.MeshStandardMaterial({ color: 0x6b7c6e, metalness: 0.65, roughness: 0.38 });
  const glassStripMat = new THREE.MeshStandardMaterial({
    color: 0xf4fff2,
    transparent: true,
    opacity: 0.16,
    roughness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const archCenterX = id === 'tomates' ? 48 : -54;
  for (let z = -140; z <= 140; z += 28) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(98, 0.68, 6, 36, Math.PI), trussMat);
    arch.position.set(archCenterX, -14, z);
    arch.scale.set(1.0, 0.42, 1.0);
    group.add(arch);
  }
  // Overhead translucent roof canopy tint
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(98.5, 98.5, 300, 18, 1, true, -Math.PI * 0.5, Math.PI),
    glassStripMat,
  );
  roof.rotation.x = Math.PI / 2;
  roof.position.set(archCenterX, -14, 0);
  roof.scale.set(1.0, 1.0, 0.42);
  group.add(roof);

  // Lush InstancedMesh Greenhouse Vegetation (Bamboo Stakes, Foliage Leaves, Ripening Tomato Clusters!)
  const stakeGeo = new THREE.CylinderGeometry(0.14, 0.18, 9.5, 6);
  const stakeMat = new THREE.MeshStandardMaterial({ color: 0x8f7443, roughness: 0.88 });
  const leafGeo = new THREE.PlaneGeometry(2.6, 2.6);
  const leafMat = new THREE.MeshStandardMaterial({
    map: textures.leafTexture,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });
  const clusterTomGeo = new THREE.SphereGeometry(0.46, 10, 8);
  const clusterTomMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6321e,
    roughness: 0.22,
    clearcoat: 0.85,
  });

  const stakeCount = 130;
  const leafCount = 1300;
  const fruitCount = 520;
  const stakesInst = new THREE.InstancedMesh(stakeGeo, stakeMat, stakeCount);
  const leavesInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  const fruitsInst = new THREE.InstancedMesh(clusterTomGeo, clusterTomMat, fruitCount);
  stakesInst.castShadow = true;
  leavesInst.castShadow = false;
  fruitsInst.castShadow = false;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let lIdx = 0;
  let fIdx = 0;
  let stIdx = 0;

  for (let i = 0; i < 65; i++) {
    const s = (i / 65) * length;
    const sp = sampleAtS(s);
    for (const side of [-1, 1]) {
      const dist = sp.width * 0.5 + 3.2 + (i % 3) * 1.1;
      const basePos = sp.position.clone().addScaledVector(sp.right, side * dist);
      // Avoid blocking the giant watering can viewpoint
      const x = basePos.x;
      const z = basePos.z;
      const hScale = 0.85 + Math.sin(i * 1.7 + side) * 0.25;

      dummy.position.set(x, 4.2 * hScale, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.08, Math.random() * Math.PI, (Math.random() - 0.5) * 0.08);
      dummy.scale.set(1, hScale, 1);
      dummy.updateMatrix();
      if (stIdx < stakeCount) stakesInst.setMatrixAt(stIdx++, dummy.matrix);

      // 10 lush leafy cards per tomato vine stalk
      for (let k = 0; k < 10 && lIdx < leafCount; k++) {
        const y = 0.9 + k * 0.78 + (Math.random() - 0.5) * 0.4;
        const angle = (k * 2.1) + side;
        dummy.position.set(x + Math.cos(angle) * 0.95, y, z + Math.sin(angle) * 0.95);
        dummy.rotation.set((Math.random() - 0.5) * 0.6, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.5);
        const ls = 0.85 + Math.random() * 0.45;
        dummy.scale.set(ls, ls, ls);
        dummy.updateMatrix();
        leavesInst.setMatrixAt(lIdx, dummy.matrix);
        color.setHSL(0.28 + Math.random() * 0.06, 0.58, 0.34 + Math.random() * 0.14);
        leavesInst.setColorAt(lIdx, color);
        lIdx++;
      }

      // 4 bright red/orange cherry tomatoes hanging along each vine!
      for (let k = 0; k < 4 && fIdx < fruitCount; k++) {
        const y = 1.2 + k * 1.6 + Math.random() * 0.6;
        const angle = k * 1.7 + i;
        dummy.position.set(x + Math.cos(angle) * 0.95, y, z + Math.sin(angle) * 0.95);
        dummy.rotation.set(0, 0, 0);
        const fs = 0.82 + Math.random() * 0.48;
        dummy.scale.set(fs, fs * 0.88, fs);
        dummy.updateMatrix();
        fruitsInst.setMatrixAt(fIdx, dummy.matrix);
        color.setHex(Math.random() > 0.25 ? 0xe6331f : 0xf97316);
        fruitsInst.setColorAt(fIdx, color);
        fIdx++;
      }
    }
  }
  stakesInst.count = stIdx;
  leavesInst.count = lIdx;
  fruitsInst.count = fIdx;
  stakesInst.instanceMatrix.needsUpdate = true;
  leavesInst.instanceMatrix.needsUpdate = true;
  fruitsInst.instanceMatrix.needsUpdate = true;
  if (leavesInst.instanceColor) leavesInst.instanceColor.needsUpdate = true;
  if (fruitsInst.instanceColor) fruitsInst.instanceColor.needsUpdate = true;
  stakesInst.computeBoundingSphere();
  leavesInst.computeBoundingSphere();
  fruitsInst.computeBoundingSphere();
  group.add(stakesInst, leavesInst, fruitsInst);

  // Decorative terracotta pots lining key straightaways & bridges
  for (let i = 0; i < 18; i++) {
    const s = ((i + 0.5) / 18) * length;
    const sp = sampleAtS(s);
    const side = i % 2 === 0 ? -1 : 1;
    const pot = makeTerracottaPot(textures, 0.9 + (i % 3) * 0.22);
    const pos = sp.position.clone().addScaledVector(sp.right, side * (sp.width * 0.5 + 1.85));
    pot.position.set(pos.x, Math.max(0, sp.position.y - 0.6), pos.z);
    group.add(pot);
  }

  // Hanging terracotta planter baskets swaying gently over bridge sections!
  const hangingPlanters: HangingPlanter[] = [];
  const hangUs = id === 'tomates' ? [0.18, 0.23, 0.53] : [0.2, 0.26, 0.7];
  for (let i = 0; i < hangUs.length; i++) {
    const sp = sampleAtS(hangUs[i] * length);
    const planter = makeHangingPlanter(textures);
    planter.position.set(sp.position.x, sp.position.y + 6.4, sp.position.z);
    group.add(planter);
    hangingPlanters.push({ group: planter, phase: i * 1.9 });
  }

  // Iconic GIANT Galvanized Watering Can pouring water across the track!
  const streamMeshes: WaterStreamAnim[] = [];
  const canUs = id === 'tomates' ? [0.625] : [0.38, 0.8];
  for (const cu of canUs) {
    const sp = sampleAtS(cu * length);
    const { group: can, stream } = makeWateringCan(textures);
    const sidePos = sp.position.clone().addScaledVector(sp.right, -9.8);
    can.position.set(sidePos.x, sp.position.y + 0.2, sidePos.z);
    const yaw = Math.atan2(sp.right.x, sp.right.z);
    can.rotation.y = yaw - Math.PI * 0.5;
    can.rotation.z = -0.18; // Tilted pouring forward over the track!
    group.add(can);
    streamMeshes.push(stream);
  }

  // Giant Interactive Rolling Tomato Obstacles!
  const tomatoes: TomatoObstacle[] = [];
  const tomatoSpecs =
    id === 'tomates'
      ? [
          { u: 0.08, offset: -1.6, amp: 2.3, spd: 0.9, r: 1.05 },
          { u: 0.21, offset: 0.4, amp: 1.8, spd: 1.05, r: 0.98 },
          { u: 0.31, offset: 1.8, amp: 2.4, spd: 0.85, r: 1.1 },
          { u: 0.72, offset: -1.4, amp: 2.8, spd: 1.15, r: 1.12 },
          { u: 0.78, offset: 1.6, amp: 2.5, spd: 1.0, r: 1.0 },
          { u: 0.91, offset: 0.0, amp: 2.6, spd: 1.25, r: 1.05 },
        ]
      : [
          { u: 0.06, offset: -1.5, amp: 2.4, spd: 1.05, r: 1.05 },
          { u: 0.22, offset: 0.5, amp: 1.9, spd: 1.2, r: 0.98 },
          { u: 0.48, offset: -1.8, amp: 2.8, spd: 1.0, r: 1.12 },
          { u: 0.54, offset: 1.5, amp: 2.6, spd: 1.25, r: 1.08 },
          { u: 0.71, offset: 0.0, amp: 1.9, spd: 1.15, r: 0.98 },
          { u: 0.93, offset: -1.0, amp: 2.5, spd: 1.3, r: 1.05 },
        ];

  for (let i = 0; i < tomatoSpecs.length; i++) {
    const ts = tomatoSpecs[i];
    const tMesh = makeTomatoMesh(textures, ts.r);
    const sp = sampleAtS(ts.u * length);
    const pos = sp.position.clone().addScaledVector(sp.right, ts.offset);
    pos.y += ts.r * 0.84;
    tMesh.position.copy(pos);
    group.add(tMesh);
    tomatoes.push({
      mesh: tMesh,
      s: ts.u * length,
      baseOffset: ts.offset,
      lateralOffset: ts.offset,
      amplitude: ts.amp,
      speed: ts.spd,
      phase: i * 1.4,
      radius: ts.r,
      hitCooldown: 0,
      wobble: 0,
      pos,
    });
  }

  // Golden Collectible Seeds / Dewdrops guiding the ideal racing line & jump arcs!
  const seeds: SeedCollectible[] = [];
  const seedGeo = new THREE.OctahedronGeometry(0.42, 0);
  const seedMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    metalness: 0.75,
    roughness: 0.14,
    clearcoat: 1.0,
  });

  const seedClusters = [0.05, 0.17, 0.28, 0.39, 0.495, 0.56, 0.69, 0.75, 0.84, 0.95];
  for (let c = 0; c < seedClusters.length; c++) {
    const baseU = seedClusters[c];
    const lane = (c % 3 - 1) * 1.85;
    for (let k = 0; k < 3; k++) {
      const s = ((baseU + k * 0.012) % 1) * length;
      const sp = sampleAtS(s);
      // Floating jump arc right after yellow ramps!
      const isJumpArc = c === 4;
      const h = isJumpArc ? 1.5 + Math.sin(((k + 1) / 4) * Math.PI) * 1.8 : 0.78;
      const mesh = new THREE.Mesh(seedGeo, seedMat);
      const pos = sp.position.clone().addScaledVector(sp.right, lane);
      pos.y += h;
      mesh.position.copy(pos);
      mesh.castShadow = true;
      group.add(mesh);
      seeds.push({
        mesh,
        s,
        lateralOffset: lane,
        heightOffset: h,
        collected: false,
        respawnTimer: 0,
        pos,
      });
    }
  }

  const dispose = () => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    id,
    group,
    length,
    zones,
    tomatoes,
    seeds,
    hangingPlanters,
    waterMaterials,
    boostMaterial: surfaceMats.boost,
    streamMeshes,
    sampleAtS,
    getSurfaceAt,
    dispose,
  };
}
