import * as THREE from 'three';
import { CHARACTER_SPECS, type CharacterId } from './types';

function makePaintSplatterTexture(baseHex: string, seedOffset: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  const colors = ['#facc15', '#ef4444', '#38bdf8', '#22c55e', '#f97316', '#a855f7'];
  let s = seedOffset;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.globalAlpha = 0.55 + rand() * 0.35;
    ctx.beginPath();
    ctx.arc(rand() * 128, rand() * 128, 2 + rand() * 6.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBrotherFaceTexture(isRyan: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#efc19a';
  ctx.fillRect(0, 0, 256, 128);

  // SphereGeometry UVs map u=0.75 (x=192) to -Z (forward direction)
  const cx = 192;
  const cy = 67;

  // Rosy cheeks for lively 3D character warmth
  ctx.fillStyle = isRyan ? 'rgba(229, 122, 108, 0.25)' : 'rgba(235, 114, 114, 0.38)';
  for (const chx of [cx - 34, cx + 34]) {
    ctx.beginPath();
    ctx.ellipse(chx, cy + 12, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive warm-brown eyebrows
  ctx.strokeStyle = isRyan ? '#402616' : '#351f14';
  ctx.lineWidth = isRyan ? 7.5 : 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx - 22, cy - 17, 13, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 22, cy - 17, 13, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Stylized big expressive glossy eyes
  for (const ex of [cx - 22, cx + 22]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, cy - 2, 13, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3b2416';
    ctx.beginPath();
    ctx.arc(ex, cy - 1, 9.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1a120d';
    ctx.beginPath();
    ctx.arc(ex, cy - 1, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 3.6, cy - 5.2, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 3.2, cy + 2.8, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle cute rounded nose shadow
  ctx.fillStyle = 'rgba(186, 124, 86, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 8, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cheerful smile (João gets an extra playful open grin)
  if (isRyan) {
    ctx.strokeStyle = '#8b3a2e';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 16, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#8b2f2d';
    ctx.beginPath();
    ctx.arc(cx, cy + 14, 15, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 10, cy + 14, 20, 5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildBrotherMaterials(characterId: CharacterId) {
  const spec = CHARACTER_SPECS[characterId];
  const isRyan = characterId === 'ryan';
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xefc19a, roughness: 0.62, metalness: 0.0 });
  const faceMat = new THREE.MeshStandardMaterial({
    map: createBrotherFaceTexture(isRyan),
    roughness: 0.6,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.hairColor),
    roughness: 0.72,
    metalness: 0.04,
  });
  const shirtMat = isRyan
    ? new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.shirtColor), roughness: 0.68 })
    : new THREE.MeshStandardMaterial({
        map: makePaintSplatterTexture(spec.shirtColor, 41),
        roughness: 0.74,
      });
  const vestMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.vestColor),
    roughness: 0.76,
    metalness: 0.02,
  });
  const pantsMat = isRyan
    ? new THREE.MeshStandardMaterial({ color: new THREE.Color(spec.pantsColor), roughness: 0.82 })
    : new THREE.MeshStandardMaterial({
        map: makePaintSplatterTexture(spec.pantsColor, 97),
        roughness: 0.82,
      });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.72, metalness: 0.06 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4b93d, metalness: 0.78, roughness: 0.24 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x6b3e22, roughness: 0.75 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.28 });

  return { skinMat, faceMat, hairMat, shirtMat, vestMat, pantsMat, leatherMat, goldMat, gloveMat, metalMat };
}

/**
 * Adds canonical explorer vest + backpack (Ryan) or paint bandolier + satchel (João)
 * onto the brother's torso group in local coordinates centered at `torsoY`.
 */
export function addBrotherTorsoGear(
  parent: THREE.Group,
  isRyan: boolean,
  torsoY: number,
  scale: number,
  mats: ReturnType<typeof buildBrotherMaterials>,
): void {
  const g = new THREE.Group();
  g.position.y = torsoY;
  g.scale.setScalar(scale);

  if (isRyan) {
    // Open brown explorer vest flanking the red t-shirt
    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.44), mats.vestMat);
      panel.position.set(sx * 0.2, 0.0, 0.0);
      panel.castShadow = true;
      g.add(panel);

      // Front vest pockets
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.06), mats.leatherMat);
      pocket.position.set(sx * 0.17, -0.1, -0.23);
      g.add(pocket);
    }

    // Explorer utility belt + silver buckle
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.5), mats.leatherMat);
    belt.position.set(0, -0.25, 0);
    g.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.06), mats.metalMat);
    buckle.position.set(0, -0.25, -0.25);
    g.add(buckle);

    // Iconic Explorer Backpack with bedroll on top (unmistakable silhouette from chase cam!)
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.28), mats.vestMat);
    pack.position.set(0, 0.04, 0.34);
    pack.castShadow = true;
    g.add(pack);

    const bedroll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.52, 12).rotateZ(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x9c8262, roughness: 0.85 }),
    );
    bedroll.position.set(0, 0.34, 0.31);
    bedroll.castShadow = true;
    g.add(bedroll);

    // Pack clasp & silver carabiner
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.06), mats.leatherMat);
    flap.position.set(0, 0.15, 0.48);
    g.add(flap);
    const carabiner = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), mats.metalMat);
    carabiner.position.set(-0.24, -0.14, 0.24);
    g.add(carabiner);
  } else {
    // João's iconic colorful chalk/crayon bandolier across front & back!
    const strapFront = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.06), mats.leatherMat);
    strapFront.position.set(0, 0.02, -0.26);
    strapFront.rotation.z = -0.68;
    g.add(strapFront);

    const strapBack = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.06), mats.leatherMat);
    strapBack.position.set(0, 0.02, 0.26);
    strapBack.rotation.z = 0.68;
    g.add(strapBack);

    const chalkColors = [0xfacc15, 0xf97316, 0xef4444, 0xec4899, 0xa855f7, 0x38bdf8];
    for (let i = 0; i < chalkColors.length; i++) {
      const t = (i - 2.5) * 0.088;
      const cMat = new THREE.MeshStandardMaterial({ color: chalkColors[i], roughness: 0.45 });
      const chalkF = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.17, 6), cMat);
      chalkF.position.set(t * 0.9, -t * 0.62 + 0.02, -0.31);
      chalkF.rotation.z = -0.68 + Math.PI * 0.5;
      g.add(chalkF);

      const chalkB = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6), cMat);
      chalkB.position.set(-t * 0.9, -t * 0.62 + 0.02, 0.3);
      chalkB.rotation.z = 0.68 - Math.PI * 0.5;
      g.add(chalkB);
    }

    // Crossbody brown artist satchel resting on his hip
    const satchel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.18), mats.leatherMat);
    satchel.position.set(0.32, -0.2, 0.12);
    satchel.rotation.z = 0.12;
    satchel.castShadow = true;
    g.add(satchel);

    // Belt
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.09, 0.46), mats.leatherMat);
    belt.position.set(0, -0.24, 0);
    g.add(belt);
  }

  parent.add(g);
}

/**
 * Adds canonical signature hair sculpting matching the final 3D key art.
 */
export function addBrotherHair(
  headPivot: THREE.Group,
  isRyan: boolean,
  radius: number,
  centerY: number,
  hairMat: THREE.MeshStandardMaterial,
): void {
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.06, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  cap.position.set(0, centerY + radius * 0.08, radius * 0.06);
  cap.castShadow = true;
  headPivot.add(cap);

  const back = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.04, 16, 12, 0, Math.PI, 0, Math.PI * 0.8),
    hairMat,
  );
  back.position.set(0, centerY, radius * 0.09);
  headPivot.add(back);

  if (isRyan) {
    // Ryan's short textured brown hair swept neatly forward-right
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.28, 10, 8), hairMat);
      tuft.scale.set(1.15, 0.62, 1.3);
      tuft.position.set(
        i * radius * 0.29 + radius * 0.06,
        centerY + radius * 0.66 - Math.abs(i) * radius * 0.09,
        -radius * 0.55 + Math.abs(i) * radius * 0.14,
      );
      tuft.rotation.y = -0.25;
      tuft.rotation.x = 0.25;
      headPivot.add(tuft);
    }
    const cowlick = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.34, 10, 8), hairMat);
    cowlick.scale.set(1.3, 0.6, 1.1);
    cowlick.position.set(0, centerY + radius * 0.96, -radius * 0.12);
    headPivot.add(cowlick);
  } else {
    // João's soft wavy dark-brown curls with playful side volume
    const waves: Array<[number, number, number, number]> = [
      [-0.36, 0.88, -0.18, 0.5],
      [0.34, 0.94, -0.12, 0.54],
      [0.04, 0.96, -0.35, 0.44],
      [-0.58, 0.54, -0.14, 0.36],
      [0.58, 0.58, -0.1, 0.38],
      [-0.25, 0.98, 0.25, 0.42],
      [0.24, 0.94, 0.28, 0.4],
    ];
    for (const [wx, wy, wz, sc] of waves) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(radius * sc, 11, 9), hairMat);
      curl.scale.set(1.15, 0.78, 1.05);
      curl.position.set(wx * radius, centerY + wy * radius, wz * radius);
      headPivot.add(curl);
    }
  }
}

/**
 * Builds canonical Golden Explorer Magnifier (Ryan) or Glowing Green Magic Crayon (João).
 */
export function createBrotherProp(isRyan: boolean, scale: number, goldMat: THREE.MeshStandardMaterial): THREE.Group {
  const prop = new THREE.Group();
  if (isRyan) {
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.046, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: 0x5c361e, roughness: 0.65 }),
    );
    handle.position.y = -0.14;
    prop.add(handle);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.06, 10), goldMat);
    collar.position.y = 0.02;
    prop.add(collar);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.042, 12, 24), goldMat);
    rim.position.y = 0.22;
    rim.castShadow = true;
    prop.add(rim);

    // Side brass knob matching the key art magnifier!
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 8).rotateZ(Math.PI / 2), goldMat);
    knob.position.set(0.24, 0.22, 0);
    prop.add(knob);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.185, 22),
      new THREE.MeshPhysicalMaterial({
        color: 0xa5e8ff,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.85,
        roughness: 0.05,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      }),
    );
    lens.position.y = 0.22;
    prop.add(lens);
  } else {
    const crayonMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.55,
      roughness: 0.32,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.48, 6), crayonMat);
    body.castShadow = true;
    prop.add(body);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.22, 6), crayonMat);
    tip.position.y = 0.35;
    prop.add(tip);

    // Glowing magical green chalk swirl halo around the tip
    const swirl = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.022, 8, 20),
      new THREE.MeshBasicMaterial({
        color: 0x86efac,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    swirl.position.y = 0.4;
    swirl.rotation.x = Math.PI * 0.42;
    prop.add(swirl);
  }
  prop.scale.setScalar(scale);
  return prop;
}
