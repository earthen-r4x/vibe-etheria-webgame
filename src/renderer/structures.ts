import * as THREE from 'three';
import type { Structure } from '../core/types';

const FIRE_LIGHTS = 2;

/** Campfires, tents and furnaces. Fire lights are pooled so shaders never recompile. */
export class Structures {
  readonly root = new THREE.Group();
  private readonly meshes = new Map<number, THREE.Group>();
  private readonly lights: THREE.PointLight[] = [];
  private readonly materials = {
    wood: new THREE.MeshStandardMaterial({ color: 0x5a3b24, roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x77726b, roughness: 0.95, flatShading: true }),
    cloth: new THREE.MeshStandardMaterial({ color: 0x8a6d45, roughness: 1, side: THREE.DoubleSide }),
    flame: new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a10, emissiveIntensity: 2.5 }),
  };
  private readonly geometries = {
    log: new THREE.CylinderGeometry(0.09, 0.09, 0.9, 7).rotateZ(Math.PI / 2),
    pebble: new THREE.DodecahedronGeometry(0.17),
    flame: new THREE.ConeGeometry(0.22, 0.7, 7).translate(0, 0.35, 0),
    tent: new THREE.ConeGeometry(1.5, 1.8, 4, 1, true).translate(0, 0.9, 0),
    furnace: new THREE.CylinderGeometry(0.55, 0.75, 1.3, 9).translate(0, 0.65, 0),
    mouth: new THREE.BoxGeometry(0.4, 0.35, 0.1),
    plank: new THREE.BoxGeometry(0.36, 2.2, 0.22).translate(0, 1.1, 0),
    block: new THREE.BoxGeometry(0.98, 0.52, 0.38),
    rail: new THREE.BoxGeometry(2, 0.14, 0.3),
    door: new THREE.BoxGeometry(1.5, 2, 0.12).translate(0.75, 1, 0),
    post: new THREE.BoxGeometry(0.22, 2.3, 0.3).translate(0, 1.15, 0),
    floor: new THREE.BoxGeometry(2, 0.12, 2).translate(0, 0.05, 0),
    shaft: new THREE.CylinderGeometry(0.55, 0.8, 2.6, 8).translate(0, 1.3, 0),
    deck: new THREE.CylinderGeometry(0.95, 0.95, 0.2, 8),
    merlon: new THREE.BoxGeometry(0.3, 0.4, 0.3),
  };

  constructor() {
    for (let i = 0; i < FIRE_LIGHTS; i++) {
      const light = new THREE.PointLight(0xff8c3a, 0, 14, 1.6);
      this.lights.push(light);
      this.root.add(light);
    }
  }

  private build(kind: Structure['kind']): THREE.Group {
    const group = new THREE.Group();
    const { geometries: g, materials: m } = this;
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, turn = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = turn;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    if (kind === 'campfire') {
      for (let i = 0; i < 3; i++) part(g.log, m.wood, 0, 0.1 + i * 0.03, 0, (i * Math.PI) / 3);
      for (let i = 0; i < 9; i++) part(g.pebble, m.stone, Math.cos(i * 0.7) * 0.6, 0.06, Math.sin(i * 0.7) * 0.6);
      part(g.flame, m.flame, 0, 0.12).name = 'flame';
    } else if (kind === 'tent') {
      part(g.tent, m.cloth, 0, 0, 0, Math.PI / 4);
    } else if (kind === 'wall_wood') {
      for (let i = 0; i < 5; i++) part(g.plank, m.wood, -0.8 + i * 0.4);
      part(g.rail, m.wood, 0, 1.6);
    } else if (kind === 'wall_stone') {
      for (let row = 0; row < 4; row++) {
        const shift = row % 2 ? 0.25 : 0;
        part(g.block, m.stone, -0.5 + shift, 0.26 + row * 0.54);
        part(g.block, m.stone, 0.5 - shift, 0.26 + row * 0.54);
      }
    } else if (kind === 'door_wood') {
      part(g.post, m.wood, -0.89);
      part(g.post, m.wood, 0.89);
      part(g.door, m.wood, -0.75).name = 'door';
    } else if (kind === 'floor_wood') {
      part(g.floor, m.wood);
    } else if (kind === 'arrow_tower') {
      part(g.shaft, m.wood);
      part(g.deck, m.wood, 0, 2.7);
      for (let i = 0; i < 6; i++) part(g.merlon, m.stone, Math.cos(i * 1.05) * 0.75, 3, Math.sin(i * 1.05) * 0.75);
    } else {
      part(g.furnace, m.stone);
      part(g.mouth, m.flame, 0, 0.4, 0.68);
    }
    return group;
  }

  update(list: readonly Structure[], focus: THREE.Vector3, time: number): void {
    const alive = new Set<number>();
    for (const s of list) {
      alive.add(s.id);
      let group = this.meshes.get(s.id);
      if (!group) {
        group = this.build(s.kind);
        group.position.set(s.x, s.y, s.z);
        group.rotation.y = s.rotation + Math.PI;
        group.userData.id = s.id;
        this.meshes.set(s.id, group);
        this.root.add(group);
      }
      const door = group.getObjectByName('door');
      if (door) door.rotation.y = s.open ? Math.PI / 2 : 0;
      group.getObjectByName('flame')?.rotation.set(Math.sin(time * 9 + s.id) * 0.12, time * 3, Math.cos(time * 7) * 0.12);
    }
    for (const [id, group] of this.meshes) {
      if (alive.has(id)) continue;
      this.root.remove(group);
      this.meshes.delete(id);
    }
    const fires = list
      .filter((s) => s.kind === 'campfire')
      .sort((a, b) => Math.hypot(a.x - focus.x, a.z - focus.z) - Math.hypot(b.x - focus.x, b.z - focus.z));
    this.lights.forEach((light, i) => {
      const fire = fires[i];
      light.intensity = fire ? 14 + Math.sin(time * 11 + i) * 2 : 0;
      if (fire) light.position.set(fire.x, fire.y + 0.9, fire.z);
    });
  }

  dispose(): void {
    for (const g of Object.values(this.geometries)) g.dispose();
    for (const m of Object.values(this.materials)) m.dispose();
    this.meshes.clear();
    this.root.clear();
  }
}
