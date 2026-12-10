export function createMockPool() {
  const state = {
    nextUserId: 1,
    nextListId: 1,
    nextClipId: 1,
    nextTokenId: 1,
    users: [],
    lists: [],
    clips: [],
    clipMedia: [],
    tokens: [],
  };

  function nowSql() {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  }

  async function query(sql) {
    const normalized = sql.trim().toUpperCase();
    if (normalized.startsWith('SELECT 1')) {
      return [[{ ok: 1 }], []];
    }
    return [[], []];
  }

  async function execute(sql, params = []) {
    const s = sql.replace(/\s+/g, ' ').trim();

    if (s.startsWith('SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS')) {
      return [[{ 1: 1 }], []];
    }

    if (s.startsWith('CREATE TABLE')) {
      return [{ affectedRows: 0 }, []];
    }

    // USERS
    if (s.includes('FROM users WHERE email = ?')) {
      const email = params[0];
      return [state.users.filter((u) => u.email === email).slice(0, 1), []];
    }

    if (s.includes('FROM users WHERE id = ?')) {
      const id = Number(params[0]);
      return [state.users.filter((u) => u.id === id).slice(0, 1), []];
    }

    if (s.startsWith('INSERT INTO users')) {
      const [email, passcodeHash, displayName] = params;
      const now = nowSql();
      const user = {
        id: state.nextUserId++,
        email,
        passcode_hash: passcodeHash,
        display_name: displayName,
        auto_parse_links: 1,
        show_composer_by_default: 0,
        created_at: now,
        updated_at: now,
      };
      state.users.push(user);
      return [{ insertId: user.id, affectedRows: 1 }, []];
    }

    if (s.startsWith('UPDATE users SET passcode_hash = ? WHERE id = ?')) {
      const [hash, id] = params;
      const user = state.users.find((u) => u.id === Number(id));
      if (!user) return [{ affectedRows: 0 }, []];
      user.passcode_hash = hash;
      user.updated_at = nowSql();
      return [{ affectedRows: 1 }, []];
    }

    if (s.startsWith('UPDATE users SET ') && s.endsWith('WHERE id = ?')) {
      const userId = Number(params[params.length - 1]);
      const user = state.users.find((u) => u.id === userId);
      if (!user) return [{ affectedRows: 0 }, []];
      const setClause = s.slice('UPDATE users SET '.length, s.lastIndexOf(' WHERE id = ?'));
      const fields = setClause.split(',').map((f) => f.trim());
      fields.forEach((field, idx) => {
        if (field.startsWith('display_name')) user.display_name = params[idx];
        if (field.startsWith('auto_parse_links')) user.auto_parse_links = params[idx];
        if (field.startsWith('show_composer_by_default')) {
          user.show_composer_by_default = params[idx];
        }
      });
      user.updated_at = nowSql();
      return [{ affectedRows: 1 }, []];
    }

    // LISTS
    if (s.includes('FROM clipboard_lists l LEFT JOIN clips c')) {
      const userId = Number(params[0]);
      const rows = state.lists
        .filter((l) => l.user_id === userId)
        .sort((a, b) => b.is_default - a.is_default || a.sort_order - b.sort_order || a.id - b.id)
        .map((l) => ({
          ...l,
          clip_count: state.clips.filter((c) => c.list_id === l.id && c.user_id === userId).length,
        }));
      return [rows, []];
    }

    if (s.includes('FROM clipboard_lists WHERE id = ? AND user_id = ?')) {
      const [id, userId] = params.map(Number);
      return [state.lists.filter((l) => l.id === id && l.user_id === userId).slice(0, 1), []];
    }

    if (s.includes('SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM clipboard_lists')) {
      const userId = Number(params[0]);
      const maxOrder = state.lists
        .filter((l) => l.user_id === userId)
        .reduce((acc, l) => Math.max(acc, l.sort_order), 0);
      return [[{ next_order: maxOrder + 1 }], []];
    }

    if (s.startsWith('INSERT INTO clipboard_lists')) {
      const now = nowSql();
      let list;
      if (params.length === 4) {
        const [userId, name, slug, color] = params;
        list = {
          id: state.nextListId++,
          user_id: Number(userId),
          name,
          slug,
          color,
          is_default: 1,
          sort_order: 0,
          created_at: now,
          updated_at: now,
        };
      } else {
        const [userId, name, slug, color, isDefault, sortOrder] = params;
        list = {
          id: state.nextListId++,
          user_id: Number(userId),
          name,
          slug,
          color,
          is_default: Number(isDefault),
          sort_order: Number(sortOrder),
          created_at: now,
          updated_at: now,
        };
      }
      state.lists.push(list);
      return [{ insertId: list.id, affectedRows: 1 }, []];
    }

    if (s === 'UPDATE clipboard_lists SET is_default = 0 WHERE user_id = ?') {
      const userId = Number(params[0]);
      state.lists.forEach((l) => {
        if (l.user_id === userId) l.is_default = 0;
      });
      return [{ affectedRows: 1 }, []];
    }

    if (s.startsWith('UPDATE clipboard_lists SET is_default = 1 WHERE id = ? AND user_id = ?')) {
      const [id, userId] = params.map(Number);
      const list = state.lists.find((l) => l.id === id && l.user_id === userId);
      if (list) list.is_default = 1;
      return [{ affectedRows: list ? 1 : 0 }, []];
    }

    if (s.startsWith('UPDATE clipboard_lists SET ') && s.includes('WHERE id = ? AND user_id = ?')) {
      const userId = Number(params[params.length - 1]);
      const listId = Number(params[params.length - 2]);
      const list = state.lists.find((l) => l.id === listId && l.user_id === userId);
      if (!list) return [{ affectedRows: 0 }, []];
      const setClause = s.slice(
        'UPDATE clipboard_lists SET '.length,
        s.lastIndexOf(' WHERE id = ? AND user_id = ?')
      );
      const fields = setClause.split(',').map((f) => f.trim());
      fields.forEach((field, idx) => {
        if (field.startsWith('name')) list.name = params[idx];
        if (field.startsWith('slug')) list.slug = params[idx];
        if (field.startsWith('color')) list.color = params[idx];
        if (field.startsWith('is_default')) list.is_default = params[idx];
      });
      list.updated_at = nowSql();
      return [{ affectedRows: 1 }, []];
    }

    if (s.startsWith('SELECT id, is_default FROM clipboard_lists WHERE id = ? AND user_id = ?')) {
      const [id, userId] = params.map(Number);
      return [state.lists.filter((l) => l.id === id && l.user_id === userId).slice(0, 1), []];
    }

    if (s.startsWith('SELECT id FROM clipboard_lists WHERE user_id = ?')) {
      const userId = Number(params[0]);
      const rows = state.lists
        .filter((l) => l.user_id === userId)
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
        .slice(0, 1);
      return [rows, []];
    }

    if (s.startsWith('SELECT media_path FROM clips WHERE list_id = ? AND user_id = ?')) {
      const [listId, userId] = params.map(Number);
      return [
        state.clips
          .filter((c) => c.list_id === listId && c.user_id === userId && c.media_path)
          .map((c) => ({ media_path: c.media_path })),
        [],
      ];
    }

    if (s.startsWith('DELETE FROM clips WHERE list_id = ? AND user_id = ?')) {
      const [listId, userId] = params.map(Number);
      const before = state.clips.length;
      state.clips = state.clips.filter((c) => !(c.list_id === listId && c.user_id === userId));
      return [{ affectedRows: before - state.clips.length }, []];
    }

    if (s.startsWith('DELETE FROM clipboard_lists WHERE id = ? AND user_id = ?')) {
      const [listId, userId] = params.map(Number);
      const before = state.lists.length;
      state.lists = state.lists.filter((l) => !(l.id === listId && l.user_id === userId));
      return [{ affectedRows: before - state.lists.length }, []];
    }

    // CLIPS
    function filterClipRows(sqlStr, queryParams) {
      const userId = Number(queryParams[0]);
      let idx = 1;
      let listId = null;
      let clipType = null;
      let searchPattern = null;

      if (sqlStr.includes('c.list_id = ?')) listId = Number(queryParams[idx++]);
      if (sqlStr.includes('c.clip_type = ?')) clipType = queryParams[idx++];
      if (sqlStr.includes('c.title LIKE ?')) {
        searchPattern = String(queryParams[idx]).slice(1, -1).toLowerCase();
      }
      const pinnedOnly = sqlStr.includes('c.is_pinned = 1');

      return state.clips
        .filter((c) => {
          if (c.user_id !== userId) return false;
          if (listId && c.list_id !== listId) return false;
          if (clipType && c.clip_type !== clipType) return false;
          if (pinnedOnly && !c.is_pinned) return false;
          if (searchPattern) {
            const hay = `${c.title || ''} ${c.content || ''} ${c.source_url || ''}`.toLowerCase();
            if (!hay.includes(searchPattern)) return false;
          }
          return true;
        })
        .sort((a, b) => b.is_pinned - a.is_pinned || b.id - a.id);
    }

    if (s.startsWith('SELECT COUNT(*) AS pinned_count FROM clips WHERE user_id = ?')) {
      const userId = Number(params[0]);
      const pinnedCount = state.clips.filter((c) => c.user_id === userId && c.is_pinned).length;
      return [[{ pinned_count: pinnedCount }], []];
    }

    if (s.startsWith('SELECT COUNT(*) AS total FROM clips c WHERE')) {
      const rows = filterClipRows(s, params);
      return [[{ total: rows.length }], []];
    }

    if (s.includes('FROM clips c INNER JOIN clipboard_lists l')) {
      if (s.includes('WHERE c.id = ? AND c.user_id = ?')) {
        const [clipId, userId] = params.map(Number);
        const clip = state.clips.find((c) => c.id === clipId && c.user_id === userId);
        if (!clip) return [[], []];
        const list = state.lists.find((l) => l.id === clip.list_id);
        return [[{ ...clip, list_name: list?.name || null, list_color: list?.color || 'indigo' }], []];
      }

      let rows = filterClipRows(s, params).map((c) => {
        const list = state.lists.find((l) => l.id === c.list_id);
        return { ...c, list_name: list?.name || null, list_color: list?.color || 'indigo' };
      });

      const limitMatch = /LIMIT (\d+) OFFSET (\d+)/.exec(s);
      if (limitMatch) {
        const limitNum = Number(limitMatch[1]);
        const offsetNum = Number(limitMatch[2]);
        rows = rows.slice(offsetNum, offsetNum + limitNum);
      }

      return [rows, []];
    }

    if (s.startsWith('INSERT INTO clips')) {
      const now = nowSql();
      let clip;
      if (s.includes("'image'")) {
        const [
          userId,
          listId,
          title,
          content,
          metadataJson,
          mediaMime,
          mediaSizeBytes,
          isPinned,
        ] = params;
        clip = {
          id: state.nextClipId++,
          user_id: Number(userId),
          list_id: Number(listId),
          clip_type: 'image',
          title,
          content,
          source_url: null,
          metadata_json: metadataJson,
          media_mime: mediaMime,
          media_path: null,
          media_size_bytes: mediaSizeBytes,
          is_pinned: Number(isPinned),
          created_at: now,
          updated_at: now,
        };
      } else {
        const [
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
          isPinned,
        ] = params;
        clip = {
          id: state.nextClipId++,
          user_id: Number(userId),
          list_id: Number(listId),
          clip_type: clipType,
          title,
          content,
          source_url: sourceUrl,
          metadata_json: metadataJson,
          media_mime: mediaMime,
          media_path: mediaPath,
          media_size_bytes: mediaSizeBytes,
          is_pinned: Number(isPinned),
          created_at: now,
          updated_at: now,
        };
      }
      state.clips.push(clip);
      return [{ insertId: clip.id, affectedRows: 1 }, []];
    }

    if (s.startsWith('INSERT INTO clip_media')) {
      const [clipId, userId, mimeType, sizeBytes, etag, data] = params;
      state.clipMedia.push({
        clip_id: Number(clipId),
        user_id: Number(userId),
        mime_type: mimeType,
        size_bytes: Number(sizeBytes),
        etag,
        data,
        created_at: nowSql(),
      });
      return [{ insertId: Number(clipId), affectedRows: 1 }, []];
    }

    if (s.includes('FROM clip_media WHERE clip_id = ? AND user_id = ?')) {
      const [clipId, userId] = params.map(Number);
      return [
        state.clipMedia
          .filter((m) => m.clip_id === clipId && m.user_id === userId)
          .slice(0, 1),
        [],
      ];
    }

    if (s.startsWith('UPDATE clips SET ') && s.includes('WHERE id = ? AND user_id = ?')) {
      const userId = Number(params[params.length - 1]);
      const clipId = Number(params[params.length - 2]);
      const clip = state.clips.find((c) => c.id === clipId && c.user_id === userId);
      if (!clip) return [{ affectedRows: 0 }, []];
      const setClause = s.slice(
        'UPDATE clips SET '.length,
        s.lastIndexOf(' WHERE id = ? AND user_id = ?')
      );
      const fields = setClause.split(',').map((f) => f.trim());
      fields.forEach((field, idx) => {
        if (field.startsWith('list_id')) clip.list_id = Number(params[idx]);
        if (field.startsWith('title')) clip.title = params[idx];
        if (field.startsWith('content')) clip.content = params[idx];
        if (field.startsWith('is_pinned')) clip.is_pinned = Number(params[idx]);
        if (field.startsWith('metadata_json')) clip.metadata_json = params[idx];
      });
      clip.updated_at = nowSql();
      return [{ affectedRows: 1 }, []];
    }

    if (s.startsWith('DELETE FROM clips WHERE id = ? AND user_id = ?')) {
      const [clipId, userId] = params.map(Number);
      const before = state.clips.length;
      state.clips = state.clips.filter((c) => !(c.id === clipId && c.user_id === userId));
      state.clipMedia = state.clipMedia.filter(
        (m) => !(m.clip_id === clipId && m.user_id === userId)
      );
      return [{ affectedRows: before - state.clips.length }, []];
    }

    // API TOKENS
    if (s.includes('FROM api_tokens WHERE token_hash = ? AND revoked_at IS NULL')) {
      const hash = params[0];
      return [state.tokens.filter((t) => t.token_hash === hash && !t.revoked_at).slice(0, 1), []];
    }

    if (s.includes('FROM api_tokens WHERE user_id = ?')) {
      const userId = Number(params[0]);
      return [state.tokens.filter((t) => t.user_id === userId).sort((a, b) => b.id - a.id), []];
    }

    if (s.includes('FROM api_tokens WHERE id = ? AND user_id = ?')) {
      const [id, userId] = params.map(Number);
      return [state.tokens.filter((t) => t.id === id && t.user_id === userId).slice(0, 1), []];
    }

    if (s.startsWith('INSERT INTO api_tokens')) {
      const [userId, name, tokenPrefix, tokenHash, scopesJson] = params;
      const now = nowSql();
      const token = {
        id: state.nextTokenId++,
        user_id: Number(userId),
        name,
        token_prefix: tokenPrefix,
        token_hash: tokenHash,
        scopes_json: scopesJson,
        last_used_at: null,
        revoked_at: null,
        created_at: now,
      };
      state.tokens.push(token);
      return [{ insertId: token.id, affectedRows: 1 }, []];
    }

    if (s.startsWith('UPDATE api_tokens SET last_used_at')) {
      const [id, userId] = params.map(Number);
      const tok = state.tokens.find((t) => t.id === id && t.user_id === userId);
      if (tok) tok.last_used_at = nowSql();
      return [{ affectedRows: tok ? 1 : 0 }, []];
    }

    if (s.startsWith('UPDATE api_tokens SET revoked_at')) {
      const [id, userId] = params.map(Number);
      const tok = state.tokens.find((t) => t.id === id && t.user_id === userId && !t.revoked_at);
      if (!tok) return [{ affectedRows: 0 }, []];
      tok.revoked_at = nowSql();
      return [{ affectedRows: 1 }, []];
    }

    throw new Error(`MockPool does not handle SQL: ${s}`);
  }

  async function getConnection() {
    let snapshot = null;
    return {
      async beginTransaction() {
        snapshot = structuredClone(state);
      },
      async commit() {
        snapshot = null;
      },
      async rollback() {
        if (snapshot) {
          Object.assign(state, snapshot);
          snapshot = null;
        }
      },
      release() {},
      execute,
      query,
    };
  }

  return {
    execute,
    query,
    getConnection,
    async end() {},
  };
}
