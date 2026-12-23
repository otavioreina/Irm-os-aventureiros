import * as THREE from 'three';

export interface ProceduralTextureSet {
  woodTrack: THREE.CanvasTexture;
  woodTrackBump: THREE.CanvasTexture;
  doublePlank: THREE.CanvasTexture;
  doublePlankBump: THREE.CanvasTexture;
  mudTrack: THREE.CanvasTexture;
  mudTrackBump: THREE.CanvasTexture;
  yellowRamp: THREE.CanvasTexture;
  yellowRampBump: THREE.CanvasTexture;
  boostPad: THREE.CanvasTexture;
  soilGround: THREE.CanvasTexture;
  woodWall: THREE.CanvasTexture;
  terracotta: THREE.CanvasTexture;
  galvanized: THREE.CanvasTexture;
  tomatoSkin: THREE.CanvasTexture;
  waterCaustics: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  finishBanner: THREE.CanvasTexture;
  leafTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function configureTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const all: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    all.push(t);
    return t;
  };
  const rand = seededRand(4201);

  // 1. Wood Track (warm cedar surface with twin parallel rubber tire-track grooves)
  const [woodC, wCtx] = makeCanvas(512, 512);
  const [woodB, wbCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#c5925d';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#808080';
  wbCtx.fillRect(0, 0, 512, 512);

  // Soft lateral plank shading
  const plankGrad = wCtx.createLinearGradient(0, 0, 512, 0);
  plankGrad.addColorStop(0, '#96693d');
  plankGrad.addColorStop(0.08, '#c7935e');
  plankGrad.addColorStop(0.5, '#d6a46d');
  plankGrad.addColorStop(0.92, '#c5915b');
  plankGrad.addColorStop(1, '#92653b');
  wCtx.fillStyle = plankGrad;
  wCtx.fillRect(0, 0, 512, 512);

  // Fine longitudinal wood grain fibers
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const width = 1 + rand() * 3.5;
    const alpha = 0.04 + rand() * 0.1;
    wCtx.fillStyle = rand() > 0.45 ? `rgba(88, 52, 24, ${alpha})` : `rgba(244, 212, 168, ${alpha})`;
    wCtx.fillRect(x, 0, width, 512);
    wbCtx.fillStyle = rand() > 0.5 ? `rgba(40,40,40,${alpha * 2})` : `rgba(210,210,210,${alpha * 1.5})`;
    wbCtx.fillRect(x, 0, width, 512);
  }

  // Subtle horizontal board joints
  for (const y of [0, 256]) {
    wCtx.fillStyle = 'rgba(72, 42, 18, 0.25)';
    wCtx.fillRect(0, y, 512, 3);
    wbCtx.fillStyle = '#252525';
    wbCtx.fillRect(0, y, 512, 4);
  }

  // Twin parallel tire-track grooves (iconic detail from reference video!)
  const groovePairs = [
    [138, 178],
    [334, 374],
  ];
  for (const [gx1, gx2] of groovePairs) {
    const mid = (gx1 + gx2) / 2;
    const gGrad = wCtx.createLinearGradient(gx1 - 12, 0, gx2 + 12, 0);
    gGrad.addColorStop(0, 'rgba(65,38,16,0)');
    gGrad.addColorStop(0.25, 'rgba(58,34,15,0.42)');
    gGrad.addColorStop(0.5, 'rgba(85,52,24,0.22)');
    gGrad.addColorStop(0.75, 'rgba(58,34,15,0.42)');
    gGrad.addColorStop(1, 'rgba(65,38,16,0)');
    wCtx.fillStyle = gGrad;
    wCtx.fillRect(gx1 - 12, 0, gx2 - gx1 + 24, 512);

    // Inner tread ribs
    wCtx.strokeStyle = 'rgba(52, 30, 12, 0.52)';
    wCtx.lineWidth = 4;
    for (const offset of [-11, -3, 5, 13]) {
      wCtx.beginPath();
      wCtx.moveTo(mid + offset, 0);
      wCtx.lineTo(mid + offset, 512);
      wCtx.stroke();

      wbCtx.strokeStyle = '#3c3c3c';
      wbCtx.lineWidth = 4;
      wbCtx.beginPath();
      wbCtx.moveTo(mid + offset, 0);
      wbCtx.lineTo(mid + offset, 512);
      wbCtx.stroke();
    }
  }

  const woodTrack = track(configureTex(woodC, true, maxAnisotropy, 1, 1));
  const woodTrackBump = track(configureTex(woodB, false, maxAnisotropy, 1, 1));

  // 2. Double-Plank Bridge (two clear wooden planks with center seam & nails)
  const [dpC, dpCtx] = makeCanvas(512, 512);
  const [dpB, dpbCtx] = makeCanvas(512, 512);
  dpCtx.fillStyle = '#cf9e69';
  dpCtx.fillRect(0, 0, 512, 512);
  dpbCtx.fillStyle = '#888888';
  dpbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 360; i++) {
    const x = rand() * 512;
    const alpha = 0.05 + rand() * 0.1;
    dpCtx.fillStyle = rand() > 0.5 ? `rgba(82,48,20,${alpha})` : `rgba(255,230,190,${alpha})`;
    dpCtx.fillRect(x, 0, 1 + rand() * 3, 512);
  }
  // Center gap between twin planks
  dpCtx.fillStyle = '#2a1a0c';
  dpCtx.fillRect(247, 0, 18, 512);
  dpCtx.fillStyle = 'rgba(255, 224, 180, 0.25)';
  dpCtx.fillRect(244, 0, 3, 512);
  dpCtx.fillRect(265, 0, 3, 512);
  dpbCtx.fillStyle = '#080808';
  dpbCtx.fillRect(246, 0, 20, 512);

  // Edge dark bevels
  dpCtx.fillStyle = '#6c4724';
  dpCtx.fillRect(0, 0, 12, 512);
  dpCtx.fillRect(500, 0, 12, 512);

  // Plank cross seam & tiny iron nail heads
  dpCtx.fillStyle = 'rgba(55, 32, 14, 0.4)';
  dpCtx.fillRect(0, 252, 512, 4);
  for (const nx of [46, 210, 302, 466]) {
    for (const ny of [240, 268]) {
      dpCtx.fillStyle = '#3b332c';
      dpCtx.beginPath();
      dpCtx.arc(nx, ny, 4.5, 0, Math.PI * 2);
      dpCtx.fill();
      dpbCtx.fillStyle = '#222222';
      dpbCtx.beginPath();
      dpbCtx.arc(nx, ny, 5, 0, Math.PI * 2);
      dpbCtx.fill();
    }
  }
  const doublePlank = track(configureTex(dpC, true, maxAnisotropy, 1, 1));
  const doublePlankBump = track(configureTex(dpB, false, maxAnisotropy, 1, 1));

  // 3. Mud / Dirt Trail (dark rich garden soil with carved tire ruts)
  const [mudC, mCtx] = makeCanvas(512, 512);
  const [mudB, mbCtx] = makeCanvas(512, 512);
  mCtx.fillStyle = '#5e3c23';
  mCtx.fillRect(0, 0, 512, 512);
  mbCtx.fillStyle = '#808080';
  mbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2400; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1.5 + rand() * 7;
    const shade = rand();
    if (shade < 0.35) mCtx.fillStyle = 'rgba(42, 24, 12, 0.48)';
    else if (shade < 0.72) mCtx.fillStyle = 'rgba(116, 78, 46, 0.38)';
    else if (shade < 0.96) mCtx.fillStyle = 'rgba(148, 102, 62, 0.32)';
    else mCtx.fillStyle = 'rgba(202, 186, 158, 0.42)'; // perlite / pebble speck
    mCtx.beginPath();
    mCtx.arc(x, y, r, 0, Math.PI * 2);
    mCtx.fill();

    mbCtx.fillStyle = shade < 0.5 ? 'rgba(30,30,30,0.45)' : 'rgba(215,215,215,0.45)';
    mbCtx.beginPath();
    mbCtx.arc(x, y, r, 0, Math.PI * 2);
    mbCtx.fill();
  }
  // Carved muddy ruts
  for (const cx of [145, 256, 367]) {
    const rg = mCtx.createLinearGradient(cx - 28, 0, cx + 28, 0);
    rg.addColorStop(0, 'rgba(36,18,8,0)');
    rg.addColorStop(0.5, 'rgba(32,16,6,0.65)');
    rg.addColorStop(1, 'rgba(36,18,8,0)');
    mCtx.fillStyle = rg;
    mCtx.fillRect(cx - 28, 0, 56, 512);
    mbCtx.fillStyle = 'rgba(20,20,20,0.55)';
    mbCtx.fillRect(cx - 18, 0, 36, 512);
  }
  const mudTrack = track(configureTex(mudC, true, maxAnisotropy, 1, 1));
  const mudTrackBump = track(configureTex(mudB, false, maxAnisotropy, 1, 1));

  // 4. Yellow Industrial Jump Ramp (diamond ribs + forward chevron arrows)
  const [rampC, rCtx] = makeCanvas(512, 512);
  const [rampB, rbCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#eab308';
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#7a7a7a';
  rbCtx.fillRect(0, 0, 512, 512);

  // Side accent stripes
  rCtx.fillStyle = '#b45309';
  rCtx.fillRect(0, 0, 34, 512);
  rCtx.fillRect(478, 0, 34, 512);
  rCtx.fillStyle = '#fef08a';
  rCtx.fillRect(34, 0, 12, 512);
  rCtx.fillRect(466, 0, 12, 512);

  // Ribbed horizontal grip bars
  for (let y = 16; y < 512; y += 32) {
    rCtx.fillStyle = 'rgba(133, 77, 14, 0.42)';
    rCtx.fillRect(46, y, 420, 6);
    rCtx.fillStyle = 'rgba(254, 249, 195, 0.5)';
    rCtx.fillRect(46, y + 6, 420, 4);

    rbCtx.fillStyle = '#e5e5e5';
    rbCtx.fillRect(46, y + 2, 420, 8);
  }
  // Subtle forward directional chevrons
  rCtx.strokeStyle = 'rgba(161, 98, 7, 0.55)';
  rCtx.lineWidth = 20;
  rCtx.lineCap = 'round';
  rCtx.lineJoin = 'round';
  for (const cy of [150, 320, 470]) {
    rCtx.beginPath();
    rCtx.moveTo(150, cy + 56);
    rCtx.lineTo(256, cy - 26);
    rCtx.lineTo(362, cy + 56);
    rCtx.stroke();
  }
  // Scuff wear lines
  for (let i = 0; i < 60; i++) {
    const x = 60 + rand() * 392;
    rCtx.fillStyle = 'rgba(113, 63, 18, 0.14)';
    rCtx.fillRect(x, 0, 2 + rand() * 4, 512);
  }
  const yellowRamp = track(configureTex(rampC, true, maxAnisotropy, 1, 1, false));
  const yellowRampBump = track(configureTex(rampB, false, maxAnisotropy, 1, 1, false));

  // 5. Turbo Boost Pad
  const [bpC, bpCtx] = makeCanvas(256, 512);
  bpCtx.fillStyle = '#0f2922';
  bpCtx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 85) {
    const grad = bpCtx.createLinearGradient(0, y, 0, y + 70);
    grad.addColorStop(0, '#4ade80');
    grad.addColorStop(0.5, '#facc15');
    grad.addColorStop(1, '#10b981');
    bpCtx.strokeStyle = grad;
    bpCtx.lineWidth = 22;
    bpCtx.lineCap = 'round';
    bpCtx.lineJoin = 'round';
    bpCtx.beginPath();
    bpCtx.moveTo(36, y + 66);
    bpCtx.lineTo(128, y + 14);
    bpCtx.lineTo(220, y + 66);
    bpCtx.stroke();
  }
  const boostPad = track(configureTex(bpC, true, maxAnisotropy, 1, 1));

  // 6. Greenhouse Soil Ground
  const [soilC, sCtx] = makeCanvas(512, 512);
  sCtx.fillStyle = '#47301e';
  sCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 1 + rand() * 6;
    const k = rand();
    if (k < 0.4) sCtx.fillStyle = 'rgba(30, 18, 9, 0.55)';
    else if (k < 0.8) sCtx.fillStyle = 'rgba(92, 62, 36, 0.4)';
    else if (k < 0.94) sCtx.fillStyle = 'rgba(66, 98, 42, 0.35)'; // tiny moss flecks
    else sCtx.fillStyle = 'rgba(204, 192, 168, 0.35)';
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();
  }
  const soilGround = track(configureTex(soilC, true, maxAnisotropy, 40, 40));

  // 7. Wood Planter Wall
  const [wwC, wwCtx] = makeCanvas(512, 256);
  wwCtx.fillStyle = '#9a683a';
  wwCtx.fillRect(0, 0, 512, 256);
  for (let row = 0; row < 3; row++) {
    const y = row * 85;
    wwCtx.fillStyle = row % 2 === 0 ? '#a87444' : '#966438';
    wwCtx.fillRect(0, y, 512, 82);
    for (let i = 0; i < 90; i++) {
      wwCtx.fillStyle = `rgba(62, 35, 14, ${0.06 + rand() * 0.1})`;
      wwCtx.fillRect(0, y + rand() * 82, 512, 1 + rand() * 2);
    }
    wwCtx.fillStyle = '#4a2c14';
    wwCtx.fillRect(0, y + 81, 512, 4);
  }
  const woodWall = track(configureTex(wwC, true, maxAnisotropy, 1, 1));

  // 8. Terracotta
  const [tcC, tcCtx] = makeCanvas(256, 256);
  tcCtx.fillStyle = '#b96441';
  tcCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    tcCtx.fillStyle =
      rand() > 0.5 ? `rgba(146, 72, 42, ${0.08 + rand() * 0.14})` : `rgba(220, 142, 102, ${0.08 + rand() * 0.12})`;
    tcCtx.beginPath();
    tcCtx.arc(rand() * 256, rand() * 256, 2 + rand() * 6, 0, Math.PI * 2);
    tcCtx.fill();
  }
  const terracotta = track(configureTex(tcC, true, maxAnisotropy, 1, 1));

  // 9. Galvanized Metal (for the giant watering can!)
  const [gzC, gzCtx] = makeCanvas(256, 256);
  gzCtx.fillStyle = '#9aa3a8';
  gzCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 240; i++) {
    gzCtx.fillStyle =
      rand() > 0.5 ? `rgba(218, 224, 228, ${0.08 + rand() * 0.14})` : `rgba(98, 106, 112, ${0.1 + rand() * 0.16})`;
    gzCtx.beginPath();
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 18;
    gzCtx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rand() * 0.4;
      gzCtx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    gzCtx.closePath();
    gzCtx.fill();
  }
  const galvanized = track(configureTex(gzC, true, maxAnisotropy, 2, 2));

  // 10. Glossy Tomato Skin
  const [tmC, tmCtx] = makeCanvas(256, 256);
  const tGrad = tmCtx.createLinearGradient(0, 0, 0, 256);
  tGrad.addColorStop(0, '#c82619');
  tGrad.addColorStop(0.25, '#e53322');
  tGrad.addColorStop(0.75, '#dc2c1d');
  tGrad.addColorStop(1, '#aa1c12');
  tmCtx.fillStyle = tGrad;
  tmCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    tmCtx.fillStyle = 'rgba(255, 160, 120, 0.08)';
    tmCtx.beginPath();
    tmCtx.arc(rand() * 256, rand() * 256, 1 + rand() * 3, 0, Math.PI * 2);
    tmCtx.fill();
  }
  const tomatoSkin = track(configureTex(tmC, true, maxAnisotropy, 1, 1));

  // 11. Animated Water Caustics / Ripples
  const [waC, waCtx] = makeCanvas(256, 256);
  waCtx.fillStyle = '#3b82a6';
  waCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 38; i++) {
    waCtx.strokeStyle = `rgba(210, 245, 255, ${0.14 + rand() * 0.25})`;
    waCtx.lineWidth = 2 + rand() * 4;
    waCtx.beginPath();
    const x = rand() * 256;
    const y = rand() * 256;
    waCtx.ellipse(x, y, 12 + rand() * 26, 6 + rand() * 14, rand() * Math.PI, 0, Math.PI * 2);
    waCtx.stroke();
  }
  const waterCaustics = track(configureTex(waC, true, maxAnisotropy, 2, 4));

  // 12. Soft Radial Contact Shadow
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(18, 12, 6, 0.72)');
  csGrad.addColorStop(0.55, 'rgba(18, 12, 6, 0.36)');
  csGrad.addColorStop(1, 'rgba(18, 12, 6, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configureTex(csC, true, 1, 1, 1, false));

  // 13. Finish Line Checkered Garden Banner
  const [fbC, fbCtx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      fbCtx.fillStyle = (r + c) % 2 === 0 ? '#f8f5ec' : '#1f2d1e';
      fbCtx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  fbCtx.fillStyle = '#d93829';
  fbCtx.fillRect(0, 0, 512, 10);
  fbCtx.fillRect(0, 118, 512, 10);
  const finishBanner = track(configureTex(fbC, true, maxAnisotropy, 1, 1, false));

  // 14. Leaf texture for instanced tomato foliage
  const [lfC, lfCtx] = makeCanvas(128, 128);
  lfCtx.clearRect(0, 0, 128, 128);
  const lfGrad = lfCtx.createLinearGradient(0, 12, 0, 118);
  lfGrad.addColorStop(0, '#5ea132');
  lfGrad.addColorStop(1, '#2f6a1c');
  lfCtx.fillStyle = lfGrad;
  lfCtx.beginPath();
  lfCtx.moveTo(64, 8);
  lfCtx.bezierCurveTo(106, 24, 118, 66, 98, 92);
  lfCtx.bezierCurveTo(84, 110, 74, 118, 64, 120);
  lfCtx.bezierCurveTo(54, 118, 44, 110, 30, 92);
  lfCtx.bezierCurveTo(10, 66, 22, 24, 64, 8);
  lfCtx.fill();
  lfCtx.strokeStyle = 'rgba(170, 220, 110, 0.48)';
  lfCtx.lineWidth = 2.5;
  lfCtx.beginPath();
  lfCtx.moveTo(64, 18);
  lfCtx.lineTo(64, 114);
  lfCtx.stroke();
  const leafTexture = track(configureTex(lfC, true, maxAnisotropy, 1, 1, false));

  return {
    woodTrack,
    woodTrackBump,
    doublePlank,
    doublePlankBump,
    mudTrack,
    mudTrackBump,
    yellowRamp,
    yellowRampBump,
    boostPad,
    soilGround,
    woodWall,
    terracotta,
    galvanized,
    tomatoSkin,
    waterCaustics,
    contactShadow,
    finishBanner,
    leafTexture,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
