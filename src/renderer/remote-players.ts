import * as THREE from 'three';
import { heightAt } from '../core/terrain';
import type { RemotePlayer } from '../core/types';
import { Character } from './character';

export class RemotePlayers {
  readonly root = new THREE.Group();
  private readonly models = new Map<string, Character>();
  private readonly labels = new Map<string, { text: string; sprite: THREE.Sprite }>();

  private last = performance.now();

  update(players: readonly RemotePlayer[], seed: number): void {
    const now = performance.now();
    // Glide toward the newest position instead of jumping to it.
    const blend = 1 - Math.exp(-Math.min(now - this.last, 250) / 70);
    this.last = now;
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
      const isNew = !character;
      if (!character) {
        character = new Character();
        character.dress({ head: null, body: null, legs: null, feet: null, back: null }, null);
        this.models.set(player.id, character);
        this.root.add(character.root);
      }
      this.label(player.id, player.name, character.root);
      const { position, rotation } = character.root;
      // A newcomer or a respawn appears where it is.
      const snap = isNew || Math.hypot(player.x - position.x, player.z - position.z) > 6;
      const step = snap ? 1 : blend;
      const x = position.x + (player.x - position.x) * step;
      const z = position.z + (player.z - position.z) * step;
      position.set(x, heightAt(x, z, seed), z);
      const turn = Math.atan2(Math.sin(player.facing - rotation.y), Math.cos(player.facing - rotation.y));
      rotation.y += turn * step;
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
