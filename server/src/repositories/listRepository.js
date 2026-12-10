export function createListRepository(pool) {
  async function findAllByUser(userId) {
    const [rows] = await pool.execute(
      `SELECT l.id, l.user_id, l.name, l.slug, l.color, l.is_default, l.sort_order,
              l.created_at, l.updated_at,
              COUNT(c.id) AS clip_count
       FROM clipboard_lists l
       LEFT JOIN clips c ON c.list_id = l.id AND c.user_id = l.user_id
       WHERE l.user_id = ?
       GROUP BY l.id
       ORDER BY l.is_default DESC, l.sort_order ASC, l.id ASC`,
      [userId]
    );
    return rows;
  }

  async function findByIdForUser(listId, userId) {
    const [rows] = await pool.execute(
      `SELECT id, user_id, name, slug, color, is_default, sort_order, created_at, updated_at
       FROM clipboard_lists
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [listId, userId]
    );
    return rows[0] || null;
  }

  async function create({ userId, name, slug, color = 'indigo', isDefault = false }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      if (isDefault) {
        await conn.execute(
          `UPDATE clipboard_lists SET is_default = 0 WHERE user_id = ?`,
          [userId]
        );
      }

      const [maxRows] = await conn.execute(
        `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order
         FROM clipboard_lists
         WHERE user_id = ?`,
        [userId]
      );
      const nextOrder = maxRows[0]?.next_order ?? 1;

      const [result] = await conn.execute(
        `INSERT INTO clipboard_lists (user_id, name, slug, color, is_default, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, name, slug, color, isDefault ? 1 : 0, nextOrder]
      );

      await conn.commit();
      return await findByIdForUser(result.insertId, userId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async function updateForUser(listId, userId, { name, slug, color, isDefault }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      if (isDefault === true) {
        await conn.execute(
          `UPDATE clipboard_lists SET is_default = 0 WHERE user_id = ?`,
          [userId]
        );
      }

      const updates = [];
      const params = [];
      if (name !== undefined) {
        updates.push('name = ?');
        params.push(name);
      }
      if (slug !== undefined) {
        updates.push('slug = ?');
        params.push(slug);
      }
      if (color !== undefined) {
        updates.push('color = ?');
        params.push(color);
      }
      if (isDefault !== undefined) {
        updates.push('is_default = ?');
        params.push(isDefault ? 1 : 0);
      }

      if (updates.length > 0) {
        params.push(listId, userId);
        await conn.execute(
          `UPDATE clipboard_lists SET ${updates.join(', ')}
           WHERE id = ? AND user_id = ?`,
          params
        );
      }

      await conn.commit();
      return await findByIdForUser(listId, userId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async function deleteForUser(listId, userId) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [existing] = await conn.execute(
        `SELECT id, is_default FROM clipboard_lists
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [listId, userId]
      );
      if (!existing[0]) {
        await conn.rollback();
        return { deleted: false };
      }

      await conn.execute(
        `DELETE FROM clips WHERE list_id = ? AND user_id = ?`,
        [listId, userId]
      );
      await conn.execute(
        `DELETE FROM clipboard_lists WHERE id = ? AND user_id = ?`,
        [listId, userId]
      );

      if (existing[0].is_default) {
        const [remaining] = await conn.execute(
          `SELECT id FROM clipboard_lists WHERE user_id = ? ORDER BY sort_order ASC, id ASC LIMIT 1`,
          [userId]
        );
        if (remaining[0]) {
          await conn.execute(
            `UPDATE clipboard_lists SET is_default = 1 WHERE id = ? AND user_id = ?`,
            [remaining[0].id, userId]
          );
        }
      }

      await conn.commit();
      return { deleted: true };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  return {
    findAllByUser,
    findByIdForUser,
    create,
    updateForUser,
    deleteForUser,
  };
}
