import * as THREE from 'three';
import type { Creature, CreatureKind } from '../core/creatures';
import type { Effect, Projectile } from '../core/types';

interface Model {
  root: THREE.Group;
  body: THREE.Group;
  limbs: THREE.Object3D[];
  material: THREE.MeshStandardMaterial;
  health: THREE.Mesh;
  warning: THREE.Mesh;
  lastX: number;
  lastZ: number;
  stride: number;
}

const COLORS: Record<CreatureKind, number> = {
  rabbit: 0xcfc3b0, deer: 0xa8713f, boar: 0x5c4436, wolf: 0x6b7078, zombie: 0x6f8f5a,
  skeleton_archer: 0xd7d1bd, spider: 0x2e1f24,
  boss: 0x5c3b59,
};
const EFFECT_COLORS: Record<Effect['type'], number> = {
  hit: 0xffe2a0, blood: 0xa31621, chip: 0xd8c8a8, burst: 0xff7a20, frost: 0x8fe0ff, heal: 0x8cff9a,
};

/** Placeholder creature models, spell projectiles and impact effects. */
export class CreatureLayer {
  readonly root = new THREE.Group();
  private readonly models = new Map<number, Model>();
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly ball = new THREE.SphereGeometry(1, 14, 10);
  private readonly ring = new THREE.RingGeometry(0.75, 1, 32).rotateX(-Math.PI / 2);
  private readonly healthMaterial = new THREE.MeshBasicMaterial({ color: 0xe0525a, depthTest: false });
  private readonly warningMaterial = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.7 });
  private readonly orbMaterial = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff6010, emissiveIntensity: 3 });
  private readonly orbs: THREE.Mesh[] = [];
  private readonly bursts: THREE.Mesh[] = [];

  private build(kind: CreatureKind): Model {
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    const material = new THREE.MeshStandardMaterial({ color: COLORS[kind], roughness: 0.9, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: new THREE.Color(COLORS[kind]).multiplyScalar(0.55), roughness: 0.9 });
    const limbs: THREE.Object3D[] = [];
    const part = (parent: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(this.box, m);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const limb = (x: number, y: number, z: number, length: number, thick: number): void => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      part(pivot, dark, thick, length, thick, 0, -length / 2, 0);
      body.add(pivot);
      limbs.push(pivot);
    };
    if (kind === 'skeleton_archer') {
      part(body, material, 0.42, 0.75, 0.24, 0, 1.15, 0);
      part(body, material, 0.33, 0.33, 0.33, 0, 1.72, 0.04);
      for (const x of [-0.17, 0.17]) limb(x, 0.82, 0, 0.82, 0.13);
      for (const x of [-0.32, 0.32]) limb(x, 1.45, 0, 0.72, 0.12);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 8, 20, Math.PI), dark);
      bow.position.set(0.55, 1.35, 0.18);
      bow.rotation.z = Math.PI / 2;
      bow.castShadow = true;
      body.add(bow);
      root.userData.geometries = [bow.geometry];
    } else if (kind === 'spider') {
      part(body, material, 0.95, 0.38, 1.15, 0, 0.42, 0);
      part(body, material, 0.55, 0.42, 0.55, 0, 0.45, 0.75);
      for (const side of [-1, 1]) {
        for (const z of [-0.42, -0.14, 0.14, 0.42]) limb(side * 0.48, 0.42, z, 0.78, 0.11);
      }
    } else if (kind === 'zombie') {
      part(body, material, 0.6, 0.7, 0.35, 0, 1.2, 0);
      part(body, material, 0.36, 0.36, 0.36, 0, 1.75, 0.05);
      for (const x of [-0.09, 0.09]) part(body, this.warningMaterial, 0.07, 0.05, 0.02, x, 1.78, 0.24);
      for (const x of [-0.17, 0.17]) limb(x, 0.85, 0, 0.85, 0.2);
      for (const x of [-0.4, 0.4]) limb(x, 1.48, 0, 0.75, 0.16);
    } else {
      // [body width, height, length, leg length, head size]
      const [w, h, l, leg, head] = {
        rabbit: [0.28, 0.28, 0.42, 0.16, 0.22], deer: [0.45, 0.55, 1.1, 0.8, 0.32],
        boar: [0.7, 0.7, 1.15, 0.4, 0.45], wolf: [0.42, 0.45, 1.05, 0.55, 0.36],
        boss: [1.15, 1.45, 1.7, 1.0, 0.8],
      }[kind];
      const height = leg + h / 2;
      part(body, material, w, h, l, 0, height, 0);
      part(body, material, head, head, head, 0, height + (kind === 'deer' ? 0.45 : h * 0.3), l / 2 + head * 0.35);
      if (kind === 'deer') part(body, material, 0.2, 0.5, 0.2, 0, height + 0.25, l / 2);
      for (const side of [-1, 1]) {
        const ear = kind === 'rabbit' ? 0.3 : 0.14;
        part(body, dark, 0.07, ear, 0.07, side * head * 0.3, height + (kind === 'deer' ? 0.7 : h * 0.3 + head / 2 + ear / 2), l / 2 + head * 0.3);
        if (kind === 'boar') part(body, dark, 0.07, 0.07, 0.24, side * 0.16, height, l / 2 + head * 0.9);
      }
      part(body, dark, w * 0.25, w * 0.25, l * 0.45, 0, height + h * 0.2, -l / 2 - l * 0.15).rotation.x = 0.5;
      for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) limb(x * w * 0.36, leg, z * l * 0.36, leg, w * 0.22);
    }
    const health = new THREE.Mesh(this.box, this.healthMaterial);
    health.renderOrder = 10;
    const warning = new THREE.Mesh(this.ring, this.warningMaterial);
    root.add(health, warning);
    root.userData.materials = [material, dark];
    root.userData.geometries ??= [];
    return { root, body, limbs, material, health, warning, lastX: 0, lastZ: 0, stride: 0 };
  }

  update(list: readonly Creature[], cameraYaw: number, time: number): void {
    const alive = new Set<number>();
    for (const c of list) {
      alive.add(c.id);
      let m = this.models.get(c.id);
      if (!m) {
        m = this.build(c.kind);
        m.lastX = c.x;
        m.lastZ = c.z;
        this.models.set(c.id, m);
        this.root.add(m.root);
      }
      const moved = Math.hypot(c.x - m.lastX, c.z - m.lastZ);
      m.lastX = c.x;
      m.lastZ = c.z;
      m.stride += moved;
      m.root.position.set(c.x, c.y, c.z);
      m.root.rotation.y = c.facing;
      const swing = moved > 0.002 ? 0.7 : 0;
      m.limbs.forEach((limb, i) => {
        const zombieArm = (c.kind === 'zombie' || c.kind === 'skeleton_archer') && i > 1;
        const phase = m.stride * 5 + (i === 1 || i === 2 ? Math.PI : 0);
        limb.rotation.x = zombieArm ? (c.state === 'windup' ? -2.5 : c.state === 'recover' ? -0.3 : -1.4) : Math.sin(phase) * swing;
      });
      // Body language telegraphs attacks: crouch before, lunge during, slump after.
      m.body.rotation.x = c.state === 'windup' ? -0.22 : c.state === 'recover' ? 0.18 : 0;
      m.body.position.y = c.state === 'evade' ? 0.35 : c.state === 'windup' ? -0.08 : c.kind === 'rabbit' && swing ? Math.abs(Math.sin(m.stride * 6)) * 0.2 : 0;
      m.material.emissive.setHex(c.hurtFlash > 0 ? 0x992222 : c.slow > 0 ? 0x1a4a66 : 0x000000);

      const top = c.kind === 'boss' ? 3.4
        : c.kind === 'zombie' || c.kind === 'skeleton_archer' ? 2.2
        : c.kind === 'rabbit' ? 0.9 : c.kind === 'spider' ? 1.05 : 1.7;
      m.health.visible = c.hp < c.maxHp;
      m.health.position.set(0, top, 0);
      m.health.rotation.y = cameraYaw - c.facing;
      m.health.scale.set((c.hp / c.maxHp) * 0.9, 0.08, 0.02);
      m.warning.visible = c.state === 'windup';
      m.warning.position.set(0, 0.1, 0);
      m.warning.scale.setScalar(0.9 + Math.sin(time * 20) * 0.12);
    }
    for (const [id, m] of this.models) {
      if (alive.has(id)) continue;
      this.root.remove(m.root);
      for (const mat of m.root.userData.materials as THREE.Material[]) mat.dispose();
      for (const geometry of m.root.userData.geometries as THREE.BufferGeometry[]) geometry.dispose();
      this.models.delete(id);
    }
  }

  updateEffects(projectiles: readonly Projectile[], effects: readonly Effect[]): void {
    const pool = (list: THREE.Mesh[], n: number, make: () => THREE.Mesh): void => {
      while (list.length < n) {
        const mesh = make();
        list.push(mesh);
        this.root.add(mesh);
      }
      list.forEach((mesh, i) => (mesh.visible = i < n));
    };
    pool(this.orbs, projectiles.length, () => new THREE.Mesh(this.ball, this.orbMaterial));
    projectiles.forEach((b, i) => {
      this.orbs[i].position.set(b.x, b.y, b.z);
      this.orbs[i].geometry = b.arrow ? this.box : this.ball;
      if (b.arrow) {
        this.orbs[i].scale.set(0.07, 0.07, 0.55);
        this.orbs[i].rotation.y = Math.atan2(b.vx, b.vz);
        this.orbs[i].rotation.x = Math.atan2(-b.vy, Math.hypot(b.vx, b.vz));
      } else {
        this.orbs[i].scale.setScalar(0.28);
      }
    });
    pool(this.bursts, effects.length, () => new THREE.Mesh(this.ball,
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })));
    effects.forEach((e, i) => {
      const mesh = this.bursts[i];
      const material = mesh.material as THREE.MeshBasicMaterial;
      const t = e.age / 0.6;
      const flat = e.type === 'frost' || e.type === 'heal';
      mesh.geometry = flat ? this.ring : this.ball;
      material.side = flat ? THREE.DoubleSide : THREE.FrontSide;
      material.color.setHex(EFFECT_COLORS[e.type]);
      material.opacity = 0.8 * (1 - t);
      mesh.position.set(e.x, e.y + (e.type === 'heal' ? t * 1.5 : 0), e.z);
      mesh.scale.setScalar(e.radius * (0.3 + t * 0.7));
    });
  }

  dispose(): void {
    this.update([], 0, 0);
    for (const b of this.bursts) (b.material as THREE.Material).dispose();
    for (const g of [this.box, this.ball, this.ring]) g.dispose();
    for (const m of [this.healthMaterial, this.warningMaterial, this.orbMaterial]) m.dispose();
    this.root.clear();
  }
}
