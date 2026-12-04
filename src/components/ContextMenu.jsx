import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Group,
  Lock,
  MousePointerClick,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';

function MenuItem({
  icon: Icon,
  label,
  shortcut,
  onClick,
  disabled = false,
  danger = false,
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-4 px-3 py-2 sm:py-1.5 text-xs transition-colors focus:outline-none ${
        disabled
          ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed'
          : danger
            ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      <span className="flex items-center gap-2">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
      {shortcut && (
        <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
          {shortcut}
        </span>
      )}
    </button>
  );
}

export default function ContextMenu({
  position,
  onClose,
  hasSelection = false,
  hasLockedSelection = false,
  hasUnlockedSelection = false,
  hasClipboard = false,
  hasElements = false,
  canBringForward = false,
  canSendBackward = false,
  canGroup = false,
  canUngroup = false,
  onCopy,
  onPaste,
  onDuplicate,
  onDelete,
  onSelectAll,
  onBringToFront,
  onBringForward,
  onSendBackward,
  onSendToBack,
  onLock,
  onUnlock,
  onGroup,
  onUngroup,
}) {
  const menuRef = useRef(null);
  const [coords, setCoords] = useState(() =>
    position ? {left: position.x, top: position.y} : null
  );

  useLayoutEffect(() => {
    if (!position) {
      setCoords(null);
      return;
    }

    const menuEl = menuRef.current;
    if (!menuEl) {
      setCoords({left: position.x, top: position.y});
      return;
    }

    const rect = menuEl.getBoundingClientRect();
    const padding = 8;
    const maxLeft = Math.max(padding, window.innerWidth - rect.width - padding);
    const maxTop = Math.max(padding, window.innerHeight - rect.height - padding);

    setCoords({
      left: Math.max(padding, Math.min(maxLeft, position.x)),
      top: Math.max(padding, Math.min(maxTop, position.y)),
    });
  }, [position]);

  useEffect(() => {
    if (!position) return undefined;

    const handlePointerDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onClose?.();
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
      }
    };

    const handleScrollOrResize = () => {
      onClose?.();
    };

    window.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('touchstart', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('wheel', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('touchstart', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('wheel', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [onClose, position]);

  if (!position) return null;

  const hasAnyItem = hasSelection || hasClipboard || hasElements;
  if (!hasAnyItem) return null;

  const runAction = (fn) => {
    fn?.();
    onClose?.();
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Canvas context menu"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-50 w-52 max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-lg py-1.5 select-none"
      style={{
        left: `${coords ? coords.left : position.x}px`,
        top: `${coords ? coords.top : position.y}px`,
      }}
    >
      {hasSelection ? (
        <>
          <MenuItem
            icon={Copy}
            label="Copy"
            shortcut="Ctrl+C"
            onClick={() => runAction(onCopy)}
          />
          {hasClipboard && (
            <MenuItem
              icon={ClipboardPaste}
              label="Paste"
              shortcut="Ctrl+V"
              onClick={() => runAction(onPaste)}
            />
          )}
          <MenuItem
            icon={CopyPlus}
            label="Duplicate"
            shortcut="Ctrl+D"
            onClick={() => runAction(onDuplicate)}
          />

          <div className="my-1 h-px bg-slate-200/80 dark:bg-slate-800" />

          <MenuItem
            icon={ArrowUpToLine}
            label="Bring to Front"
            disabled={!canBringForward}
            onClick={() => runAction(onBringToFront)}
          />
          <MenuItem
            icon={ArrowUp}
            label="Bring Forward"
            disabled={!canBringForward}
            onClick={() => runAction(onBringForward)}
          />
          <MenuItem
            icon={ArrowDown}
            label="Send Backward"
            disabled={!canSendBackward}
            onClick={() => runAction(onSendBackward)}
          />
          <MenuItem
            icon={ArrowDownToLine}
            label="Send to Back"
            disabled={!canSendBackward}
            onClick={() => runAction(onSendToBack)}
          />

          {(hasUnlockedSelection || hasLockedSelection || canGroup || canUngroup) && (
            <div className="my-1 h-px bg-slate-200/80 dark:bg-slate-800" />
          )}

          {hasUnlockedSelection && (
            <MenuItem
              icon={Lock}
              label="Lock"
              shortcut="Ctrl+Shift+L"
              onClick={() => runAction(onLock)}
            />
          )}
          {hasLockedSelection && (
            <MenuItem
              icon={Unlock}
              label="Unlock"
              shortcut="Ctrl+Shift+L"
              onClick={() => runAction(onUnlock)}
            />
          )}
          {canGroup && (
            <MenuItem
              icon={Group}
              label="Group"
              shortcut="Ctrl+G"
              onClick={() => runAction(onGroup)}
            />
          )}
          {canUngroup && (
            <MenuItem
              icon={Ungroup}
              label="Ungroup"
              shortcut="Ctrl+Shift+G"
              onClick={() => runAction(onUngroup)}
            />
          )}

          {hasUnlockedSelection && (
            <>
              <div className="my-1 h-px bg-slate-200/80 dark:bg-slate-800" />
              <MenuItem
                icon={Trash2}
                label="Delete"
                shortcut="Del"
                danger
                onClick={() => runAction(onDelete)}
              />
            </>
          )}
        </>
      ) : (
        <>
          {hasClipboard && (
            <MenuItem
              icon={ClipboardPaste}
              label="Paste"
              shortcut="Ctrl+V"
              onClick={() => runAction(onPaste)}
            />
          )}
          {hasElements && (
            <MenuItem
              icon={MousePointerClick}
              label="Select All"
              shortcut="Ctrl+A"
              onClick={() => runAction(onSelectAll)}
            />
          )}
        </>
      )}
    </div>
  );
}
