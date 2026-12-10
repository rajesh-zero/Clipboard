import { Router } from 'express';
import { BadRequestError } from '../utils/errors.js';

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError('Invalid list identifier.', 'INVALID_ID');
  }
  return id;
}

export function createListRouter({ listService, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const [lists, pinnedCount] = await Promise.all([
        listService.getLists(req.auth.userId),
        listService.getPinnedCount(req.auth.userId),
      ]);
      return res.json({ lists, pinnedCount });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const list = await listService.createList(req.auth.userId, {
        name: req.body?.name,
        color: req.body?.color,
        isDefault: req.body?.isDefault,
      });
      return res.status(201).json({ list });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const listId = parseId(req.params.id);
      const list = await listService.updateList(req.auth.userId, listId, {
        name: req.body?.name,
        color: req.body?.color,
        isDefault: req.body?.isDefault,
      });
      return res.json({ list });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const listId = parseId(req.params.id);
      const result = await listService.deleteList(req.auth.userId, listId);
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
