import './style.css';
import { AudioEngine } from './core/audio';
import { EventBus } from './core/eventBus';
import { InputManager } from './core/input';
import { GameLoop } from './core/loop';
import { cloudConfig, CloudSync } from './net/cloud';
import { AuthoritativeClient } from './net/authoritative';
import { IdleGuard } from './net/idle';
import { detectQuality, loadSettings, saveSettings, fitUiScale } from './core/settings';
import { GameSimulation } from './core/simulation';
import { SafeStorage } from './core/storage';
import type { GameEvents, Settings } from './core/types';
import { installTestHooks } from './debug/testHooks';
import { createRenderer } from './renderer/renderer';
import { AccountPanel } from './ui/account';
import { HudController } from './ui/hud';

async function bootstrap(): Promise<void> {
  const stage = document.getElementById('game-stage');
  const touchRoot = document.getElementById('touch-controls');
  if (!stage || !touchRoot) throw new Error('Missing game elements in index.html');

  const params = new URLSearchParams(window.location.search);
  const rawSeed = Number(params.get('seed'));
  const seed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : 1337;

  const storage = new SafeStorage();
  const bus = new EventBus<GameEvents>();
  const audio = new AudioEngine(storage);
  const simulation = new GameSimulation({ bus, seed });
  const settings = loadSettings(storage, detectQuality({
    touch: window.matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency || 4,
  }));

  const renderer = createRenderer(settings);
  try {
    await renderer.init(stage);
  } catch (error) {
    stage.textContent = 'Thiết bị hoặc trình duyệt này không khởi tạo được WebGL2.';
    throw error;
  }

  let hud: HudController | null = null;
  const input = new InputManager({ stage, touchRoot, onTouchModeChange: (a) => hud?.setTouchActive(a) });
  // An open panel releases the mouse without pausing.
  const panels = [
    'screen-map', 'screen-inventory', 'screen-character', 'screen-multiplayer', 'screen-settings',
    'screen-custom-settings', 'screen-account',
  ].map((id) => document.getElementById(id));
  input.isPlaying = () => simulation.getSnapshot().phase === 'playing' && panels.every((p) => p?.hidden !== false);
  input.interceptEscape = () => hud?.closePanels() ?? false;
  const loop = new GameLoop({ simulation, renderer, input, startPaused: params.get('test') === '1' });
  loop.onStats = (stats) => bus.emit('runtime:stats', stats);
  const offline = params.get('test') === '1' && params.get('cloud') !== '1';
  const config = offline ? null : cloudConfig();
  const cloud = config ? new CloudSync(config, storage, simulation, () => loop.renderNow()) : null;
  const authoritative = config ? new AuthoritativeClient({ endpoint: config.serverUrl }, simulation, bus,
    (room, receive) => cloud!.openMotion(room, receive)) : null;
  bus.on('network:stats', ({ pingMs, lossPercent }) => loop.setNetworkStats(pingMs, lossPercent));
  bus.on('multiplayer:changed', ({ connected }) => loop.setServerConnected(connected));
  if (cloud) {
    cloud.onAuthChange = (token) => authoritative?.setToken(token);
    cloud.onName = (name) => authoritative?.setName(name);
  }

  let uiScale = settings.uiScale;
  const applyUiScale = (): void => {
    const scale = fitUiScale(uiScale, window.innerWidth, window.innerHeight);
    document.documentElement.style.setProperty('--ui-scale', String(scale));
  };
  window.addEventListener('resize', applyUiScale);
  const apply = (next: Settings): void => {
    input.sensitivity = next.sensitivity;
    input.invertY = next.invertY;
    loop.fpsLimit = next.fpsLimit;
    uiScale = next.uiScale;
    applyUiScale();
    input.applyControls(next.controls);
  };
  apply(settings);
  hud = new HudController({
    bus, simulation, audio, settings, authoritative,
    onPanelOpen: () => input.clear(),
    onSelect: (i) => input.pressSelect(i),
    onCast: (i) => input.pressCast(i),
    onSettings: (next) => {
      saveSettings(storage, next);
      apply(next);
      renderer.applySettings(next);
      loop.renderNow();
    },
  });

  const account = cloud ? new AccountPanel(cloud, bus) : null;

  // Only someone actually in the world is in a room.
  const kicked = document.getElementById('kick-notice')!;
  authoritative?.setPresent(false);
  bus.on('phase:changed', (phase) => {
    authoritative?.setPresent(phase !== 'menu');
    if (phase === 'playing') kicked.hidden = true;
  });
  window.addEventListener('pagehide', () => authoritative?.setPresent(false));
  // A page restored from the back/forward cache carries on where it was.
  window.addEventListener('pageshow', () => authoritative?.setPresent(simulation.getSnapshot().phase !== 'menu'));
  const idle = new IdleGuard(() => {
    simulation.quitToMenu();
    kicked.hidden = false;
  }, () => !!authoritative?.connected);
  for (const type of ['keydown', 'pointerdown', 'pointermove', 'wheel']) {
    window.addEventListener(type, () => idle.activity(), { capture: true, passive: true });
  }
  window.setInterval(() => idle.check(), 5000);

  installTestHooks({ simulation, loop, renderer });
  loop.start();

  const onResize = (): void => {
    renderer.resize(stage.clientWidth || window.innerWidth, stage.clientHeight || window.innerHeight);
    loop.renderNow();
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('beforeunload', () => {
    window.removeEventListener('resize', onResize);
    loop.dispose();
    renderer.dispose();
    input.dispose();
    hud?.dispose();
    account?.dispose();
    authoritative?.dispose();
    audio.dispose();
    bus.clear();
  }, { once: true });
}

void bootstrap();
