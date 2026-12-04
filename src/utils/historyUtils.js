export const MAX_HISTORY_STATES = 80;

function cloneElementImmutable(element) {
  if (!element || typeof element !== 'object') return element;
  const cloned = {
    ...element,
    ...(Array.isArray(element.points)
      ? {
          points: Object.freeze(
            element.points.map((pt) => Object.freeze({...pt}))
          ),
        }
      : {}),
  };
  return Object.freeze(cloned);
}

/**
 * Produces an immutable deep snapshot of the drawing elements array
 * so stored history states cannot be accidentally mutated.
 */
export function cloneSnapshot(elements = []) {
  if (!Array.isArray(elements)) return Object.freeze([]);
  return Object.freeze(elements.map(cloneElementImmutable));
}

export function createHistoryState(initialPresent = []) {
  return {
    entries: [
      {
        state: cloneSnapshot(initialPresent),
        label: 'Initial state',
      },
    ],
    index: 0,
  };
}

export function canUndoHistory(history) {
  return Boolean(history && history.index > 0);
}

export function canRedoHistory(history) {
  return Boolean(history && history.index < history.entries.length - 1);
}

export function getPresentSnapshot(history) {
  if (!history || !history.entries.length) return Object.freeze([]);
  return history.entries[history.index]?.state ?? Object.freeze([]);
}

export function getUndoLabel(history) {
  if (!canUndoHistory(history)) return '';
  return history.entries[history.index]?.label || 'Action';
}

export function getRedoLabel(history) {
  if (!canRedoHistory(history)) return '';
  return history.entries[history.index + 1]?.label || 'Action';
}

/**
 * Pushes a new completed action snapshot onto the history stack,
 * truncating any redo future beyond the current index and capping total stack size.
 */
export function pushHistorySnapshot(
  history,
  nextPresentOrUpdater,
  label = 'Drawing action',
  maxStates = MAX_HISTORY_STATES
) {
  const currentPresent = getPresentSnapshot(history);
  const resolvedNext =
    typeof nextPresentOrUpdater === 'function'
      ? nextPresentOrUpdater(currentPresent)
      : nextPresentOrUpdater;

  if (resolvedNext === currentPresent) {
    return history;
  }

  const nextSnapshot = cloneSnapshot(resolvedNext);
  const activeBranch = history.entries.slice(0, history.index + 1);
  let nextEntries = [
    ...activeBranch,
    {
      state: nextSnapshot,
      label,
    },
  ];

  if (nextEntries.length > maxStates) {
    nextEntries = nextEntries.slice(nextEntries.length - maxStates);
  }

  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

export function undoHistory(history) {
  if (!canUndoHistory(history)) return history;
  return {
    ...history,
    index: history.index - 1,
  };
}

export function redoHistory(history) {
  if (!canRedoHistory(history)) return history;
  return {
    ...history,
    index: history.index + 1,
  };
}
