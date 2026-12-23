import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ORES, type OreKind, type Prop, type PropKind } from '../core/props';
import { SeededRng } from '../core/rng';
import { biomeAt, heightAt, slopeAt, smoothstep, valueNoise, WATER_LEVEL, WORLD_HALF, type Biome } from '../core/terrain';
import { RARE_ZONES } from '../core/zones';

export const CHUNK = 80;
export const BIOME_COLORS: Record<Biome, number> = {
  water: 0x4a5a48, shore: 0xc2ad7c, meadow: 0x6e9a3f, forest: 0x3f6b32, rock: 0x77726b, snow: 0xe8eef5,
  desert: 0xd2b267, poison: 0x687b3c,
};

export interface Chunk {
  group: THREE.Group;
  x: number;
  z: number;
}

/** Tileable procedural normal map: stands in for scanned PBR textures until assets exist. */
export function noiseNormalMap(size: number, strength: number, seed: number): THREE.DataTexture {
  const period = 16;
  const sample = (x: number, y: number): number => {
    const u = (x / size) * period;
    const v = (y / size) * period;
    const fx = u / period;
    const fy = v / period;
    // Cross-fade opposite edges so the texture repeats without seams.
    return valueNoise(u, v, seed) * (1 - fx) * (1 - fy) + valueNoise(u - period, v, seed) * fx * (1 - fy)
      + valueNoise(u, v - period, seed) * (1 - fx) * fy + valueNoise(u - period, v - period, seed) * fx * fy;
  };
  const data = new Uint8Array(size * size * 4);
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sample((x + 1) % size, y) - sample((x + size - 1) % size, y);
      const dy = sample(x, (y + 1) % size) - sample(x, (y + size - 1) % size);
      n.set(-dx * strength, -dy * strength, 1).normalize();
      data.set([(n.x * 0.5 + 0.5) * 255, (n.y * 0.5 + 0.5) * 255, (n.z * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }

  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function waterSurfaceMap(size: number, seed: number): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * 18;
      const v = y / size * 18;
      const broad = valueNoise(u * 0.25, v * 0.25, seed);
      const ripple = Math.sin(u * 1.7 + v * 0.9 + broad * 5) * 0.5
        + Math.sin(v * 2.2 - u * 0.45 + broad * 3) * 0.5;
      const caustic = Math.max(0, ripple) * 0.18 + broad * 0.12;
      const i = (y * size + x) * 4;
      data[i] = 35 + caustic * 38;
      data[i + 1] = 112 + caustic * 55;
      data[i + 2] = 142 + caustic * 62;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function terrainGeometry(x0: number, z0: number, seed: number, segments: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(CHUNK, CHUNK, segments, segments);
  geo.rotateX(-Math.PI / 2);
  geo.translate(x0 + CHUNK / 2, 0, z0 + CHUNK / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const normals = geo.attributes.normal;
  const color = new THREE.Color();
  const zoneColor = new THREE.Color();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z, seed);
    pos.setY(i, h);
    color.setHex(BIOME_COLORS[biomeAt(x, z, seed, h, slopeAt(x, z, seed))]);
    for (const zone of RARE_ZONES) {
      const d = Math.hypot(x - zone.x, z - zone.z);
      if (d < zone.radius + 6) color.lerp(zoneColor.setHex(zone.color), 1 - smoothstep(zone.radius - 6, zone.radius + 6, d));
    }
    color.offsetHSL(0, 0, (valueNoise(x / 5, z / 5, seed + 3) - 0.5) * 0.09);
    colors.set([color.r, color.g, color.b], i * 3);
    // Analytic normals keep lighting seamless across chunk borders.
    n.set(heightAt(x - 0.8, z, seed) - heightAt(x + 0.8, z, seed), 1.6,
      heightAt(x, z - 0.8, seed) - heightAt(x, z + 0.8, seed)).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

function paint(geo: THREE.BufferGeometry, hex: number, jitter: number, rng: SeededRng): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  if (flat !== geo) geo.dispose();
  const count = flat.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i += 3) {
    c.setHex(hex).offsetHSL(0, 0, rng.range(-jitter, jitter));
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
}

const ORE_COLORS: Record<OreKind, number> = {
  coal: 0x1c1c1f, iron: 0xb5652f, silver: 0xdfe6ee, gold: 0xffc83d, diamond: 0x9ff4ff,
  mithril: 0x6f9bff, adamantium: 0x7a2d3f, orichalcum: 0xff7a45,
};

/** Placeholder models built from parts; swap each builder for a GLB later. */
function propGeometry(kind: PropKind): THREE.BufferGeometry {
  const rng = new SeededRng(kind.length * 97 + kind.charCodeAt(0));
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: number, jitter = 0.05): void => {
    parts.push(paint(g, hex, jitter, rng));
  };
  if (kind === 'stick') {
    add(new THREE.CylinderGeometry(0.04, 0.055, 0.9, 6).rotateZ(Math.PI / 2).translate(0, 0.07, 0), 0x8a5f38);
    add(new THREE.CylinderGeometry(0.025, 0.035, 0.35, 5).rotateZ(0.9).translate(0.12, 0.16, 0), 0x8a5f38);
  } else if (kind === 'pebble') {
    for (const [x, z, r] of [[0, 0, 0.19], [0.27, 0.1, 0.12], [-0.12, 0.23, 0.1]]) {
      add(new THREE.DodecahedronGeometry(r, 0).scale(1, 0.65, 1).translate(x, r * 0.5, z), 0xaaa59b, 0.08);
    }
  } else if (kind === 'tuft') {
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      add(new THREE.ConeGeometry(0.05, 0.7, 4).translate(0, 0.35, 0).rotateZ(Math.sin(a) * 0.45).rotateX(Math.cos(a) * 0.45), 0xc9d266, 0.08);
    }
  } else if (kind.startsWith('nug_')) {
    const hex = kind === 'nug_ether' ? 0x6fe3ff : ORE_COLORS[kind.slice(4) as OreKind];
    for (const [x, z, r] of [[0, 0, 0.2], [0.25, 0.12, 0.13], [-0.18, 0.14, 0.11]]) {
      add(new THREE.OctahedronGeometry(r, 0).translate(x, r * 0.8, z), hex, 0.1);
    }
  } else if (kind === 'oak') {
    add(new THREE.CylinderGeometry(0.22, 0.45, 3, 8).translate(0, 1.5, 0), 0x6b4a2f);
    for (const [x, y, z, r] of [[0, 4.2, 0, 1.7], [1.1, 3.5, 0.3, 1.1], [-1, 3.6, -0.5, 1.2], [0.1, 5.2, -0.2, 1.1], [-0.3, 3.5, 1, 1]]) {
      add(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), 0x4c7f35, 0.07);
    }
  } else if (kind === 'pine') {
    add(new THREE.CylinderGeometry(0.15, 0.36, 2.4, 7).translate(0, 1.2, 0), 0x5a3d28);
    for (let i = 0; i < 4; i++) {
      add(new THREE.ConeGeometry(1.8 - i * 0.33, 2, 9).translate(0, 2.3 + i * 1.15, 0), 0x2d5a3a, 0.05);
    }
  } else if (kind === 'rock') {
    add(new THREE.DodecahedronGeometry(1.15, 0).scale(1.15, 0.8, 0.95).translate(0, 0.5, 0), 0x817c74, 0.08);
    add(new THREE.DodecahedronGeometry(0.55, 0).translate(0.9, 0.2, 0.5), 0x6f6a63, 0.08);
  } else if (kind === 'bush') {
    for (const [x, y, z, r] of [[0, 0.35, 0, 0.45], [0.3, 0.3, 0.15, 0.3], [-0.28, 0.28, -0.1, 0.32]]) {
      add(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z), 0x3e7a38, 0.06);
    }
    for (let i = 0; i < 9; i++) {
      add(new THREE.IcosahedronGeometry(0.07, 0).translate(Math.cos(i * 2.4) * 0.42, 0.3 + (i % 3) * 0.16, Math.sin(i * 2.4) * 0.42), 0xd8324a);
    }
  } else if ((ORES as readonly string[]).includes(kind)) {
    add(new THREE.DodecahedronGeometry(0.85, 0).scale(1.1, 0.75, 1).translate(0, 0.4, 0), 0x67625c, 0.06);
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      add(new THREE.OctahedronGeometry(0.22).translate(Math.cos(a) * 0.65, 0.55 + (i % 3) * 0.2, Math.sin(a) * 0.65), ORE_COLORS[kind as OreKind], 0.03);
    }
  } else if (kind === 'pillar') {
    add(new THREE.BoxGeometry(1.5, 0.45, 1.5).translate(0, 0.2, 0), 0x8d8779);
    add(new THREE.CylinderGeometry(0.5, 0.6, 4.2, 10).translate(0, 2.4, 0), 0xa29b8b, 0.06);
    add(new THREE.BoxGeometry(1.3, 0.4, 1.3).translate(0, 4.7, 0), 0x8d8779);
  } else {
    for (const [x, z, h, tilt] of [[0, 0, 2.4, 0], [0.5, 0.1, 1.5, -0.35], [-0.45, -0.2, 1.2, 0.4]]) {
      add(new THREE.OctahedronGeometry(0.38).scale(1, h / 0.76, 1).rotateZ(tilt).translate(x, h * 0.45, z), 0x6fe3ff, 0.08);
    }
  }
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  return merged;
}

export function buildWorld(seed: number, props: readonly Prop[], segments: number, textureSize = 128) {
  const root = new THREE.Group();
  const detail = noiseNormalMap(textureSize, 3, seed);
  detail.repeat.set(16, 16);
  const ground = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.95, normalMap: detail, normalScale: new THREE.Vector2(0.7, 0.7),
  });
  const foliage = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  const glow = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.2, emissive: 0x2bbfe8, emissiveIntensity: 1.6, flatShading: true,
  });
  const kinds: PropKind[] = ['oak', 'pine', 'rock', 'pillar', 'crystal', 'bush', ...ORES,
    'stick', 'pebble', 'tuft', 'nug_ether', ...ORES.map((o) => `nug_${o}` as const)];
  const slots = new Map<number, { mesh: THREE.InstancedMesh; index: number; matrix: THREE.Matrix4 }>();
  const geometries = new Map(kinds.map((k) => [k, propGeometry(k)]));

  const chunks: Chunk[] = [];
  const dummy = new THREE.Object3D();
  for (let x0 = -WORLD_HALF; x0 < WORLD_HALF; x0 += CHUNK) {
    for (let z0 = -WORLD_HALF; z0 < WORLD_HALF; z0 += CHUNK) {
      const group = new THREE.Group();
      const land = new THREE.Mesh(terrainGeometry(x0, z0, seed, segments), ground);
      land.receiveShadow = true;
      group.add(land);
      for (const kind of kinds) {
        const list = props.filter((p) => p.kind === kind && p.x >= x0 && p.x < x0 + CHUNK && p.z >= z0 && p.z < z0 + CHUNK);
        if (list.length === 0) continue;
        const mesh = new THREE.InstancedMesh(geometries.get(kind)!, kind === 'crystal' ? glow : foliage, list.length);
        list.forEach((p, i) => {
          // Instance matrices carry per-prop size; the Object3D itself stays at scale 1.
          dummy.position.set(p.x, p.y - 0.1, p.z);
          dummy.rotation.set(0, p.rotation, 0);
          dummy.scale.setScalar(p.scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          slots.set(p.id, { mesh, index: i, matrix: dummy.matrix.clone() });
        });
        mesh.receiveShadow = true;
        mesh.castShadow = list[0].radius > 0;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
      root.add(group);
      chunks.push({ group, x: x0 + CHUNK / 2, z: z0 + CHUNK / 2 });
    }
  }

  const waves = noiseNormalMap(256, 5, seed + 9);
  const waterMap = waterSurfaceMap(256, seed + 9);
  waves.repeat.set(30, 30);
  waterMap.repeat.set(30, 30);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: waterMap, roughness: 0.16, metalness: 0.22, transparent: true, opacity: 0.84,
      normalMap: waves, normalScale: new THREE.Vector2(0.7, 0.7), clearcoat: 0.65, clearcoatRoughness: 0.12,
    }),
  );
  water.position.y = WATER_LEVEL - 0.05;
  water.receiveShadow = true;
  root.add(water);

  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const setVisible = (id: number, visible: boolean): void => {
    const slot = slots.get(id);
    if (!slot) return;
    slot.mesh.setMatrixAt(slot.index, visible ? slot.matrix : hidden);
    slot.mesh.instanceMatrix.needsUpdate = true;
  };

  return { root, chunks, waves, textures: [detail, waves, waterMap], setVisible };
}
