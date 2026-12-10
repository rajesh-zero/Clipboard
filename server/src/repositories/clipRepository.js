export function createClipRepository(pool) {
  function buildFilterClause({ userId, listId = null, search = '', clipType = null, pinnedOnly = false }) {
    const conditions = ['c.user_id = ?'];
    const params = [userId];

    if (listId) {
      conditions.push('c.list_id = ?');
      params.push(listId);
    }

    if (clipType) {
      conditions.push('c.clip_type = ?');
      params.push(clipType);
    }

    if (pinnedOnly) {
      conditions.push('c.is_pinned = 1');
    }

    if (search && search.trim()) {
      const pattern = `%${search.trim()}%`;
      conditions.push('(c.title LIKE ? OR c.content LIKE ? OR c.source_url LIKE ?)');
      params.push(pattern, pattern, pattern);
    }

    return {
      whereSql: conditions.join(' AND '),
      params,
    };
  }

  async function findByUser({
    userId,
    listId = null,
    search = '',
    clipType = null,
    pinnedOnly = false,
    page = null,
    limit = null,
  }) {
    const { whereSql, params } = buildFilterClause({
      userId,
      listId,
      search,
      clipType,
      pinnedOnly,
    });

    const baseSelect = `SELECT c.id, c.user_id, c.list_id, c.clip_type, c.title, c.content,
              c.source_url, c.metadata_json, c.media_mime, c.media_path,
              c.media_size_bytes, c.is_pinned, c.created_at, c.updated_at,
              l.name AS list_name, l.color AS list_color
       FROM clips c
       INNER JOIN clipboard_lists l ON l.id = c.list_id AND l.user_id = c.user_id
       WHERE ${whereSql}
       ORDER BY c.is_pinned DESC, c.created_at DESC, c.id DESC`;

    if (limit !== null && limit !== undefined) {
      const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
      const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM clips c WHERE ${whereSql}`,
        params
      );
      const total = Number(countRows[0]?.total ?? 0);
      const totalPages = Math.max(1, Math.ceil(total / safeLimit));
      const safePage = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), totalPages);
      const safeOffset = (safePage - 1) * safeLimit;

      const [rows] = await pool.execute(
        `${baseSelect} LIMIT ${safeLimit} OFFSET ${safeOffset}`,
        params
      );

      return {
        rows,
        pagination: {
          page: safePage,
          pageSize: safeLimit,
          total,
          totalPages,
        },
      };
    }

    const [rows] = await pool.execute(baseSelect, params);
    return {
      rows,
      pagination: {
        page: 1,
        pageSize: rows.length,
        total: rows.length,
        totalPages: 1,
      },
    };
  }

  async function countPinnedByUser(userId) {
    const [rows] = await pool.execute(
      `SELECT COUNT(*) AS pinned_count FROM clips WHERE user_id = ? AND is_pinned = 1`,
      [userId]
    );
    return Number(rows[0]?.pinned_count ?? 0);
  }

  async function findByIdForUser(clipId, userId) {
    const [rows] = await pool.execute(
      `SELECT c.id, c.user_id, c.list_id, c.clip_type, c.title, c.content,
              c.source_url, c.metadata_json, c.media_mime, c.media_path,
              c.media_size_bytes, c.is_pinned, c.created_at, c.updated_at,
              l.name AS list_name, l.color AS list_color
       FROM clips c
       INNER JOIN clipboard_lists l ON l.id = c.list_id AND l.user_id = c.user_id
       WHERE c.id = ? AND c.user_id = ?
       LIMIT 1`,
      [clipId, userId]
    );
    return rows[0] || null;
  }

  async function create({
    userId,
    listId,
    clipType = 'text',
    title = null,
    content = null,
    sourceUrl = null,
    metadataJson = null,
    mediaMime = null,
    mediaPath = null,
    mediaSizeBytes = null,
    isPinned = false,
  }) {
    const [result] = await pool.execute(
      `INSERT INTO clips (
         user_id, list_id, clip_type, title, content, source_url,
         metadata_json, media_mime, media_path, media_size_bytes, is_pinned
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        listId,
        clipType,
        title,
        content,
        sourceUrl,
        metadataJson,
        mediaMime,
        mediaPath,
        mediaSizeBytes,
        isPinned ? 1 : 0,
      ]
    );
    return findByIdForUser(result.insertId, userId);
  }

  async function createWithMedia({
    userId,
    listId,
    title = null,
    content = '',
    metadataJson = null,
    mediaMime,
    mediaSizeBytes,
    etag,
    data,
    isPinned = false,
  }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [result] = await conn.execute(
        `INSERT INTO clips (
           user_id, list_id, clip_type, title, content, source_url,
           metadata_json, media_mime, media_path, media_size_bytes, is_pinned
         ) VALUES (?, ?, 'image', ?, ?, NULL, ?, ?, NULL, ?, ?)`,
        [
          userId,
          listId,
          title,
          content,
          metadataJson,
          mediaMime,
          mediaSizeBytes,
          isPinned ? 1 : 0,
        ]
      );
      const clipId = result.insertId;

      await conn.execute(
        `INSERT INTO clip_media (clip_id, user_id, mime_type, size_bytes, etag, data)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [clipId, userId, mediaMime, mediaSizeBytes, etag, data]
      );

      await conn.commit();
      return await findByIdForUser(clipId, userId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async function findMediaMetaForUser(clipId, userId) {
    const [rows] = await pool.execute(
      `SELECT clip_id, mime_type, size_bytes, etag
       FROM clip_media
       WHERE clip_id = ? AND user_id = ?
       LIMIT 1`,
      [clipId, userId]
    );
    return rows[0] || null;
  }

  async function findMediaByClipForUser(clipId, userId) {
    const [rows] = await pool.execute(
      `SELECT clip_id, mime_type, size_bytes, etag, data
       FROM clip_media
       WHERE clip_id = ? AND user_id = ?
       LIMIT 1`,
      [clipId, userId]
    );
    return rows[0] || null;
  }

  async function updateForUser(clipId, userId, fields) {
    const updates = [];
    const params = [];

    if (fields.listId !== undefined) {
      updates.push('list_id = ?');
      params.push(fields.listId);
    }
    if (fields.title !== undefined) {
      updates.push('title = ?');
      params.push(fields.title);
    }
    if (fields.content !== undefined) {
      updates.push('content = ?');
      params.push(fields.content);
    }
    if (fields.isPinned !== undefined) {
      updates.push('is_pinned = ?');
      params.push(fields.isPinned ? 1 : 0);
    }
    if (fields.metadataJson !== undefined) {
      updates.push('metadata_json = ?');
      params.push(fields.metadataJson);
    }

    if (updates.length === 0) {
      return findByIdForUser(clipId, userId);
    }

    params.push(clipId, userId);
    await pool.execute(
      `UPDATE clips SET ${updates.join(', ')}
       WHERE id = ? AND user_id = ?`,
      params
    );
    return findByIdForUser(clipId, userId);
  }

  async function deleteForUser(clipId, userId) {
    const [result] = await pool.execute(
      `DELETE FROM clips WHERE id = ? AND user_id = ?`,
      [clipId, userId]
    );
    return result.affectedRows > 0;
  }

  return {
    findByUser,
    countPinnedByUser,
    findByIdForUser,
    create,
    createWithMedia,
    findMediaMetaForUser,
    findMediaByClipForUser,
    updateForUser,
    deleteForUser,
  };
}
