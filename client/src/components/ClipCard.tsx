import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Maximize2,
  Pencil,
  Pin,
  Trash2,
  X,
} from 'lucide-react';
import type { ClipItem, ClipboardList } from '../types';
import {
  copyImageToClipboard,
  copyTextToClipboard,
  formatBytes,
  formatRelativeTime,
  getListColorMeta,
} from '../utils/format';

const MAX_TITLE_LENGTH = 500;

interface ClipCardProps {
  clip: ClipItem;
  lists: ClipboardList[];
  showListBadge?: boolean;
  onOpenModal: (clip: ClipItem) => void;
  onUpdate: (
    id: number,
    data: { listId?: number; title?: string | null; content?: string; isPinned?: boolean }
  ) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function ClipCard({
  clip,
  lists,
  showListBadge = true,
  onOpenModal,
  onUpdate,
  onDelete,
}: ClipCardProps) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(clip.title || '');
  const [editContent, setEditContent] = useState(clip.content);
  const [editListId, setEditListId] = useState(clip.listId);
  const [saving, setSaving] = useState(false);

  const isImage = clip.clipType === 'image';
  const imageUrl = isImage ? `/api/clips/${clip.id}/image` : null;
  const isLong =
    !isImage && (clip.content.length > 130 || clip.content.split('\n').length > 2);
  const listColorMeta = getListColorMeta(clip.listColor);

  async function handleCopy() {
    const ok = imageUrl
      ? await copyImageToClipboard(imageUrl)
      : await copyTextToClipboard(clip.content);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleSaveEdit() {
    if (!isImage && !editContent.trim()) return;
    setSaving(true);
    try {
      await onUpdate(clip.id, {
        listId: editListId,
        title: editTitle.trim() || null,
        content: editContent.trim(),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (editing) {
    return (
      <article className="min-w-0 rounded-2xl border border-indigo-300 bg-white p-4 shadow-sm dark:border-indigo-700 dark:bg-slate-900">
        <div className="mb-3 grid gap-2 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Title (optional)"
              maxLength={MAX_TITLE_LENGTH}
              className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <select
            value={editListId}
            onChange={(e) => setEditListId(Number(e.target.value))}
            className="input-field rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        <textarea
          rows={isImage ? 3 : 5}
          value={editContent}
          onChange={(e) => setEditContent(e.target.value)}
          placeholder={isImage ? 'Optional caption or note' : undefined}
          className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />

        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-3.5 w-3.5 overflow-hidden" />
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || (!isImage && !editContent.trim())}
            onClick={handleSaveEdit}
            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5 overflow-hidden" />
            Save
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`group min-w-0 overflow-hidden rounded-2xl border bg-white p-3.5 shadow-sm transition-colors dark:bg-slate-900 sm:p-4 ${
        clip.isPinned
          ? 'border-amber-300/90 dark:border-amber-700/70'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {showListBadge && clip.listName && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${listColorMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${listColorMeta.dotClass}`} />
              {clip.listName}
            </span>
          )}

          {clip.clipType === 'link' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Globe className="h-3 w-3 overflow-hidden" />
              Article
            </span>
          )}

          {isImage && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
              <ImageIcon className="h-3 w-3 overflow-hidden" />
              Image{clip.mediaSizeBytes ? ` · ${formatBytes(clip.mediaSizeBytes)}` : ''}
            </span>
          )}

          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {formatRelativeTime(clip.createdAt)}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70'
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 overflow-hidden" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 overflow-hidden" />
                Copy
              </>
            )}
          </button>

          <button
            type="button"
            title={clip.isPinned ? 'Unpin clip' : 'Pin clip'}
            onClick={() => onUpdate(clip.id, { isPinned: !clip.isPinned })}
            className={`rounded-xl p-1.5 transition-colors ${
              clip.isPinned
                ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Pin className="h-4 w-4 overflow-hidden" />
          </button>

          <button
            type="button"
            title="Edit clip"
            onClick={() => {
              setEditTitle(clip.title || '');
              setEditContent(clip.content);
              setEditListId(clip.listId);
              setEditing(true);
            }}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <Pencil className="h-4 w-4 overflow-hidden" />
          </button>

          <button
            type="button"
            title="Delete clip"
            onClick={() => onDelete(clip.id)}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4 overflow-hidden" />
          </button>
        </div>
      </div>

      {clip.title && (
        <button
          type="button"
          onClick={() => onOpenModal(clip)}
          className="mb-1 block w-full text-left text-sm font-semibold leading-snug text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400 sm:text-base"
        >
          {clip.title}
        </button>
      )}

      {(clip.sourceUrl || clip.metadata?.readingMinutes) && (
        <div className="mb-1.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
          {clip.sourceUrl && (
            <a
              href={clip.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-w-0 max-w-full items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <span className="truncate">{clip.sourceUrl}</span>
              <ExternalLink className="h-3 w-3 shrink-0 overflow-hidden" />
            </a>
          )}
          {clip.metadata?.readingMinutes && (
            <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
              {clip.metadata.wordCount} words · {clip.metadata.readingMinutes} min read
            </span>
          )}
        </div>
      )}

      {imageUrl && (
        <button
          type="button"
          onClick={() => onOpenModal(clip)}
          className="mb-2 block w-full overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800/70"
        >
          <img
            src={imageUrl}
            alt={clip.title || 'Saved clipboard image'}
            loading="lazy"
            className="max-h-52 w-full object-contain"
          />
        </button>
      )}

      {clip.content && (
        <div
          onClick={() => onOpenModal(clip)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenModal(clip);
            }
          }}
          className="line-clamp-2 cursor-pointer whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300"
        >
          {clip.content}
        </div>
      )}

      {isLong && (
        <button
          type="button"
          onClick={() => onOpenModal(clip)}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
        >
          <Maximize2 className="h-3 w-3 overflow-hidden" />
          Read full text
        </button>
      )}
    </article>
  );
}
