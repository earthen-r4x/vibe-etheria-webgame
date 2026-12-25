import type { SafeStorage } from './storage';
import type {
  ControlAction, ControlBindings, QualityName, Settings, ShadowQuality, TextureQuality,
} from './types';

const KEY = 'etheria_settings';
export const DEFAULT_CONTROL_BINDINGS: ControlBindings = {
  moveForward: 'KeyW', moveBack: 'KeyS', moveLeft: 'KeyA', moveRight: 'KeyD',
  jump: 'Space', run: 'ShiftLeft', sit: 'KeyC', interact: 'KeyE',
  inventory: 'KeyI', character: 'Tab', map: 'KeyM', pause: 'Escape',
  spell1: 'KeyQ', spell2: 'KeyR', spell3: 'KeyF',
  hotbar1: 'Digit1', hotbar2: 'Digit2', hotbar3: 'Digit3', hotbar4: 'Digit4', hotbar5: 'Digit5',
};

export type PresetName = Exclude<QualityName, 'custom'>;
export const PRESETS: Record<PresetName,
  Pick<Settings, 'resolutionScale' | 'viewDistance' | 'bloom' | 'shadows' | 'shadowQuality'
    | 'textureQuality' | 'antialias' | 'grassDensity' | 'postProcessing'>> = {
  low: {
    resolutionScale: 0.65, viewDistance: 110, bloom: false, shadows: false, shadowQuality: 'off',
    textureQuality: 'low', antialias: false, grassDensity: 0.35, postProcessing: false,
  },
  medium: {
    resolutionScale: 0.85, viewDistance: 160, bloom: false, shadows: true, shadowQuality: 'medium',
    textureQuality: 'medium', antialias: true, grassDensity: 0.65, postProcessing: false,
  },
  high: {
    resolutionScale: 1, viewDistance: 240, bloom: true, shadows: true, shadowQuality: 'high',
    textureQuality: 'high', antialias: true, grassDensity: 1, postProcessing: true,
  },
  ultra: {
    resolutionScale: 1, viewDistance: 320, bloom: true, shadows: true, shadowQuality: 'high',
    textureQuality: 'high', antialias: true, grassDensity: 1, postProcessing: true,
  },
};

/**
 * A small screen cannot hold a much larger interface without controls covering each
 * other, so enlarging is limited by its shorter side. Shrinking is never limited.
 */
export function fitUiScale(wanted: number, width: number, height: number): number {
  return Math.min(wanted, Math.max(1, Math.min(width, height) / 340));
}

export function detectQuality(device: { touch: boolean; cores: number }): QualityName {
  if (device.touch) return device.cores >= 8 ? 'medium' : 'low';
  return device.cores >= 8 ? 'high' : 'medium';
}

export function withPreset(settings: Settings, quality: QualityName): Settings {
  return quality === 'custom' ? { ...settings, quality } : { ...settings, quality, ...PRESETS[quality] };
}

export function loadSettings(storage: SafeStorage, fallback: QualityName): Settings {
  const defaults = withPreset(
    {
      quality: fallback, resolutionScale: 1, viewDistance: 160, bloom: false, shadows: true,
      shadowQuality: 'medium', textureQuality: 'medium', antialias: true, grassDensity: 0.65,
      postProcessing: false, fpsLimit: 0, sensitivity: 1, invertY: false, fov: 60,
      showRuntimeStats: true,
      uiScale: 1,
      controls: { ...DEFAULT_CONTROL_BINDINGS },
    },
    fallback,
  );
  const saved = storage.getJson<Partial<Settings> | null>(KEY, null);
  const merged = { ...defaults, ...(saved ?? {}) };
  const validQuality = merged.quality === 'custom' || merged.quality in PRESETS;
  if (!validQuality) return defaults;
  const shadowQuality = merged.shadowQuality as ShadowQuality;
  const textureQuality = merged.textureQuality as TextureQuality;
  const savedControls = (merged.controls ?? {}) as Partial<ControlBindings>;
  const controls = { ...DEFAULT_CONTROL_BINDINGS };
  for (const action of Object.keys(controls) as ControlAction[]) {
    const code = savedControls[action];
    if (typeof code === 'string'
      && /^(Key[A-Z]|Digit[0-9]|Space|Tab|Escape|ShiftLeft|ShiftRight|Arrow(Up|Down|Left|Right))$/.test(code)) {
      controls[action] = code;
    }
  }
  return {
    ...merged,
    shadowQuality: ['off', 'low', 'medium', 'high'].includes(shadowQuality) ? shadowQuality : 'medium',
    textureQuality: ['low', 'medium', 'high'].includes(textureQuality) ? textureQuality : 'medium',
    grassDensity: Math.min(1, Math.max(0.2, merged.grassDensity)),
    uiScale: Math.min(1.4, Math.max(0.7, Number(merged.uiScale) || 1)),
    controls,
  };
}

export function saveSettings(storage: SafeStorage, settings: Settings): void {
  storage.setJson(KEY, settings);
}
