import * as THREE from 'three';
import { addBrotherHair, addBrotherTorsoGear, buildBrotherMaterials, createBrotherProp } from './brotherRig';
import { CHARACTER_SPECS, type CharacterId, type VehicleId } from './types';
import type { ProceduralTextureSet } from './textures';

export interface RcVehicleRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelPivotsFront: THREE.Group[];
  wheelsSpin: THREE.Object3D[];
  driverHead: THREE.Group;
  powerProp: THREE.Group | null;
  powerAura: THREE.Mesh;
  antennaPivot: THREE.Group;
  antennaUpper: THREE.Group;
  turboFlames: THREE.Mesh[];
  contactShadow: THREE.Mesh;
  wheelRadius: number;
  halfWidth: number;
  halfLength: number;
  dispose: () => void;
}

function makeTire(
  radius: number,
  width: number,
  rimColor: number,
  rubberMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial,
  treadMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, rubberMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  g.add(tire);

  // Subtle tread ribs around circumference
  const ribGeo = new THREE.BoxGeometry(width * 0.92, radius * 0.14, radius * 0.16);
  const ribCount = 10;
  for (let i = 0; i < ribCount; i++) {
    const a = (i / ribCount) * Math.PI * 2;
    const rib = new THREE.Mesh(ribGeo, treadMat);
    rib.position.set(0, Math.cos(a) * radius * 0.98, Math.sin(a) * radius * 0.98);
    rib.rotation.x = a;
    g.add(rib);
  }

  // Rim hub + spokes
  const rimGeo = new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width * 1.03, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  g.add(rim);

  const capGeo = new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, width * 1.09, 10);
  capGeo.rotateZ(Math.PI / 2);
  const capMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.85, roughness: 0.2 });
  g.add(new THREE.Mesh(capGeo, capMat));

  return g;
}

function makeBrotherDriver(characterId: CharacterId): THREE.Group {
  const driver = new THREE.Group();
  const isRyan = characterId === 'ryan';
  const spec = CHARACTER_SPECS[characterId];
  const mats = buildBrotherMaterials(characterId);

  // Respect canonical brother relative height ratio (Ryan taller, João shorter)
  driver.scale.setScalar(spec.heightScale);

  // Torso (red tee + brown vest/backpack for Ryan; paint-splattered shirt + bandolier for João)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.34, 12), mats.shirtMat);
  torso.position.y = 0.17;
  torso.castShadow = true;
  driver.add(torso);
  addBrotherTorsoGear(driver, isRyan, 0.17, 0.56, mats);

  // Raised arms with fingerless gloves on Ryan
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.26, 8), mats.skinMat);
    arm.position.set(sx * 0.2, 0.21, -0.02);
    arm.rotation.z = sx * (sx === 1 ? -0.55 : 0.42);
    arm.rotation.x = sx === 1 ? -0.35 : -0.15;
    arm.castShadow = true;
    driver.add(arm);

    if (isRyan) {
      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), mats.gloveMat);
      glove.position.set(0, -0.12, 0);
      arm.add(glove);
    }
  }

  // Canonical Golden Magnifier (Ryan) or Glowing Green Magic Crayon (João)
  const powerProp = createBrotherProp(isRyan, 0.62, mats.goldMat);
  powerProp.position.set(0.32, isRyan ? 0.36 : 0.34, -0.02);
  powerProp.rotation.set(0.15, isRyan ? -0.3 : 0.2, isRyan ? -0.25 : -0.38);
  driver.add(powerProp);

  // Head + detailed expressive face + sculpted hair matching 3D key art
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.36;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 14), mats.faceMat);
  head.position.y = 0.16;
  head.castShadow = true;
  headPivot.add(head);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), mats.skinMat);
    ear.position.set(sx * 0.21, 0.15, 0.01);
    headPivot.add(ear);
  }

  addBrotherHair(headPivot, isRyan, 0.21, 0.16, mats.hairMat);

  driver.add(headPivot);
  driver.userData.headPivot = headPivot;
  driver.userData.powerProp = powerProp;
  return driver;
}

function makeDriver(helmetColor: number, shirtColor: number, capStyle: boolean): THREE.Group {
  const driver = new THREE.Group();

  const torsoMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65, metalness: 0.0 });
  const hatMat = new THREE.MeshStandardMaterial({ color: helmetColor, roughness: 0.45, metalness: 0.1 });

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.3, 10), torsoMat);
  torso.position.y = 0.15;
  torso.castShadow = true;
  driver.add(torso);

  const headPivot = new THREE.Group();
  headPivot.position.y = 0.34;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), skinMat);
  head.position.y = 0.12;
  head.castShadow = true;
  headPivot.add(head);

  if (capStyle) {
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hatMat,
    );
    capDome.position.set(0, 0.135, 0);
    capDome.castShadow = true;
    headPivot.add(capDome);

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.17, 0.032, 12, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
      hatMat,
    );
    brim.position.set(0, 0.12, -0.09);
    brim.rotation.x = 0.12;
    headPivot.add(brim);
  } else {
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), hatMat);
    helmet.position.y = 0.13;
    helmet.castShadow = true;
    headPivot.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.09, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.12, metalness: 0.8 }),
    );
    visor.position.set(0, 0.14, -0.11);
    headPivot.add(visor);
  }

  driver.add(headPivot);
  driver.userData.headPivot = headPivot;
  driver.userData.powerProp = null;
  return driver;
}

function makeRcAntenna(): { pivot: THREE.Group; upper: THREE.Group } {
  const pivot = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x262626, roughness: 0.4, metalness: 0.7 });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.9 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3, metalness: 0.1 });

  const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.09, 8), baseMat);
  spring.position.y = 0.045;
  pivot.add(spring);

  const lowerWire = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.015, 0.44, 6), wireMat);
  lowerWire.position.y = 0.26;
  pivot.add(lowerWire);

  const upper = new THREE.Group();
  upper.position.y = 0.48;
  const upperWire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.44, 6), wireMat);
  upperWire.position.y = 0.22;
  upper.add(upperWire);

  // Iconic bright red antenna ball tip
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), tipMat);
  ball.position.y = 0.45;
  ball.castShadow = true;
  upper.add(ball);

  pivot.add(upper);
  return { pivot, upper };
}

function makeTurboFlame(): THREE.Mesh {
  const geo = new THREE.ConeGeometry(0.075, 0.48, 8);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, 0.24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  return mesh;
}

export function createRcVehicle(
  id: VehicleId,
  textures: ProceduralTextureSet,
  colorOverride?: string,
  driverCapOverride?: number,
  characterId?: CharacterId,
): RcVehicleRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const wheelPivotsFront: THREE.Group[] = [];
  const wheelsSpin: THREE.Object3D[] = [];
  const turboFlames: THREE.Mesh[] = [];

  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.88, metalness: 0.05 });
  const treadMat = new THREE.MeshStandardMaterial({ color: 0x141518, roughness: 0.95, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.14, metalness: 0.95 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.22, metalness: 0.85 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.55, metalness: 0.65 });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xff2d20,
    emissive: 0xdc1d13,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  // Soft contact shadow grounded right below tires
  const shadowGeo = new THREE.PlaneGeometry(1.95, 2.75);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const auraMat = new THREE.MeshBasicMaterial({
    color: characterId === 'joao' ? 0x22c55e : 0xfacc15,
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const powerAura = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.48, 28), auraMat);
  powerAura.rotation.x = -Math.PI / 2;
  powerAura.position.y = 0.16;
  powerAura.visible = false;
  root.add(powerAura);

  let wheelRadius = 0.27;
  let driverHead = new THREE.Group();
  let powerProp: THREE.Group | null = null;
  let antenna = makeRcAntenna();

  if (id === 'cobra') {
    const paintHex = colorOverride ?? '#1b5cd4';
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintHex,
      roughness: 0.22,
      metalness: 0.38,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    // Sculpted roadster main body using extruded side profile with bevels
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.28, 2.02), paintMat);
    chassis.position.set(0, 0.36, 0);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bodyGroup.add(chassis);

    // Curved front hood & rear deck
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 0.82), paintMat);
    hood.position.set(0, 0.48, -0.56);
    hood.rotation.x = 0.14;
    hood.castShadow = true;
    bodyGroup.add(hood);

    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.2, 0.56), paintMat);
    rearDeck.position.set(0, 0.48, 0.72);
    rearDeck.rotation.x = -0.1;
    rearDeck.castShadow = true;
    bodyGroup.add(rearDeck);

    // Bulged fenders over all 4 wheels
    const fenderGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 14, 1, false, 0, Math.PI);
    fenderGeo.rotateZ(Math.PI / 2);
    for (const [fx, fz] of [
      [-0.53, -0.62],
      [0.53, -0.62],
      [-0.55, 0.62],
      [0.55, 0.62],
    ]) {
      const f = new THREE.Mesh(fenderGeo, paintMat);
      f.position.set(fx, 0.31, fz);
      f.rotation.x = -Math.PI / 2;
      f.castShadow = true;
      bodyGroup.add(f);
    }

    // Twin crisp white racing stripes (iconic look from reference video!)
    for (const sx of [-0.14, 0.14]) {
      const sHood = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.84), stripeMat);
      sHood.position.set(sx, 0.575, -0.56);
      sHood.rotation.x = 0.14;
      bodyGroup.add(sHood);

      const sRear = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.58), stripeMat);
      sRear.position.set(sx, 0.585, 0.72);
      sRear.rotation.x = -0.1;
      bodyGroup.add(sRear);

      const sBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.03), stripeMat);
      sBack.position.set(sx, 0.37, 1.02);
      bodyGroup.add(sBack);
    }

    // Open cockpit tub
    const tub = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.16, 0.76),
      new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.85 }),
    );
    tub.position.set(0, 0.46, 0.08);
    bodyGroup.add(tub);

    // Chrome windshield visor frame
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9f2ff,
      transparent: true,
      opacity: 0.42,
      roughness: 0.06,
      metalness: 0.1,
    });
    const wind = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.035), glassMat);
    wind.position.set(0, 0.62, -0.22);
    wind.rotation.x = -0.45;
    bodyGroup.add(wind);

    // Chrome roll hoop behind driver
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.028, 8, 16, Math.PI), chromeMat);
    hoop.position.set(-0.14, 0.56, 0.36);
    hoop.castShadow = true;
    bodyGroup.add(hoop);

    // Rear chrome bumper & dual exhaust pipes
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.11), chromeMat);
    rearBumper.position.set(0, 0.24, 1.05);
    bodyGroup.add(rearBumper);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.075, 0.1), chromeMat);
    frontBumper.position.set(0, 0.24, -1.04);
    bodyGroup.add(frontBumper);

    for (const ex of [-0.34, 0.34]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.28, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.22, 1.08);
      bodyGroup.add(pipe);

      const flame = makeTurboFlame();
      flame.position.set(ex, 0.22, 1.2);
      bodyGroup.add(flame);
      turboFlames.push(flame);
    }

    // Rear glowing round taillights + chrome bezels
    for (const lx of [-0.42, 0.42]) {
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), chromeMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(lx, 0.4, 1.02);
      bodyGroup.add(bezel);

      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.06, 12), taillightMat);
      tail.rotation.x = Math.PI / 2;
      tail.position.set(lx, 0.4, 1.03);
      bodyGroup.add(tail);

      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), headlightMat);
      head.rotation.x = Math.PI / 2;
      head.position.set(lx, 0.39, -1.01);
      bodyGroup.add(head);
    }

    const driver = characterId
      ? makeBrotherDriver(characterId)
      : makeDriver(driverCapOverride ?? 0x16a34a, 0x0ea5e9, true);
    driver.position.set(0, 0.43, 0.14);
    bodyGroup.add(driver);
    driverHead = driver.userData.headPivot as THREE.Group;
    powerProp = (driver.userData.powerProp as THREE.Group | null) ?? null;

    // Flexible RC antenna mounted on right rear deck
    antenna = makeRcAntenna();
    antenna.pivot.position.set(0.42, 0.56, 0.86);
    bodyGroup.add(antenna.pivot);

    // 4 chunky treaded wheels
    wheelRadius = 0.27;
    const wheelPositions: Array<[number, number, boolean]> = [
      [-0.64, -0.62, true],
      [0.64, -0.62, true],
      [-0.66, 0.62, false],
      [0.66, 0.62, false],
    ];
    for (const [wx, wz, isFront] of wheelPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelRadius, wz);
      const tire = makeTire(wheelRadius, isFront ? 0.24 : 0.29, 0xef4444, rubberMat, rimMat, treadMat);
      pivot.add(tire);
      root.add(pivot);
      wheelsSpin.push(tire);
      if (isFront) wheelPivotsFront.push(pivot);
    }
  } else if (id === 'buggy') {
    const paintHex = colorOverride ?? '#dc2f20';
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintHex,
      roughness: 0.28,
      metalness: 0.22,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.2 });

    // Rugged off-road belly pan
    const tub = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 1.92), darkMetalMat);
    tub.position.set(0, 0.34, 0);
    tub.castShadow = true;
    bodyGroup.add(tub);

    // Sloped buggy nose
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.72), paintMat);
    nose.position.set(0, 0.45, -0.62);
    nose.rotation.x = 0.22;
    nose.castShadow = true;
    bodyGroup.add(nose);

    const sidePodL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 1.0), paintMat);
    sidePodL.position.set(-0.48, 0.4, 0.08);
    sidePodL.castShadow = true;
    bodyGroup.add(sidePodL);

    const sidePodR = sidePodL.clone();
    sidePodR.position.x = 0.48;
    bodyGroup.add(sidePodR);

    // Tubular roll cage
    for (const cx of [-0.34, 0.34]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.98, 8), accentMat);
      bar.rotation.x = Math.PI / 2 - 0.14;
      bar.position.set(cx, 0.78, 0.08);
      bar.castShadow = true;
      bodyGroup.add(bar);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.48, 8), accentMat);
      post.position.set(cx, 0.62, 0.48);
      post.rotation.x = 0.22;
      bodyGroup.add(post);
    }

    // Big rear wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.06, 0.34), paintMat);
    wing.position.set(0, 0.92, 0.86);
    wing.rotation.x = 0.2;
    wing.castShadow = true;
    bodyGroup.add(wing);

    for (const wx of [-0.32, 0.32]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.18), darkMetalMat);
      strut.position.set(wx, 0.68, 0.82);
      bodyGroup.add(strut);
    }

    // Twin taillights & exhausts
    for (const lx of [-0.26, 0.26]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.05), taillightMat);
      tail.position.set(lx, 0.42, 0.97);
      bodyGroup.add(tail);

      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(lx * 1.1, 0.28, 1.0);
      bodyGroup.add(pipe);

      const flame = makeTurboFlame();
      flame.position.set(lx * 1.1, 0.28, 1.14);
      bodyGroup.add(flame);
      turboFlames.push(flame);
    }

    const driver = characterId
      ? makeBrotherDriver(characterId)
      : makeDriver(driverCapOverride ?? 0xfacc15, 0x1e293b, false);
    driver.position.set(0, 0.42, 0.08);
    bodyGroup.add(driver);
    driverHead = driver.userData.headPivot as THREE.Group;
    powerProp = (driver.userData.powerProp as THREE.Group | null) ?? null;

    antenna = makeRcAntenna();
    antenna.pivot.position.set(0.36, 0.56, 0.64);
    bodyGroup.add(antenna.pivot);

    wheelRadius = 0.33;
    const wheelPositions: Array<[number, number, boolean]> = [
      [-0.72, -0.68, true],
      [0.72, -0.68, true],
      [-0.76, 0.66, false],
      [0.76, 0.66, false],
    ];
    for (const [wx, wz, isFront] of wheelPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelRadius, wz);
      const tire = makeTire(wheelRadius, isFront ? 0.28 : 0.34, 0xfacc15, rubberMat, rimMat, treadMat);
      pivot.add(tire);
      root.add(pivot);
      wheelsSpin.push(tire);
      if (isFront) wheelPivotsFront.push(pivot);
    }
  } else {
    // 'pickup' — Vintage yellow miniature farm pickup carrying a mini tomato!
    const paintHex = colorOverride ?? '#e5a312';
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintHex,
      roughness: 0.26,
      metalness: 0.28,
      clearcoat: 0.95,
      clearcoatRoughness: 0.12,
    });

    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.34, 2.08), paintMat);
    bed.position.set(0, 0.42, 0);
    bed.castShadow = true;
    bed.receiveShadow = true;
    bodyGroup.add(bed);

    // Open-top cockpit tub & tilted front windshield so Ryan/João never clip through the roof!
    const cabBase = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.24, 0.86), paintMat);
    cabBase.position.set(0, 0.61, -0.2);
    cabBase.castShadow = true;
    bodyGroup.add(cabBase);

    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.28, 0.05),
      new THREE.MeshPhysicalMaterial({
        color: 0xd9f2ff,
        transparent: true,
        opacity: 0.45,
        roughness: 0.08,
        metalness: 0.12,
      }),
    );
    windshield.position.set(0, 0.82, -0.58);
    windshield.rotation.x = -0.32;
    bodyGroup.add(windshield);

    const windFrame = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.07), chromeMat);
    windFrame.position.set(0, 0.96, -0.53);
    bodyGroup.add(windFrame);

    // Cargo bed inset + bonus miniature tomato payload!
    const bedFloor = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.16, 0.74),
      new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
    );
    bedFloor.position.set(0, 0.54, 0.6);
    bodyGroup.add(bedFloor);

    const miniTomato = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      new THREE.MeshPhysicalMaterial({
        map: textures.tomatoSkin,
        roughness: 0.2,
        clearcoat: 0.85,
      }),
    );
    miniTomato.scale.set(1, 0.85, 1);
    miniTomato.position.set(0, 0.74, 0.58);
    miniTomato.castShadow = true;
    bodyGroup.add(miniTomato);

    // Twin vertical chrome exhaust stacks behind cab
    for (const ex of [-0.52, 0.52]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.65, 10), chromeMat);
      stack.position.set(ex, 0.72, 0.26);
      stack.castShadow = true;
      bodyGroup.add(stack);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.05), taillightMat);
      tail.position.set(ex * 0.8, 0.42, 1.05);
      bodyGroup.add(tail);

      const flame = makeTurboFlame();
      flame.position.set(ex * 0.72, 0.28, 1.1);
      bodyGroup.add(flame);
      turboFlames.push(flame);
    }

    const driver = characterId
      ? makeBrotherDriver(characterId)
      : makeDriver(driverCapOverride ?? 0x2563eb, 0xf8fafc, true);
    driver.scale.setScalar(characterId ? 0.92 : 0.78);
    driver.position.set(0, 0.56, -0.14);
    bodyGroup.add(driver);
    driverHead = driver.userData.headPivot as THREE.Group;
    powerProp = (driver.userData.powerProp as THREE.Group | null) ?? null;

    antenna = makeRcAntenna();
    antenna.pivot.position.set(0.45, 0.58, 0.92);
    bodyGroup.add(antenna.pivot);

    wheelRadius = 0.29;
    const wheelPositions: Array<[number, number, boolean]> = [
      [-0.66, -0.66, true],
      [0.66, -0.66, true],
      [-0.68, 0.64, false],
      [0.68, 0.64, false],
    ];
    for (const [wx, wz, isFront] of wheelPositions) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, wheelRadius, wz);
      const tire = makeTire(wheelRadius, 0.27, 0xe5a312, rubberMat, rimMat, treadMat);
      pivot.add(tire);
      root.add(pivot);
      wheelsSpin.push(tire);
      if (isFront) wheelPivotsFront.push(pivot);
    }
  }

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return {
    root,
    bodyGroup,
    wheelPivotsFront,
    wheelsSpin,
    driverHead,
    powerProp,
    powerAura,
    antennaPivot: antenna.pivot,
    antennaUpper: antenna.upper,
    turboFlames,
    contactShadow,
    wheelRadius,
    halfWidth: 0.72,
    halfLength: 1.08,
    dispose,
  };
}
