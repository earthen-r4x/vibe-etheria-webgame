import { biomeAt, DESERT_POINT, heightAt, POISON_POINT, slopeAt, WORLD_HALF, type Biome } from '../core/terrain';
import type { GameSnapshot } from '../core/types';
import { RARE_ZONES } from '../core/zones';

const COLORS: Record<Biome, string> = {
  water: '#3b7d96', shore: '#c2ad7c', meadow: '#6e9a3f', forest: '#3f6b32', rock: '#77726b', snow: '#e8eef5',
  desert: '#d2b267', poison: '#687b3c',
};
const SIZE = 200;

/** 2D DOM overlay map, separate from the game canvas. */
export class Minimap {
  private base: HTMLCanvasElement | null = null;
  private seed = -1;

  private bake(seed: number): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d')!;
    const step = (WORLD_HALF * 2) / SIZE;
    for (let i = 0; i < SIZE; i++) {
      for (let j = 0; j < SIZE; j++) {
        const x = -WORLD_HALF + i * step;
        const z = -WORLD_HALF + j * step;
        const h = heightAt(x, z, seed);
        ctx.fillStyle = COLORS[biomeAt(x, z, seed, h, slopeAt(x, z, seed))];
        ctx.fillRect(i, j, 1, 1);
      }
    }
    return canvas;
  }

  /** `span` is the world width shown; the large map shows everything. */
  draw(target: HTMLCanvasElement, s: GameSnapshot, span: number): void {
    const ctx = target.getContext('2d');
    if (!ctx) return;
    if (!this.base || this.seed !== s.seed) {
      this.base = this.bake(s.seed);
      this.seed = s.seed;
    }
    const full = span >= WORLD_HALF * 2;
    const scale = target.width / span;
    const cx = full ? 0 : s.player.x;
    const cz = full ? 0 : s.player.z;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.save();
    ctx.translate(target.width / 2 - cx * scale, target.height / 2 - cz * scale);
    ctx.drawImage(this.base, -WORLD_HALF * scale, -WORLD_HALF * scale, WORLD_HALF * 2 * scale, WORLD_HALF * 2 * scale);
    for (const zone of RARE_ZONES) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(zone.x * scale, zone.z * scale, zone.radius * scale, 0, Math.PI * 2);
      ctx.stroke();
      if (full) {
        ctx.fillStyle = '#fff';
        ctx.font = '11px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(zone.name, zone.x * scale, (zone.z + zone.radius) * scale + 12);
      }
    }
    ctx.fillStyle = '#ff9a3c';
    for (const b of s.structures) ctx.fillRect(b.x * scale - 3, b.z * scale - 3, 6, 6);
    for (const other of s.remotePlayers) {
      ctx.fillStyle = '#ff5d5d';
      ctx.beginPath();
      ctx.arc(other.x * scale, other.z * scale, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const goal = { visit_desert: DESERT_POINT, open_chest: s.chests[0], defeat_boss: POISON_POINT }[s.questTracker.activeId ?? 'none' as 'visit_desert'];
    if (goal) {
      // The current quest, pinned to the edge of the small map while it is out of view.
      const half = target.width / 2 / scale - 6 / scale;
      const gx = full ? goal.x : Math.max(cx - half, Math.min(cx + half, goal.x));
      const gz = full ? goal.z : Math.max(cz - half, Math.min(cz + half, goal.z));
      ctx.save();
      ctx.translate(gx * scale, gz * scale);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#6fe3ff';
      ctx.strokeStyle = '#04202a';
      ctx.fillRect(-4, -4, 8, 8);
      ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    }
    ctx.translate(s.player.x * scale, s.player.z * scale);
    ctx.rotate(Math.PI - s.player.facing);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#111';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}
