import * as THREE from 'three';

const RADIUS = 18;
const HEIGHT = 14;
const LENGTH = 0.55;
const FALL = 17;

/** Streaks falling in a box that follows the player. */
export class Rain {
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material = new THREE.LineBasicMaterial({ color: 0xbcd4ee, transparent: true, depthWrite: false });
  readonly mesh = new THREE.LineSegments(this.geometry, this.material);
  private readonly drops: Float32Array;
  private readonly positions: Float32Array;

  constructor(private readonly count = 900) {
    this.drops = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Cosmetic only, so it does not need the seeded generator.
      this.drops.set([(Math.random() * 2 - 1) * RADIUS, Math.random() * HEIGHT, (Math.random() * 2 - 1) * RADIUS], i * 3);
    }
    this.positions = new Float32Array(count * 6);
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.mesh.frustumCulled = false;
  }

  update(focus: THREE.Vector3, intensity: number, dt: number): void {
    this.mesh.visible = intensity > 0.01;
    if (!this.mesh.visible) return;
    this.material.opacity = 0.55 * intensity;
    for (let i = 0; i < this.count; i++) {
      let y = this.drops[i * 3 + 1] - FALL * dt;
      if (y < 0) y += HEIGHT;
      this.drops[i * 3 + 1] = y;
      const x = focus.x + this.drops[i * 3];
      const z = focus.z + this.drops[i * 3 + 2];
      const top = focus.y - 2 + y;
      this.positions.set([x, top, z, x + 0.04, top - LENGTH, z], i * 6);
    }
    this.geometry.attributes.position.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
