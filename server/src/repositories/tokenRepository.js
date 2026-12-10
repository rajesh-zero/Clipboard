export function createTokenRepository(pool) {
  async function findActiveByHash(tokenHash) {
    const [rows] = await pool.execute(
      `SELECT id, user_id, name, token_prefix, scopes_json, last_used_at, created_at
       FROM api_tokens
       WHERE token_hash = ? AND revoked_at IS NULL
       LIMIT 1`,
      [tokenHash]
    );
    return rows[0] || null;
  }

  async function findAllByUser(userId) {
    const [rows] = await pool.execute(
      `SELECT id, user_id, name, token_prefix, scopes_json, last_used_at, revoked_at, created_at
       FROM api_tokens
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`,
      [userId]
    );
    return rows;
  }

  async function create({ userId, name, tokenPrefix, tokenHash, scopesJson = null }) {
    const [result] = await pool.execute(
      `INSERT INTO api_tokens (user_id, name, token_prefix, token_hash, scopes_json)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, name, tokenPrefix, tokenHash, scopesJson]
    );
    const [rows] = await pool.execute(
      `SELECT id, user_id, name, token_prefix, scopes_json, last_used_at, revoked_at, created_at
       FROM api_tokens
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [result.insertId, userId]
    );
    return rows[0] || null;
  }

  async function touchLastUsed(tokenId, userId) {
    await pool.execute(
      `UPDATE api_tokens SET last_used_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [tokenId, userId]
    );
  }

  async function revokeForUser(tokenId, userId) {
    const [result] = await pool.execute(
      `UPDATE api_tokens SET revoked_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
      [tokenId, userId]
    );
    return result.affectedRows > 0;
  }

  return {
    findActiveByHash,
    findAllByUser,
    create,
    touchLastUsed,
    revokeForUser,
  };
}
