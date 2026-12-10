import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { hashApiToken, verifySessionToken } from '../utils/crypto.js';

export function createAuthMiddleware({ config, tokenRepository, userRepository }) {
  function extractApiKey(req) {
    const headerKey = req.get('x-api-key');
    if (headerKey && headerKey.trim()) {
      return headerKey.trim();
    }
    const authHeader = req.get('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7).trim();
    }
    return null;
  }

  async function requireAuth(req, _res, next) {
    try {
      const cookieToken = req.cookies?.[config.auth.cookieName];
      if (cookieToken) {
        let payload;
        try {
          payload = verifySessionToken(cookieToken, config.auth.jwtSecret);
        } catch {
          throw new UnauthorizedError('Invalid or expired session', 'INVALID_SESSION');
        }

        const user = await userRepository.findById(payload.sub);
        if (!user) {
          throw new UnauthorizedError('Account not found', 'INVALID_SESSION');
        }

        req.auth = {
          userId: user.id,
          email: user.email,
          authMethod: 'cookie',
          tokenId: null,
        };
        return next();
      }

      const rawApiKey = extractApiKey(req);
      if (rawApiKey) {
        const tokenHash = hashApiToken(rawApiKey);
        const tokenRecord = await tokenRepository.findActiveByHash(tokenHash);
        if (!tokenRecord) {
          throw new UnauthorizedError('Invalid or revoked API key', 'INVALID_API_KEY');
        }

        const user = await userRepository.findById(tokenRecord.user_id);
        if (!user) {
          throw new UnauthorizedError('Account not found', 'INVALID_API_KEY');
        }

        await tokenRepository.touchLastUsed(tokenRecord.id, user.id);

        req.auth = {
          userId: user.id,
          email: user.email,
          authMethod: 'api_key',
          tokenId: tokenRecord.id,
        };
        return next();
      }

      throw new UnauthorizedError('Authentication required', 'UNAUTHORIZED');
    } catch (err) {
      return next(err);
    }
  }

  function requireSessionAuth(req, _res, next) {
    if (!req.auth) {
      return next(new UnauthorizedError('Authentication required', 'UNAUTHORIZED'));
    }
    if (req.auth.authMethod !== 'cookie') {
      return next(
        new ForbiddenError(
          'This action requires an interactive browser session',
          'SESSION_REQUIRED'
        )
      );
    }
    return next();
  }

  return { requireAuth, requireSessionAuth };
}
