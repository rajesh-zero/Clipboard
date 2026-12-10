import mysql from 'mysql2/promise';

export function createPool(dbConfig) {
  return mysql.createPool({
    host: dbConfig.host || '127.0.0.1',
    port: dbConfig.port || 3306,
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.database,
    connectionLimit: 5,
    waitForConnections: true,
    decimalNumbers: true,
    dateStrings: true,
    timezone: 'Z',
  });
}

const TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    email VARCHAR(255) NOT NULL,
    passcode_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(120) NULL,
    auto_parse_links TINYINT(1) NOT NULL DEFAULT 1,
    show_composer_by_default TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clipboard_lists (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(120) NOT NULL,
    slug VARCHAR(140) NOT NULL,
    color VARCHAR(24) NOT NULL DEFAULT 'indigo',
    is_default TINYINT(1) NOT NULL DEFAULT 0,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_lists_user (user_id, sort_order, id),
    CONSTRAINT fk_lists_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clips (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    list_id BIGINT UNSIGNED NOT NULL,
    clip_type VARCHAR(24) NOT NULL DEFAULT 'text',
    title VARCHAR(512) NULL,
    content LONGTEXT NULL,
    source_url TEXT NULL,
    metadata_json TEXT NULL,
    media_mime VARCHAR(128) NULL,
    media_path VARCHAR(512) NULL,
    media_size_bytes INT UNSIGNED NULL,
    is_pinned TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_clips_user_list (user_id, list_id, is_pinned, created_at),
    CONSTRAINT fk_clips_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_clips_list FOREIGN KEY (list_id) REFERENCES clipboard_lists (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS clip_media (
    clip_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    mime_type VARCHAR(128) NOT NULL,
    size_bytes INT UNSIGNED NOT NULL,
    etag CHAR(64) NOT NULL,
    data LONGBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (clip_id),
    KEY idx_clip_media_user (user_id, clip_id),
    CONSTRAINT fk_clip_media_clip FOREIGN KEY (clip_id) REFERENCES clips (id) ON DELETE CASCADE,
    CONSTRAINT fk_clip_media_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS api_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    name VARCHAR(120) NOT NULL,
    token_prefix VARCHAR(16) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    scopes_json TEXT NULL,
    last_used_at TIMESTAMP NULL DEFAULT NULL,
    revoked_at TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_api_tokens_hash (token_hash),
    KEY idx_api_tokens_user (user_id, revoked_at),
    CONSTRAINT fk_api_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

const COLUMN_MIGRATIONS = [
  {
    table: 'users',
    column: 'auto_parse_links',
    ddl: 'ALTER TABLE users ADD COLUMN auto_parse_links TINYINT(1) NOT NULL DEFAULT 1 AFTER display_name',
  },
  {
    table: 'users',
    column: 'show_composer_by_default',
    ddl: 'ALTER TABLE users ADD COLUMN show_composer_by_default TINYINT(1) NOT NULL DEFAULT 0 AFTER auto_parse_links',
  },
  {
    table: 'clips',
    column: 'media_mime',
    ddl: 'ALTER TABLE clips ADD COLUMN media_mime VARCHAR(128) NULL AFTER metadata_json',
  },
  {
    table: 'clips',
    column: 'media_path',
    ddl: 'ALTER TABLE clips ADD COLUMN media_path VARCHAR(512) NULL AFTER media_mime',
  },
  {
    table: 'clips',
    column: 'media_size_bytes',
    ddl: 'ALTER TABLE clips ADD COLUMN media_size_bytes INT UNSIGNED NULL AFTER media_path',
  },
];

export async function initializeSchema(pool, dbName) {
  for (const statement of TABLE_STATEMENTS) {
    await pool.execute(statement);
  }

  for (const migration of COLUMN_MIGRATIONS) {
    const [rows] = await pool.execute(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?
       LIMIT 1`,
      [dbName, migration.table, migration.column]
    );

    if (rows.length === 0) {
      await pool.execute(migration.ddl);
    }
  }
}
