import * as THREE from 'three';
import { heightAt } from '../core/terrain';
import type { RemotePlayer } from '../core/types';
import { Character } from './character';

export class RemotePlayers {
  readonly root = new THREE.Group();
  private readonly models = new Map<string, Character>();
  private readonly labels = new Map<string, { text: string; sprite: THREE.Sprite }>();

  update(players: readonly RemotePlayer[], seed: number): void {
    const active = new Set(players.map((p) => p.id));
    for (const [id, character] of this.models) {
      if (active.has(id)) continue;
      this.root.remove(character.root);
      character.dispose();
      this.unlabel(id);
      this.models.delete(id);
    }
    for (const player of players) {
      let character = this.models.get(player.id);
      if (!character) {
        character = new Character();
        character.dress({ head: null, body: null, legs: null, feet: null, back: null }, null);
        this.models.set(player.id, character);
        this.root.add(character.root);
      }
      this.label(player.id, player.name, character.root);
      character.root.position.set(player.x, heightAt(player.x, player.z, seed), player.z);
      character.root.rotation.y = player.facing;
    }
  }

  /** Name tag drawn to a canvas, redrawn only when the name changes. */
  private label(id: string, text: string, parent: THREE.Object3D): void {
    if (this.labels.get(id)?.text === text) return;
    this.unlabel(id);
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 48;
    const ctx = canvas.getContext('2d')!;
    ctx.font = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#000a';
    ctx.strokeText(text, 128, 24);
    ctx.fillStyle = '#fff';
    ctx.fillText(text, 128, 24);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
    sprite.scale.set(2.4, 0.45, 1);
    sprite.position.y = 2.5;
    parent.add(sprite);
    this.labels.set(id, { text, sprite });
  }

  private unlabel(id: string): void {
    const label = this.labels.get(id);
    if (!label) return;
    label.sprite.removeFromParent();
    label.sprite.material.map?.dispose();
    label.sprite.material.dispose();
    this.labels.delete(id);
  }

  dispose(): void {
    for (const id of [...this.labels.keys()]) this.unlabel(id);
    for (const character of this.models.values()) character.dispose();
    this.models.clear();
    this.root.clear();
  }
}
