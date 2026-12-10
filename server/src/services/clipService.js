import { BadRequestError, NotFoundError } from '../utils/errors.js';
import {
  computeImageEtag,
  detectImageType,
} from '../utils/imageUpload.js';
import {
  extractStandaloneHttpUrl,
  safeJsonParse,
  sanitizeCsvCell,
} from '../utils/validation.js';

function formatClip(row) {
  return {
    id: row.id,
    listId: row.list_id,
    listName: row.list_name || null,
    listColor: row.list_color || 'indigo',
    clipType: row.clip_type,
    title: row.title || null,
    content: row.content || '',
    sourceUrl: row.source_url || null,
    metadata: safeJsonParse(row.metadata_json, null),
    mediaMime: row.media_mime || null,
    mediaPath: row.media_path || null,
    mediaSizeBytes: row.media_size_bytes || null,
    isPinned: Boolean(row.is_pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createClipService({
  clipRepository,
  listRepository,
  articleParserService,
}) {
  async function resolveTargetList(userId, requestedListId) {
    if (requestedListId) {
      const list = await listRepository.findByIdForUser(requestedListId, userId);
      if (!list) {
        throw new NotFoundError('Target clipboard list not found.', 'LIST_NOT_FOUND');
      }
      return list;
    }

    const lists = await listRepository.findAllByUser(userId);
    const defaultList = lists.find((l) => l.is_default) || lists[0];
    if (!defaultList) {
      throw new NotFoundError('No clipboard list available.', 'LIST_NOT_FOUND');
    }
    return defaultList;
  }

  async function listClips(
    userId,
    { listId, search, clipType, pinnedOnly, page = null, limit = null }
  ) {
    if (listId) {
      const ownsList = await listRepository.findByIdForUser(listId, userId);
      if (!ownsList) {
        throw new NotFoundError('Clipboard list not found.', 'LIST_NOT_FOUND');
      }
    }

    const effectiveLimit =
      limit !== null && limit !== undefined
        ? limit
        : page !== null && page !== undefined
          ? 20
          : null;

    const { rows, pagination } = await clipRepository.findByUser({
      userId,
      listId: listId || null,
      search: search || '',
      clipType: clipType || null,
      pinnedOnly: Boolean(pinnedOnly),
      page,
      limit: effectiveLimit,
    });

    return {
      clips: rows.map(formatClip),
      pagination,
    };
  }

  async function createClip(userId, { listId, title, content, autoParseLink = false, isPinned = false }) {
    const rawContent = String(content ?? '').trim();
    if (!rawContent) {
      throw new BadRequestError('Clip content cannot be empty.', 'EMPTY_CONTENT');
    }

    const targetList = await resolveTargetList(userId, listId);
    const standaloneUrl = extractStandaloneHttpUrl(rawContent);

    if (autoParseLink && standaloneUrl) {
      const parsed = await articleParserService.parseFromUrl(standaloneUrl);
      const created = await clipRepository.create({
        userId,
        listId: targetList.id,
        clipType: 'link',
        title: title ? String(title).trim().slice(0, 500) : parsed.title,
        content: parsed.content,
        sourceUrl: parsed.sourceUrl,
        metadataJson: JSON.stringify(parsed.metadata),
        isPinned: Boolean(isPinned),
      });
      return formatClip(created);
    }

    const cleanTitle = title ? String(title).trim().slice(0, 500) : null;
    const created = await clipRepository.create({
      userId,
      listId: targetList.id,
      clipType: 'text',
      title: cleanTitle,
      content: rawContent,
      sourceUrl: standaloneUrl,
      metadataJson: standaloneUrl ? JSON.stringify({ isRawLink: true }) : null,
      isPinned: Boolean(isPinned),
    });

    return formatClip(created);
  }

  async function parseAndSaveUrl(userId, { url, listId, title, isPinned = false }) {
    const cleanUrl = extractStandaloneHttpUrl(url);
    if (!cleanUrl) {
      throw new BadRequestError('Please provide a valid http:// or https:// URL.', 'INVALID_URL');
    }

    const targetList = await resolveTargetList(userId, listId);
    const parsed = await articleParserService.parseFromUrl(cleanUrl);

    const created = await clipRepository.create({
      userId,
      listId: targetList.id,
      clipType: 'link',
      title: title ? String(title).trim().slice(0, 500) : parsed.title,
      content: parsed.content,
      sourceUrl: parsed.sourceUrl,
      metadataJson: JSON.stringify(parsed.metadata),
      isPinned: Boolean(isPinned),
    });

    return formatClip(created);
  }

  async function updateClip(userId, clipId, { listId, title, content, isPinned }) {
    const existing = await clipRepository.findByIdForUser(clipId, userId);
    if (!existing) {
      throw new NotFoundError('Clip not found.', 'CLIP_NOT_FOUND');
    }

    const updates = {};
    if (listId !== undefined) {
      const targetList = await listRepository.findByIdForUser(listId, userId);
      if (!targetList) {
        throw new NotFoundError('Target clipboard list not found.', 'LIST_NOT_FOUND');
      }
      updates.listId = targetList.id;
    }

    if (title !== undefined) {
      updates.title = title ? String(title).trim().slice(0, 500) : null;
    }

    if (content !== undefined) {
      const trimmed = String(content ?? '').trim();
      if (!trimmed && existing.clip_type !== 'image') {
        throw new BadRequestError('Clip content cannot be empty.', 'EMPTY_CONTENT');
      }
      updates.content = trimmed;
    }

    if (isPinned !== undefined) {
      updates.isPinned = Boolean(isPinned);
    }

    const updated = await clipRepository.updateForUser(clipId, userId, updates);
    return formatClip(updated);
  }

  async function createImageClip(
    userId,
    { listId, title, caption = '', fileBuffer, originalName = null, isPinned = false }
  ) {
    if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
      throw new BadRequestError('Please attach an image file.', 'EMPTY_IMAGE');
    }

    const detected = detectImageType(fileBuffer);
    if (!detected) {
      throw new BadRequestError(
        'Only PNG, JPEG, WEBP, and GIF images are supported.',
        'UNSUPPORTED_IMAGE'
      );
    }

    const targetList = await resolveTargetList(userId, listId);
    const etag = computeImageEtag(fileBuffer);
    const cleanTitle = title ? String(title).trim().slice(0, 500) : null;
    const cleanCaption = String(caption ?? '').trim();
    const safeName = originalName ? String(originalName).slice(0, 200) : null;

    return formatClip(
      await clipRepository.createWithMedia({
        userId,
        listId: targetList.id,
        title: cleanTitle,
        content: cleanCaption,
        metadataJson: safeName ? JSON.stringify({ originalName: safeName }) : null,
        mediaMime: detected.mime,
        mediaSizeBytes: fileBuffer.length,
        etag,
        data: fileBuffer,
        isPinned: Boolean(isPinned),
      })
    );
  }

  async function getImageClipForUser(userId, clipId, ifNoneMatch = null) {
    const meta = await clipRepository.findMediaMetaForUser(clipId, userId);
    if (!meta) {
      throw new NotFoundError('Image clip not found.', 'CLIP_NOT_FOUND');
    }

    const quotedEtag = `"${meta.etag}"`;
    if (ifNoneMatch && ifNoneMatch.trim() === quotedEtag) {
      return {
        notModified: true,
        etag: quotedEtag,
        mime: meta.mime_type,
      };
    }

    const media = await clipRepository.findMediaByClipForUser(clipId, userId);
    if (!media) {
      throw new NotFoundError('Image clip not found.', 'CLIP_NOT_FOUND');
    }

    return {
      notModified: false,
      etag: quotedEtag,
      mime: media.mime_type || 'application/octet-stream',
      data: media.data,
    };
  }

  async function deleteClip(userId, clipId) {
    const deleted = await clipRepository.deleteForUser(clipId, userId);
    if (!deleted) {
      throw new NotFoundError('Clip not found.', 'CLIP_NOT_FOUND');
    }
    return { deleted: true };
  }

  async function exportClipsCsv(userId, { listId }) {
    const { clips } = await listClips(userId, { listId });
    const header = ['ID', 'List', 'Type', 'Title', 'Content', 'Source URL', 'Pinned', 'Created At']
      .map(sanitizeCsvCell)
      .join(',');

    const lines = clips.map((clip) =>
      [
        clip.id,
        clip.listName || '',
        clip.clipType,
        clip.title || '',
        clip.content,
        clip.sourceUrl || '',
        clip.isPinned ? 'yes' : 'no',
        clip.createdAt,
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );

    return [header, ...lines].join('\r\n');
  }

  return {
    listClips,
    createClip,
    createImageClip,
    getImageClipForUser,
    parseAndSaveUrl,
    updateClip,
    deleteClip,
    exportClipsCsv,
  };
}
