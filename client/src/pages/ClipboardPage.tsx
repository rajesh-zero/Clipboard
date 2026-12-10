import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Download,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type {
  ClipItem,
  ClipboardList,
  ListColor,
  PageSizeOption,
  PaginationInfo,
} from '../types';
import { ClipCard } from '../components/ClipCard';
import { ClipComposer } from '../components/ClipComposer';
import { ClipDetailModal } from '../components/ClipDetailModal';
import { type ActiveView, ListSidebar } from '../components/ListSidebar';
import { PaginationBar } from '../components/PaginationBar';
import { SettingsModal } from '../components/SettingsModal';
import { ThemeToggle } from '../components/ThemeToggle';

const PAGE_SIZE_STORAGE_KEY = 'easyclip_page_size';

function getInitialPageSize(): PageSizeOption {
  try {
    const raw = Number(localStorage.getItem(PAGE_SIZE_STORAGE_KEY));
    if (raw === 20 || raw === 50 || raw === 100) return raw;
  } catch {
    // Ignore storage errors
  }
  return 20;
}

export function ClipboardPage() {
  const { user, logout } = useAuth();
  const [lists, setLists] = useState<ClipboardList[]>([]);
  const [pinnedCount, setPinnedCount] = useState(0);
  const [clips, setClips] = useState<ClipItem[]>([]);
  const [activeView, setActiveView] = useState<ActiveView>({ kind: 'all' });
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'text' | 'link' | 'image'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(getInitialPageSize);
  const [pagination, setPagination] = useState<PaginationInfo>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(
    user?.showComposerByDefault ?? false
  );
  const [modalClipId, setModalClipId] = useState<number | null>(null);

  useEffect(() => {
    setComposerOpen(user?.showComposerByDefault ?? false);
  }, [user?.showComposerByDefault]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const modalClip = useMemo(
    () => clips.find((c) => c.id === modalClipId) || null,
    [clips, modalClipId]
  );

  const selectedListId =
    activeView.kind === 'list' ? activeView.listId : null;

  const refreshListsAndClips = useCallback(async () => {
    const [listsRes, clipsRes] = await Promise.all([
      api.getLists(),
      api.getClips({
        listId: selectedListId,
        search: debouncedSearch || undefined,
        clipType: typeFilter === 'all' ? undefined : typeFilter,
        pinnedOnly: activeView.kind === 'pinned',
        page,
        limit: pageSize,
      }),
    ]);
    setLists(listsRes.lists);
    setPinnedCount(listsRes.pinnedCount ?? 0);
    setClips(clipsRes.clips);
    setPagination(clipsRes.pagination);
    if (clipsRes.pagination.page !== page) {
      setPage(clipsRes.pagination.page);
    }
  }, [selectedListId, debouncedSearch, typeFilter, activeView.kind, page, pageSize]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refreshListsAndClips()
      .catch(() => {
        // Handled by empty state
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshListsAndClips]);

  const totalClipCount = useMemo(
    () => lists.reduce((sum, item) => sum + item.clipCount, 0),
    [lists]
  );

  const activeHeading = useMemo(() => {
    if (activeView.kind === 'pinned') return 'Pinned Clips';
    if (activeView.kind === 'list') {
      return lists.find((l) => l.id === activeView.listId)?.name || 'Clipboard List';
    }
    return 'All Clips';
  }, [activeView, lists]);

  function handleSelectView(nextView: ActiveView) {
    setActiveView(nextView);
    setPage(1);
  }

  function handleTypeFilterChange(nextType: 'all' | 'text' | 'link' | 'image') {
    setTypeFilter(nextType);
    setPage(1);
  }

  function handlePageSizeChange(nextSize: PageSizeOption) {
    setPageSize(nextSize);
    setPage(1);
    try {
      localStorage.setItem(PAGE_SIZE_STORAGE_KEY, String(nextSize));
    } catch {
      // Ignore storage errors
    }
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleCreateList(name: string, color: ListColor) {
    const res = await api.createList(name, color);
    setLists((prev) => [...prev, res.list]);
    handleSelectView({ kind: 'list', listId: res.list.id });
    setDrawerOpen(false);
  }

  async function handleUpdateList(
    id: number,
    data: { name?: string; color?: ListColor; isDefault?: boolean }
  ) {
    await api.updateList(id, data);
    await refreshListsAndClips();
  }

  async function handleDeleteList(id: number) {
    await api.deleteList(id);
    if (activeView.kind === 'list' && activeView.listId === id) {
      handleSelectView({ kind: 'all' });
    } else {
      await refreshListsAndClips();
    }
  }

  async function handleSaveTextClip(data: {
    listId: number | null;
    title?: string;
    content: string;
    autoParseLink: boolean;
    isPinned: boolean;
  }) {
    await api.createClip(data);
    await refreshListsAndClips();
    if (!user?.showComposerByDefault) {
      setComposerOpen(false);
    }
  }

  async function handleSaveImageClip(data: {
    file: File;
    listId: number | null;
    title?: string;
    content?: string;
    isPinned: boolean;
  }) {
    await api.createImageClip(data);
    await refreshListsAndClips();
    if (!user?.showComposerByDefault) {
      setComposerOpen(false);
    }
  }

  async function handleParseUrlClip(data: {
    url: string;
    listId: number | null;
    title?: string;
    isPinned: boolean;
  }) {
    await api.parseUrlClip(data);
    await refreshListsAndClips();
    if (!user?.showComposerByDefault) {
      setComposerOpen(false);
    }
  }

  async function handleUpdateClip(
    id: number,
    data: { listId?: number; title?: string | null; content?: string; isPinned?: boolean }
  ) {
    await api.updateClip(id, data);
    await refreshListsAndClips();
  }

  async function handleDeleteClip(id: number) {
    await api.deleteClip(id);
    await refreshListsAndClips();
  }

  const exportUrl =
    activeView.kind === 'list'
      ? `/api/clips/export.csv?listId=${activeView.listId}`
      : '/api/clips/export.csv';

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open lists menu"
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5 overflow-hidden" />
            </button>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <ClipboardCheck className="h-4 w-4 overflow-hidden" />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-bold tracking-tight text-slate-900 dark:text-white">
                Easyclip
              </span>
              <span className="hidden truncate text-[11px] text-slate-500 dark:text-slate-400 sm:block">
                {user?.displayName || user?.email}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setComposerOpen((prev) => !prev)}
              aria-label={composerOpen ? 'Close new clip box' : 'Add new clip'}
              aria-expanded={composerOpen}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
                composerOpen
                  ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  : 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700'
              }`}
            >
              {composerOpen ? (
                <X className="h-5 w-5 overflow-hidden" />
              ) : (
                <Plus className="h-5 w-5 overflow-hidden" />
              )}
            </button>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            <button
              type="button"
              onClick={() => setComposerOpen((prev) => !prev)}
              aria-expanded={composerOpen}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                composerOpen
                  ? 'border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                  : 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700'
              }`}
            >
              {composerOpen ? (
                <>
                  <X className="h-4 w-4 overflow-hidden" />
                  <span>Close</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4 overflow-hidden" />
                  <span>New Clip</span>
                </>
              )}
            </button>
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Settings"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Settings className="h-4 w-4 overflow-hidden" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => logout()}
              title="Sign out"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4 overflow-hidden" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-xl dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Clipboard Lists
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4 overflow-hidden" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <ListSidebar
                lists={lists}
                activeView={activeView}
                totalClipCount={totalClipCount}
                pinnedCount={pinnedCount}
                onSelectView={(v) => {
                  handleSelectView(v);
                  setDrawerOpen(false);
                }}
                onCreateList={handleCreateList}
                onUpdateList={handleUpdateList}
                onDeleteList={handleDeleteList}
              />
            </div>

            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              {user && (
                <p className="truncate px-1 text-xs text-slate-500 dark:text-slate-400">
                  {user.displayName || user.email}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Theme
                </span>
                <ThemeToggle compact />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Settings className="h-4 w-4 overflow-hidden" />
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    logout();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <LogOut className="h-4 w-4 overflow-hidden" />
                  Sign out
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl gap-5 px-3.5 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:gap-6 sm:px-6 sm:py-6 lg:grid-cols-12">
        <aside className="hidden min-w-0 lg:col-span-3 lg:block">
          <div className="sticky top-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <ListSidebar
              lists={lists}
              activeView={activeView}
              totalClipCount={totalClipCount}
              pinnedCount={pinnedCount}
              onSelectView={handleSelectView}
              onCreateList={handleCreateList}
              onUpdateList={handleUpdateList}
              onDeleteList={handleDeleteList}
            />
          </div>
        </aside>

        <main className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-9">
          {composerOpen && lists.length > 0 && (
            <ClipComposer
              key={`${selectedListId ?? 'default'}-${user?.autoParseLinks ? '1' : '0'}`}
              lists={lists}
              selectedListId={selectedListId}
              autoParseDefault={user?.autoParseLinks ?? true}
              autoFocus={!user?.showComposerByDefault}
              onSaveTextClip={handleSaveTextClip}
              onSaveImageClip={handleSaveImageClip}
              onParseUrlClip={handleParseUrlClip}
            />
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                  {activeHeading}
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {pagination.total} {pagination.total === 1 ? 'clip' : 'clips'}
                </p>
              </div>

              <div className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                {(['all', 'text', 'link', 'image'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleTypeFilterChange(tab)}
                    className={`rounded-lg px-2 py-1 text-xs font-medium capitalize sm:px-2.5 ${
                      typeFilter === tab
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {tab === 'link' ? 'Articles' : tab === 'image' ? 'Images' : tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 overflow-hidden" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search clips..."
                  className="input-field w-full rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <a
                href={exportUrl}
                title="Export CSV"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4 overflow-hidden" />
                <span className="hidden sm:inline">CSV</span>
              </a>

              <button
                type="button"
                onClick={refreshListsAndClips}
                title="Refresh clips"
                className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-4 w-4 overflow-hidden" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Loading your clipboard...
            </div>
          ) : clips.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No clips here yet
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Tap + above to save text, an image, or an article link.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {clips.map((clip) => (
                  <ClipCard
                    key={clip.id}
                    clip={clip}
                    lists={lists}
                    showListBadge={activeView.kind !== 'list'}
                    onOpenModal={(selected) => setModalClipId(selected.id)}
                    onUpdate={handleUpdateClip}
                    onDelete={handleDeleteClip}
                  />
                ))}
              </div>

              <PaginationBar
                pagination={pagination}
                pageSize={pageSize}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
              />
            </>
          )}
        </main>
      </div>

      <ClipDetailModal
        clip={modalClip}
        lists={lists}
        onClose={() => setModalClipId(null)}
        onUpdate={handleUpdateClip}
        onDelete={handleDeleteClip}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
