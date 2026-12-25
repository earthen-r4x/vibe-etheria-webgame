import { expect, test, type Page } from '@playwright/test';

/** Stands in for Supabase and the game server. */
async function mockServer(page: Page, sent: string[], actions: string[] = []) {
  const user = { id: '00000000-0000-0000-0000-00000000000a', email: 'a@b.vn', aud: 'authenticated' };
  await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.route('https://*.supabase.co/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const json = (body: unknown) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body), headers });
    if (request.method() === 'OPTIONS') return json({});
    if (url.pathname.startsWith('/auth/v1/token')) {
      return json({ access_token: 'test', refresh_token: 'test', token_type: 'bearer', expires_in: 3600, user });
    }
    if (url.pathname === '/rest/v1/saves') {
      if (request.method() === 'GET') return json([]);
      return request.method() === 'POST' ? route.fulfill({ status: 201, headers }) : json([{ revision: 2 }]);
    }
    if (url.pathname === '/functions/v1/etheria-authoritative') {
      const body = request.postDataJSON() as { action: string; message?: string };
      const me = { user_id: user.id, name: 'Tôi', x: 0, z: 0, facing: 0, hp: 100, stamina: 100 };
      actions.push(body.action);
      if (body.action === 'chat_send') sent.push(body.message!);
      // Newest first, like the real server.
      const messages = [...sent].reverse().map((message, i) => ({ id: `m${i}`, user_id: user.id, name: 'Tôi', message, created_at: '' }))
        .concat({ id: 'first', user_id: 'b', name: 'Minh', message: 'chào <img src=x>', created_at: '' });
      const rooms = ['ccc', 'ccc', 'ngu123', 'ccc'].map((room_id, i) => ({ id: `r${i}`, room_id, status: 'open', created_at: '' }));
      return json({ ok: true, data: body.action === 'join' ? { player: me } : { players: [me], messages, rooms } });
    }
    return route.abort();
  });
}

async function signInAndPlay(page: Page) {
  await page.goto('/?test=1&cloud=1&seed=1337');
  await page.click('#btn-account');
  await page.fill('#account-form [name="email"]', 'a@b.vn');
  await page.fill('#account-form [name="password"]', 'secret123');
  await page.click('#account-form [value="in"]');
  await expect(page.locator('#account-signed')).toBeVisible();
  await page.click('#btn-account-close');
  await page.click('#btn-start');
  await page.evaluate(() => window.advanceTime!(100));
}

test('the chat bar sends without moving the character or opening panels', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sent: string[] = [];
  await mockServer(page, sent);
  await signInAndPlay(page);

  await expect(page.locator('#chat-open')).toHaveText('Nhắn cho mọi người…');
  await expect(page.locator('#chat-log li').first()).toHaveText('Minh chào <img src=x>');
  const before = await page.evaluate(() => window.render_game_to_text!());
  await page.keyboard.press('Enter');
  await page.keyboard.type('wasd i m');
  await page.evaluate(() => window.advanceTime!(500));
  const after = await page.evaluate(() => window.render_game_to_text!());
  expect(JSON.parse(after).player).toEqual(JSON.parse(before).player);
  await expect(page.locator('#screen-inventory')).toBeHidden();
  await expect(page.locator('#screen-map')).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(page.locator('#chat-log li').last()).toHaveText('Tôi wasd i m');
  expect(sent).toEqual(['wasd i m']);
  await page.screenshot({ path: 'test-results/chat-desktop.png' });
  expect(errors).toEqual([]);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 826, height: 388 }, hasTouch: true, isMobile: true });

  test('the chat bar works by touch', async ({ page }) => {
    const sent: string[] = [];
    await mockServer(page, sent);
    await signInAndPlay(page);
    await expect(page.locator('#chat-open')).toBeEnabled();
    await page.screenshot({ path: 'test-results/chat-phone.png' });
    await page.tap('#chat-open');
    await page.locator('#chat-input').fill('xin chao');
    await page.screenshot({ path: 'test-results/chat-phone-open.png' });
    await page.tap('#chat-form button[type="submit"]');
    await expect(page.locator('#chat-form')).toBeHidden();
    expect(sent).toEqual(['xin chao']);
  });
});

test('quitting to the title screen leaves the room, playing again rejoins', async ({ page }) => {
  const actions: string[] = [];
  await mockServer(page, [], actions);
  await signInAndPlay(page);
  await expect.poll(() => actions).toContain('join');
  await page.click('#btn-pause');
  await page.evaluate(() => window.advanceTime!(100));
  await page.click('#btn-quit');
  await expect.poll(() => actions).toContain('leave');
  const joins = actions.filter((a) => a === 'join').length;
  await page.click('#btn-start');
  await expect.poll(() => actions.filter((a) => a === 'join').length).toBeGreaterThan(joins);
});

test('rooms are listed once, show where you are, and can be switched', async ({ page }) => {
  const actions: string[] = [];
  await mockServer(page, [], actions);
  await signInAndPlay(page);
  await page.click('#btn-multiplayer');
  const list = page.locator('#room-list button');
  await expect(list).toHaveCount(3);
  await expect(page.locator('#room-list [aria-current] span')).toHaveText('world');
  await page.click('#room-list [data-room="ccc"]');
  await expect(page.locator('#room-list [aria-current] span')).toHaveText('ccc');
  await page.fill('#room-id', 'ccc');
  await page.click('[data-multi="room-create"]');
  await expect(page.locator('#room-id')).toHaveValue('');
  expect(actions).not.toContain('room_create');
  await page.screenshot({ path: 'test-results/rooms.png' });
});
