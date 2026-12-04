import {useCallback, useEffect, useRef, useState} from 'react';
import {saveBoard} from '../utils/boardStorage.js';

export const DEFAULT_AUTOSAVE_DEBOUNCE_MS = 800;
const AUTO_RETRY_DELAY_MS = 3500;

export default function useAutoSave({
  boardId,
  title,
  createdAt,
  initialUpdatedAt = null,
  elements,
  settings,
  enabled = true,
  debounceMs = DEFAULT_AUTOSAVE_DEBOUNCE_MS,
  saveFn = saveBoard,
  onLocalBackup = null,
  onSaved = null,
}) {
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'unsaved' | 'saving' | 'error'
  const [lastSavedAt, setLastSavedAt] = useState(initialUpdatedAt);
  const [saveError, setSaveError] = useState(null);

  const hydratedBoardIdRef = useRef(null);
  const prevSnapshotRef = useRef(null);
  const timerRef = useRef(null);
  const retryTimerRef = useRef(null);
  const inFlightRef = useRef(null);
  const isDirtyRef = useRef(false);
  const saveSequenceRef = useRef(0);
  const autoRetryCountRef = useRef(0);
  const mountedRef = useRef(true);

  const latestPayloadRef = useRef({
    id: boardId,
    title,
    createdAt,
    elements,
    settings,
  });
  latestPayloadRef.current = {
    id: boardId,
    title,
    createdAt,
    elements,
    settings,
  };

  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  const onLocalBackupRef = useRef(onLocalBackup);
  onLocalBackupRef.current = onLocalBackup;

  const saveFnRef = useRef(saveFn);
  saveFnRef.current = saveFn;

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearScheduledTimer();
    };
  }, [clearScheduledTimer]);

  const writeLocalBackup = useCallback((payload, pendingCloudSync = true) => {
    if (!onLocalBackupRef.current || !payload?.id) return;
    try {
      Promise.resolve(onLocalBackupRef.current(payload, pendingCloudSync)).catch(
        () => {}
      );
    } catch {
      // Ignore local backup write errors
    }
  }, []);

  const performSave = useCallback(
    async ({isAutoRetry = false} = {}) => {
      clearScheduledTimer();

      const payload = latestPayloadRef.current;
      if (!enabled || !payload.id) {
        return {ok: true, savedBoard: null};
      }

      if (inFlightRef.current) {
        await inFlightRef.current.catch(() => {});
      }

      if (!isDirtyRef.current && hydratedBoardIdRef.current === payload.id) {
        return {ok: true, savedBoard: null};
      }

      const currentPayload = latestPayloadRef.current;
      const targetBoardId = currentPayload.id;
      const seqAtStart = saveSequenceRef.current;

      if (mountedRef.current) {
        setSaveStatus('saving');
        setSaveError(null);
      }

      const writePromise = (async () => {
        try {
          const savedBoard = await saveFnRef.current({
            id: currentPayload.id,
            title: currentPayload.title,
            createdAt: currentPayload.createdAt,
            elements: currentPayload.elements,
            settings: currentPayload.settings,
          });

          if (hydratedBoardIdRef.current !== targetBoardId) {
            return {ok: true, savedBoard};
          }

          autoRetryCountRef.current = 0;

          if (saveSequenceRef.current === seqAtStart) {
            isDirtyRef.current = false;
            if (mountedRef.current) {
              setSaveStatus('saved');
              setLastSavedAt(savedBoard?.updatedAt ?? Date.now());
              setSaveError(null);
            }
          } else if (mountedRef.current) {
            setSaveStatus('unsaved');
            // Newer edits arrived during in-flight save; schedule follow-up save
            timerRef.current = setTimeout(() => {
              timerRef.current = null;
              performSave();
            }, debounceMs);
          }

          if (onSavedRef.current && savedBoard) {
            onSavedRef.current(savedBoard);
          }

          return {ok: true, savedBoard};
        } catch (error) {
          const message =
            error instanceof Error && error.message
              ? error.message
              : 'Unable to save board to the cloud';

          // Always preserve local recovery snapshot when cloud saving fails
          writeLocalBackup(currentPayload, true);

          if (
            mountedRef.current &&
            hydratedBoardIdRef.current === targetBoardId
          ) {
            setSaveStatus('error');
            setSaveError(message);

            if (
              !isAutoRetry &&
              autoRetryCountRef.current < 2 &&
              (typeof navigator === 'undefined' || navigator.onLine !== false)
            ) {
              autoRetryCountRef.current += 1;
              retryTimerRef.current = setTimeout(() => {
                retryTimerRef.current = null;
                if (isDirtyRef.current) {
                  performSave({isAutoRetry: true});
                }
              }, AUTO_RETRY_DELAY_MS * autoRetryCountRef.current);
            }
          }
          return {ok: false, error: message};
        } finally {
          if (inFlightRef.current === writePromise) {
            inFlightRef.current = null;
          }
        }
      })();

      inFlightRef.current = writePromise;
      return writePromise;
    },
    [clearScheduledTimer, debounceMs, enabled, writeLocalBackup]
  );

  const scheduleSave = useCallback(() => {
    clearScheduledTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      performSave();
    }, debounceMs);
  }, [clearScheduledTimer, debounceMs, performSave]);

  // Detect board switches or committed document edits
  useEffect(() => {
    if (!enabled || !boardId) {
      return;
    }

    if (hydratedBoardIdRef.current !== boardId) {
      clearScheduledTimer();
      hydratedBoardIdRef.current = boardId;
      prevSnapshotRef.current = {
        boardId,
        title,
        elements,
        settings,
      };
      isDirtyRef.current = false;
      autoRetryCountRef.current = 0;
      setSaveStatus('saved');
      setSaveError(null);
      setLastSavedAt(initialUpdatedAt ?? Date.now());
      return;
    }

    const prev = prevSnapshotRef.current;
    const settingsChanged =
      !prev ||
      prev.settings?.background !== settings?.background ||
      prev.settings?.gridEnabled !== settings?.gridEnabled ||
      prev.settings?.gridVariant !== settings?.gridVariant ||
      prev.settings?.snapToGrid !== settings?.snapToGrid;

    const hasChanged =
      !prev ||
      prev.elements !== elements ||
      prev.title !== title ||
      settingsChanged;

    if (!hasChanged) {
      return;
    }

    prevSnapshotRef.current = {
      boardId,
      title,
      elements,
      settings,
    };
    isDirtyRef.current = true;
    autoRetryCountRef.current = 0;
    saveSequenceRef.current += 1;
    setSaveStatus('unsaved');
    setSaveError(null);

    writeLocalBackup(
      {
        id: boardId,
        title,
        createdAt,
        elements,
        settings,
      },
      true
    );

    scheduleSave();
  }, [
    boardId,
    clearScheduledTimer,
    createdAt,
    elements,
    enabled,
    initialUpdatedAt,
    scheduleSave,
    settings,
    title,
    writeLocalBackup,
  ]);

  const flushSave = useCallback(async () => {
    if (!enabled || !latestPayloadRef.current.id) {
      return {ok: true, savedBoard: null};
    }
    if (!isDirtyRef.current && !timerRef.current && !inFlightRef.current) {
      return {ok: true, savedBoard: null};
    }
    if (!isDirtyRef.current && inFlightRef.current) {
      return inFlightRef.current;
    }
    const result = await performSave();
    if (isDirtyRef.current && result.ok) {
      return performSave();
    }
    return result;
  }, [enabled, performSave]);

  const retrySave = useCallback(() => {
    isDirtyRef.current = true;
    autoRetryCountRef.current = 0;
    return performSave();
  }, [performSave]);

  const markSaved = useCallback(
    (boardDoc) => {
      clearScheduledTimer();
      if (!boardDoc || boardDoc.id !== hydratedBoardIdRef.current) return;
      isDirtyRef.current = false;
      autoRetryCountRef.current = 0;
      prevSnapshotRef.current = {
        boardId: boardDoc.id,
        title: boardDoc.title,
        elements: latestPayloadRef.current.elements,
        settings: latestPayloadRef.current.settings,
      };
      setSaveStatus('saved');
      setSaveError(null);
      setLastSavedAt(boardDoc.updatedAt ?? Date.now());
    },
    [clearScheduledTimer]
  );

  // Automatically retry when browser reconnects, flush on hide, and warn on beforeunload if unsaved
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return undefined;
    }

    const handleOnline = () => {
      if (isDirtyRef.current && enabled && latestPayloadRef.current.id) {
        autoRetryCountRef.current = 0;
        performSave();
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && isDirtyRef.current) {
        performSave();
      }
    };

    const handlePageHide = () => {
      if (isDirtyRef.current) {
        writeLocalBackup(latestPayloadRef.current, true);
        performSave();
      }
    };

    const handleBeforeUnload = (event) => {
      if (isDirtyRef.current) {
        writeLocalBackup(latestPayloadRef.current, true);
        performSave();
        event.preventDefault();
        event.returnValue = '';
      }
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [enabled, performSave, writeLocalBackup]);

  return {
    saveStatus,
    lastSavedAt,
    saveError,
    isDirty:
      saveStatus === 'unsaved' ||
      saveStatus === 'error' ||
      saveStatus === 'saving',
    flushSave,
    retrySave,
    markSaved,
  };
}
