import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';

import { createUserRepository } from './repositories/userRepository.js';
import { createListRepository } from './repositories/listRepository.js';
import { createClipRepository } from './repositories/clipRepository.js';
import { createTokenRepository } from './repositories/tokenRepository.js';
import { createAuthService } from './services/authService.js';
import { createListService } from './services/listService.js';
import { createClipService } from './services/clipService.js';
import { createArticleParserService } from './services/articleParserService.js';
import { createAuthMiddleware } from './middleware/auth.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  createHelmetMiddleware,
} from './middleware/security.js';
import { createErrorHandler } from './middleware/errorHandler.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createListRouter } from './routes/listRoutes.js';
import { createClipRouter } from './routes/clipRoutes.js';
import { createTokenRouter } from './routes/tokenRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

export function createApp({
  config,
  pool,
  articleParserService: customArticleParser,
  apiRateLimiter: customApiRateLimiter,
  authRateLimiter: customAuthRateLimiter,
  clientDistPath = DEFAULT_CLIENT_DIST,
}) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(createHelmetMiddleware(config));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const userRepository = createUserRepository(pool);
  const listRepository = createListRepository(pool);
  const clipRepository = createClipRepository(pool);
  const tokenRepository = createTokenRepository(pool);

  const articleParserService =
    customArticleParser ||
    createArticleParserService({
      timeoutMs: config.parser.timeoutMs,
      maxBytes: config.parser.maxBytes,
    });

  const authService = createAuthService({ config, userRepository });
  const listService = createListService({
    listRepository,
    clipRepository,
  });
  const clipService = createClipService({
    clipRepository,
    listRepository,
    articleParserService,
  });

  const { requireAuth, requireSessionAuth } = createAuthMiddleware({
    config,
    tokenRepository,
    userRepository,
  });

  const apiRateLimiter = customApiRateLimiter || createApiRateLimiter();
  const authRateLimiter = customAuthRateLimiter || createAuthRateLimiter();

  app.use('/api', apiRateLimiter);
  app.use('/api', createHealthRouter({ pool }));
  app.use(
    '/api/auth',
    createAuthRouter({
      config,
      authService,
      authRateLimiter,
      requireAuth,
      requireSessionAuth,
    })
  );
  app.use('/api/lists', createListRouter({ listService, requireAuth }));
  app.use(
    '/api/clips',
    createClipRouter({
      clipService,
      requireAuth,
      maxUploadBytes: config.uploads.maxBytes,
    })
  );
  app.use(
    '/api/tokens',
    createTokenRouter({ tokenRepository, requireAuth, requireSessionAuth })
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  if (fs.existsSync(clientDistPath)) {
    app.use(express.static(clientDistPath, { index: false }));
    const indexHtmlPath = path.join(clientDistPath, 'index.html');
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res, next) => {
      if (!fs.existsSync(indexHtmlPath)) {
        return next();
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  app.use(createErrorHandler({ isProduction: config.isProduction }));

  return app;
}
