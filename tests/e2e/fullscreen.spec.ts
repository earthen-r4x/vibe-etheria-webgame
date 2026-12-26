import { expect, test } from '@playwright/test';

test('the settings switch turns full screen on and off, and follows the browser', async ({ page }) => {
  await page.goto('/?test=1&seed=1337');
  await page.click('#btn-menu-settings');
  const box = page.locator('[name="fullscreen"]');
  const full = () => page.evaluate(() => !!document.fullscreenElement);
  await expect(box).not.toBeChecked();
  await box.check();
  await expect.poll(full).toBe(true);
  await box.uncheck();
  await expect.poll(full).toBe(false);
  // Leaving by Esc or the browser's own button is reflected too.
  await box.check();
  await expect.poll(full).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(box).not.toBeChecked();
});
