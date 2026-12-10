import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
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

interface ClipDetailModalProps {
  clip: ClipItem | null;
  lists: ClipboardList[];
  onClose: () => void;
  onUpdate: (
    id: number,
    data: { listId?: number; title?: string | null; content?: string; isPinned?: boolean }
  ) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

export function ClipDetailModal({
  clip,
  lists,
  onClose,
  onUpdate,
  onDelete,
}: ClipDetailModalProps) {
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editListId, setEditListId] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!clip) return;
    setEditing(false);
    setEditName(clip.title || '');
    setEditDescription(clip.content);
    setEditListId(clip.listId);
    setError(null);
    setCopied(false);
  }, [clip]);

  useEffect(() => {
    if (!clip) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clip, onClose]);

  if (!clip) return null;

  const listColorMeta = getListColorMeta(clip.listColor);
  const isImage = clip.clipType === 'image';
  const imageUrl = isImage ? `/api/clips/${clip.id}/image` : null;
  const copyPayload = clip.content || clip.title || '';

  async function handleCopy() {
    const ok = imageUrl
      ? await copyImageToClipboard(imageUrl)
      : await copyTextToClipboard(copyPayload);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  async function handleSaveEdit() {
    const cleanTitle = editName.trim();
    const cleanContent = editDescription.trim();
    if (!isImage && !cleanContent) {
      setError('Clip content cannot be empty.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onUpdate(clip!.id, {
        listId: editListId,
        title: cleanTitle || null,
        content: cleanContent,
      });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update clip.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    await onDelete(clip!.id);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={clip.title || 'Clip details'}
      onClick={onClose}
    >
      <div
        className="flex h-[88vh] max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:h-auto sm:max-h-[85vh] sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-800 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {clip.listName && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${listColorMeta.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${listColorMeta.dotClass}`} />
                  {clip.listName}
                </span>
              )}
              {clip.clipType === 'link' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Globe className="h-3 w-3 overflow-hidden" />
                  Article
                </span>
              )}
              {isImage && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  <ImageIcon className="h-3 w-3 overflow-hidden" />
                  Image{clip.mediaSizeBytes ? ` · ${formatBytes(clip.mediaSizeBytes)}` : ''}
                </span>
              )}
              {clip.metadata?.readingMinutes && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {clip.metadata.wordCount} words · {clip.metadata.readingMinutes} min read
                </span>
              )}
              <span className="text-xs text-slate-400 dark:text-slate-500">
                {formatRelativeTime(clip.createdAt)}
              </span>
            </div>

            {!editing && clip.title && (
              <h2 className="text-base font-bold leading-snug text-slate-900 dark:text-white sm:text-lg">
                {clip.title}
              </h2>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="shrink-0 rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5 overflow-hidden" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {editing ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Title (optional)
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  maxLength={MAX_TITLE_LENGTH}
                  placeholder="Optional title"
                  className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  List
                </label>
                <select
                  value={editListId}
                  onChange={(e) => setEditListId(Number(e.target.value))}
                  className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Content
                </label>
                <textarea
                  rows={8}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Clip text or article body"
                  className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {error && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {imageUrl && (
                <div className="overflow-hidden rounded-xl bg-slate-100 p-2 dark:bg-slate-800/70">
                  <img
                    src={imageUrl}
                    alt={clip.title || 'Clipboard image'}
                    className="mx-auto max-h-[55vh] w-auto max-w-full rounded-lg object-contain"
                  />
                </div>
              )}

              {clip.sourceUrl && (
                <a
                  href={clip.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <span className="truncate">{clip.sourceUrl}</span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 overflow-hidden" />
                </a>
              )}

              {clip.content ? (
                <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {clip.content}
                </div>
              ) : !imageUrl ? (
                <p className="text-xs italic text-slate-400 dark:text-slate-500">
                  No description added.
                </p>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-950/40 sm:px-6 sm:pb-3">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving || (!isImage && !editDescription.trim())}
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5 overflow-hidden" />
                Save Changes
              </button>
            </>
          ) : (
            <>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  title={clip.isPinned ? 'Unpin clip' : 'Pin clip'}
                  aria-label={clip.isPinned ? 'Unpin clip' : 'Pin clip'}
                  onClick={() => onUpdate(clip.id, { isPinned: !clip.isPinned })}
                  className={`inline-flex items-center justify-center rounded-xl border p-2 ${
                    clip.isPinned
                      ? 'border-amber-300 bg-amber-50 text-amber-600 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-400'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  <Pin className="h-4 w-4 overflow-hidden" />
                </button>

                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 sm:px-3"
                >
                  <Pencil className="h-3.5 w-3.5 overflow-hidden" />
                  Edit
                </button>

                <button
                  type="button"
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:bg-slate-900 dark:text-rose-400 sm:px-3"
                >
                  <Trash2 className="h-3.5 w-3.5 overflow-hidden" />
                  Delete
                </button>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {imageUrl && (
                  <a
                    href={imageUrl}
                    download={clip.metadata?.originalName || `easyclip-${clip.id}`}
                    title="Download image"
                    aria-label="Download image"
                    className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-4 w-4 overflow-hidden" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition-colors sm:px-4 ${
                    copied
                      ? 'bg-emerald-600'
                      : 'bg-indigo-600 hover:bg-indigo-700'
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 overflow-hidden" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 overflow-hidden" />
                      {isImage ? 'Copy Image' : 'Copy Text'}
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
