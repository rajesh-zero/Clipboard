import { Router } from 'express';
import multer from 'multer';
import { AppError, BadRequestError } from '../utils/errors.js';

function parseOptionalId(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Invalid identifier.', 'INVALID_ID');
  }
  return id;
}

function parseRequiredId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Invalid clip identifier.', 'INVALID_ID');
  }
  return id;
}

export function createClipRouter({
  clipService,
  requireAuth,
  maxUploadBytes = 5 * 1024 * 1024,
}) {
  const router = Router();
  router.use(requireAuth);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxUploadBytes },
  });

  function handleImageUpload(req, res, next) {
    upload.single('image')(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        const maxMb = Math.round(maxUploadBytes / (1024 * 1024));
        return next(
          new AppError(
            413,
            `Image exceeds the ${maxMb} MB size limit.`,
            'FILE_TOO_LARGE'
          )
        );
      }
      return next(new BadRequestError('Invalid image upload.', 'UPLOAD_FAILED'));
    });
  }

  router.get('/', async (req, res, next) => {
    try {
      const listId = parseOptionalId(req.query.listId);
      const page = req.query.page !== undefined ? parseOptionalId(req.query.page) : null;
      const limit = req.query.limit !== undefined ? parseOptionalId(req.query.limit) : null;
      const { clips, pagination } = await clipService.listClips(req.auth.userId, {
        listId,
        search: req.query.search ? String(req.query.search) : '',
        clipType: req.query.clipType ? String(req.query.clipType) : null,
        pinnedOnly: req.query.pinnedOnly === 'true',
        page,
        limit,
      });
      return res.json({ clips, pagination });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/export.csv', async (req, res, next) => {
    try {
      const listId = parseOptionalId(req.query.listId);
      const csv = await clipService.exportClipsCsv(req.auth.userId, { listId });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="easyclip-export.csv"');
      return res.send(csv);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const listId = parseOptionalId(req.body?.listId);
      const clip = await clipService.createClip(req.auth.userId, {
        listId,
        title: req.body?.title,
        content: req.body?.content,
        autoParseLink: Boolean(req.body?.autoParseLink),
        isPinned: Boolean(req.body?.isPinned),
      });
      return res.status(201).json({ clip });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/image', handleImageUpload, async (req, res, next) => {
    try {
      const listId = parseOptionalId(req.body?.listId);
      const clip = await clipService.createImageClip(req.auth.userId, {
        listId,
        title: req.body?.title,
        caption: req.body?.content,
        fileBuffer: req.file?.buffer,
        originalName: req.file?.originalname,
        isPinned: req.body?.isPinned === 'true' || req.body?.isPinned === true,
      });
      return res.status(201).json({ clip });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:id/image', async (req, res, next) => {
    try {
      const clipId = parseRequiredId(req.params.id);
      const media = await clipService.getImageClipForUser(
        req.auth.userId,
        clipId,
        req.get('if-none-match')
      );
      res.setHeader('ETag', media.etag);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (media.notModified) {
        return res.status(304).end();
      }
      res.setHeader('Content-Type', media.mime);
      return res.send(media.data);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/parse-url', async (req, res, next) => {
    try {
      const listId = parseOptionalId(req.body?.listId);
      const clip = await clipService.parseAndSaveUrl(req.auth.userId, {
        url: req.body?.url,
        listId,
        title: req.body?.title,
        isPinned: Boolean(req.body?.isPinned),
      });
      return res.status(201).json({ clip });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const clipId = parseRequiredId(req.params.id);
      const listId =
        req.body?.listId !== undefined ? parseRequiredId(req.body.listId) : undefined;
      const clip = await clipService.updateClip(req.auth.userId, clipId, {
        listId,
        title: req.body?.title,
        content: req.body?.content,
        isPinned: req.body?.isPinned,
      });
      return res.json({ clip });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const clipId = parseRequiredId(req.params.id);
      const result = await clipService.deleteClip(req.auth.userId, clipId);
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
