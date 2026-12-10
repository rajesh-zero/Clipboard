import { AppError } from '../utils/errors.js';

export function createErrorHandler({ isProduction }) {
  return function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
      return res.status(err.status).json({
        error: err.message,
        code: err.code,
      });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: 'Malformed JSON request body',
        code: 'INVALID_JSON',
      });
    }

    if (!isProduction) {
      console.error(err);
    } else {
      console.error(err?.message || 'Unhandled server error');
    }

    return res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  };
}
