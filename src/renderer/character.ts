import * as THREE from 'three';
import { ATTACK_TIME, DODGE_TIME } from '../core/player';
import type { Equipment } from '../core/bag';
import { itemDef, type ItemId } from '../core/items';
import type { PlayerState } from '../core/types';

const BASE = { body: 0x6b6257, legs: 0x4a4238, feet: 0xb98a68 } as const;

/** Jointed placeholder hero with procedural animation; replace with a rigged GLB later. */
export class Character {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];
  private readonly legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private readonly cape: THREE.Mesh;
  private readonly wear: Record<'body' | 'legs' | 'feet', THREE.MeshStandardMaterial>;
  private readonly hat: THREE.Mesh;
  private readonly pack: THREE.Mesh;
  private readonly tools = new Map<string, THREE.Group>();

  constructor() {
    const mat = (color: number, roughness = 0.8, metalness = 0): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const skin = mat(0xd9a77c, 0.65);
    // Bare-character colours; equipment recolours these.
    this.wear = { body: mat(BASE.body), legs: mat(BASE.legs), feet: mat(BASE.feet, 0.7) };
    const leather = mat(0x5b3d28, 0.7);
    const steel = mat(0x9aa6b4, 0.35, 0.8);
    const red = mat(0x8e2f2a);
    red.side = THREE.DoubleSide;
    const part = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const joint = (parent: THREE.Object3D, x: number, y: number, z = 0): THREE.Group => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      parent.add(g);
      return g;
    };

    this.root.add(this.body);
    this.body.position.y = 0.95;
    this.body.add(this.torso);
    part(this.torso, new THREE.CapsuleGeometry(0.26, 0.36, 4, 12), this.wear.body, 0, 0.34);
    part(this.torso, new THREE.CylinderGeometry(0.28, 0.27, 0.16, 12), leather, 0, 0.08);
    part(this.torso, new THREE.SphereGeometry(0.2, 16, 12), skin, 0, 0.88);
    part(this.torso, new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), leather, 0, 0.91, -0.02).rotation.x = -0.35;
    for (const x of [-0.07, 0.07]) part(this.torso, new THREE.SphereGeometry(0.025, 8, 6), mat(0x1b1b22), x, 0.9, 0.19);
    this.hat = part(this.torso, new THREE.ConeGeometry(0.34, 0.2, 14), mat(0xc9b26a), 0, 1.1, 0);
    this.pack = part(this.torso, new THREE.BoxGeometry(0.46, 0.55, 0.24), leather, 0, 0.38, -0.36);
    this.cape = part(this.torso, new THREE.PlaneGeometry(0.55, 0.95, 1, 4).translate(0, -0.47, 0), red, 0, 0.64, -0.29);

    for (const side of [-1, 1]) {
      const shoulder = joint(this.torso, side * 0.36, 0.55);
      part(shoulder, new THREE.SphereGeometry(0.13, 12, 8), steel);
      part(shoulder, new THREE.CapsuleGeometry(0.085, 0.22, 4, 8), this.wear.body, 0, -0.17);
      const elbow = joint(shoulder, 0, -0.34);
      part(elbow, new THREE.CapsuleGeometry(0.075, 0.22, 4, 8), leather, 0, -0.14);
      part(elbow, new THREE.SphereGeometry(0.08, 8, 6), skin, 0, -0.32);
      this.arms.push({ shoulder, elbow });
      // Facing +Z, the character's right hand is on -X.
      if (side === -1) this.buildTools(joint(elbow, 0, -0.32), part);

      const hip = joint(this.body, side * 0.14, 0);
      part(hip, new THREE.CapsuleGeometry(0.11, 0.26, 4, 8), this.wear.legs, 0, -0.22);
      const knee = joint(hip, 0, -0.46);
      part(knee, new THREE.CapsuleGeometry(0.095, 0.24, 4, 8), this.wear.legs, 0, -0.2);
      part(knee, new THREE.BoxGeometry(0.19, 0.13, 0.32), this.wear.feet, 0, -0.43, 0.06);
      this.legs.push({ hip, knee });
    }
  }

  private buildTools(
    hand: THREE.Group,
    part: (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number) => THREE.Mesh,
  ): void {
    hand.rotation.x = Math.PI / 2;
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a32, roughness: 0.9 });
    const head = new THREE.MeshStandardMaterial({ color: 0x9a958c, roughness: 0.4, metalness: 0.5 });
    for (const kind of ['axe', 'pickaxe', 'sword', 'spear']) {
      const g = new THREE.Group();
      g.userData.head = head.clone();
      const m = g.userData.head as THREE.Material;
      if (kind === 'sword') {
        part(g, new THREE.BoxGeometry(0.07, 0.8, 0.025), m, 0, 0.5);
        part(g, new THREE.BoxGeometry(0.24, 0.05, 0.06), wood, 0, 0.09);
      } else {
        const length = kind === 'spear' ? 1.5 : 0.8;
        part(g, new THREE.CylinderGeometry(0.03, 0.035, length, 7), wood, 0, length / 2 - 0.15);
        if (kind === 'spear') part(g, new THREE.ConeGeometry(0.07, 0.25, 6), m, 0, length - 0.05);
        else if (kind === 'axe') part(g, new THREE.BoxGeometry(0.06, 0.2, 0.26), m, 0, 0.55, 0.12);
        else part(g, new THREE.BoxGeometry(0.07, 0.08, 0.55), m, 0, 0.62);
      }
      this.tools.set(kind, g);
      hand.add(g);
    }
  }

  /** Show the held tool and worn gear. */
  dress(equipment: Equipment, held: ItemId | null): void {
    const icon = held ? itemDef(held).icon : null;
    for (const [kind, group] of this.tools) {
      group.visible = kind === icon;
      if (group.visible) (group.userData.head as THREE.MeshStandardMaterial).color.set(itemDef(held!).color);
    }

    for (const slot of ['body', 'legs', 'feet'] as const) {
      const id = equipment[slot];
      if (id) this.wear[slot].color.set(itemDef(id).color);
      else this.wear[slot].color.setHex(BASE[slot]);
    }
    this.hat.visible = !!equipment.head;
    if (equipment.head) (this.hat.material as THREE.MeshStandardMaterial).color.set(itemDef(equipment.head).color);
    this.pack.visible = !!equipment.back;
    this.cape.visible = !equipment.back;
  }

  dispose(): void {
    const disposed = new Set<THREE.Material>();
    const geometries = new Set<THREE.BufferGeometry>();
    this.root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) disposed.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of disposed) material.dispose();
    this.root.clear();
  }

  animate(p: Pick<PlayerState, 'motion' | 'stride' | 'attackTimer' | 'dodgeTimer' | 'hurtTimer'>, time: number, dt: number, sitting = false): void {
    const moving = p.motion === 'walk' || p.motion === 'run' || p.motion === 'swim';
    const run = p.motion === 'run';
    const swim = p.motion === 'swim';
    const phase = p.stride * (run ? 1.9 : 2.7);
    const swing = moving ? (run ? 0.95 : 0.55) : 0;
    const blend = 1 - Math.exp(-dt * 18);
    const ease = (o: THREE.Object3D, x: number): void => {
      o.rotation.x += (x - o.rotation.x) * blend;
    };

    for (let i = 0; i < 2; i++) {
      const s = Math.sin(phase + i * Math.PI);
      const air = p.motion === 'air';
      ease(this.legs[i].hip, p.motion === 'swim' ? s * 0.45 : air ? (i ? -0.7 : 0.2) : s * swing);
      ease(this.legs[i].knee, swim ? Math.sin(phase + i * Math.PI) * 0.7
        : air ? 1.1 : moving ? Math.max(0, Math.cos(phase + i * Math.PI)) * -swing * -1.2 : 0);
      ease(this.arms[i].shoulder, p.motion === 'swim' ? s * 0.9 : air ? -0.6 : -s * swing * 0.8);
      ease(this.arms[i].elbow, run ? -1.2 : -0.25);
    }
    if (p.attackTimer > 0) {
      const t = 1 - p.attackTimer / ATTACK_TIME;
      this.arms[0].shoulder.rotation.x = t < 0.35 ? -2.6 * (t / 0.35) : -2.6 + 3 * ((t - 0.35) / 0.65);
      this.arms[0].elbow.rotation.x = -0.4;
    }
    ease(this.torso, swim ? -0.55 : run ? 0.22 : 0);
    this.torso.position.y = swim ? 0.12 + Math.sin(time * 3.2) * 0.05
      : moving ? Math.abs(Math.sin(phase)) * 0.06 : Math.sin(time * 2) * 0.012;
    ease(this.cape, run ? 0.9 : moving ? 0.35 : 0.08 + Math.sin(time * 1.5) * 0.03);
    this.body.rotation.x = swim ? -0.48 : p.dodgeTimer > 0 ? (1 - p.dodgeTimer / DODGE_TIME) * Math.PI * 2 : 0;
    this.body.rotation.z = p.hurtTimer > 0 ? Math.sin(time * 35) * 0.13 : 0;
    this.body.position.y = swim ? 0.72 : p.dodgeTimer > 0 ? 0.65 : 0.95;
    if (sitting) {
      for (const leg of this.legs) {
        leg.hip.rotation.x = -1.5;
        leg.knee.rotation.x = 1.4;
      }
      this.body.position.y = 0.45;
    }
  }
}
