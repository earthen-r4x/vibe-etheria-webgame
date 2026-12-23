import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 826, height: 388 }, hasTouch: true, isMobile: true });

test('the joystick area does not swallow taps on the first hotbar slots', async ({ page }) => {
  await page.goto('/?test=1&seed=42');
  await page.tap('#btn-start');
  await page.evaluate(() => window.advanceTime!(100));
  for (const index of [1, 0]) {
    const slot = page.locator('#hotbar .slot').nth(index);
    // A real tap: Playwright fails here if anything else is on top of the slot.
    await slot.tap();
    await page.evaluate(() => window.advanceTime!(50));
    await expect(slot).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#stick')).not.toHaveClass(/active/);
  }
  // The empty left side of the screen still brings up the joystick.
  const onZone = await page.evaluate(() => document.elementFromPoint(100, 250)?.id);
  expect(onZone).toBe('move-zone');
});
