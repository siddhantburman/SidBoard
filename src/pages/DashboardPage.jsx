import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  Clock,
  Copy,
  FolderOpen,
  Layers,
  Loader2,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {useNavigate} from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import {SidBoardLogo} from '../components/SidBoardLogo.jsx';
import {APP_NAME, DEFAULT_BOARD_TITLE} from '../constants/app.js';
import {
  createNewBoard,
  duplicateBoard,
  getThemePreference,
  listBoards,
  renameBoard,
  setThemePreference,
} from '../utils/boardStorage.js';
import {BOARDS_STORE_NAME, idbDelete} from '../utils/storageUtils.js';

function formatLastModified(timestamp) {
  if (!timestamp || !Number.isFinite(Number(timestamp))) return 'Just now';
  const ts = Number(timestamp);
  const diffMs = Date.now() - ts;
  if (diffMs < 45 * 1000) return 'Just now';
  const diffMinutes = Math.floor(diffMs / 60000);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

function formatCreatedDate(timestamp) {
  if (!timestamp || !Number.isFinite(Number(timestamp))) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(Number(timestamp)));
  } catch {
    return new Date(Number(timestamp)).toLocaleDateString();
  }
}

function sortBoardList(list, sortBy) {
  return [...list].sort((a, b) => {
    if (sortBy === 'title') {
      return (a?.title || '').localeCompare(b?.title || '', undefined, {
        sensitivity: 'base',
      });
    }
    if (sortBy === 'oldest') {
      const diff = (a?.updatedAt || 0) - (b?.updatedAt || 0);
      if (diff !== 0) return diff;
      return (a?.createdAt || 0) - (b?.createdAt || 0);
    }
    if (sortBy === 'createdAt') {
      const diff = (b?.createdAt || 0) - (a?.createdAt || 0);
      if (diff !== 0) return diff;
      return (b?.updatedAt || 0) - (a?.updatedAt || 0);
    }
    const diff = (b?.updatedAt || 0) - (a?.updatedAt || 0);
    if (diff !== 0) return diff;
    return (b?.createdAt || 0) - (a?.createdAt || 0);
  });
}

export default function DashboardPage() {
  const navigate = useNavigate();

  const [theme, setTheme] = useState(() => getThemePreference());
  const [boards, setBoards] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('updatedAt');

  const [renamingBoardId, setRenamingBoardId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [confirmDeleteBoard, setConfirmDeleteBoard] = useState(null);
  const [feedbackMessage, setFeedbackMessage] = useState('');

  const renameInputRef = useRef(null);
  const feedbackTimerRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    setThemePreference(theme);
  }, [theme]);

  useEffect(() => {
    if (renamingBoardId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingBoardId]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = useCallback((message) => {
    setFeedbackMessage(message);
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = setTimeout(() => {
      setFeedbackMessage('');
    }, 2600);
  }, []);

  const loadBoards = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');

    try {
      const local = await listBoards();
      setBoards(sortBoardList(local, sortBy));
    } catch (error) {
      setErrorMessage(
        error?.message || 'Unable to load your boards.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [sortBy]);

  useEffect(() => {
    loadBoards();
  }, [loadBoards]);

  const visibleBoards = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const matching = query
      ? boards.filter((board) =>
          (board?.title || '').toLowerCase().includes(query)
        )
      : boards;
    return sortBoardList(matching, sortBy);
  }, [boards, searchQuery, sortBy]);

  const handleCreateBoard = async () => {
    if (isBusy) return;
    setIsBusy(true);
    setErrorMessage('');

    try {
      const created = await createNewBoard({
        title: DEFAULT_BOARD_TITLE,
        settings: {
          background: '#ffffff',
          gridEnabled: true,
          gridVariant: 'dots',
          snapToGrid: true,
          zoom: 1,
        },
        setAsCurrent: true,
      });
      if (!created?.id) {
        throw new Error('Could not create a new board.');
      }
      navigate(`/board/${encodeURIComponent(created.id)}`);
    } catch (error) {
      setErrorMessage(error?.message || 'Could not create a new board.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleOpenBoard = (boardId) => {
    if (!boardId) return;
    navigate(`/board/${encodeURIComponent(boardId)}`);
  };

  const startRenaming = (board) => {
    setRenamingBoardId(board.id);
    setDraftTitle(board.title || DEFAULT_BOARD_TITLE);
  };

  const cancelRename = () => {
    setRenamingBoardId(null);
    setDraftTitle('');
  };

  const commitRename = async (board) => {
    const trimmed = draftTitle.trim().slice(0, 80);
    setRenamingBoardId(null);

    if (!trimmed) {
      showFeedback('Board title cannot be empty.');
      return;
    }

    if (trimmed === board.title) return;

    setIsBusy(true);
    try {
      const updated = await renameBoard(board.id, trimmed);
      if (updated) {
        setBoards((prev) => {
          const others = prev.filter((item) => item.id !== updated.id);
          return sortBoardList([updated, ...others], sortBy);
        });
        showFeedback(`Renamed board to "${updated.title}"`);
      }
    } catch (error) {
      showFeedback(error?.message || 'Failed to rename board');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDuplicateBoard = async (board) => {
    if (!board || isBusy) return;
    setIsBusy(true);
    try {
      const duplicated = await duplicateBoard(board.id);
      if (duplicated) {
        setBoards((prev) => sortBoardList([duplicated, ...prev], sortBy));
        showFeedback(`Duplicated as "${duplicated.title}"`);
      }
    } catch (error) {
      showFeedback(error?.message || 'Failed to duplicate board');
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteBoard || isBusy) return;
    setIsBusy(true);
    try {
      await idbDelete(BOARDS_STORE_NAME, confirmDeleteBoard.id);
      await listBoards().catch(() => {});
      setBoards((prev) =>
        prev.filter((item) => item.id !== confirmDeleteBoard.id)
      );
      showFeedback(`Deleted "${confirmDeleteBoard.title}"`);
      setConfirmDeleteBoard(null);
    } catch (error) {
      setConfirmDeleteBoard(null);
      showFeedback(error?.message || 'Failed to delete board');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="h-[100dvh] w-full overflow-y-auto flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-150">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 w-full shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <SidBoardLogo size="sm" />
          <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {APP_NAME}
          </span>
          <span
            className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5"
            aria-hidden="true"
          />
          <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400">
            Dashboard
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() =>
              setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
            }
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>

          {/* New Board */}
          <button
            type="button"
            disabled={isBusy}
            onClick={handleCreateBoard}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 px-2.5 sm:px-3.5 text-xs font-medium text-white shadow-xs transition-colors disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New Board</span>
            <span className="sm:hidden">New</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-3 sm:px-6 lg:px-8 py-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Header & Controls */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Your Whiteboards
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                Think it. Draw it. Build it. Your whiteboards are saved automatically in this browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:flex-initial">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search your boards..."
                  aria-label="Search boards"
                  className="h-9 w-full sm:w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-7 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                aria-label="Sort boards"
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="updatedAt">Recently modified</option>
                <option value="oldest">Oldest modified</option>
                <option value="createdAt">Newest created</option>
                <option value="title">Title (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Board List Error Banner */}

          {errorMessage && (
            <div
              role="alert"
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={loadBoards}
                className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-red-200 dark:border-red-500/40 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium text-red-700 dark:text-red-300 hover:bg-red-100/60 dark:hover:bg-red-500/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Board List States */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
                >
                  <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800" />
                  <div className="p-3.5 space-y-2.5">
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/80" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleBoards.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 p-10 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <Layers className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {searchQuery
                  ? `No boards matching "${searchQuery}"`
                  : 'Create your first whiteboard'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {searchQuery
                  ? 'Try another search query or create a fresh whiteboard.'
                  : 'Every board you create here is saved automatically in your browser.'}
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleCreateBoard}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 px-4 text-xs font-medium text-white shadow-xs transition-colors disabled:opacity-50"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>Create New Board</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visibleBoards.map((board) => {
                const isRenaming = renamingBoardId === board.id;
                const elementCount = Array.isArray(board.elements)
                  ? board.elements.length
                  : 0;

                return (
                  <article
                    key={board.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs transition-all hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenBoard(board.id)}
                      className="relative aspect-[16/9] w-full overflow-hidden border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                    >
                      {board.thumbnail ? (
                        <img
                          src={board.thumbnail}
                          alt={`Preview of ${board.title}`}
                          className="h-full w-full object-contain bg-white transition-transform duration-200 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:14px_14px]">
                          <Layers className="h-5 w-5 text-slate-300 dark:text-slate-600" />
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 tabular-nums">
                            {elementCount === 0
                              ? 'Empty canvas'
                              : `${elementCount} object${elementCount === 1 ? '' : 's'}`}
                          </span>
                        </div>
                      )}
                    </button>

                    <div className="flex flex-1 flex-col justify-between p-3.5 gap-3">
                      <div className="min-w-0">
                        {isRenaming ? (
                          <input
                            ref={renameInputRef}
                            type="text"
                            value={draftTitle}
                            onChange={(e) => setDraftTitle(e.target.value)}
                            onBlur={() => commitRename(board)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitRename(board);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                cancelRename();
                              }
                            }}
                            maxLength={80}
                            aria-label="Rename board title"
                            className="h-7 w-full rounded-md border border-indigo-500 bg-slate-50 dark:bg-slate-800 px-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
                          />
                        ) : (
                          <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {board.title}
                          </h2>
                        )}

                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>Updated {formatLastModified(board.updatedAt)}</span>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Created {formatCreatedDate(board.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {elementCount} item{elementCount === 1 ? '' : 's'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => handleOpenBoard(board.id)}
                          className="inline-flex h-9 sm:h-8 items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-500/15 px-3 sm:px-2.5 text-xs sm:text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors"
                        >
                          <FolderOpen className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                          <span>Open</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startRenaming(board)}
                            title="Rename board"
                            aria-label={`Rename ${board.title}`}
                            className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDuplicateBoard(board)}
                            title="Duplicate board"
                            aria-label={`Duplicate ${board.title}`}
                            className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors disabled:opacity-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteBoard(board)}
                            title="Delete board"
                            aria-label={`Delete ${board.title}`}
                            className="inline-flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {feedbackMessage && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-24px)] truncate rounded-lg bg-slate-900 dark:bg-slate-800 text-white border border-slate-800 dark:border-slate-700 px-3.5 py-2 text-xs font-medium shadow-md"
        >
          {feedbackMessage}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmDeleteBoard)}
        title="Delete board?"
        message={
          confirmDeleteBoard
            ? `Permanently delete "${confirmDeleteBoard.title}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Board"
        variant="danger"
        isProcessing={isBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isBusy) setConfirmDeleteBoard(null);
        }}
      />
    </div>
  );
}
