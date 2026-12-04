import {useEffect, useRef, useState} from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileCode2,
  FileImage,
  FileJson,
  LayoutGrid,
  Loader2,
  LogOut,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Redo2,
  Settings,
  Share2,
  Sun,
  Undo2,
  UserCog,
} from 'lucide-react';
import {APP_NAME, DEFAULT_BOARD_TITLE} from '../constants/app.js';
import {SidBoardLogo} from './SidBoardLogo.jsx';
import Tooltip from './Tooltip.jsx';

const CANVAS_BG_SWATCHES = [
  {value: '#ffffff', label: 'White', swatchClass: 'bg-white'},
  {value: '#f8fafc', label: 'Slate', swatchClass: 'bg-slate-100'},
  {value: '#fefce8', label: 'Warm', swatchClass: 'bg-amber-50'},
  {value: '#f0fdf4', label: 'Mint', swatchClass: 'bg-emerald-50'},
  {value: '#eff6ff', label: 'Sky', swatchClass: 'bg-sky-50'},
  {value: '#0f172a', label: 'Slate Dark', swatchClass: 'bg-slate-900'},
];

function formatSavedTime(timestamp) {
  if (!timestamp || !Number.isFinite(timestamp)) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}

export default function Header({
  boardTitle,
  onTitleChange,
  saveStatus = 'saved',
  lastSavedAt = null,
  saveError = null,
  onRetrySave,
  onOpenDashboard,
  onCreateBoard,
  onOpenExport,
  onExportJson,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  theme,
  onToggleTheme,
  boardBackground = '#ffffff',
  onChangeBoardBackground = null,
  gridVariant,
  onChangeGridVariant,
  snapToGrid,
  onToggleSnapToGrid,
  showShortcuts,
  onToggleShowShortcuts,
  onActionFeedback,
  user = null,
  onOpenProfile = null,
  onLogout = null,
}) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(boardTitle);
  const [openMenu, setOpenMenu] = useState(null); // 'export' | 'share' | 'settings' | 'mobile-more' | null
  const [shareAccess, setShareAccess] = useState('view');
  const [copiedLink, setCopiedLink] = useState(false);

  const titleInputRef = useRef(null);
  const cancelingTitleRef = useRef(false);
  const menuContainerRef = useRef(null);

  useEffect(() => {
    setDraftTitle(boardTitle);
  }, [boardTitle]);

  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const commitTitle = () => {
    if (cancelingTitleRef.current) {
      cancelingTitleRef.current = false;
      return;
    }
    const trimmed = draftTitle.trim() || DEFAULT_BOARD_TITLE;
    setDraftTitle(trimmed);
    onTitleChange(trimmed);
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitTitle();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelingTitleRef.current = true;
      setDraftTitle(boardTitle);
      setIsEditingTitle(false);
    }
  };

  const toggleMenu = (menuName) => {
    setOpenMenu((prev) => (prev === menuName ? null : menuName));
  };

  const handleCopyShareLink = () => {
    const shareUrl = window.location.href;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    setCopiedLink(true);
    onActionFeedback('Board link copied to clipboard');
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleOpenExportFormat = (format) => {
    setOpenMenu(null);
    onOpenExport?.(format);
  };

  const handleDownloadJson = () => {
    setOpenMenu(null);
    onExportJson?.();
  };

  const savedTimeText = formatSavedTime(lastSavedAt);

  return (
    <header className="relative z-30 h-12 sm:h-14 w-full shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2 sm:px-3 lg:px-4 flex items-center justify-between gap-1.5 sm:gap-2 transition-colors duration-150">
      {/* Left: Brand, Boards Dashboard, Editable Title & Save Status */}
      <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1 md:flex-initial">
        <Tooltip label="Open Recent Boards" position="bottom">
          <button
            type="button"
            onClick={onOpenDashboard}
            aria-label="SidBoard Recent Boards"
            className="flex items-center gap-2 shrink-0 rounded-lg p-1 sm:px-1.5 sm:py-1 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <SidBoardLogo size="sm" />
            <span className="hidden sm:inline text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {APP_NAME}
            </span>
          </button>
        </Tooltip>

        <div
          className="hidden md:block h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0"
          aria-hidden="true"
        />

        {/* Boards Dashboard & New Board Actions (tablet & desktop; mobile uses overflow menu) */}
        <div className="hidden md:flex items-center gap-1 shrink-0">
          <Tooltip label="Recent boards dashboard" position="bottom">
            <button
              type="button"
              onClick={onOpenDashboard}
              aria-label="Boards"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 px-2 lg:px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <LayoutGrid className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Boards</span>
            </button>
          </Tooltip>

          <Tooltip label="Create new board" position="bottom">
            <button
              type="button"
              onClick={onCreateBoard}
              aria-label="New board"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
        </div>

        {/* Editable Whiteboard Title */}
        <div className="flex items-center min-w-0 flex-1 md:flex-initial">
          {isEditingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={handleTitleKeyDown}
              maxLength={80}
              aria-label="Whiteboard title"
              className="h-8 w-full max-w-[150px] sm:max-w-[190px] md:w-36 lg:w-44 rounded-md border border-indigo-500 bg-slate-50 dark:bg-slate-800 px-2 text-sm font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                cancelingTitleRef.current = false;
                setDraftTitle(boardTitle);
                setIsEditingTitle(true);
              }}
              title="Rename board"
              className="group flex items-center gap-1 rounded-md px-1.5 sm:px-2 py-1 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors max-w-full md:max-w-[145px] lg:max-w-[195px] min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <span className="truncate">{boardTitle}</span>
              <Pencil
                className="h-3 w-3 shrink-0 text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity hidden sm:inline"
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {/* Save Status Indicator */}
        {saveStatus === 'error' ? (
          <Tooltip
            label={saveError || 'Failed to save changes. Click to retry.'}
            position="bottom"
          >
            <button
              type="button"
              onClick={onRetrySave}
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-md bg-red-50 dark:bg-red-500/15 px-1.5 sm:px-2 py-1 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-500/25 whitespace-nowrap shrink-0 transition-colors"
            >
              <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Save failed · Retry</span>
            </button>
          </Tooltip>
        ) : (
          <span
            role="status"
            aria-live="polite"
            title={
              saveStatus === 'saved' && savedTimeText
                ? `Last saved at ${savedTimeText}`
                : saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'unsaved'
                    ? 'Unsaved changes'
                    : 'Saved'
            }
            className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pl-0.5"
          >
            {saveStatus === 'saving' && (
              <>
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-indigo-600 dark:text-indigo-400"
                  aria-hidden="true"
                />
                <span className="hidden lg:inline text-slate-600 dark:text-slate-300">
                  Saving...
                </span>
              </>
            )}
            {saveStatus === 'unsaved' && (
              <>
                <span
                  className="h-2 w-2 rounded-full bg-amber-500"
                  aria-hidden="true"
                />
                <span className="hidden lg:inline text-amber-700 dark:text-amber-400">
                  Unsaved changes
                </span>
              </>
            )}
            {saveStatus === 'saved' && (
              <>
                <Check
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span className="hidden lg:inline">
                  Saved
                  {savedTimeText && (
                    <span className="hidden xl:inline text-slate-400 dark:text-slate-500">
                      {' '}
                      · {savedTimeText}
                    </span>
                  )}
                </span>
              </>
            )}
          </span>
        )}
      </div>

      {/* Right: History, Export, Share, Theme, Settings & Mobile Overflow */}
      <div
        ref={menuContainerRef}
        className="relative flex items-center gap-0.5 sm:gap-1 lg:gap-1.5 shrink-0"
      >
        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5">
          <Tooltip label="Undo" shortcut="Ctrl + Z" position="bottom">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo"
              className="inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Undo2 className="h-4 w-4" />
            </button>
          </Tooltip>
          <Tooltip label="Redo" shortcut="Ctrl + Shift + Z" position="bottom">
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              aria-label="Redo"
              className="inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </Tooltip>
        </div>

        <div
          className="hidden md:block h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5"
          aria-hidden="true"
        />

        {/* Export Button */}
        <Tooltip label="Export board" position="bottom">
          <button
            type="button"
            onClick={() => toggleMenu('export')}
            aria-expanded={openMenu === 'export'}
            aria-label="Export"
            className={`inline-flex h-10 w-10 md:w-auto md:h-9 items-center justify-center gap-1.5 rounded-lg md:px-2.5 lg:px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              openMenu === 'export'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 md:border md:border-slate-200 md:dark:border-slate-700/80'
            }`}
          >
            <Download className="h-4 w-4 md:h-3.5 md:w-3.5" />
            <span className="hidden md:inline">Export</span>
          </button>
        </Tooltip>

        {/* Share Button (tablet & desktop) */}
        <Tooltip label="Share board" position="bottom">
          <button
            type="button"
            onClick={() => toggleMenu('share')}
            aria-expanded={openMenu === 'share'}
            aria-label="Share"
            className="hidden md:inline-flex h-9 items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 px-2.5 lg:px-3.5 text-xs font-medium text-white shadow-xs transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>Share</span>
          </button>
        </Tooltip>

        <div
          className="hidden md:block h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5"
          aria-hidden="true"
        />

        {/* Theme Toggle (tablet & desktop) */}
        <Tooltip
          label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          position="bottom"
        >
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </Tooltip>

        {/* Settings Button (tablet & desktop) */}
        <Tooltip label="Settings" position="bottom">
          <button
            type="button"
            onClick={() => toggleMenu('settings')}
            aria-expanded={openMenu === 'settings'}
            aria-label="Settings"
            className={`hidden md:inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              openMenu === 'settings'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </Tooltip>

        {/* Authenticated User & Logout (tablet & desktop) */}
        {user && (
          <>
            <div
              className="hidden md:block h-4 w-px bg-slate-200 dark:bg-slate-800 mx-0.5"
              aria-hidden="true"
            />
            <Tooltip label="Profile & account settings" position="bottom">
              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="Open profile settings"
                className="hidden md:flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 pl-1 pr-1 xl:pr-2.5 py-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                {user.profilePicture ? (
                  <img
                    src={user.profilePicture}
                    alt={user.fullName || 'Profile avatar'}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 shrink-0 rounded-md object-cover bg-slate-200 dark:bg-slate-700"
                  />
                ) : (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-[11px] font-semibold text-white">
                    {(user.fullName || user.email || 'U')
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
                <span className="hidden xl:inline max-w-[110px] truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                  {user.fullName || user.email}
                </span>
              </button>
            </Tooltip>
            {onLogout && (
              <Tooltip label="Log out" position="bottom">
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="Log out"
                  className="hidden md:inline-flex h-9 w-9 xl:w-auto xl:px-2.5 items-center justify-center gap-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  <LogOut className="h-4 w-4 xl:h-3.5 xl:w-3.5" />
                  <span className="hidden xl:inline">Log out</span>
                </button>
              </Tooltip>
            )}
          </>
        )}

        {/* Mobile Overflow Menu Button (< 768px) */}
        <button
          type="button"
          onClick={() => toggleMenu('mobile-more')}
          aria-expanded={openMenu === 'mobile-more'}
          aria-label="More actions"
          className={`md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            openMenu === 'mobile-more'
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <MoreVertical className="h-4 w-4" />
        </button>

        {/* Mobile Overflow Popover */}
        {openMenu === 'mobile-more' && (
          <div className="md:hidden absolute right-0 top-11 w-64 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-2 z-50 space-y-1">
            {/* Save Status Row */}
            <div className="flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-800/60 px-2.5 py-2 text-xs">
              {saveStatus === 'error' ? (
                <button
                  type="button"
                  onClick={() => {
                    onRetrySave?.();
                  }}
                  className="flex w-full items-center justify-between text-red-600 dark:text-red-400 font-medium"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Save failed
                  </span>
                  <span className="underline">Retry</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  {saveStatus === 'saving' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                  ) : saveStatus === 'unsaved' ? (
                    <span className="h-2 w-2 rounded-full bg-amber-500" />
                  ) : (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                  <span>
                    {saveStatus === 'saving'
                      ? 'Saving...'
                      : saveStatus === 'unsaved'
                        ? 'Unsaved changes'
                        : savedTimeText
                          ? `Saved · ${savedTimeText}`
                          : 'All changes saved'}
                  </span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onOpenDashboard?.();
              }}
              className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <LayoutGrid className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Recent Boards</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                onCreateBoard?.();
              }}
              className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>New Board</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenMenu('share')}
              className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 transition-colors"
            >
              <Share2 className="h-4 w-4" />
              <span>Share Board</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full flex items-center justify-between rounded-lg px-2.5 py-2.5 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <span className="inline-flex items-center gap-2.5">
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-500" />
                ) : (
                  <Moon className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                )}
                <span>
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </span>
              </span>
            </button>

            <div className="border-t border-slate-100 dark:border-slate-800 my-1 pt-2 px-2.5 space-y-2.5 pb-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Canvas Preferences
              </div>

              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Grid pattern
                </div>
                <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => onChangeGridVariant('dots')}
                    className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                      gridVariant === 'dots'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Dots
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeGridVariant('lines')}
                    className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                      gridVariant === 'lines'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Lines
                  </button>
                </div>
              </div>

              <label className="flex items-center justify-between cursor-pointer py-0.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Snap to grid
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={snapToGrid}
                  onClick={onToggleSnapToGrid}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    snapToGrid
                      ? 'bg-indigo-600 dark:bg-indigo-500'
                      : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      snapToGrid ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>

              {onChangeBoardBackground && (
                <div>
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Canvas background
                  </div>
                  <div className="flex items-center gap-1.5">
                    {CANVAS_BG_SWATCHES.map((swatch) => {
                      const active = boardBackground === swatch.value;
                      return (
                        <button
                          key={swatch.value}
                          type="button"
                          onClick={() => onChangeBoardBackground(swatch.value)}
                          title={swatch.label}
                          aria-label={`Set canvas background to ${swatch.label}`}
                          aria-pressed={active}
                          className={`h-6 w-6 rounded-md border ${swatch.swatchClass} ${
                            active
                              ? 'border-indigo-600 ring-2 ring-indigo-500/40'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between cursor-pointer py-0.5">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Show tool shortcuts
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showShortcuts}
                  onClick={onToggleShowShortcuts}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    showShortcuts
                      ? 'bg-indigo-600 dark:bg-indigo-500'
                      : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      showShortcuts ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>

            {user && (
              <div className="border-t border-slate-100 dark:border-slate-800 mt-1 pt-2 px-1 space-y-1.5">
                <div className="flex items-center gap-2.5 px-1.5 py-1">
                  {user.profilePicture ? (
                    <img
                      src={user.profilePicture}
                      alt={user.fullName || 'Profile avatar'}
                      referrerPolicy="no-referrer"
                      className="h-7 w-7 shrink-0 rounded-lg object-cover bg-slate-200 dark:bg-slate-700"
                    />
                  ) : (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-semibold text-white">
                      {(user.fullName || user.email || 'U')
                        .trim()
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                      {user.fullName || 'Account'}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {user.email}
                    </div>
                  </div>
                </div>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenProfile();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <UserCog className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <span>Profile Settings</span>
                  </button>
                )}
                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Log out</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Export Popover */}
        {openMenu === 'export' && (
          <div className="absolute right-0 top-11 sm:top-12 w-60 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-2 z-50">
            <div className="px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              Export whiteboard
            </div>
            <div className="mt-1 space-y-0.5">
              <button
                type="button"
                onClick={() => handleOpenExportFormat('png')}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <FileImage className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    PNG Image
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    High-resolution raster export
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleOpenExportFormat('svg')}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <FileCode2 className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    SVG Vector
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Scalable vector graphics
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <FileJson className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    SidBoard File
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Editable scene JSON
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Share Popover */}
        {openMenu === 'share' && (
          <div className="absolute right-0 top-11 sm:top-12 w-72 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 z-50">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              Share "{boardTitle}"
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Invite collaborators or share a read-only snapshot link.
            </p>
            <div className="mt-3 flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => setShareAccess('view')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  shareAccess === 'view'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Can view
              </button>
              <button
                type="button"
                onClick={() => setShareAccess('edit')}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  shareAccess === 'edit'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Can edit
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600 px-3 py-2 text-xs font-medium text-white transition-colors"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy board link</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Settings Popover */}
        {openMenu === 'settings' && (
          <div className="absolute right-0 top-11 sm:top-12 w-64 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-3.5 z-50">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Canvas preferences
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Grid pattern
                </div>
                <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => onChangeGridVariant('dots')}
                    className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                      gridVariant === 'dots'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Dots
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeGridVariant('lines')}
                    className={`flex-1 rounded-md py-1 text-xs font-medium transition-colors ${
                      gridVariant === 'lines'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Lines
                  </button>
                </div>
              </div>

              {onChangeBoardBackground && (
                <div>
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Canvas background
                  </div>
                  <div className="flex items-center gap-1.5">
                    {CANVAS_BG_SWATCHES.map((swatch) => {
                      const active = boardBackground === swatch.value;
                      return (
                        <button
                          key={swatch.value}
                          type="button"
                          onClick={() => onChangeBoardBackground(swatch.value)}
                          title={swatch.label}
                          aria-label={`Set canvas background to ${swatch.label}`}
                          aria-pressed={active}
                          className={`h-6 w-6 rounded-md border ${swatch.swatchClass} ${
                            active
                              ? 'border-indigo-600 ring-2 ring-indigo-500/40'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Snap to grid
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={snapToGrid}
                  onClick={onToggleSnapToGrid}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    snapToGrid
                      ? 'bg-indigo-600 dark:bg-indigo-500'
                      : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      snapToGrid ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Show tool shortcuts
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showShortcuts}
                  onClick={onToggleShowShortcuts}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    showShortcuts
                      ? 'bg-indigo-600 dark:bg-indigo-500'
                      : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      showShortcuts ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
