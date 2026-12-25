import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 826, height: 388 }, hasTouch: true, isMobile: true });

// This phone is 388 px tall, so enlarging stops at 388 / 340.
for (const [scale, shown] of [['0.7', 0.7], ['1.4', 388 / 340]] as const) {
  test(`interface size ${scale} applies, is remembered and keeps controls usable`, async ({ page }) => {
    await page.goto('/?test=1&seed=1337');
    await page.click('#btn-menu-settings');
    await page.locator('[name="uiScale"]').fill(scale);
    await expect(page.locator('#ui-scale-value')).toHaveText(`${Math.round(Number(scale) * 100)}%`);
    const card = (await page.locator('#screen-settings').boundingBox())!;
    expect(card.y).toBeGreaterThanOrEqual(0);
    expect(card.y + card.height).toBeLessThanOrEqual(388);
    await page.reload();
    await page.click('#btn-start');

    const slot = page.locator('#hotbar .slot').first();
    expect((await slot.boundingBox())!.width).toBeCloseTo(42 * shown, 0);
    await slot.tap();
    await expect(slot).toHaveAttribute('aria-pressed', 'true');

    // No touch button may cover the hotbar.
    const boxes = async (selector: string) => Promise.all((await page.locator(selector).all()).map((l) => l.boundingBox()));
    for (const a of await boxes('#hotbar .slot')) {
      for (const b of await boxes('.touch-buttons button')) {
        expect(a!.x < b!.x + b!.width && b!.x < a!.x + a!.width && a!.y < b!.y + b!.height && b!.y < a!.y + a!.height).toBe(false);
      }
    }

    // The joystick appears centred under the finger.
    await page.locator('#move-zone').dispatchEvent('pointerdown', { pointerId: 9, pointerType: 'touch', clientX: 150, clientY: 250 });
    const stick = (await page.locator('#stick').boundingBox())!;
    expect(stick.x + stick.width / 2).toBeCloseTo(150, 0);
    expect(stick.y + stick.height / 2).toBeCloseTo(250, 0);
    await page.locator('#move-zone').dispatchEvent('pointerup', { pointerId: 9, pointerType: 'touch' });
    await page.screenshot({ path: `test-results/ui-scale-${scale}.png` });
  });
}
