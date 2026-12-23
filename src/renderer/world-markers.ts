import * as THREE from 'three';
import { itemDef } from '../core/items';
import type { DroppedItem, GraveState } from '../core/types';

/** 3D markers for ground drops and the active death grave. */
export class WorldMarkers {
  readonly root = new THREE.Group();
  private readonly items = new Map<number, THREE.Mesh>();
  private grave: THREE.Group | null = null;
  private graveKey = '';

  update(drops: readonly DroppedItem[], grave: GraveState | null): void {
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
    this.root.clear();
  }
}
