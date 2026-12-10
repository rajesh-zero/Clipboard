import { Router } from 'express';

function parseCookieMaxAgeMs(expiresIn) {
  const str = String(expiresIn || '30d').trim();
  const match = /^(\d+)([smhd])$/.exec(str);
  if (!match) return 30 * 24 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return amount * multipliers[unit];
}

export function createAuthRouter({
  config,
  authService,
  authRateLimiter,
  requireAuth,
  requireSessionAuth,
}) {
  const router = Router();
  const maxAge = parseCookieMaxAgeMs(config.auth.jwtExpiresIn);

  function setSessionCookie(res, token) {
    res.cookie(config.auth.cookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: config.auth.cookieSecure,
      maxAge,
    });
  }

  function clearSessionCookie(res) {
    res.clearCookie(config.auth.cookieName, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: config.auth.cookieSecure,
    });
  }

  router.get('/config', (_req, res) => {
    res.json({
      allowRegistration: config.auth.allowRegistration,
    });
  });

  router.post('/continue', authRateLimiter, async (req, res, next) => {
    try {
      const result = await authService.continueAuth({
        email: req.body?.email,
        passcode: req.body?.passcode,
      });
      setSessionCookie(res, result.sessionToken);
      return res.status(result.isNewUser ? 201 : 200).json({
        user: result.user,
        isNewUser: result.isNewUser,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', authRateLimiter, async (req, res, next) => {
    try {
      const result = await authService.login({
        email: req.body?.email,
        passcode: req.body?.passcode,
      });
      setSessionCookie(res, result.sessionToken);
      return res.json({
        user: result.user,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/register', authRateLimiter, async (req, res, next) => {
    try {
      const result = await authService.register({
        email: req.body?.email,
        passcode: req.body?.passcode,
        displayName: req.body?.displayName,
      });
      setSessionCookie(res, result.sessionToken);
      return res.status(201).json({
        user: result.user,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await authService.getCurrentUser(req.auth.userId);
      return res.json({
        user,
        authMethod: req.auth.authMethod,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/passcode', requireAuth, requireSessionAuth, async (req, res, next) => {
    try {
      const user = await authService.changePasscode(req.auth.userId, {
        currentPasscode: req.body?.currentPasscode,
        newPasscode: req.body?.newPasscode,
      });
      return res.json({ user });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/preferences', requireAuth, async (req, res, next) => {
    try {
      const user = await authService.updatePreferences(req.auth.userId, {
        displayName: req.body?.displayName,
        autoParseLinks: req.body?.autoParseLinks,
        showComposerByDefault: req.body?.showComposerByDefault,
      });
      return res.json({ user });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
