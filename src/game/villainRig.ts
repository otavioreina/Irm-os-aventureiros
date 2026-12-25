import * as THREE from 'three';

export interface VillainRig {
  root: THREE.Group;
  body: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  legs: THREE.Mesh[];
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  eyeMat: THREE.MeshStandardMaterial;
  ring: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  alertGroup: THREE.Group;
  stunHalo: THREE.Group;
  shadow: THREE.Mesh;
}

/**
 * Composite stylized 3D Beetle Villain ("Besourão") for Adventure mode.
 * Built with dark plum metallic carapace, brass armor trim, curved mandibles,
 * expressive glowing visor eyes, translucent buzzing wings, and animated legs.
 * Grounded at bottom-center pivot so y=0 rests flush on terrain.
 */
export function makeVillainRig(contactShadow: THREE.Texture, isAlpha = false): VillainRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const scale = isAlpha ? 1.2 : 1.04;
  body.scale.setScalar(scale);
  root.add(body);

  // Materials with strong roughness/metalness contrast
  const shellColor = isAlpha ? 0x2c112d : 0x2b1942;
  const trimColor = isAlpha ? 0xf59e0b : 0xc29338;
  const legColor = 0x1e132b;
  const wingColor = isAlpha ? 0xfca5a5 : 0xc4b5fd;

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: shellColor,
    metalness: 0.45,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  });

  const underbellyMat = new THREE.MeshStandardMaterial({
    color: 0x3b2a4a,
    roughness: 0.78,
    metalness: 0.08,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    metalness: 0.82,
    roughness: 0.24,
  });

  const hornMat = new THREE.MeshStandardMaterial({
    color: isAlpha ? 0x991b1b : 0x1b1226,
    roughness: 0.34,
    metalness: 0.28,
  });

  const legMat = new THREE.MeshStandardMaterial({
    color: legColor,
    roughness: 0.74,
    metalness: 0.12,
  });

  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
    roughness: 0.18,
  });

  // Soft contact shadow directly on floor beneath villain
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3 * scale, 2.3 * scale).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  );
  shadow.position.y = 0.03;
  root.add(shadow);

  // Telegraph ring on ground (amber = patrol, red = chase, sky-gold = stunned)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.15 * scale, 1.48 * scale, 28).rotateX(-Math.PI / 2),
    ringMat,
  );
  ring.position.y = 0.08;
  root.add(ring);

  // 1. Primary silhouette: Rounded Armored Thorax & Carapace Abdomen
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.66, 18, 14), shellMat);
  abdomen.scale.set(0.95, 0.78, 1.24);
  abdomen.position.set(0, 0.96, 0.34);
  abdomen.castShadow = true;
  body.add(abdomen);

  const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.34, 14), underbellyMat);
  belly.position.set(0, 0.62, 0.2);
  belly.rotation.x = Math.PI * 0.5;
  belly.scale.set(1.0, 1.65, 0.6);
  body.add(belly);

  // Brass waist band / belt collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.068, 8, 22), brassMat);
  collar.position.set(0, 0.98, -0.18);
  collar.scale.set(1.0, 0.85, 1.0);
  body.add(collar);

  // Center wing-case seam ridge
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 1.25), brassMat);
  seam.position.set(0, 1.44, 0.42);
  seam.rotation.x = -0.16;
  body.add(seam);

  // 2. Head Dome facing -Z (matching brotherRig forward direction)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), shellMat);
  head.position.set(0, 1.02, -0.58);
  head.scale.set(1.06, 0.92, 0.94);
  head.castShadow = true;
  body.add(head);

  // Expressive angry brow ridge
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 0.2), hornMat);
  brow.position.set(0, 1.22, -0.92);
  brow.rotation.x = 0.2;
  body.add(brow);

  // Glowing visor eyes
  const eyeGeo = new THREE.SphereGeometry(0.145, 12, 10);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.22, 1.06, -0.96);
  eyeL.scale.set(1.05, 0.82, 0.72);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.22, 1.06, -0.96);
  eyeR.scale.set(1.05, 0.82, 0.72);
  body.add(eyeL, eyeR);

  // Menacing curved stag-beetle mandibles (left & right)
  for (const sx of [-1, 1]) {
    const jawPivot = new THREE.Group();
    jawPivot.position.set(sx * 0.25, 0.84, -0.94);
    const jawBase = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.56, 8), hornMat);
    jawBase.rotation.x = -Math.PI * 0.52;
    jawBase.rotation.z = sx * -0.45;
    jawBase.position.set(sx * 0.12, 0, -0.22);
    jawBase.castShadow = true;
    jawPivot.add(jawBase);

    const jawTip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.34, 7), brassMat);
    jawTip.rotation.x = -Math.PI * 0.5;
    jawTip.rotation.z = sx * 0.55;
    jawTip.position.set(sx * 0.14, 0.02, -0.5);
    jawPivot.add(jawTip);
    body.add(jawPivot);
  }

  // Swept villain antennae + small golden crown on Alpha variant
  for (const sx of [-1, 1]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.56, 6), brassMat);
    ant.position.set(sx * 0.26, 1.48, -0.62);
    ant.rotation.z = sx * -0.48;
    ant.rotation.x = -0.35;
    body.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), eyeMat);
    tip.position.set(sx * 0.39, 1.71, -0.73);
    body.add(tip);
  }

  if (isAlpha) {
    const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.14, 8), brassMat);
    crownBase.position.set(0, 1.5, -0.48);
    body.add(crownBase);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 5), brassMat);
      spike.position.set(Math.cos(ang) * 0.18, 1.66, -0.48 + Math.sin(ang) * 0.18);
      body.add(spike);
    }
  }

  // 3. Buzzing translucent wings on upper back
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: wingColor,
    transparent: true,
    opacity: 0.44,
    roughness: 0.12,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const makeWing = (sx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.28, 1.38, 0.1);
    const blade = new THREE.Mesh(new THREE.CircleGeometry(0.56, 14), wingMat);
    blade.rotation.x = -Math.PI * 0.48;
    blade.scale.set(1.38, 0.56, 1);
    blade.position.set(sx * 0.58, 0.08, 0.32);
    blade.rotation.z = sx * -0.25;
    pivot.add(blade);
    body.add(pivot);
    return pivot;
  };
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  // 4. Four articulated skittering legs
  const legs: THREE.Mesh[] = [];
  const legPositions: Array<[number, number]> = [
    [-0.56, -0.18],
    [0.56, -0.18],
    [-0.6, 0.46],
    [0.6, 0.46],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.42, 5, 7), legMat);
    leg.position.set(lx, 0.46, lz);
    leg.rotation.z = lx < 0 ? 0.52 : -0.52;
    leg.castShadow = true;
    body.add(leg);
    legs.push(leg);
  }

  // 5. Floating "!" Alert badge when spotting a brother
  const alertGroup = new THREE.Group();
  alertGroup.position.set(0, 2.35 * scale, 0);
  alertGroup.visible = false;
  const alertMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.14), alertMat);
  bar.position.y = 0.28;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), alertMat);
  dot.position.y = -0.12;
  alertGroup.add(bar, dot);
  root.add(alertGroup);

  // 6. Dizzy spinning halo when stunned by Ryan's Lupa or João's Giz
  const stunHalo = new THREE.Group();
  stunHalo.position.set(0, 2.15 * scale, -0.1);
  stunHalo.visible = false;
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.045, 6, 20).rotateX(Math.PI / 2), haloMat);
  stunHalo.add(haloRing);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), haloMat);
    orb.position.set(Math.cos(ang) * 0.64, 0.05, Math.sin(ang) * 0.64);
    stunHalo.add(orb);
  }
  root.add(stunHalo);

  return {
    root,
    body,
    wingL,
    wingR,
    legs,
    eyeL,
    eyeR,
    eyeMat,
    ring,
    ringMat,
    alertGroup,
    stunHalo,
    shadow,
  };
}
