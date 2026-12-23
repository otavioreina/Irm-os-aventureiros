import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 260;

export class ParticleSystem {
  public readonly mesh: THREE.InstancedMesh;
  public readonly sunMotes: THREE.Points;
  private particles: Particle[] = [];
  private cursor = 0;

  private readonly _dummy = new THREE.Object3D();
  private readonly _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.05,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.1,
        gravity: 9.8,
        color: new THREE.Color(0xffffff),
      });
      this.mesh.setMatrixAt(i, this._zeroMat);
      this.mesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);

    // Floating sunlit greenhouse pollen / dust motes
    const moteCount = 180;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = 1 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xfff4c4,
      size: 0.24,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sunMotes = new THREE.Points(moteGeo, moteMat);
    scene.add(this.sunMotes);
  }

  private emitOne(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number,
    gravity: number,
    hex: number,
  ): void {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.life = 0;
    p.maxLife = life;
    p.gravity = gravity;
    p.color.setHex(hex);
    this.mesh.setColorAt(this.cursor === 0 ? MAX_PARTICLES - 1 : this.cursor - 1, p.color);
  }

  public emitWaterSplash(x: number, y: number, z: number, vxBase: number, vzBase: number, count = 4): void {
    for (let i = 0; i < count; i++) {
      const col = i % 2 === 0 ? 0xe0f7ff : 0x7dd3fc;
      this.emitOne(
        x + (Math.random() - 0.5) * 0.65,
        y + 0.14,
        z + (Math.random() - 0.5) * 0.45,
        vxBase * 0.2 + (Math.random() - 0.5) * 5.2,
        2.8 + Math.random() * 4.4,
        vzBase * 0.2 + (Math.random() - 0.5) * 5.2,
        0.11 + Math.random() * 0.13,
        0.42 + Math.random() * 0.26,
        13.5,
        col,
      );
    }
  }

  public emitMudSpray(x: number, y: number, z: number, vxBack: number, vzBack: number, count = 3): void {
    for (let i = 0; i < count; i++) {
      const col = i % 2 === 0 ? 0x5c391e : 0x8c5a34;
      this.emitOne(
        x + (Math.random() - 0.5) * 0.55,
        y + 0.1,
        z + (Math.random() - 0.5) * 0.4,
        vxBack + (Math.random() - 0.5) * 3.0,
        1.4 + Math.random() * 2.6,
        vzBack + (Math.random() - 0.5) * 3.0,
        0.09 + Math.random() * 0.09,
        0.34 + Math.random() * 0.22,
        12.0,
        col,
      );
    }
  }

  public emitDust(x: number, y: number, z: number, count = 1): void {
    for (let i = 0; i < count; i++) {
      this.emitOne(
        x + (Math.random() - 0.5) * 0.6,
        y + 0.1,
        z + (Math.random() - 0.5) * 0.6,
        (Math.random() - 0.5) * 1.4,
        0.8 + Math.random() * 1.2,
        (Math.random() - 0.5) * 1.4,
        0.13 + Math.random() * 0.1,
        0.32 + Math.random() * 0.18,
        1.5,
        0xe5d3b3,
      );
    }
  }

  public emitBurst(x: number, y: number, z: number, colorHex: number, count = 12, speed = 5.5): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 1.5 + Math.random() * speed;
      this.emitOne(
        x,
        y + 0.25,
        z,
        Math.cos(a) * spd,
        2.4 + Math.random() * 4.5,
        Math.sin(a) * spd,
        0.11 + Math.random() * 0.11,
        0.48 + Math.random() * 0.3,
        10.5,
        i % 3 === 0 ? 0xfef08a : colorHex,
      );
    }
  }

  public update(dt: number, elapsed: number, focusX: number, focusZ: number): void {
    let anyColor = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.mesh.setMatrixAt(i, this._zeroMat);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const scale = p.size * (1 - p.life / p.maxLife);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(p.life * 5, p.life * 3.5, 0);
      this._dummy.scale.setScalar(Math.max(0.01, scale));
      this._dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this._dummy.matrix);
      anyColor = true;
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (anyColor && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }

    // Gently center drifting sunbeam motes around camera focus
    this.sunMotes.position.set(focusX, Math.sin(elapsed * 0.45) * 0.55, focusZ);
    this.sunMotes.rotation.y = elapsed * 0.02;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.sunMotes.geometry.dispose();
    (this.sunMotes.material as THREE.Material).dispose();
  }
}
