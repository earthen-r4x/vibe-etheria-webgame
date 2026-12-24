import { expect, test, type Page } from '@playwright/test';

/** A stand-in for Supabase auth and the `saves` table. */
async function mockSupabase(page: Page, row: { data?: unknown; revision: number }) {
  const user = { id: '00000000-0000-0000-0000-00000000000a', email: 'a@b.vn', aud: 'authenticated' };
  await page.route('https://*.supabase.co/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const json = (body: unknown) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(body),
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' },
    });
    if (request.method() === 'OPTIONS') return json({});
    if (url.pathname.startsWith('/auth/v1/token')) {
      return json({ access_token: 'test', refresh_token: 'test', token_type: 'bearer', expires_in: 3600, user });
    }
    if (url.pathname.startsWith('/auth/v1/logout')) return json({});
    if (url.pathname === '/auth/v1/user' && request.method() === 'PUT') {
      const body = request.postDataJSON() as { data: Record<string, unknown> };
      return json({ ...user, user_metadata: body.data });
    }
    if (url.pathname === '/rest/v1/saves') {
      if (request.method() === 'GET') return json(row.data ? [{ data: row.data, revision: row.revision }] : []);
      const body = request.postDataJSON() as { data: unknown; revision: number };
      row.data = body.data;
      row.revision = body.revision;
      return request.method() === 'POST' ? route.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' } }) : json([{ revision: row.revision }]);
    }
    return route.abort();
  });
}

test('sign in, save, and get the same progress back after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const row: { data?: unknown; revision: number } = { revision: 0 };
  await mockSupabase(page, row);
  await page.goto('/?test=1&cloud=1&seed=1337');

  await page.click('#btn-account');
  await page.fill('#account-form [name="email"]', 'a@b.vn');
  await page.fill('#account-form [name="password"]', 'secret123');
  await page.click('#account-form [value="in"]');
  await expect(page.locator('#account-signed')).toBeVisible();
  await expect(page.locator('#name-form input')).toHaveValue('Người chơi 000a');
  await page.fill('#name-form input', 'Hiệp Sĩ');
  await page.click('#name-form button');
  await expect(page.locator('#account-message')).toContainText('Đã đổi tên');
  await page.click('#btn-account-close');

  await page.click('#btn-start');
  await page.evaluate(() => window.teleportTo!('stick'));
  await page.keyboard.press('KeyE');
  await page.evaluate(() => window.advanceTime!(100));
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.advanceTime!(100));
  await expect.poll(() => row.revision).toBeGreaterThan(1);

  await page.reload();
  await expect(page.locator('#account-status')).toContainText('a@b.vn');
  await expect.poll(async () => JSON.parse(await page.evaluate(() => window.render_game_to_text!())).inventory.stick ?? 0)
    .toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
