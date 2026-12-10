import React, { useState } from 'react';
import {
  Check,
  FolderPlus,
  Layers,
  Pencil,
  Pin,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { ClipboardList, ListColor } from '../types';
import { getListColorMeta, LIST_COLORS } from '../utils/format';

export type ActiveView =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'list'; listId: number };

interface ListSidebarProps {
  lists: ClipboardList[];
  activeView: ActiveView;
  totalClipCount: number;
  pinnedCount: number;
  onSelectView: (view: ActiveView) => void;
  onCreateList: (name: string, color: ListColor) => Promise<void>;
  onUpdateList: (
    id: number,
    data: { name?: string; color?: ListColor; isDefault?: boolean }
  ) => Promise<void>;
  onDeleteList: (id: number) => Promise<void>;
}

export function ListSidebar({
  lists,
  activeView,
  totalClipCount,
  pinnedCount,
  onSelectView,
  onCreateList,
  onUpdateList,
  onDeleteList,
}: ListSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<ListColor>('indigo');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<ListColor>('indigo');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onCreateList(newName.trim(), newColor);
      setNewName('');
      setNewColor('indigo');
      setCreating(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create list');
    } finally {
      setBusy(false);
    }
  }

  function startEditing(list: ClipboardList) {
    setEditingId(list.id);
    setEditName(list.name);
    setEditColor(list.color);
    setError(null);
  }

  async function handleSaveEdit(listId: number) {
    if (!editName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onUpdateList(listId, { name: editName.trim(), color: editColor });
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update list');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(list: ClipboardList) {
    if (lists.length <= 1) return;
    setBusy(true);
    setError(null);
    try {
      await onDeleteList(list.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete list');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="space-y-1">
        <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Views
        </p>
        <button
          type="button"
          onClick={() => onSelectView({ kind: 'all' })}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
            activeView.kind === 'all'
              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 overflow-hidden" />
            All Clips
          </span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {totalClipCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectView({ kind: 'pinned' })}
          className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
            activeView.kind === 'pinned'
              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Pin className="h-4 w-4 overflow-hidden" />
            Pinned
          </span>
          <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {pinnedCount}
          </span>
        </button>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Lists
          </p>
          <button
            type="button"
            onClick={() => {
              setCreating((prev) => !prev);
              setError(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
          >
            <FolderPlus className="h-3.5 w-3.5 overflow-hidden" />
            New
          </button>
        </div>

        {creating && (
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="List name (e.g. Reading)"
              maxLength={120}
              autoFocus
              className="input-field w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="mt-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {LIST_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setNewColor(c.id)}
                    aria-label={c.label}
                    className={`h-4 w-4 rounded-full ${c.dotClass} ${
                      newColor === c.id ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900' : ''
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !newName.trim()}
                  className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Add
                </button>
              </div>
            </div>
          </form>
        )}

        {error && (
          <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="space-y-1">
          {lists.map((list) => {
            const isActive = activeView.kind === 'list' && activeView.listId === list.id;
            const colorMeta = getListColorMeta(list.color);
            const isEditing = editingId === list.id;

            if (isEditing) {
              return (
                <div
                  key={list.id}
                  className="rounded-xl border border-indigo-300 bg-white p-2.5 dark:border-indigo-700 dark:bg-slate-900"
                >
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={120}
                    className="input-field w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <div className="mt-2.5 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {LIST_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setEditColor(c.id)}
                          aria-label={c.label}
                          className={`h-4 w-4 rounded-full ${c.dotClass} ${
                            editColor === c.id ? 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-900' : ''
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel editing"
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        <X className="h-3.5 w-3.5 overflow-hidden" />
                      </button>
                      <button
                        type="button"
                        disabled={busy || !editName.trim()}
                        onClick={() => handleSaveEdit(list.id)}
                        aria-label="Save list"
                        className="rounded-lg bg-indigo-600 p-1.5 text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5 overflow-hidden" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={list.id}
                className={`group flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectView({ kind: 'list', listId: list.id })}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left font-medium"
                >
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorMeta.dotClass}`} />
                  <span className="truncate">{list.name}</span>
                  {list.isDefault && (
                    <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400 overflow-hidden" />
                  )}
                </button>

                <div className="ml-2 flex items-center gap-1">
                  <div className="hidden items-center gap-0.5 group-hover:flex">
                    {!list.isDefault && (
                      <button
                        type="button"
                        title="Set as default list"
                        onClick={() => onUpdateList(list.id, { isDefault: true })}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-amber-500 dark:hover:bg-slate-700"
                      >
                        <Star className="h-3 w-3 overflow-hidden" />
                      </button>
                    )}
                    <button
                      type="button"
                      title="Rename list"
                      onClick={() => startEditing(list)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-3 w-3 overflow-hidden" />
                    </button>
                    {lists.length > 1 && (
                      <button
                        type="button"
                        title="Delete list"
                        onClick={() => handleDelete(list)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3 w-3 overflow-hidden" />
                      </button>
                    )}
                  </div>
                  <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {list.clipCount}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
