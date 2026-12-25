import * as THREE from 'three';
import { heightAt } from '../core/terrain';
import type { RemotePlayer } from '../core/types';
import { Character } from './character';

export class RemotePlayers {
  readonly root = new THREE.Group();
  private readonly models = new Map<string, Character>();
  private readonly labels = new Map<string, { text: string; sprite: THREE.Sprite }>();

  private last = performance.now();
  private time = 0;
  private readonly strides = new Map<string, number>();

  update(players: readonly RemotePlayer[], seed: number): void {
    const now = performance.now();
    // Glide toward the newest position instead of jumping to it.
    const dt = Math.min(now - this.last, 250) / 1000;
    const blend = 1 - Math.exp(-dt / 0.07);
    this.time += dt;
    this.last = now;
    const active = new Set(players.map((p) => p.id));
    for (const [id, character] of this.models) {
      if (active.has(id)) continue;
      this.root.remove(character.root);
      character.dispose();
      this.unlabel(id);
      this.models.delete(id);
      this.strides.delete(id);
    }
    for (const player of players) {
      let character = this.models.get(player.id);
      const isNew = !character;
      if (!character) {
        character = new Character();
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
      const ground = heightAt(x, z, seed);
      const pose = player.pose;
      const walked = snap ? 0 : Math.hypot(x - position.x, z - position.z);
      const y = pose ? position.y + (Math.max(pose.y, ground - 2) - position.y) * step : ground;
      position.set(x, y, z);
      const stride = (this.strides.get(player.id) ?? 0) + walked;
      this.strides.set(player.id, stride);
      // Without word from the player, their speed says whether they walk or run.
      const speed = walked / Math.max(dt, 0.001);
      const motion = pose?.motion ?? (speed > 5 ? 'run' : speed > 0.5 ? 'walk' : 'idle');
      // Action timers run on between messages.
      const left = (timer: number): number => Math.max(0, timer - (now - (pose?.at ?? now)) / 1000);
      character.dress(pose?.equipment ?? { head: null, body: null, legs: null, feet: null, back: null }, pose?.held ?? null);
      character.animate({
        motion, stride, attackTimer: left(pose?.attack ?? 0), dodgeTimer: left(pose?.dodge ?? 0), hurtTimer: left(pose?.hurt ?? 0),
      }, this.time, dt || 1 / 60, pose?.sitting);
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
