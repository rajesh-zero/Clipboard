import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { createMockPool } from './helpers/mockPool.js';

function createCookieJarClient(baseUrl) {
  const cookies = new Map();

  function updateCookies(res) {
    const setCookies = res.headers.getSetCookie?.() || [];
    for (const raw of setCookies) {
      const [pair] = raw.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) continue;
      const name = pair.slice(0, eqIdx).trim();
      const val = pair.slice(eqIdx + 1).trim();
      if (!val || raw.toLowerCase().includes('max-age=0')) {
        cookies.delete(name);
      } else {
        cookies.set(name, val);
      }
    }
  }

  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    const cookieHeader = Array.from(cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');

    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    updateCookies(res);
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await res.json()
      : await res.text();

    return { status: res.status, headers: res.headers, data };
  }

  return { request, cookies };
}

describe('Easyclip API integration', () => {
  let server;
  let baseUrl;
  let pool;

  const mockArticleParser = {
    async parseFromUrl(url) {
      return {
        title: 'Parsed Example Article',
        content: `Extracted readable text from ${url}`,
        sourceUrl: url,
        metadata: {
          siteName: 'example.com',
          byline: 'Test Author',
          excerpt: 'Extracted readable text',
          wordCount: 6,
          readingMinutes: 1,
        },
      };
    },
  };

  before(async () => {
    pool = createMockPool();
    const config = loadConfig({
      NODE_ENV: 'test',
      COOKIE_SECURE: 'false',
      ALLOW_REGISTRATION: 'true',
      JWT_SECRET: 'test_secret_key_for_easyclip_integration_123456',
    });

    const app = createApp({
      config,
      pool,
      articleParserService: mockArticleParser,
      clientDistPath: '/nonexistent-dist-path',
    });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('serves health check and HTTP-safe localhost helmet headers', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.database, 'connected');

    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /script-src 'self'/);
    assert.equal(csp.includes('upgrade-insecure-requests'), false);
    assert.equal(res.headers.get('strict-transport-security'), null);
  });

  it('auto-registers new email + 6-digit code, sets httpOnly cookie, and logs back in', async () => {
    const client = createCookieJarClient(baseUrl);

    const cfg = await client.request('/api/auth/config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.allowRegistration, true);

    const badCode = await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'alice@example.com', passcode: '123' },
    });
    assert.equal(badCode.status, 400);

    const created = await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'alice@example.com', passcode: '123456' },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.isNewUser, true);
    assert.equal(created.data.user.email, 'alice@example.com');
    assert.equal(created.data.user.showComposerByDefault, false);

    // Update default composer visibility preference
    const prefRes = await client.request('/api/auth/preferences', {
      method: 'PATCH',
      body: { showComposerByDefault: true },
    });
    assert.equal(prefRes.status, 200);
    assert.equal(prefRes.data.user.showComposerByDefault, true);
    assert.equal('token' in created.data, false);
    assert.equal('sessionToken' in created.data, false);
    assert.ok(client.cookies.get('easyclip_session'));

    // Wrong passcode rejected
    const wrong = await createCookieJarClient(baseUrl).request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'alice@example.com', passcode: '999999' },
    });
    assert.equal(wrong.status, 401);

    // Logout and log back in with existing credentials
    await client.request('/api/auth/logout', { method: 'POST' });
    const returned = await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'alice@example.com', passcode: '123456' },
    });
    assert.equal(returned.status, 200);
    assert.equal(returned.data.isNewUser, false);
  });

  it('supports multiple lists, text clips, article link parsing, and CSV sanitization', async () => {
    const client = createCookieJarClient(baseUrl);
    await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'bob@example.com', passcode: '654321' },
    });

    const listsRes = await client.request('/api/lists');
    assert.equal(listsRes.status, 200);
    assert.equal(listsRes.data.lists.length, 1);
    assert.equal(listsRes.data.lists[0].name, 'Quick Clips');

    const newListRes = await client.request('/api/lists', {
      method: 'POST',
      body: { name: 'Reading List', color: 'emerald' },
    });
    assert.equal(newListRes.status, 201);
    const readingListId = newListRes.data.list.id;

    // Save formula-like text clip
    const clipRes = await client.request('/api/clips', {
      method: 'POST',
      body: {
        listId: readingListId,
        title: 'Formula Test',
        content: '=HYPERLINK("http://evil")',
      },
    });
    assert.equal(clipRes.status, 201);

    // Save auto-parsed article link clip
    const articleRes = await client.request('/api/clips', {
      method: 'POST',
      body: {
        listId: readingListId,
        content: 'https://example.com/deep-dive',
        autoParseLink: true,
      },
    });
    assert.equal(articleRes.status, 201);
    assert.equal(articleRes.data.clip.clipType, 'link');
    assert.equal(articleRes.data.clip.title, 'Parsed Example Article');

    // CSV export neutralizes leading '='
    const csvRes = await client.request(`/api/clips/export.csv?listId=${readingListId}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.data, /"'=HYPERLINK/);

    // User isolation check: second user cannot access Bob's list or clips
    const eve = createCookieJarClient(baseUrl);
    await eve.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'eve@example.com', passcode: '111222' },
    });
    const eveForbiddenClip = await eve.request(`/api/clips/${clipRes.data.clip.id}`, {
      method: 'DELETE',
    });
    assert.equal(eveForbiddenClip.status, 404);
  });

  it('uploads, serves from MySQL with ETag/304 + user isolation, rejects fake images, and cleans up on delete', async () => {
    const client = createCookieJarClient(baseUrl);
    await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'imguser@example.com', passcode: '112233' },
    });

    const cookieHeader = Array.from(client.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');

    // Reject fake SVG/HTML payload
    const badForm = new FormData();
    badForm.append('image', new Blob(['<svg></svg>'], { type: 'image/svg+xml' }), 'xss.svg');
    const badRes = await fetch(`${baseUrl}/api/clips/image`, {
      method: 'POST',
      headers: { Cookie: cookieHeader },
      body: badForm,
    });
    assert.equal(badRes.status, 400);

    // Upload valid 1x1 PNG
    const validPng = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const form = new FormData();
    form.append('image', new Blob([validPng], { type: 'image/png' }), 'pixel.png');
    form.append('title', 'Screenshot');
    form.append('content', 'Test caption');

    const uploadRes = await fetch(`${baseUrl}/api/clips/image`, {
      method: 'POST',
      headers: { Cookie: cookieHeader },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const uploadBody = await uploadRes.json();
    assert.equal(uploadBody.clip.clipType, 'image');
    assert.equal(uploadBody.clip.mediaMime, 'image/png');
    const clipId = uploadBody.clip.id;

    // Owner can fetch image and receives ETag
    const fetchImg = await fetch(`${baseUrl}/api/clips/${clipId}/image`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(fetchImg.status, 200);
    assert.equal(fetchImg.headers.get('content-type'), 'image/png');
    const etag = fetchImg.headers.get('etag');
    assert.ok(etag);
    const downloadedBytes = Buffer.from(await fetchImg.arrayBuffer());
    assert.equal(Buffer.compare(downloadedBytes, validPng), 0);

    // Conditional request with matching ETag returns 304 Not Modified
    const cachedImg = await fetch(`${baseUrl}/api/clips/${clipId}/image`, {
      headers: { Cookie: cookieHeader, 'If-None-Match': etag },
    });
    assert.equal(cachedImg.status, 304);

    // Another user cannot fetch image
    const intruder = createCookieJarClient(baseUrl);
    await intruder.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'intruder@example.com', passcode: '445566' },
    });
    const intruderRes = await intruder.request(`/api/clips/${clipId}/image`);
    assert.equal(intruderRes.status, 404);

    // Deleting clip removes media record too
    const delRes = await client.request(`/api/clips/${clipId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    const afterDelete = await fetch(`${baseUrl}/api/clips/${clipId}/image`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(afterDelete.status, 404);
  });

  it('paginates clips with configurable page size (20, 50, 100) and accurate totals', async () => {
    const client = createCookieJarClient(baseUrl);
    await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'pager@example.com', passcode: '778899' },
    });

    for (let i = 1; i <= 25; i += 1) {
      const res = await client.request('/api/clips', {
        method: 'POST',
        body: { content: `Item ${i}`, isPinned: i === 25 },
      });
      assert.equal(res.status, 201);
    }

    const listsRes = await client.request('/api/lists');
    assert.equal(listsRes.status, 200);
    assert.equal(listsRes.data.pinnedCount, 1);

    const page1 = await client.request('/api/clips?page=1&limit=20');
    assert.equal(page1.status, 200);
    assert.equal(page1.data.clips.length, 20);
    assert.deepEqual(page1.data.pagination, {
      page: 1,
      pageSize: 20,
      total: 25,
      totalPages: 2,
    });

    const page2 = await client.request('/api/clips?page=2&limit=20');
    assert.equal(page2.status, 200);
    assert.equal(page2.data.clips.length, 5);
    assert.equal(page2.data.pagination.page, 2);

    const page50 = await client.request('/api/clips?page=1&limit=50');
    assert.equal(page50.status, 200);
    assert.equal(page50.data.clips.length, 25);
    assert.equal(page50.data.pagination.totalPages, 1);
  });

  it('supports revocable API keys and blocks API keys from passcode/key management (403)', async () => {
    const client = createCookieJarClient(baseUrl);
    await client.request('/api/auth/continue', {
      method: 'POST',
      body: { email: 'apiuser@example.com', passcode: '246810' },
    });

    const tokenCreate = await client.request('/api/tokens', {
      method: 'POST',
      body: { name: 'iOS Shortcut' },
    });
    assert.equal(tokenCreate.status, 201);
    const rawToken = tokenCreate.data.token.rawToken;
    const tokenId = tokenCreate.data.token.id;

    // Use API key without cookies
    const apiClient = createCookieJarClient(baseUrl);
    const apiClip = await apiClient.request('/api/clips', {
      method: 'POST',
      headers: { Authorization: `Bearer ${rawToken}` },
      body: { content: 'Clipped via API key' },
    });
    assert.equal(apiClip.status, 201);

    // Blocked from session-only endpoints
    const changePassRes = await apiClient.request('/api/auth/passcode', {
      method: 'PUT',
      headers: { 'X-API-Key': rawToken },
      body: { currentPasscode: '246810', newPasscode: '135790' },
    });
    assert.equal(changePassRes.status, 403);

    const listTokensRes = await apiClient.request('/api/tokens', {
      headers: { 'X-API-Key': rawToken },
    });
    assert.equal(listTokensRes.status, 403);

    // Revoke via interactive session
    const revokeRes = await client.request(`/api/tokens/${tokenId}`, {
      method: 'DELETE',
    });
    assert.equal(revokeRes.status, 200);

    // Revoked key is rejected
    const rejected = await apiClient.request('/api/clips', {
      headers: { Authorization: `Bearer ${rawToken}` },
    });
    assert.equal(rejected.status, 401);
  });

  it('enforces registration guard and strict auth rate limiting (15 failed attempts / 15m)', async () => {
    const closedConfig = loadConfig({
      NODE_ENV: 'test',
      COOKIE_SECURE: 'false',
      ALLOW_REGISTRATION: 'false',
      JWT_SECRET: 'test_secret_key_for_easyclip_integration_123456',
    });
    const closedApp = createApp({
      config: closedConfig,
      pool: createMockPool(),
      articleParserService: mockArticleParser,
      clientDistPath: '/nonexistent-dist-path',
    });

    const closedServer = await new Promise((resolve) => {
      const s = closedApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    const closedUrl = `http://127.0.0.1:${closedServer.address().port}`;

    try {
      const cfg = await fetch(`${closedUrl}/api/auth/config`).then((r) => r.json());
      assert.equal(cfg.allowRegistration, false);

      const blockedReg = await fetch(`${closedUrl}/api/auth/continue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'new@example.com', passcode: '123456' }),
      });
      assert.equal(blockedReg.status, 403);

      // Trigger 14 more failed login attempts (15 total failed auth requests including the 403 above)
      for (let i = 0; i < 14; i += 1) {
        const res = await fetch(`${closedUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nobody@example.com', passcode: '000000' }),
        });
        assert.equal(res.status, 401);
      }

      // 16th attempt is rate-limited
      const limited = await fetch(`${closedUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', passcode: '000000' }),
      });
      assert.equal(limited.status, 429);
    } finally {
      await new Promise((resolve) => closedServer.close(resolve));
    }
  });
});
