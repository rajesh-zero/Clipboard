import dns from 'node:dns/promises';
import net from 'node:net';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import { BadRequestError, UnprocessableError } from '../utils/errors.js';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
]);

function isPrivateIPv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIPv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIPv4(normalized.slice(7));
  }
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true;
  }
  if (normalized.startsWith('ff')) return true;
  return false;
}

export function isPrivateIp(ip) {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) return isPrivateIPv4(ip);
  if (ipVersion === 6) return isPrivateIPv6(ip);
  return true;
}

async function assertSafePublicUrl(rawUrl, dnsLookup = dns.lookup) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestError('Please enter a valid http:// or https:// URL.', 'INVALID_URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestError('Only http:// and https:// links can be parsed.', 'INVALID_URL');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new BadRequestError('Private or local network addresses cannot be fetched.', 'BLOCKED_URL');
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new BadRequestError('Private or local network addresses cannot be fetched.', 'BLOCKED_URL');
    }
    return parsed.toString();
  }

  let records;
  try {
    records = await dnsLookup(hostname, { all: true });
  } catch {
    throw new UnprocessableError('Could not resolve that website address.', 'DNS_FAILED');
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new UnprocessableError('Could not resolve that website address.', 'DNS_FAILED');
  }

  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new BadRequestError('Private or local network addresses cannot be fetched.', 'BLOCKED_URL');
    }
  }

  return parsed.toString();
}

function normalizeArticleText(text) {
  return String(text ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'TEMPLATE']);
const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
const BLOCK_CONTAINER_TAGS = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'MAIN',
  'ASIDE',
  'FIGURE',
  'FIGCAPTION',
  'ADDRESS',
  'DETAILS',
  'SUMMARY',
]);

export function htmlToFormattedText(htmlFragment, articleTitle = '') {
  const { document } = parseHTML(
    `<!doctype html><html><body>${htmlFragment || ''}</body></html>`
  );
  const root = document.body || document.documentElement;
  if (!root) return '';

  const normalizedTitle = articleTitle.trim().toLowerCase();
  let skippedDuplicateTitle = false;

  function renderChildren(node, inPre = false, listContext = null) {
    let out = '';
    for (const child of node.childNodes || []) {
      out += renderNode(child, inPre, listContext);
    }
    return out;
  }

  function renderNode(node, inPre = false, listContext = null) {
    if (!node) return '';

    if (node.nodeType === 3) {
      const raw = node.nodeValue || '';
      if (inPre) return raw;
      return raw.replace(/[ \t\r\n\u00a0]+/g, ' ');
    }

    if (node.nodeType !== 1) return '';

    const tag = (node.tagName || '').toUpperCase();
    if (SKIP_TAGS.has(tag)) return '';

    if (tag === 'BR') return '\n';
    if (tag === 'HR') return '\n\n---\n\n';

    if (tag === 'PRE') {
      const codeText = (node.textContent || '').replace(/\r\n/g, '\n').trim();
      return codeText ? `\n\n${codeText}\n\n` : '';
    }

    if (HEADING_TAGS.has(tag)) {
      const headingText = normalizeArticleText(renderChildren(node, false));
      if (!headingText) return '';
      if (!skippedDuplicateTitle && normalizedTitle && headingText.toLowerCase() === normalizedTitle) {
        skippedDuplicateTitle = true;
        return '';
      }
      return `\n\n${headingText}\n\n`;
    }

    if (tag === 'BLOCKQUOTE') {
      const quoteText = normalizeArticleText(renderChildren(node, false));
      if (!quoteText) return '';
      const quoted = quoteText
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
      return `\n\n${quoted}\n\n`;
    }

    if (tag === 'UL' || tag === 'OL') {
      const ctx = { ordered: tag === 'OL', index: 0 };
      const inner = renderChildren(node, false, ctx).trim();
      return inner ? `\n\n${inner}\n\n` : '';
    }

    if (tag === 'LI') {
      const itemText = normalizeArticleText(renderChildren(node, false));
      if (!itemText) return '';
      if (listContext?.ordered) {
        listContext.index += 1;
        return `\n${listContext.index}. ${itemText}`;
      }
      return `\n• ${itemText}`;
    }

    if (tag === 'TR') {
      const cells = [];
      for (const cell of node.children || []) {
        const cellTag = (cell.tagName || '').toUpperCase();
        if (cellTag === 'TD' || cellTag === 'TH') {
          const text = normalizeArticleText(renderChildren(cell, false));
          if (text) cells.push(text);
        }
      }
      return cells.length ? `\n${cells.join(' | ')}\n` : '';
    }

    if (BLOCK_CONTAINER_TAGS.has(tag)) {
      const inner = renderChildren(node, inPre);
      const trimmed = inner.trim();
      return trimmed ? `\n\n${trimmed}\n\n` : '';
    }

    return renderChildren(node, inPre, listContext);
  }

  return normalizeArticleText(renderNode(root));
}

async function readResponseWithLimit(response, maxBytes) {
  if (!response.body) {
    return '';
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw new UnprocessableError(
        'The target page is too large to parse automatically.',
        'ARTICLE_TOO_LARGE'
      );
    }
    chunks.push(value);
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

export function extractArticleFromHtml(html, sourceUrl) {
  const { document } = parseHTML(html);

  const pageTitle = document.querySelector('title')?.textContent?.trim() || '';
  const metaDescription =
    document.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ||
    document.querySelector('meta[property="og:description"]')?.getAttribute('content')?.trim() ||
    '';

  const reader = new Readability(document);
  const parsed = reader.parse();

  if (parsed) {
    const resolvedTitle = (parsed.title || pageTitle || sourceUrl).trim().slice(0, 500);
    const formattedContent = parsed.content
      ? htmlToFormattedText(parsed.content, resolvedTitle)
      : normalizeArticleText(parsed.textContent);

    if (formattedContent.length >= 40) {
      const words = formattedContent.split(/\s+/).filter(Boolean).length;
      return {
        title: resolvedTitle,
        content: formattedContent,
        sourceUrl,
        metadata: {
          siteName: parsed.siteName || new URL(sourceUrl).hostname,
          byline: parsed.byline || null,
          excerpt: (parsed.excerpt || metaDescription || '').slice(0, 280),
          wordCount: words,
          readingMinutes: Math.max(1, Math.round(words / 220)),
        },
      };
    }
  }

  // Fallback for minimalist pages without semantic article wrappers
  const fallbackBody = document.body?.innerHTML
    ? htmlToFormattedText(document.body.innerHTML, pageTitle)
    : '';
  const fallbackText = fallbackBody || normalizeArticleText(metaDescription);
  if (fallbackText.length < 20) {
    throw new UnprocessableError(
      'Could not extract readable article text from this page (it may require JavaScript or login).',
      'ARTICLE_EMPTY'
    );
  }

  const words = fallbackText.split(/\s+/).filter(Boolean).length;
  return {
    title: (pageTitle || new URL(sourceUrl).hostname).trim().slice(0, 500),
    content: fallbackText,
    sourceUrl,
    metadata: {
      siteName: new URL(sourceUrl).hostname,
      byline: null,
      excerpt: metaDescription.slice(0, 280),
      wordCount: words,
      readingMinutes: Math.max(1, Math.round(words / 220)),
    },
  };
}

export function createArticleParserService({
  timeoutMs = 10000,
  maxBytes = 2 * 1024 * 1024,
  fetchImpl = fetch,
  dnsLookup = dns.lookup,
} = {}) {
  async function parseFromUrl(rawUrl) {
    let currentUrl = await assertSafePublicUrl(rawUrl, dnsLookup);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      let response;
      for (let hop = 0; hop < 5; hop += 1) {
        response = await fetchImpl(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (compatible; EasyclipArticleBot/1.0; +https://easyclip.local)',
            Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location');
          if (!location) break;
          const nextUrl = new URL(location, currentUrl).toString();
          currentUrl = await assertSafePublicUrl(nextUrl, dnsLookup);
          continue;
        }
        break;
      }

      if (!response || !response.ok) {
        const status = response ? response.status : 0;
        throw new UnprocessableError(
          `Could not fetch article (site responded with status ${status}).`,
          'ARTICLE_FETCH_FAILED'
        );
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (
        contentType &&
        !contentType.includes('text/html') &&
        !contentType.includes('application/xhtml+xml') &&
        !contentType.includes('text/plain')
      ) {
        throw new UnprocessableError(
          'Only web articles and plain text links can be parsed right now.',
          'UNSUPPORTED_CONTENT_TYPE'
        );
      }

      const body = await readResponseWithLimit(response, maxBytes);

      if (contentType.includes('text/plain')) {
        const cleanText = normalizeArticleText(body);
        if (!cleanText) {
          throw new UnprocessableError('The linked text file is empty.', 'ARTICLE_EMPTY');
        }
        const words = cleanText.split(/\s+/).filter(Boolean).length;
        return {
          title: new URL(currentUrl).pathname.split('/').pop() || new URL(currentUrl).hostname,
          content: cleanText,
          sourceUrl: currentUrl,
          metadata: {
            siteName: new URL(currentUrl).hostname,
            byline: null,
            excerpt: cleanText.slice(0, 240),
            wordCount: words,
            readingMinutes: Math.max(1, Math.round(words / 220)),
          },
        };
      }

      return extractArticleFromHtml(body, currentUrl);
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new UnprocessableError('Timed out waiting for the article website.', 'ARTICLE_TIMEOUT');
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  return { parseFromUrl };
}
