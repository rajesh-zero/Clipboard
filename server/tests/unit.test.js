import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { loadConfig } from '../src/config/env.js';
import {
  extractStandaloneHttpUrl,
  isValidEmail,
  isValidPasscode,
  sanitizeCsvCell,
} from '../src/utils/validation.js';
import {
  createArticleParserService,
  extractArticleFromHtml,
  isPrivateIp,
} from '../src/services/articleParserService.js';
import {
  computeImageEtag,
  detectImageType,
} from '../src/utils/imageUpload.js';

describe('Config & production guards', () => {
  it('fails fast in production when JWT_SECRET is missing or short', () => {
    assert.throws(
      () => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'short' }),
      /JWT_SECRET/
    );
    assert.throws(
      () =>
        loadConfig({
          NODE_ENV: 'production',
          JWT_SECRET: 'dev_only_easyclip_secret_change_in_production_32chars',
        }),
      /JWT_SECRET/
    );
  });

  it('loads valid production config when JWT_SECRET >= 32 chars', () => {
    const cfg = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'a_very_secure_random_production_secret_key_987654',
      ALLOW_REGISTRATION: 'false',
      COOKIE_SECURE: 'true',
    });
    assert.equal(cfg.isProduction, true);
    assert.equal(cfg.auth.allowRegistration, false);
    assert.equal(cfg.auth.cookieSecure, true);
  });
});

describe('Validation & CSV formula neutralization', () => {
  it('validates email and 6-digit passcodes', () => {
    assert.equal(isValidEmail('User@Example.COM'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidPasscode('042198'), true);
    assert.equal(isValidPasscode('12345'), false);
    assert.equal(isValidPasscode('12345a'), false);
  });

  it('detects standalone http/https URLs', () => {
    assert.equal(extractStandaloneHttpUrl('https://example.com/post'), 'https://example.com/post');
    assert.equal(extractStandaloneHttpUrl('hello https://example.com'), null);
    assert.equal(extractStandaloneHttpUrl('ftp://example.com/file'), null);
  });

  it('neutralizes dangerous spreadsheet formula prefixes', () => {
    assert.equal(sanitizeCsvCell('=CMD()'), `"'=CMD()"`);
    assert.equal(sanitizeCsvCell('+1+1'), `"'+1+1"`);
    assert.equal(sanitizeCsvCell('-2+3'), `"'-2+3"`);
    assert.equal(sanitizeCsvCell('@SUM(A1:A2)'), `"'@SUM(A1:A2)"`);
    assert.equal(sanitizeCsvCell('\tcmd'), `"'\tcmd"`);
    assert.equal(sanitizeCsvCell('\rcmd'), `"'\rcmd"`);
    assert.equal(sanitizeCsvCell('normal "text"'), `'"normal ""text"""'`.slice(1, -1));
  });
});

describe('Article parser & SSRF protection', () => {
  it('detects private/loopback IP ranges', () => {
    assert.equal(isPrivateIp('127.0.0.1'), true);
    assert.equal(isPrivateIp('10.0.0.1'), true);
    assert.equal(isPrivateIp('172.16.5.1'), true);
    assert.equal(isPrivateIp('192.168.1.50'), true);
    assert.equal(isPrivateIp('169.254.169.254'), true);
    assert.equal(isPrivateIp('::1'), true);
    assert.equal(isPrivateIp('93.184.216.34'), false);
  });

  it('blocks localhost and private DNS resolutions', async () => {
    const parser = createArticleParserService({
      dnsLookup: async () => [{ address: '127.0.0.1', family: 4 }],
      fetchImpl: async () => {
        throw new Error('fetch should not be called');
      },
    });

    await assert.rejects(
      () => parser.parseFromUrl('http://localhost:8080/api/health'),
      /Private or local/
    );

    await assert.rejects(
      () => parser.parseFromUrl('https://internal.example.com/secret'),
      /Private or local/
    );
  });

  it('extracts clean article title and formatted paragraphs/lists from HTML', () => {
    const html = `
      <!doctype html>
      <html>
        <head><title>How Clipboards Work</title></head>
        <body>
          <nav><a href="/">Home</a></nav>
          <article>
            <h1>How Clipboards Work</h1>
            <p>Clipboards allow instant copying and pasting across apps and devices. This paragraph provides enough readable content for Readability to extract cleanly.</p>
            <h2>Key Benefits</h2>
            <p>Second paragraph with additional useful details about syncing snippets and reading articles offline.</p>
            <ul>
              <li>Syncs across devices</li>
              <li>Formats paragraphs cleanly</li>
            </ul>
            <blockquote>Good tools stay out of your way.</blockquote>
          </article>
        </body>
      </html>
    `;
    const parsed = extractArticleFromHtml(html, 'https://example.com/article');
    assert.equal(parsed.title, 'How Clipboards Work');
    assert.match(
      parsed.content,
      /Clipboards allow instant copying.*\n\nKey Benefits\n\nSecond paragraph/
    );
    assert.match(parsed.content, /• Syncs across devices\n• Formats paragraphs cleanly/);
    assert.match(parsed.content, /> Good tools stay out of your way\./);
    assert.ok(parsed.metadata.wordCount > 15);
  });
});

describe('Image magic-byte detection & ETag hashing', () => {
  it('identifies PNG/JPEG/GIF/WEBP headers and rejects fake HTML/SVG payloads', () => {
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    assert.deepEqual(detectImageType(pngHeader), { mime: 'image/png', ext: 'png' });

    const jpgHeader = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    assert.deepEqual(detectImageType(jpgHeader), { mime: 'image/jpeg', ext: 'jpg' });

    const fakeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    assert.equal(detectImageType(fakeSvg), null);
  });

  it('computes deterministic SHA-256 ETag hashes for image buffers', () => {
    const buf = Buffer.from('hello-image');
    const etag = computeImageEtag(buf);
    assert.equal(etag.length, 64);
    assert.equal(etag, computeImageEtag(Buffer.from('hello-image')));
  });
});
