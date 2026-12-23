import { expect, test } from '@playwright/test';

test('Etheria boots cleanly, starts, and advances deterministically', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  await page.goto('/?test=1&seed=42');

  const canvas = page.locator('#game-stage canvas');
  await expect(canvas).toBeVisible();

  const initialState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(initialState.phase).toBe('menu');

  await page.click('#btn-start', { force: true });
  const playingState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(playingState.phase).toBe('playing');

  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => window.advanceTime?.(500));
  await page.keyboard.up('ArrowRight');

  const afterState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(afterState.tick).toBeGreaterThanOrEqual(30);
  expect(afterState.player.x).toBeGreaterThan(playingState.player.x);

  // Touch overlay stays hidden on desktop mouse/keyboard sessions
  const touchActive = await page.locator('#app').getAttribute('data-touch-active');
  expect(touchActive).toBe('false');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('deep SPA path loads the game', async ({ page }) => {
  await page.goto('/khong/ton/tai?test=1');
  await expect(page.locator('#game-stage canvas')).toBeVisible();
});

test('mobile movement joystick appears at touch position', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/?test=1&seed=42');
  await page.click('#btn-start');
  await page.evaluate(() => {
    const app = document.getElementById('app');
    if (app) app.dataset.touchActive = 'true';
  });
  await page.locator('#move-zone').dispatchEvent('pointerdown', {
    pointerId: 7,
    pointerType: 'touch',
    clientX: 130,
    clientY: 620,
    bubbles: true,
  });
  await expect(page.locator('#stick')).toHaveClass(/active/);
  const box = await page.locator('#stick').boundingBox();
  expect(box).not.toBeNull();
  expect(Math.abs((box!.x + box!.width / 2) - 130)).toBeLessThan(3);
  expect(Math.abs((box!.y + box!.height / 2) - 620)).toBeLessThan(3);
  await page.locator('#move-zone').dispatchEvent('pointerup', {
    pointerId: 7,
    pointerType: 'touch',
    bubbles: true,
  });
  await expect(page.locator('#stick')).not.toHaveClass(/active/);
  await context.close();
});

test('pause panel opens control settings and remaps interact to F', async ({ page }) => {
  await page.goto('/?test=1&seed=42');
  await page.click('#btn-start');
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', {
    code: 'Escape', key: 'Escape', bubbles: true,
  })));
  await page.evaluate(() => window.advanceTime?.(16));
  await expect(page.locator('#screen-pause')).toBeVisible();
  await page.click('#btn-settings');
  await expect(page.locator('#screen-settings')).toBeVisible();
  await expect(page.locator('#settings-form [name="resolutionScale"]')).toBeVisible();
  await expect(page.locator('#settings-form [name="textureQuality"]')).toBeVisible();
  await expect(page.locator('#settings-form [name="antialias"]')).toBeVisible();
  await expect(page.locator('#settings-form [name="showRuntimeStats"]')).toBeVisible();
  await page.click('#btn-settings-close');
  await page.click('#btn-custom-settings');
  await expect(page.locator('#screen-custom-settings')).toBeVisible();
  await expect(page.locator('#custom-settings-form [name="control-interact"]')).toBeVisible();
  await page.selectOption('#custom-settings-form [name="control-interact"]', 'KeyF');
  await expect(page.locator('#custom-settings-form [name="control-interact"]')).toHaveValue('KeyF');
  await expect(page.locator('#custom-settings-form [name="control-spell3"]')).toHaveValue('KeyE');
  await page.click('#btn-custom-settings-close');
  await page.click('#btn-resume');
  await page.evaluate(() => window.teleportTo?.('stick'));
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', {
    code: 'KeyF', key: 'f', bubbles: true,
  })));
  await page.evaluate(() => window.advanceTime?.(16));
  const state = JSON.parse(await page.evaluate(() => window.render_game_to_text!()));
  expect(state.inventory.stick).toBeGreaterThan(0);
  await page.click('#btn-multiplayer');
  await expect(page.locator('#screen-multiplayer')).toBeVisible();
  await expect(page.locator('#chat-input')).toBeVisible();
  await expect(page.locator('#party-members')).toBeVisible();
  await expect(page.locator('#guild-members')).toBeVisible();
});

test('pick up, craft an axe, hold it and chop with the left mouse button', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/?test=1&seed=1337');
  await page.click('#btn-start');

  const state = async () => JSON.parse(await page.evaluate(() => window.render_game_to_text!()));
  const advance = (ms: number) => page.evaluate((t) => window.advanceTime!(t), ms);
  for (const kind of ['stick', 'stick', 'stick', 'pebble', 'pebble', 'tuft']) {
    await page.evaluate((k) => window.teleportTo!(k), kind);
    await page.keyboard.press('KeyE');
    await advance(100);
  }

  await page.keyboard.press('KeyI');
  await page.click('[data-recipe="stone_axe"]');
  await page.click('[data-action="craft"]');
  await advance(3200);
  await page.keyboard.press('Escape');
  await expect(page.locator('#screen-inventory')).toBeHidden();

  const slot = (await state()).slots.indexOf('stone_axe');
  expect(slot).toBeGreaterThanOrEqual(0);
  expect(slot).toBeLessThan(5);
  await page.keyboard.press(`Digit${slot + 1}`);
  await page.evaluate(() => window.teleportTo!('oak'));
  await advance(50);
  await page.mouse.move(640, 300);
  await page.mouse.down();
  await advance(2500);
  await page.mouse.up();
  expect((await state()).inventory.wood).toBeGreaterThanOrEqual(12);

  await page.keyboard.press('Tab');
  await page.click('[data-spell="fireball"]');
  await expect(page.locator('#spellbar [data-cast="0"]')).toBeAttached();
  expect(errors).toEqual([]);
});
