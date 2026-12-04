import {DEFAULT_BOARD_TITLE} from '../constants/app.js';
import {renderWorldElements} from './drawingUtils.js';
import {getElementBounds} from './selectionUtils.js';
import {
  BOARDS_STORE_NAME,
  STORAGE_KEYS,
  getLocalItem,
  getLocalJson,
  idbDelete,
  idbGet,
  idbGetAll,
  idbPut,
  removeLocalItem,
  setLocalItem,
  setLocalJson,
} from './storageUtils.js';

const VALID_ELEMENT_TYPES = new Set([
  'pencil',
  'rectangle',
  'ellipse',
  'diamond',
  'line',
  'arrow',
  'text',
]);

export const DEFAULT_BOARD_SETTINGS = Object.freeze({
  background: '#ffffff',
  gridEnabled: true,
  gridVariant: 'dots',
  snapToGrid: true,
  zoom: 1,
});

export function generateBoardId() {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `board_${crypto.randomUUID()}`;
  }
  return `board_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeBoardTitle(title) {
  if (typeof title !== 'string') return DEFAULT_BOARD_TITLE;
  const trimmed = title.trim();
  return trimmed ? trimmed.slice(0, 80) : DEFAULT_BOARD_TITLE;
}

export function sanitizeElement(element) {
  if (!element || typeof element !== 'object') return null;
  if (typeof element.id !== 'string' || !element.id.trim()) return null;
  if (!VALID_ELEMENT_TYPES.has(element.type)) return null;

  const cloned = {...element};
  delete cloned.isNew;

  if (Array.isArray(element.points)) {
    const validPoints = [];
    for (let i = 0; i < element.points.length; i += 1) {
      const pt = element.points[i];
      if (
        pt &&
        typeof pt === 'object' &&
        Number.isFinite(Number(pt.x)) &&
        Number.isFinite(Number(pt.y))
      ) {
        validPoints.push({x: Number(pt.x), y: Number(pt.y)});
      }
    }
    if (element.type === 'pencil' && validPoints.length === 0) {
      return null;
    }
    cloned.points = validPoints;
  } else if (element.type === 'pencil') {
    return null;
  }

  cloned.locked = Boolean(element.locked);
  cloned.groupId =
    typeof element.groupId === 'string' && element.groupId.trim()
      ? element.groupId
      : null;

  return cloned;
}

export function sanitizeElements(elements) {
  if (!Array.isArray(elements)) return [];
  const result = [];
  for (let i = 0; i < elements.length; i += 1) {
    const clean = sanitizeElement(elements[i]);
    if (clean) {
      result.push(clean);
    }
  }
  return result;
}

export function sanitizeBoardSettings(settings) {
  const source = settings && typeof settings === 'object' ? settings : {};
  const rawZoom = Number(source.zoom);
  const zoom =
    Number.isFinite(rawZoom) && rawZoom >= 0.1 && rawZoom <= 5
      ? Number(rawZoom.toFixed(3))
      : DEFAULT_BOARD_SETTINGS.zoom;

  return {
    background:
      typeof source.background === 'string' && source.background.trim()
        ? source.background
        : DEFAULT_BOARD_SETTINGS.background,
    gridEnabled:
      typeof source.gridEnabled === 'boolean'
        ? source.gridEnabled
        : DEFAULT_BOARD_SETTINGS.gridEnabled,
    gridVariant:
      source.gridVariant === 'lines' || source.gridVariant === 'dots'
        ? source.gridVariant
        : DEFAULT_BOARD_SETTINGS.gridVariant,
    snapToGrid:
      typeof source.snapToGrid === 'boolean'
        ? source.snapToGrid
        : DEFAULT_BOARD_SETTINGS.snapToGrid,
    zoom,
  };
}

export function validateBoardDocument(raw) {
  if (!raw || typeof raw !== 'object') return false;
  if (typeof raw.id !== 'string' || !raw.id.trim()) return false;
  if (typeof raw.title !== 'string') return false;
  if (!Array.isArray(raw.elements)) return false;
  if (
    raw.createdAt !== undefined &&
    (!Number.isFinite(Number(raw.createdAt)) || Number(raw.createdAt) <= 0)
  ) {
    return false;
  }
  if (
    raw.updatedAt !== undefined &&
    (!Number.isFinite(Number(raw.updatedAt)) || Number(raw.updatedAt) <= 0)
  ) {
    return false;
  }
  return true;
}

export function createBoardDocument({
  id,
  boardId,
  userId = null,
  cloudSyncedBy = null,
  pendingCloudSync = false,
  title = DEFAULT_BOARD_TITLE,
  background,
  createdAt,
  updatedAt,
  elements = [],
  settings = {},
  thumbnail = null,
} = {}) {
  const now = Date.now();
  const resolvedId =
    typeof id === 'string' && id.trim()
      ? id.trim()
      : typeof boardId === 'string' && boardId.trim()
        ? boardId.trim()
        : generateBoardId();
  const safeCreatedAt =
    Number.isFinite(Number(createdAt)) && Number(createdAt) > 0
      ? Number(createdAt)
      : now;
  const safeUpdatedAt =
    Number.isFinite(Number(updatedAt)) && Number(updatedAt) > 0
      ? Number(updatedAt)
      : safeCreatedAt;

  const mergedSettings = sanitizeBoardSettings({
    ...settings,
    ...(typeof background === 'string' && background.trim()
      ? {background: background.trim()}
      : {}),
  });

  return {
    id: resolvedId,
    boardId: resolvedId,
    userId: typeof userId === 'string' && userId.trim() ? userId.trim() : null,
    cloudSyncedBy:
      typeof cloudSyncedBy === 'string' && cloudSyncedBy.trim()
        ? cloudSyncedBy.trim()
        : null,
    pendingCloudSync: Boolean(pendingCloudSync),
    title: normalizeBoardTitle(title),
    background: mergedSettings.background,
    createdAt: safeCreatedAt,
    updatedAt: safeUpdatedAt,
    elements: sanitizeElements(elements),
    settings: mergedSettings,
    thumbnail:
      typeof thumbnail === 'string' && thumbnail.startsWith('data:image/')
        ? thumbnail
        : null,
  };
}

export function sanitizeBoardDocument(raw) {
  const normalized =
    raw && typeof raw === 'object' && !raw.id && typeof raw.boardId === 'string'
      ? {...raw, id: raw.boardId}
      : raw;
  if (!validateBoardDocument(normalized)) return null;
  return createBoardDocument({
    id: normalized.id,
    boardId: normalized.boardId || normalized.id,
    userId: normalized.userId ?? null,
    cloudSyncedBy: normalized.cloudSyncedBy ?? null,
    pendingCloudSync: Boolean(normalized.pendingCloudSync),
    title: normalized.title,
    background: normalized.background || normalized.settings?.background,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
    elements: normalized.elements,
    settings: normalized.settings,
    thumbnail: normalized.thumbnail,
  });
}

export function generateBoardThumbnail(elements = [], background = '#ffffff') {
  if (typeof document === 'undefined' || !Array.isArray(elements)) {
    return null;
  }
  if (elements.length === 0) {
    return null;
  }

  let canvas = null;
  try {
    const thumbWidth = 320;
    const thumbHeight = 180;
    canvas = document.createElement('canvas');
    canvas.width = thumbWidth;
    canvas.height = thumbHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = background || '#ffffff';
    ctx.fillRect(0, 0, thumbWidth, thumbHeight);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (let i = 0; i < elements.length; i += 1) {
      const bounds = getElementBounds(elements[i], ctx);
      if (!bounds) continue;
      if (bounds.minX < minX) minX = bounds.minX;
      if (bounds.minY < minY) minY = bounds.minY;
      if (bounds.maxX > maxX) maxX = bounds.maxX;
      if (bounds.maxY > maxY) maxY = bounds.maxY;
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      return null;
    }

    const contentWidth = Math.max(24, maxX - minX);
    const contentHeight = Math.max(24, maxY - minY);
    const padding = 20;
    const availableW = thumbWidth - padding * 2;
    const availableH = thumbHeight - padding * 2;
    const scale = Math.min(availableW / contentWidth, availableH / contentHeight, 2);

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    ctx.save();
    ctx.translate(thumbWidth / 2, thumbHeight / 2);
    ctx.scale(scale, scale);
    ctx.translate(-centerX, -centerY);
    renderWorldElements(ctx, elements);
    ctx.restore();

    const jpegThumb = canvas.toDataURL('image/jpeg', 0.72);
    if (jpegThumb && jpegThumb.startsWith('data:image/jpeg')) {
      return jpegThumb;
    }
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  } finally {
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

export function toBoardSummary(board) {
  return {
    id: board.id,
    boardId: board.boardId || board.id,
    userId: board.userId || null,
    title: board.title,
    createdAt: board.createdAt,
    updatedAt: board.updatedAt,
    elementCount: Array.isArray(board.elements) ? board.elements.length : 0,
  };
}

export function sortBoardsByUpdatedAt(boards = []) {
  return [...boards].sort((a, b) => {
    const diff = (b?.updatedAt || 0) - (a?.updatedAt || 0);
    if (diff !== 0) return diff;
    return (b?.createdAt || 0) - (a?.createdAt || 0);
  });
}

function syncRecentBoardsMetadata(boards) {
  const sorted = sortBoardsByUpdatedAt(boards);
  const summaries = sorted.slice(0, 50).map(toBoardSummary);
  setLocalJson(STORAGE_KEYS.RECENT_BOARDS, summaries);
  return sorted;
}

export function getRecentBoardSummaries() {
  const cached = getLocalJson(STORAGE_KEYS.RECENT_BOARDS, []);
  return Array.isArray(cached) ? cached : [];
}

export function getCurrentBoardId() {
  const id = getLocalItem(STORAGE_KEYS.CURRENT_BOARD_ID, null);
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export function setCurrentBoardId(boardId) {
  if (!boardId) {
    removeLocalItem(STORAGE_KEYS.CURRENT_BOARD_ID);
    return;
  }
  setLocalItem(STORAGE_KEYS.CURRENT_BOARD_ID, boardId);
}

export function getThemePreference() {
  const stored = getLocalItem(STORAGE_KEYS.THEME, 'light');
  return stored === 'dark' ? 'dark' : 'light';
}

export function setThemePreference(theme) {
  setLocalItem(STORAGE_KEYS.THEME, theme === 'dark' ? 'dark' : 'light');
}

export function getAppPreferences() {
  const stored = getLocalJson(STORAGE_KEYS.PREFERENCES, {});
  return {
    showShortcuts:
      typeof stored?.showShortcuts === 'boolean' ? stored.showShortcuts : true,
  };
}

export function saveAppPreferences(prefs) {
  const current = getAppPreferences();
  setLocalJson(STORAGE_KEYS.PREFERENCES, {
    ...current,
    ...prefs,
  });
}

export async function listBoards() {
  const rawRecords = await idbGetAll(BOARDS_STORE_NAME);
  const validBoards = [];
  for (let i = 0; i < rawRecords.length; i += 1) {
    const clean = sanitizeBoardDocument(rawRecords[i]);
    if (clean) {
      validBoards.push(clean);
    }
  }
  return syncRecentBoardsMetadata(validBoards);
}

export async function loadBoard(boardId) {
  if (!boardId || typeof boardId !== 'string') return null;
  const raw = await idbGet(BOARDS_STORE_NAME, boardId);
  if (!raw) return null;
  return sanitizeBoardDocument(raw);
}

export async function saveBoard(boardInput, options = {}) {
  const {preserveUpdatedAt = false, includeThumbnail = true} = options;
  const cleanDoc = createBoardDocument({
    ...boardInput,
    updatedAt: preserveUpdatedAt ? boardInput?.updatedAt : Date.now(),
  });

  if (includeThumbnail) {
    const computedThumb = generateBoardThumbnail(
      cleanDoc.elements,
      cleanDoc.settings.background
    );
    cleanDoc.thumbnail = computedThumb;
  }

  await idbPut(BOARDS_STORE_NAME, cleanDoc);

  // Keep lightweight localStorage metadata in sync without blocking or corrupting the DB write
  try {
    const existingSummaries = getRecentBoardSummaries().filter(
      (item) => item && item.id !== cleanDoc.id
    );
    const updatedSummaries = sortBoardsByUpdatedAt([
      toBoardSummary(cleanDoc),
      ...existingSummaries,
    ]).slice(0, 50);
    setLocalJson(STORAGE_KEYS.RECENT_BOARDS, updatedSummaries);
  } catch {
    // Ignore metadata cache write failures
  }

  return cleanDoc;
}

export async function createNewBoard({
  title = DEFAULT_BOARD_TITLE,
  settings = {},
  setAsCurrent = true,
} = {}) {
  const now = Date.now();
  const newBoard = createBoardDocument({
    id: generateBoardId(),
    title,
    createdAt: now,
    updatedAt: now,
    elements: [],
    settings,
    thumbnail: null,
  });

  const saved = await saveBoard(newBoard, {
    preserveUpdatedAt: true,
    includeThumbnail: false,
  });

  if (setAsCurrent) {
    setCurrentBoardId(saved.id);
  }

  return saved;
}

export async function renameBoard(boardId, nextTitle) {
  const existing = await loadBoard(boardId);
  if (!existing) {
    throw new Error('Board not found');
  }
  const normalized = normalizeBoardTitle(nextTitle);
  const updated = {
    ...existing,
    title: normalized,
    updatedAt: Date.now(),
  };
  return saveBoard(updated, {preserveUpdatedAt: true, includeThumbnail: false});
}

export function buildDuplicateTitle(originalTitle, existingBoards = []) {
  const baseTitle = normalizeBoardTitle(originalTitle).replace(
    /\s+\(Copy(?:\s+\d+)?\)$/i,
    ''
  );
  const existingSet = new Set(
    existingBoards.map((b) => (b?.title || '').trim().toLowerCase())
  );

  const firstCandidate = `${baseTitle} (Copy)`;
  if (!existingSet.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }

  let counter = 2;
  while (counter < 1000) {
    const candidate = `${baseTitle} (Copy ${counter})`;
    if (!existingSet.has(candidate.toLowerCase())) {
      return candidate;
    }
    counter += 1;
  }
  return `${baseTitle} (Copy ${Date.now()})`;
}

export async function duplicateBoard(boardId) {
  const original = await loadBoard(boardId);
  if (!original) {
    throw new Error('Board to duplicate was not found');
  }

  const allBoards = await listBoards();
  const nextTitle = buildDuplicateTitle(original.title, allBoards);
  const now = Date.now();

  const clonedDoc = createBoardDocument({
    id: generateBoardId(),
    title: nextTitle,
    createdAt: now,
    updatedAt: now,
    elements: original.elements,
    settings: original.settings,
    thumbnail: original.thumbnail,
  });

  return saveBoard(clonedDoc, {
    preserveUpdatedAt: true,
    includeThumbnail: !clonedDoc.thumbnail,
  });
}

export async function deleteBoard(boardId) {
  if (!boardId) {
    throw new Error('Board ID is required');
  }

  await idbDelete(BOARDS_STORE_NAME, boardId);

  const remainingBoards = await listBoards();
  const currentId = getCurrentBoardId();

  let nextActiveBoard = null;
  if (currentId === boardId || !currentId) {
    if (remainingBoards.length > 0) {
      nextActiveBoard = remainingBoards[0];
      setCurrentBoardId(nextActiveBoard.id);
    } else {
      nextActiveBoard = await createNewBoard({setAsCurrent: true});
    }
  } else {
    nextActiveBoard =
      remainingBoards.find((b) => b.id === currentId) || null;
    if (!nextActiveBoard) {
      if (remainingBoards.length > 0) {
        nextActiveBoard = remainingBoards[0];
        setCurrentBoardId(nextActiveBoard.id);
      } else {
        nextActiveBoard = await createNewBoard({setAsCurrent: true});
      }
    }
  }

  const finalBoards =
    remainingBoards.length > 0 ? remainingBoards : await listBoards();

  return {
    boards: finalBoards,
    nextActiveBoard,
  };
}

export async function initializeBoardWorkspace() {
  const savedBoardId = getCurrentBoardId();
  const allBoards = await listBoards();

  let activeBoard = null;
  if (savedBoardId) {
    activeBoard =
      allBoards.find((b) => b.id === savedBoardId) ||
      (await loadBoard(savedBoardId));
  }

  if (!activeBoard && allBoards.length > 0) {
    activeBoard = allBoards[0];
  }

  if (!activeBoard) {
    activeBoard = await createNewBoard({setAsCurrent: true});
    const refreshed = await listBoards();
    return {
      activeBoard,
      boards: refreshed,
    };
  }

  setCurrentBoardId(activeBoard.id);
  return {
    activeBoard,
    boards: allBoards,
  };
}

/**
 * Returns local boards that have not yet been migrated to this authenticated user's cloud account,
 * preserving legacy local work without deleting it.
 */
export async function getMigratableLocalBoards(userId) {
  if (!userId) return [];
  const allBoards = await listBoards();
  return allBoards.filter((board) => {
    if (board.cloudSyncedBy === userId) return false;
    if (board.userId && board.userId !== userId) return false;
    // Only offer boards that either have drawings or were renamed from default, or belong to legacy pre-auth storage
    const hasContent =
      Array.isArray(board.elements) && board.elements.length > 0;
    const hasCustomTitle =
      board.title && board.title.trim() !== DEFAULT_BOARD_TITLE;
    return !board.userId && (hasContent || hasCustomTitle);
  });
}

/**
 * Marks selected local boards as synced after verified cloud migration without deleting local copies.
 */
export async function markLocalBoardsMigrated(boardIds = [], userId) {
  if (!userId || !Array.isArray(boardIds) || boardIds.length === 0) return;
  for (const id of boardIds) {
    const existing = await loadBoard(id);
    if (!existing) continue;
    await saveBoard(
      {
        ...existing,
        userId,
        cloudSyncedBy: userId,
        pendingCloudSync: false,
      },
      {
        preserveUpdatedAt: true,
        includeThumbnail: false,
      }
    );
  }
}

/**
 * Persists a board snapshot into local IndexedDB tagged with its authenticated owner userId
 * for offline/disconnect recovery without overwriting other local profiles.
 */
export async function cacheOwnedBoardLocally(
  boardDoc,
  userId,
  {pendingCloudSync = false, preserveUpdatedAt = true} = {}
) {
  if (!boardDoc || !userId) return null;
  return saveBoard(
    {
      ...boardDoc,
      id: boardDoc.id || boardDoc.boardId,
      boardId: boardDoc.boardId || boardDoc.id,
      userId,
      cloudSyncedBy: pendingCloudSync ? null : userId,
      pendingCloudSync,
    },
    {
      preserveUpdatedAt,
      includeThumbnail: false,
    }
  );
}

export async function getLocalRecoveryBoard(boardId, userId) {
  if (!boardId || !userId) return null;
  const cached = await loadBoard(boardId);
  if (!cached) return null;
  if (cached.userId !== userId) return null;
  return cached;
}

export async function listCachedBoardsForUser(userId) {
  if (!userId) return [];
  const all = await listBoards();
  return all.filter((b) => b.userId === userId);
}


