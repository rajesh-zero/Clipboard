import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

export function createHelmetMiddleware(config) {
  const cookieSecure = config.auth.cookieSecure;

  const directives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", 'data:', 'blob:'],
    connectSrc: ["'self'"],
    fontSrc: ["'self'", 'data:'],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  };

  if (!cookieSecure) {
    directives.upgradeInsecureRequests = null;
  }

  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives,
    },
    hsts: cookieSecure ? undefined : false,
    crossOriginOpenerPolicy: cookieSecure ? { policy: 'same-origin' } : false,
  });
}

export function createApiRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Too many requests, please try again shortly.',
      code: 'RATE_LIMITED',
    },
  });
}

export function createAuthRateLimiter() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'Too many failed authentication attempts. Please wait 15 minutes and try again.',
      code: 'AUTH_RATE_LIMITED',
    },
  });
}
