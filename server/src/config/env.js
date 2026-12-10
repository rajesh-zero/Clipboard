import 'dotenv/config';

const DEV_JWT_FALLBACKS = new Set([
  'dev_only_easyclip_secret_change_in_production_32chars',
  'changeme',
  'secret',
  'dev-secret',
  'development',
]);

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  return String(value).toLowerCase() === 'true';
}

function parseInteger(value, defaultValue) {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const jwtSecret = env.JWT_SECRET || '';

  if (isProduction) {
    if (!jwtSecret || jwtSecret.length < 32 || DEV_JWT_FALLBACKS.has(jwtSecret) || jwtSecret.includes('dev_only')) {
      throw new Error(
        'FATAL: JWT_SECRET must be set to a non-default value of at least 32 characters in production.'
      );
    }
  }

  const effectiveJwtSecret =
    jwtSecret || 'dev_only_easyclip_secret_change_in_production_32chars';

  return {
    nodeEnv,
    isProduction,
    port: parseInteger(env.PORT, 8080),
    db: {
      host: env.DB_HOST || '127.0.0.1',
      port: parseInteger(env.DB_PORT, 3306),
      user: env.DB_USER || 'easyclip',
      password: env.DB_PASSWORD ?? '',
      database: env.DB_NAME || 'easyclip',
      autoInitSchema: parseBoolean(env.AUTO_INIT_SCHEMA, true),
    },
    auth: {
      jwtSecret: effectiveJwtSecret,
      jwtExpiresIn: env.JWT_EXPIRES_IN || '30d',
      cookieName: 'easyclip_session',
      cookieSecure: parseBoolean(env.COOKIE_SECURE, isProduction),
      allowRegistration: parseBoolean(env.ALLOW_REGISTRATION, true),
    },
    parser: {
      timeoutMs: parseInteger(env.ARTICLE_FETCH_TIMEOUT_MS, 10000),
      maxBytes: parseInteger(env.ARTICLE_MAX_BYTES, 2 * 1024 * 1024),
    },
    uploads: {
      maxBytes: parseInteger(env.UPLOAD_MAX_BYTES, 5 * 1024 * 1024),
    },
  };
}
