import { Router } from 'express';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { generateApiToken } from '../utils/crypto.js';

function parseTokenId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Invalid API key identifier.', 'INVALID_ID');
  }
  return id;
}

export function createTokenRouter({ tokenRepository, requireAuth, requireSessionAuth }) {
  const router = Router();
  router.use(requireAuth, requireSessionAuth);

  router.get('/', async (req, res, next) => {
    try {
      const tokens = await tokenRepository.findAllByUser(req.auth.userId);
      return res.json({
        tokens: tokens.map((t) => ({
          id: t.id,
          name: t.name,
          tokenPrefix: t.token_prefix,
          lastUsedAt: t.last_used_at,
          revokedAt: t.revoked_at,
          createdAt: t.created_at,
        })),
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      if (!name || name.length > 120) {
        throw new BadRequestError('API key name must be between 1 and 120 characters.', 'INVALID_NAME');
      }

      const { rawToken, prefix, hash } = generateApiToken();
      const created = await tokenRepository.create({
        userId: req.auth.userId,
        name,
        tokenPrefix: prefix,
        tokenHash: hash,
        scopesJson: JSON.stringify(['clips:read', 'clips:write']),
      });

      return res.status(201).json({
        token: {
          id: created.id,
          name: created.name,
          tokenPrefix: created.token_prefix,
          createdAt: created.created_at,
          rawToken,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const tokenId = parseTokenId(req.params.id);
      const revoked = await tokenRepository.revokeForUser(tokenId, req.auth.userId);
      if (!revoked) {
        throw new NotFoundError('API key not found or already revoked.', 'TOKEN_NOT_FOUND');
      }
      return res.json({ revoked: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
