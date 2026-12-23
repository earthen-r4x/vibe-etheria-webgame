import * as THREE from 'three';
import { itemDef } from '../core/items';
import type { ChestState, DroppedItem, GraveState, TrapState } from '../core/types';

/** 3D markers for ground drops, the death grave, treasure chests and traps. */
export class WorldMarkers {
  readonly root = new THREE.Group();
  private readonly items = new Map<number, THREE.Mesh>();
  private grave: THREE.Group | null = null;
  private graveKey = '';
  private readonly box = new THREE.BoxGeometry(1, 1, 1);
  private readonly spike = new THREE.ConeGeometry(0.09, 0.45, 5);
  private readonly wood = new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.85 });
  private readonly gold = new THREE.MeshStandardMaterial({ color: 0xe0b64a, roughness: 0.35, metalness: 0.6, emissive: 0x3a2a05 });
  private readonly iron = new THREE.MeshStandardMaterial({ color: 0x5b5f66, roughness: 0.5, metalness: 0.7 });
  private readonly chests = new Map<number, { group: THREE.Group; lid: THREE.Group }>();
  private readonly traps = new Map<number, THREE.Group>();

  update(
    drops: readonly DroppedItem[], grave: GraveState | null,
    chests: readonly ChestState[], traps: readonly TrapState[],
  ): void {
    for (const chest of chests) {
      const model = this.chests.get(chest.id) ?? this.buildChest(chest.id);
      model.group.position.set(chest.x, chest.y, chest.z);
      model.lid.rotation.x = chest.opened ? -1.9 : 0;
    }
    for (const trap of traps) {
      const group = this.traps.get(trap.id) ?? this.buildTrap(trap.id);
      group.position.set(trap.x, trap.y, trap.z);
      // Sprung traps lie flat.
      group.scale.y = trap.armed ? 1 : 0.2;
    }
    const active = new Set(drops.map((d) => d.id));
    for (const [id, mesh] of this.items) {
      if (active.has(id)) continue;
      this.root.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      this.items.delete(id);
    }
    for (const drop of drops) {
      let mesh = this.items.get(drop.id);
      if (!mesh) {
        const material = new THREE.MeshStandardMaterial({
          color: itemDef(drop.item).color, roughness: 0.55, metalness: 0.12,
        });
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), material);
        mesh.castShadow = true;
        this.items.set(drop.id, mesh);
        this.root.add(mesh);
      }
      mesh.position.set(drop.x, drop.y + 0.25, drop.z);
      mesh.rotation.y += 0.025;
    }
    const key = grave ? `${grave.x}:${grave.y}:${grave.z}` : '';
    if (key === this.graveKey) return;
    if (this.grave) {
      this.root.remove(this.grave);
      this.disposeGroup(this.grave);
      this.grave = null;
    }
    if (grave) {
      const group = new THREE.Group();
      const stone = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 0.9 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 0.28), stone);
      base.position.y = 0.68;
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.32), stone);
      cross.position.set(0, 1.55, 0);
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.22, 0.32), stone);
      crossBar.position.set(0, 1.72, 0);
      group.add(base, cross, crossBar);
      group.position.set(grave.x, grave.y, grave.z);
      this.root.add(group);
      this.grave = group;
    }
    this.graveKey = key;
  }

  private part(parent: THREE.Object3D, material: THREE.Material, size: [number, number, number], at: [number, number, number]): void {
    const mesh = new THREE.Mesh(this.box, material);
    mesh.scale.set(...size);
    mesh.position.set(...at);
    mesh.castShadow = true;
    parent.add(mesh);
  }

  private buildChest(id: number): { group: THREE.Group; lid: THREE.Group } {
    const group = new THREE.Group();
    // The lid swings about the back edge.
    const lid = new THREE.Group();
    lid.position.set(0, 0.62, -0.36);
    this.part(group, this.wood, [1.1, 0.62, 0.72], [0, 0.31, 0]);
    this.part(lid, this.wood, [1.14, 0.24, 0.76], [0, 0.12, 0.36]);
    this.part(lid, this.gold, [0.16, 0.28, 0.8], [0, 0.12, 0.36]);
    this.part(group, this.gold, [0.22, 0.26, 0.05], [0, 0.48, 0.38]);
    group.add(lid);
    this.root.add(group);
    const model = { group, lid };
    this.chests.set(id, model);
    return model;
  }

  private buildTrap(id: number): THREE.Group {
    const group = new THREE.Group();
    this.part(group, this.wood, [1.5, 0.08, 1.5], [0, 0.04, 0]);
    for (let i = 0; i < 9; i++) {
      const spike = new THREE.Mesh(this.spike, this.iron);
      spike.position.set((i % 3 - 1) * 0.45, 0.28, (Math.floor(i / 3) - 1) * 0.45);
      group.add(spike);
    }
    this.root.add(group);
    this.traps.set(id, group);
    return group;
  }

  private disposeGroup(group: THREE.Object3D): void {
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      (object.material as THREE.Material).dispose();
    });
  }

  dispose(): void {
    for (const mesh of this.items.values()) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.items.clear();
    if (this.grave) this.disposeGroup(this.grave);
    this.grave = null;
    this.box.dispose();
    this.spike.dispose();
    for (const material of [this.wood, this.gold, this.iron]) material.dispose();
    this.chests.clear();
    this.traps.clear();
    this.root.clear();
  }
}
