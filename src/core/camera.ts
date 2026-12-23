import type { PropField } from './props';
import { heightAt, WATER_LEVEL } from './terrain';
import type { CameraState, InputState, Vec3 } from './types';

export const MIN_DISTANCE = 3;
export const MAX_DISTANCE = 14;
export const MIN_PITCH = -0.15;
export const MAX_PITCH = 1.25;

export function updateCamera(cam: CameraState, input: InputState): void {
  cam.yaw = (cam.yaw - input.lookX) % (Math.PI * 2);
  cam.pitch = Math.min(MAX_PITCH, Math.max(MIN_PITCH, cam.pitch + input.lookY));
  cam.distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, cam.distance + input.zoom));
}

/** Orbit position around `target`, pulled in before it enters terrain, water or a prop. */
export function cameraPosition(
  target: Vec3,
  cam: CameraState,
  seed: number,
  props: PropField,
): Vec3 {
  const horizontal = Math.cos(cam.pitch);
  const dir = {
    x: Math.sin(cam.yaw) * horizontal,
    y: Math.sin(cam.pitch),
    z: Math.cos(cam.yaw) * horizontal,
  };
  const at = (d: number): Vec3 => ({
    x: target.x + dir.x * d,
    y: target.y + dir.y * d,
    z: target.z + dir.z * d,
  });
  let safe = 0.8;
  for (let d = 0.8; d <= cam.distance + 1e-6; d += 0.3) {
    const p = at(d);
    const floor = Math.max(heightAt(p.x, p.z, seed), WATER_LEVEL) + 0.35;
    if (p.y < floor) break;
    const blocked = props.near(p.x, p.z).some(
      (o) => p.y < o.y + o.height && Math.hypot(p.x - o.x, p.z - o.z) < o.radius + 0.2,
    );
    if (blocked) break;
    safe = d;
  }
  const result = at(safe);
  result.y = Math.max(result.y, Math.max(heightAt(result.x, result.z, seed), WATER_LEVEL) + 0.35);
  return result;
}
