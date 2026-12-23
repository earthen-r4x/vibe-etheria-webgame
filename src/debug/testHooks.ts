import type { GameLoop } from '../core/loop';
import type { GameSimulation } from '../core/simulation';
import type { IRenderer } from '../core/types';

declare global {
  interface Window {
    advanceTime?: (ms: number) => void;
    render_game_to_text?: () => string;
    resetGame?: (seed?: number) => void;
    teleportTo?: (kind: string) => boolean;
  }
}

export function shouldEnableTestHooks(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('test') === '1';
}

/**
 * Exposes deterministic advanceTime(ms) and render_game_to_text() hooks for automated
 * Playwright / Chrome DevTools MCP playtesting in dev and ?test=1 builds.
 */
export function installTestHooks(options: {
  simulation: GameSimulation;
  loop: GameLoop;
  renderer: IRenderer;
}): void {
  if (typeof window === 'undefined' || !shouldEnableTestHooks()) return;

  const { simulation, loop, renderer } = options;

  window.advanceTime = (ms: number): void => {
    loop.stepManual(ms);
  };

  window.resetGame = (seed?: number): void => {
    simulation.reset(seed);
    loop.renderNow();
  };

  // Cheat hooks exist only in explicit test mode.
  if (new URLSearchParams(window.location.search).get('test') === '1') {
    window.teleportTo = (kind: string): boolean => {
      const moved = simulation.teleportTo(kind);
      loop.renderNow();
      return moved;
    };
  }

  window.render_game_to_text = (): string => {
    const s = simulation.getSnapshot();
    const round = (v: number): number => Math.round(v * 100) / 100;
    return JSON.stringify({
      engine: renderer.engineName,
      phase: s.phase,
      seed: s.seed,
      tick: s.tick,
      timeOfDay: round(s.timeOfDay),
      player: {
        x: round(s.player.x),
        y: round(s.player.y),
        z: round(s.player.z),
        hp: s.player.hp,
        stamina: Math.round(s.player.stamina),
        motion: s.player.motion,
      },
      survival: s.survival,
      inventory: s.inventory,
      slots: s.slots.map((x) => x?.id ?? null),
      equipment: s.equipment,
      level: s.progression.level,
      points: s.progression.points,
      sitting: s.sitting,
      creatures: s.creatures.filter((c) => Math.hypot(c.x - s.player.x, c.z - s.player.z) < 20)
        .map((c) => ({ kind: c.kind, state: c.state, hp: Math.ceil(c.hp) })),
      prompt: s.prompt,
      structures: s.structures.map((b) => b.kind),
      propsCount: simulation.props.props.length,
    });
  };
}
