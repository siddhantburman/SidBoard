import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  Group,
  Lock,
  Ungroup,
  Unlock,
} from 'lucide-react';

export default function LayerControls({
  canBringForward = false,
  canSendBackward = false,
  hasLocked = false,
  hasUnlocked = false,
  canGroup = false,
  canUngroup = false,
  onBringToFront,
  onBringForward,
  onSendBackward,
  onSendToBack,
  onLock,
  onUnlock,
  onGroup,
  onUngroup,
}) {
  return (
    <div className="space-y-3 pt-3 border-t border-slate-200/80 dark:border-slate-800">
      {/* Layer Ordering */}
      <div>
        <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
          Layer order
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onBringToFront}
            disabled={!canBringForward}
            title="Bring to Front (Ctrl+Shift+])"
            aria-label="Bring to Front"
            className="flex h-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowUpToLine className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onBringForward}
            disabled={!canBringForward}
            title="Bring Forward (Ctrl+])"
            aria-label="Bring Forward"
            className="flex h-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onSendBackward}
            disabled={!canSendBackward}
            title="Send Backward (Ctrl+[)"
            aria-label="Send Backward"
            className="flex h-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onSendToBack}
            disabled={!canSendBackward}
            title="Send to Back (Ctrl+Shift+[)"
            aria-label="Send to Back"
            className="flex h-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Lock / Unlock & Group / Ungroup */}
      <div className="grid grid-cols-2 gap-1.5">
        {hasLocked && !hasUnlocked ? (
          <button
            type="button"
            onClick={onUnlock}
            title="Unlock selected (Ctrl+Shift+L)"
            aria-label="Unlock selected"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-2.5 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <Unlock className="h-3.5 w-3.5" />
            <span>Unlock</span>
          </button>
        ) : hasLocked && hasUnlocked ? (
          <>
            <button
              type="button"
              onClick={onLock}
              title="Lock all selected"
              aria-label="Lock selected"
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock</span>
            </button>
            <button
              type="button"
              onClick={onUnlock}
              title="Unlock all selected"
              aria-label="Unlock selected"
              className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-2 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>Unlock</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onLock}
            title="Lock selected (Ctrl+Shift+L)"
            aria-label="Lock selected"
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock</span>
          </button>
        )}

        {!(hasLocked && hasUnlocked) && (
          <>
            {canGroup ? (
              <button
                type="button"
                onClick={onGroup}
                title="Group selected (Ctrl+G)"
                aria-label="Group selected"
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Group className="h-3.5 w-3.5" />
                <span>Group</span>
              </button>
            ) : canUngroup ? (
              <button
                type="button"
                onClick={onUngroup}
                title="Ungroup selected (Ctrl+Shift+G)"
                aria-label="Ungroup selected"
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 px-2.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                <Ungroup className="h-3.5 w-3.5" />
                <span>Ungroup</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                title="Select 2 or more objects to group"
                aria-label="Group selected"
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 px-2.5 text-xs font-medium text-slate-400 dark:text-slate-500 opacity-50 cursor-not-allowed"
              >
                <Group className="h-3.5 w-3.5" />
                <span>Group</span>
              </button>
            )}
          </>
        )}
      </div>

      {/* Show Group/Ungroup on a second row if both Lock and Unlock are visible */}
      {hasLocked && hasUnlocked && (canGroup || canUngroup) && (
        <div className="grid grid-cols-2 gap-1.5">
          {canGroup && (
            <button
              type="button"
              onClick={onGroup}
              title="Group selected (Ctrl+G)"
              aria-label="Group selected"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Group className="h-3.5 w-3.5" />
              <span>Group</span>
            </button>
          )}
          {canUngroup && (
            <button
              type="button"
              onClick={onUngroup}
              title="Ungroup selected (Ctrl+Shift+G)"
              aria-label="Ungroup selected"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 px-2.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Ungroup className="h-3.5 w-3.5" />
              <span>Ungroup</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
