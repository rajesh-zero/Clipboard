import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  ImagePlus,
  Loader2,
  Pin,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import type { ClipboardList } from '../types';
import { extractStandaloneUrl, formatBytes } from '../utils/format';

interface ClipComposerProps {
  lists: ClipboardList[];
  selectedListId: number | null;
  autoParseDefault: boolean;
  autoFocus?: boolean;
  onSaveTextClip: (data: {
    listId: number | null;
    title?: string;
    content: string;
    autoParseLink: boolean;
    isPinned: boolean;
  }) => Promise<void>;
  onSaveImageClip: (data: {
    file: File;
    listId: number | null;
    title?: string;
    content?: string;
    isPinned: boolean;
  }) => Promise<void>;
  onParseUrlClip: (data: {
    url: string;
    listId: number | null;
    title?: string;
    isPinned: boolean;
  }) => Promise<void>;
}

export function ClipComposer({
  lists,
  selectedListId,
  autoParseDefault,
  autoFocus = false,
  onSaveTextClip,
  onSaveImageClip,
  onParseUrlClip,
}: ClipComposerProps) {
  const defaultList = lists.find((l) => l.isDefault) || lists[0];
  const [targetListId, setTargetListId] = useState<number | ''>(
    selectedListId || defaultList?.id || ''
  );
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showTitle, setShowTitle] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [autoParseLinks, setAutoParseLinks] = useState(autoParseDefault);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!imageFile) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const detectedUrl = useMemo(
    () => (imageFile ? null : extractStandaloneUrl(content)),
    [content, imageFile]
  );

  const effectiveListId =
    targetListId !== ''
      ? Number(targetListId)
      : selectedListId || defaultList?.id || null;

  function attachImageFile(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Only PNG, JPEG, WEBP, or GIF images are supported.');
      return;
    }
    setError(null);
    setImageFile(file);
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          attachImageFile(file);
          return;
        }
      }
    }
  }

  function handleDrop(e: React.DragEvent<HTMLElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      attachImageFile(file);
    }
  }

  async function submitClip(forceParseMode?: 'parse' | 'raw') {
    if (saving) return;
    const trimmed = content.trim();
    if (!imageFile && !trimmed) return;

    setSaving(true);
    setError(null);
    try {
      if (imageFile) {
        await onSaveImageClip({
          file: imageFile,
          listId: effectiveListId,
          title: title.trim() || undefined,
          content: trimmed || undefined,
          isPinned,
        });
      } else {
        const shouldParse =
          forceParseMode === 'parse'
            ? true
            : forceParseMode === 'raw'
              ? false
              : Boolean(detectedUrl && autoParseLinks);

        if (detectedUrl && shouldParse) {
          await onParseUrlClip({
            url: detectedUrl,
            listId: effectiveListId,
            title: title.trim() || undefined,
            isPinned,
          });
        } else {
          await onSaveTextClip({
            listId: effectiveListId,
            title: title.trim() || undefined,
            content: trimmed,
            autoParseLink: false,
            isPinned,
          });
        }
      }

      setContent('');
      setTitle('');
      setImageFile(null);
      setIsPinned(false);
      setShowTitle(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save clip. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submitClip();
    }
  }

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`min-w-0 rounded-2xl border bg-white p-3.5 shadow-sm transition-colors dark:bg-slate-900 sm:p-5 ${
        dragging
          ? 'border-indigo-500 ring-2 ring-indigo-500/20'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="mb-3 flex items-center gap-2">
        <select
          value={effectiveListId ?? ''}
          onChange={(e) => setTargetListId(e.target.value ? Number(e.target.value) : '')}
          aria-label="Target clipboard list"
          className="input-field min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:flex-none"
        >
          {lists.map((list) => (
            <option key={list.id} value={list.id}>
              {list.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Attach image"
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
            imageFile
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <ImagePlus className="h-3.5 w-3.5 overflow-hidden" />
          <span>Image</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            attachImageFile(e.target.files?.[0] || null);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          onClick={() => setShowTitle((prev) => !prev)}
          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
            showTitle
              ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          + Title
        </button>
      </div>

      {showTitle && (
        <div className="mb-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Optional title (auto-filled for parsed articles)"
            maxLength={500}
            className="input-field w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
      )}

      {imageFile && imagePreviewUrl && (
        <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/70">
          <img
            src={imagePreviewUrl}
            alt="Image preview"
            className="h-16 w-16 shrink-0 rounded-lg object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              {imageFile.name || 'Pasted image'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {formatBytes(imageFile.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setImageFile(null)}
            aria-label="Remove image"
            className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <X className="h-4 w-4 overflow-hidden" />
          </button>
        </div>
      )}

      <textarea
        rows={imageFile ? 2 : 3}
        autoFocus={autoFocus}
        value={content}
        onChange={(e) => {
          setContent(e.target.value);
          if (error) setError(null);
        }}
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
        placeholder={
          imageFile
            ? 'Optional caption or note for this image...'
            : 'Paste text, an image, or an article link (https://...) here...'
        }
        className="input-field w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-white dark:placeholder-slate-500 dark:focus:bg-slate-800"
      />

      {detectedUrl && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 dark:border-indigo-900/70 dark:bg-indigo-950/40">
          <div className="flex items-center gap-2 text-xs text-indigo-800 dark:text-indigo-200">
            <Sparkles className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400 overflow-hidden" />
            <span>
              Link detected —{' '}
              {autoParseLinks
                ? 'will automatically extract and save full article text.'
                : 'ready to parse article text or save raw URL.'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => submitClip('raw')}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-300"
            >
              Save Link Only
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => submitClip('parse')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin overflow-hidden" />
              ) : (
                <Globe className="h-3.5 w-3.5 overflow-hidden" />
              )}
              Parse & Save Article
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-3 sm:justify-start">
          {!imageFile && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoParseLinks}
                onChange={(e) => setAutoParseLinks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Auto-parse links</span>
            </label>
          )}

          <button
            type="button"
            onClick={() => setIsPinned((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
              isPinned
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
            }`}
          >
            <Pin className="h-3.5 w-3.5 overflow-hidden" />
            {isPinned ? 'Pinned' : 'Pin'}
          </button>
        </div>

        <button
          type="button"
          disabled={saving || (!imageFile && !content.trim())}
          onClick={() => submitClip()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:py-2"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin overflow-hidden" />
          ) : (
            <Plus className="h-4 w-4 overflow-hidden" />
          )}
          {imageFile
            ? 'Save Image'
            : detectedUrl && autoParseLinks
              ? 'Parse & Save Article'
              : 'Save Clip'}
        </button>
      </div>
    </section>
  );
}
