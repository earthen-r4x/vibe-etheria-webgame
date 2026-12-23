import * as THREE from 'three';
import { SeededRng } from '../core/rng';
import { biomeAt, heightAt, slopeAt } from '../core/terrain';

const RADIUS = 30;

/** Instanced wind-swayed grass that follows the player in 8 m steps. */
export class Grass {
  readonly mesh: THREE.InstancedMesh;
  private readonly uniforms = { uTime: { value: 0 } };
  private cell = '';

  constructor(private readonly seed: number, private readonly max: number) {
    const blade = new THREE.BufferGeometry();
    const verts: number[] = [];
    for (const [a, x, z] of [[0, 0, 0], [2.1, 0.12, 0.05], [4.2, -0.06, 0.11]]) {
      const w = 0.05;
      const c = Math.cos(a) * w;
      const s = Math.sin(a) * w;
      verts.push(x - c, 0, z - s, x + c, 0, z + s, x + s, 0.55, z - c);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(verts.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.vertexShader = `uniform float uTime;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float phase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
        transformed.x += sin(uTime * 1.8 + phase) * position.y * position.y * 0.5;`,
      );
      // Keep the upward normal on back faces so blades never render black.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal = normalize(vNormal);',
      );
    };
    this.mesh = new THREE.InstancedMesh(blade, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.mesh.count = 0;
  }

  update(x: number, z: number, time: number): void {
    this.uniforms.uTime.value = time;
    const cx = Math.round(x / 8);
    const cz = Math.round(z / 8);
    const key = `${cx},${cz}`;
    if (key === this.cell) return;
    this.cell = key;

    const rng = new SeededRng(Math.imul(cx + 991, 73856093) ^ Math.imul(cz + 577, 19349663) ^ this.seed);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      const gx = cx * 8 + rng.range(-RADIUS, RADIUS);
      const gz = cz * 8 + rng.range(-RADIUS, RADIUS);
      const size = rng.range(0.55, 1.3);
      const turn = rng.range(0, Math.PI);
      const h = heightAt(gx, gz, this.seed);
      const biome = biomeAt(gx, gz, this.seed, h, slopeAt(gx, gz, this.seed));
      if (biome !== 'meadow' && biome !== 'forest') continue;
      dummy.position.set(gx, h - 0.02, gz);
      dummy.rotation.y = turn;
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(n, dummy.matrix);
      this.mesh.setColorAt(n, color.setHex(biome === 'forest' ? 0x4f8038 : 0x8cbb4d).offsetHSL(0, 0, rng.range(-0.06, 0.06)));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
