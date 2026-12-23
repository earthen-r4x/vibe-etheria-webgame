import * as THREE from 'three';
import { sunDirection } from '../core/daynight';
import { smoothstep } from '../core/terrain';

const vertexShader = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const fragmentShader = `
uniform vec3 uTop, uHorizon, uSun;
uniform float uTime, uDay;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uTop, pow(up, 0.55));
  float s = max(dot(d, uSun), 0.0);
  col += vec3(1.0, 0.75, 0.45) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25) * uDay;
  col += vec3(0.6, 0.7, 1.0) * pow(max(dot(d, -uSun), 0.0), 1500.0) * 2.0 * (1.0 - uDay);
  if (d.y > 0.02) {
    vec2 uv = d.xz / (d.y + 0.15) * 1.6 + uTime * 0.008;
    float c = noise(uv) * 0.55 + noise(uv * 2.3) * 0.3 + noise(uv * 5.1) * 0.15;
    c = smoothstep(0.52, 0.8, c) * smoothstep(0.02, 0.25, d.y);
    col = mix(col, mix(vec3(0.08, 0.1, 0.17), vec3(1.0, 0.97, 0.92), uDay), c * 0.75);
    float star = step(0.9975, hash(floor(d.xz / (d.y + 0.4) * 260.0)));
    col += star * (1.0 - uDay) * (1.0 - c);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const NIGHT = { top: new THREE.Color(0x050a1c), horizon: new THREE.Color(0x17233f) };
const DAY = { top: new THREE.Color(0x3b76c4), horizon: new THREE.Color(0xb5d3e8) };
const DUSK = new THREE.Color(0xe8915a);
const OVERCAST = new THREE.Color(0x6d7885);

/** Sky dome, sun/moon light, ambient and fog, all driven by the hour. */
export class Sky {
  readonly root = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  private readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4030, 1);
  private readonly dome: THREE.Mesh;
  private readonly sunDisc: THREE.Mesh;
  private readonly moonDisc: THREE.Mesh;
  private readonly fog = new THREE.Fog(0xb5d3e8, 40, 200);
  private readonly uniforms = {
    uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uTime: { value: 0 }, uDay: { value: 1 },
  };

  constructor(scene: THREE.Scene) {
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(900, 48, 28),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader, side: THREE.BackSide, depthWrite: false }),
    );
    this.dome.frustumCulled = false;
    const sunMaterial = new THREE.MeshBasicMaterial({
      color: 0xfff1bf, fog: false, depthWrite: false, toneMapped: false,
    });
    const moonMaterial = new THREE.MeshBasicMaterial({
      color: 0xdce8ff, fog: false, depthWrite: false, toneMapped: false,
    });
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(11, 24, 16), sunMaterial);
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), moonMaterial);
    this.sunDisc.frustumCulled = this.moonDisc.frustumCulled = false;
    this.sunDisc.renderOrder = this.moonDisc.renderOrder = -1;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -35;
    cam.right = cam.top = 35;
    cam.far = 140;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.root.add(this.dome, this.sunDisc, this.moonDisc, this.sun, this.sun.target, this.hemi);
    scene.add(this.root);
    scene.fog = this.fog;
  }

  update(hour: number, focus: THREE.Vector3, viewDistance: number, time: number, rain = 0): void {
    const dir = sunDirection(hour);
    const day = smoothstep(-0.12, 0.25, dir.y);
    const dusk = Math.max(0, 1 - Math.abs(dir.y) * 3.5);
    this.uniforms.uTop.value.lerpColors(NIGHT.top, DAY.top, day);
    this.uniforms.uHorizon.value.lerpColors(NIGHT.horizon, DAY.horizon, day).lerp(DUSK, dusk * 0.7);
    // Rain greys the sky and dims the sun; nights stay dark.
    const grey = OVERCAST.clone().multiplyScalar(0.25 + day * 0.75);
    this.uniforms.uTop.value.lerp(grey, rain * 0.8);
    this.uniforms.uHorizon.value.lerp(grey, rain * 0.7);
    this.uniforms.uSun.value.set(dir.x, dir.y, dir.z);
    this.uniforms.uDay.value = day;
    this.uniforms.uTime.value = time;
    this.fog.color.copy(this.uniforms.uHorizon.value);
    this.fog.near = viewDistance * 0.25;
    this.fog.far = viewDistance;

    const sign = dir.y >= 0 ? 1 : -1; // Moonlight comes from the opposite side.
    this.sun.position.set(focus.x + dir.x * sign * 60, focus.y + Math.max(0.15, dir.y * sign) * 60, focus.z + dir.z * sign * 60);
    this.sun.target.position.copy(focus);
    this.sun.color.setHex(0x8fa6e0).lerp(new THREE.Color(0xfff0d8), day).lerp(DUSK, dusk * 0.5);
    this.sun.intensity = (0.55 + day * 2.4) * (1 - rain * 0.55);
    this.hemi.intensity = 0.45 + day * 0.85;
    this.dome.position.copy(focus);
    this.sunDisc.position.copy(focus).addScaledVector(dir, 700);
    this.moonDisc.position.copy(focus).addScaledVector(dir, -700);
    this.sunDisc.visible = day > 0.08 && rain === 0;
    this.moonDisc.visible = day < 0.92 && rain === 0;
  }
}
