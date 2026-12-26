import { expect, test, type Page } from '@playwright/test';

const user = { id: '00000000-0000-0000-0000-00000000000a', email: 'a@b.co', aud: 'authenticated' };
const session = {
  access_token: 'token', refresh_token: 'r', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, user,
};

async function mockServer(page: Page, asked: Record<string, unknown>[]) {
  let names = ['nha', 'khach'];
  await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://*.supabase.co/**', (route) => {
    const url = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers });
    if (route.request().method() === 'OPTIONS') return json({});
    if (url.pathname.startsWith('/auth/v1/token')) return json(session);
    if (url.pathname.startsWith('/functions/v1/')) {
      const body = route.request().postDataJSON() as { action: string; room_id: string; new_room_id: string };
      asked.push(body);
      if (body.action === 'room_delete') names = names.filter((n) => n !== body.room_id);
      if (body.action === 'room_rename') names = names.map((n) => (n === body.room_id ? body.new_room_id : n));
      // Only "nha" (under whatever name) belongs to us.
      const rooms = names.map((room_id) => ({ id: room_id, room_id, status: 'open', created_at: '', mine: room_id !== 'khach' }));
      const me = { user_id: user.id, x: 0, z: 0, hp: 100, name: 'A' };
      return json({ ok: true, data: { player: me, players: [me], rooms, entities: [], messages: [] } });
    }
    return json([]);
  });
}

test('the owner can rename and delete a room', async ({ page }) => {
  const asked: Record<string, unknown>[] = [];
  await mockServer(page, asked);
  await page.goto('/?test=1&cloud=1&seed=1337');
  await page.click('#btn-account');
  await page.fill('#account-form [name="email"]', 'a@b.co');
  await page.fill('#account-form [name="password"]', 'secret123');
  await page.click('#account-form [value="in"]');
  await expect(page.locator('#account-signed')).toBeVisible();
  await page.click('#btn-account-close');
  await page.click('#btn-start');
  await page.evaluate(() => window.advanceTime!(100));
  await page.click('#btn-multiplayer');

  // No buttons for the shared world or for someone else's room.
  await expect(page.locator('#room-list [data-rename]')).toHaveCount(1);
  page.once('dialog', (dialog) => void dialog.accept('lau dai'));
  await page.click('#room-list [data-rename="nha"]');
  await expect(page.locator('#room-list [data-room="lau dai"]')).toBeVisible();

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.click('#room-list [data-delete="lau dai"]');
  expect(asked.some((a) => a.action === 'room_delete')).toBe(false);
  page.once('dialog', (dialog) => void dialog.accept());
  await page.click('#room-list [data-delete="lau dai"]');
  await expect(page.locator('#room-list [data-room="lau dai"]')).toHaveCount(0);
  await expect(page.locator('#room-list [data-room="khach"]')).toBeVisible();
});
