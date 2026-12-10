import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { isValidListColor, slugify } from '../utils/validation.js';

function formatList(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    color: row.color,
    isDefault: Boolean(row.is_default),
    sortOrder: row.sort_order,
    clipCount: Number(row.clip_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createListService({ listRepository, clipRepository }) {
  async function getLists(userId) {
    const rows = await listRepository.findAllByUser(userId);
    return rows.map(formatList);
  }

  async function getPinnedCount(userId) {
    if (!clipRepository) return 0;
    return clipRepository.countPinnedByUser(userId);
  }

  async function createList(userId, { name, color = 'indigo', isDefault = false }) {
    const cleanName = String(name ?? '').trim();
    if (!cleanName || cleanName.length > 120) {
      throw new BadRequestError('List name must be between 1 and 120 characters.', 'INVALID_LIST_NAME');
    }

    const cleanColor = isValidListColor(color) ? color : 'indigo';
    const created = await listRepository.create({
      userId,
      name: cleanName,
      slug: slugify(cleanName),
      color: cleanColor,
      isDefault: Boolean(isDefault),
    });

    return formatList({ ...created, clip_count: 0 });
  }

  async function updateList(userId, listId, { name, color, isDefault }) {
    const existing = await listRepository.findByIdForUser(listId, userId);
    if (!existing) {
      throw new NotFoundError('Clipboard list not found.', 'LIST_NOT_FOUND');
    }

    const updates = {};
    if (name !== undefined) {
      const cleanName = String(name ?? '').trim();
      if (!cleanName || cleanName.length > 120) {
        throw new BadRequestError('List name must be between 1 and 120 characters.', 'INVALID_LIST_NAME');
      }
      updates.name = cleanName;
      updates.slug = slugify(cleanName);
    }

    if (color !== undefined) {
      if (!isValidListColor(color)) {
        throw new BadRequestError('Unsupported list color.', 'INVALID_COLOR');
      }
      updates.color = color;
    }

    if (isDefault !== undefined) {
      updates.isDefault = Boolean(isDefault);
    }

    const updated = await listRepository.updateForUser(listId, userId, updates);
    const lists = await listRepository.findAllByUser(userId);
    const match = lists.find((item) => item.id === updated.id);
    return formatList(match || updated);
  }

  async function deleteList(userId, listId) {
    const allLists = await listRepository.findAllByUser(userId);
    const target = allLists.find((item) => item.id === listId);
    if (!target) {
      throw new NotFoundError('Clipboard list not found.', 'LIST_NOT_FOUND');
    }
    if (allLists.length <= 1) {
      throw new BadRequestError('You must keep at least one clipboard list.', 'LAST_LIST');
    }

    await listRepository.deleteForUser(listId, userId);
    return { deleted: true };
  }

  return {
    getLists,
    getPinnedCount,
    createList,
    updateList,
    deleteList,
  };
}
