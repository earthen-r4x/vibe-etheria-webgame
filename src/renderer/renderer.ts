import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { cameraPosition } from '../core/camera';
import { PropField } from '../core/props';
import type { GameSnapshot, IRenderer, Settings } from '../core/types';
import { Character } from './character';
import { CreatureLayer } from './creatures';
import { Grass } from './grass';
import { buildWorld } from './scenery';
import { Sky } from './sky';
import { Structures } from './structures';
import { WorldMarkers } from './world-markers';
import { RemotePlayers } from './remote-players';
import { Rain } from './rain';

const GRASS = { low: 2500, medium: 6000, high: 12000, ultra: 20000 } as const;
const SHADOW_QUALITY = { off: 0, low: 512, medium: 1024, high: 2048 } as const;
const TEXTURE_SIZE = { low: 64, medium: 128, high: 256 } as const;

export class ThreeRenderer implements IRenderer {
  readonly engineName = 'three';

  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 900);
  private composer: EffectComposer | null = null;
  private composerKey = '';
  private timer = new THREE.Timer();
  private sky: Sky | null = null;
  private world: ReturnType<typeof buildWorld> | null = null;
  private props: PropField | null = null;
  private grass: Grass | null = null;
  private readonly hero = new Character();
  private readonly structures = new Structures();
  private readonly creatures = new CreatureLayer();
  private readonly markers = new WorldMarkers();
  private readonly remotePlayers = new RemotePlayers();
  private readonly rain = new Rain();
  private hidden = new Set<number>();
  private builtFor = '';
  private width = 800;
  private height = 450;
  private time = 0;
  private rendererAntialias = false;

  constructor(private settings: Settings) {}

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = '';
    const renderer = new THREE.WebGLRenderer({
      antialias: this.settings.antialias,
      powerPreference: 'high-performance',
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.setAttribute('aria-label', 'Thế giới Etheria');
    container.appendChild(renderer.domElement);
    this.renderer = renderer;
    this.rendererAntialias = this.settings.antialias;
    this.sky = new Sky(this.scene);
    this.scene.add(this.hero.root, this.structures.root, this.creatures.root, this.markers.root, this.remotePlayers.root, this.rain.mesh);
    this.width = container.clientWidth || 800;
    this.height = container.clientHeight || 450;
    this.applySettings(this.settings);
  }

  applySettings(settings: Settings): void {
    if (this.renderer && this.rendererAntialias !== settings.antialias) {
      this.recreateRenderer(settings.antialias);
    }
    this.settings = settings;
    if (!this.renderer || !this.sky) return;
    const size = SHADOW_QUALITY[settings.shadowQuality];
    const shadows = settings.shadows && size > 0;
    this.renderer.shadowMap.enabled = shadows;
    this.sky.sun.castShadow = shadows;
    if (size === 0) {
      this.sky.sun.shadow.map?.dispose();
      this.sky.sun.shadow.map = null;
    } else if (this.sky.sun.shadow.mapSize.x !== size) {
      this.sky.sun.shadow.mapSize.set(size, size);
      this.sky.sun.shadow.map?.dispose();
      this.sky.sun.shadow.map = null;
    }
    this.camera.fov = settings.fov;
    // Terrain/grass rebuild only when `quality` changes (see rebuild()).
    this.ensureComposer(settings);
    this.resize(this.width, this.height);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (!this.renderer) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2) * this.settings.resolutionScale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, true);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  private rebuild(seed: number): void {
    const key = `${seed}:${this.settings.quality}:${this.settings.textureQuality}:${this.settings.grassDensity}`;
    if (key === this.builtFor) return;
    this.disposeWorld();
    this.builtFor = key;
    this.props = new PropField(seed);
    const base = this.settings.quality === 'custom' ? 'medium' : this.settings.quality;
    const segments = { low: 32, medium: 48, high: 64, ultra: 80 }[base];
    this.world = buildWorld(seed, this.props.props, segments, TEXTURE_SIZE[this.settings.textureQuality]);
    this.grass = new Grass(seed, Math.round(GRASS[base] * this.settings.grassDensity));
    this.hidden = new Set();
    this.scene.add(this.world.root, this.grass.mesh);
  }

  render(snapshot: GameSnapshot, alpha: number): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!this.renderer || !this.sky) return;
    this.rebuild(snapshot.seed);
    this.timer.update();
    const dt = Math.min(0.05, this.timer.getDelta());
    this.time += dt;

    const p = snapshot.player;
    const prev = snapshot.previous;
    const t = snapshot.phase === 'playing' ? alpha : 1;
    const pos = new THREE.Vector3(
      prev.x + (p.x - prev.x) * t, prev.y + (p.y - prev.y) * t, prev.z + (p.z - prev.z) * t,
    );
    this.hero.root.position.copy(pos);
    const turn = Math.atan2(Math.sin(p.facing - this.hero.root.rotation.y), Math.cos(p.facing - this.hero.root.rotation.y));
    this.hero.root.rotation.y += turn * (1 - Math.exp(-dt * 14));
    this.hero.dress(snapshot.equipment, snapshot.slots[snapshot.selected]?.id ?? null);
    this.hero.animate(p, this.time, dt || 1 / 60, snapshot.sitting);

    this.syncDepleted(snapshot.depleted);
    this.structures.update(snapshot.structures, pos, this.time);
    this.creatures.update(snapshot.creatures, snapshot.camera.yaw, this.time);
    this.creatures.updateEffects(snapshot.projectiles, snapshot.effects);
    this.remotePlayers.update(snapshot.remotePlayers, snapshot.seed);
    this.markers.update(snapshot.droppedItems, snapshot.grave, snapshot.chests, snapshot.traps);

    const target = { x: pos.x, y: pos.y + 1.6, z: pos.z };
    const cam = snapshot.phase === 'menu'
      ? { yaw: this.time * 0.06, pitch: 0.28, distance: 13 }
      : snapshot.camera;
    const at = cameraPosition(target, cam, snapshot.seed, this.props!);
    this.camera.position.set(at.x, at.y, at.z);
    this.camera.lookAt(target.x, target.y, target.z);

    const view = this.settings.viewDistance;
    const rain = snapshot.weather.intensity;
    this.sky.update(snapshot.timeOfDay, pos, view, this.time, rain);
    this.rain.update(pos, rain, dt);
    for (const chunk of this.world!.chunks) {
      chunk.group.visible = Math.hypot(chunk.x - pos.x, chunk.z - pos.z) < view + 60;
    }
    this.world!.waves.offset.set(this.time * 0.012, this.time * 0.008);
    this.grass!.update(pos.x, pos.z, this.time);

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  private syncDepleted(depleted: readonly number[]): void {
    const next = new Set(depleted);
    const set = (id: number, visible: boolean): void => {
      this.world!.setVisible(id, visible);
      this.props!.props[id].gone = !visible;
    };
    for (const id of next) if (!this.hidden.has(id)) set(id, false);
    for (const id of this.hidden) if (!next.has(id)) set(id, true);
    this.hidden = next;
  }

  private static disposeTree(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of materials) m.dispose();
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
  }

  private disposeWorld(): void {
    for (const object of [this.world?.root, this.grass?.mesh]) {
      if (!object) continue;
      ThreeRenderer.disposeTree(object);
      this.scene.remove(object);
    }
    for (const texture of this.world?.textures ?? []) texture.dispose();
    this.world = null;
    this.grass = null;
  }

  private disposeComposer(): void {
    for (const pass of this.composer?.passes ?? []) pass.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.composerKey = '';
  }

  private ensureComposer(settings: Settings): void {
    if (!this.renderer) return;
    const key = `${settings.antialias}:${settings.postProcessing}:${settings.bloom}`;
    if (key === this.composerKey) return;
    this.disposeComposer();
    if (!settings.antialias && !settings.postProcessing) return;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    if (settings.antialias) composer.addPass(new SMAAPass());
    if (settings.postProcessing) {
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(this.width, this.height), settings.bloom ? 0.35 : 0, 0.5, 0.92,
      );
      composer.addPass(bloom);
    }
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.composerKey = key;
  }

  private recreateRenderer(antialias: boolean): void {
    if (!this.container || !this.renderer) return;
    this.disposeComposer();
    const old = this.renderer;
    old.domElement.remove();
    old.dispose();
    const renderer = new THREE.WebGLRenderer({
      antialias,
      powerPreference: 'high-performance',
    });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.setAttribute('aria-label', 'Thế giới Etheria');
    this.container.appendChild(renderer.domElement);
    this.renderer = renderer;
    this.rendererAntialias = antialias;
  }

  dispose(): void {
    this.disposeWorld();
    this.disposeComposer();
    this.scene.remove(this.structures.root);
    this.structures.dispose();
    this.scene.remove(this.creatures.root);
    this.creatures.dispose();
    this.scene.remove(this.markers.root);
    this.markers.dispose();
    this.scene.remove(this.remotePlayers.root);
    this.remotePlayers.dispose();
    this.scene.remove(this.rain.mesh);
    this.rain.dispose();
    ThreeRenderer.disposeTree(this.scene);
    this.sky?.sun.shadow.map?.dispose();
    this.scene.clear();
    this.renderer?.domElement.remove();
    this.renderer?.dispose();
    this.renderer = null;
    this.container = null;
  }

  get canvas(): HTMLCanvasElement | null {
    return this.container?.querySelector('canvas') ?? null;
  }
}

export function createRenderer(settings: Settings): IRenderer {
  return new ThreeRenderer(settings);
}
