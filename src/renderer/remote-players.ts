import * as THREE from 'three';
import { heightAt } from '../core/terrain';
import type { RemotePlayer } from '../core/types';
import { Character } from './character';

export class RemotePlayers {
  readonly root = new THREE.Group();
  private readonly models = new Map<string, Character>();

  update(players: readonly RemotePlayer[], seed: number): void {
    const active = new Set(players.map((p) => p.id));
    for (const [id, character] of this.models) {
      if (active.has(id)) continue;
      this.root.remove(character.root);
      character.dispose();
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
      character.root.position.set(player.x, heightAt(player.x, player.z, seed), player.z);
      character.root.rotation.y = player.facing;
    }
  }

  dispose(): void {
    for (const character of this.models.values()) character.dispose();
    this.models.clear();
    this.root.clear();
  }
}
