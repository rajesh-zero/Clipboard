export function createUserRepository(pool) {
  async function findByEmail(email) {
    const [rows] = await pool.execute(
      `SELECT id, email, passcode_hash, display_name, auto_parse_links, show_composer_by_default, created_at, updated_at
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email]
    );
    return rows[0] || null;
  }

  async function findById(userId) {
    const [rows] = await pool.execute(
      `SELECT id, email, passcode_hash, display_name, auto_parse_links, show_composer_by_default, created_at, updated_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  }

  async function createWithDefaultList({ email, passcodeHash, displayName }) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [userResult] = await conn.execute(
        `INSERT INTO users (email, passcode_hash, display_name, auto_parse_links, show_composer_by_default)
         VALUES (?, ?, ?, 1, 0)`,
        [email, passcodeHash, displayName || null]
      );
      const userId = userResult.insertId;

      await conn.execute(
        `INSERT INTO clipboard_lists (user_id, name, slug, color, is_default, sort_order)
         VALUES (?, ?, ?, ?, 1, 0)`,
        [userId, 'Quick Clips', 'quick-clips', 'indigo']
      );

      await conn.commit();

      return await findById(userId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async function updatePasscode(userId, passcodeHash) {
    const [result] = await pool.execute(
      `UPDATE users SET passcode_hash = ? WHERE id = ?`,
      [passcodeHash, userId]
    );
    return result.affectedRows > 0;
  }

  async function updatePreferences(userId, { displayName, autoParseLinks, showComposerByDefault }) {
    const updates = [];
    const params = [];

    if (displayName !== undefined) {
      updates.push('display_name = ?');
      params.push(displayName || null);
    }
    if (autoParseLinks !== undefined) {
      updates.push('auto_parse_links = ?');
      params.push(autoParseLinks ? 1 : 0);
    }
    if (showComposerByDefault !== undefined) {
      updates.push('show_composer_by_default = ?');
      params.push(showComposerByDefault ? 1 : 0);
    }

    if (updates.length === 0) {
      return findById(userId);
    }

    params.push(userId);
    await pool.execute(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
      params
    );
    return findById(userId);
  }

  return {
    findByEmail,
    findById,
    createWithDefaultList,
    updatePasscode,
    updatePreferences,
  };
}
