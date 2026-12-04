import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, ArrowLeft, Loader2} from 'lucide-react';
import {useNavigate, useParams} from 'react-router-dom';
import BottomToolbar from '../components/BottomToolbar.jsx';
import Canvas from '../components/Canvas.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ContextMenu from '../components/ContextMenu.jsx';
import ExportModal from '../components/ExportModal.jsx';
import Header from '../components/Header.jsx';
import PropertiesPanel from '../components/PropertiesPanel.jsx';
import Toolbar, {TOOLBAR_TOOLS} from '../components/Toolbar.jsx';
import {
  DEFAULT_BOARD_TITLE,
  DEFAULT_ERASER_SIZE,
  DEFAULT_TEXT_SETTINGS,
  FILL_COLORS,
  STROKE_COLORS,
} from '../constants/app.js';
import useAutoSave from '../hooks/useAutoSave.js';
import useHistory from '../hooks/useHistory.js';
import useViewport from '../hooks/useViewport.js';
import {
  createNewBoard,
  generateBoardThumbnail,
  getAppPreferences,
  getThemePreference,
  loadBoard,
  normalizeBoardTitle,
  saveAppPreferences,
  saveBoard,
  setCurrentBoardId,
  setThemePreference,
} from '../utils/boardStorage.js';
import {generateStrokeId} from '../utils/drawingUtils.js';
import {
  sanitizeExportBaseName,
  triggerBlobDownload,
} from '../utils/exportUtils.js';
import {
  bringForward,
  bringToFront,
  canBringForward,
  canSendBackward,
  getSelectionGroupState,
  groupElements,
  hasLockedSelection,
  hasUnlockedSelection,
  lockElements,
  sendBackward,
  sendToBack,
  ungroupElements,
  unlockElements,
} from '../utils/layerUtils.js';
import {
  applyPropertyToElements,
  clampOpacityPercent,
  clampStrokeWidth,
  getSharedSelectionProperties,
  loadRecentColors,
  recordRecentColor,
  updateFillColorOnElement,
  updateOpacityOnElement,
  updateStrokeColorOnElement,
  updateStrokeStyleOnElement,
  updateStrokeWidthOnElement,
} from '../utils/propertyUtils.js';
import {
  cloneElementsWithNewIds,
  moveElementsByIds,
} from '../utils/selectionUtils.js';
import {createTextElement} from '../utils/textUtils.js';

const DEFAULT_STROKE_COLOR = STROKE_COLORS[0].value;
const DEFAULT_FILL_COLOR = FILL_COLORS[0].value;
const DEFAULT_STROKE_WIDTH = 2;
const DEFAULT_STROKE_STYLE = 'solid';
const DEFAULT_OPACITY = 100;
const EMPTY_ELEMENTS = [];

export default function WhiteboardWorkspace() {
  const {boardId: routeBoardId} = useParams();
  const navigate = useNavigate();

  const [theme, setTheme] = useState(() => getThemePreference());
  const [activeBoardId, setActiveBoardId] = useState(null);
  const [boardCreatedAt, setBoardCreatedAt] = useState(null);
  const [boardInitialUpdatedAt, setBoardInitialUpdatedAt] = useState(null);
  const [boardTitle, setBoardTitle] = useState(DEFAULT_BOARD_TITLE);
  const [boardBackground, setBoardBackground] = useState('#ffffff');
  const [isBoardReady, setIsBoardReady] = useState(false);
  const [boardLoadError, setBoardLoadError] = useState(null);
  const [isBoardBusy, setIsBoardBusy] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(null);
  const [exportModal, setExportModal] = useState({isOpen: false, format: 'png'});
  const [activeTool, setActiveTool] = useState('select');

  const [isPropertiesOpen, setIsPropertiesOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [strokeColor, setStrokeColor] = useState(DEFAULT_STROKE_COLOR);
  const [fillColor, setFillColor] = useState(DEFAULT_FILL_COLOR);
  const [strokeWidth, setStrokeWidth] = useState(DEFAULT_STROKE_WIDTH);
  const [strokeStyle, setStrokeStyle] = useState(DEFAULT_STROKE_STYLE);
  const [opacity, setOpacity] = useState(DEFAULT_OPACITY);
  const [eraserSize, setEraserSize] = useState(DEFAULT_ERASER_SIZE);
  const [recentColors, setRecentColors] = useState(() => loadRecentColors());
  const [textSettings, setTextSettings] = useState(() => ({
    ...DEFAULT_TEXT_SETTINGS,
  }));
  const [editingText, setEditingText] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewStrokes, setPreviewStrokes] = useState(null);
  const [contextMenuPos, setContextMenuPos] = useState(null);

  const {
    present: strokes,
    pushState: commitStrokes,
    undo,
    redo,
    resetHistory,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
  } = useHistory(EMPTY_ELEMENTS);

  const {
    viewport,
    zoomPercent,
    setViewport,
    zoomIn,
    zoomOut,
    setZoomPercent,
    resetZoom,
    fitToScreen,
  } = useViewport();
  const [isSpacePanning, setIsSpacePanning] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [gridVariant, setGridVariant] = useState('dots');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showShortcuts, setShowShortcuts] = useState(
    () => getAppPreferences().showShortcuts
  );
  const [isDrawingActive, setIsDrawingActive] = useState(false);

  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef(null);
  const coordsDisplayRef = useRef(null);
  const canvasSizeRef = useRef({width: 800, height: 600});
  const editingTextRef = useRef(null);
  const selectedIdsRef = useRef(selectedIds);
  selectedIdsRef.current = selectedIds;
  const clipboardRef = useRef([]);
  const pasteCountRef = useRef(0);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;
  const zoomPercentRef = useRef(zoomPercent);
  zoomPercentRef.current = zoomPercent;
  const previewStrokesRef = useRef(null);
  const isBatchingPropertyRef = useRef(false);
  const pendingRecentColorRef = useRef(null);

  const displayedStrokes = previewStrokes ?? strokes;

  const boardSettings = useMemo(
    () => ({
      background: boardBackground,
      gridEnabled: showGrid,
      gridVariant,
      snapToGrid,
    }),
    [boardBackground, gridVariant, showGrid, snapToGrid]
  );

  const saveLocalBoard = useCallback(
    async ({id, title, elements, settings}) => {
      const resolvedBg = settings?.background || '#ffffff';
      const zoomDecimal = Number(((zoomPercentRef.current || 100) / 100).toFixed(3));
      const fullSettings = {
        ...settings,
        background: resolvedBg,
        zoom: zoomDecimal,
      };
      const thumbnail = generateBoardThumbnail(elements, resolvedBg);

      return saveBoard(
        {
          id,
          boardId: id,
          title,
          background: resolvedBg,
          createdAt: boardCreatedAt || Date.now(),
          elements,
          settings: fullSettings,
          thumbnail,
        },
        {includeThumbnail: false}
      );
    },
    [boardCreatedAt]
  );

  const {
    saveStatus,
    lastSavedAt,
    saveError,
    flushSave,
    retrySave,
  } = useAutoSave({
    boardId: activeBoardId,
    title: boardTitle,
    createdAt: boardCreatedAt,
    initialUpdatedAt: boardInitialUpdatedAt,
    elements: strokes,
    settings: boardSettings,
    enabled: isBoardReady && !boardLoadError,
    saveFn: saveLocalBoard,
  });

  const applyBoardToWorkspace = useCallback(
    (board) => {
      if (!board) return;
      const resolvedId = board.id || board.boardId;
      const resolvedBg =
        board.background || board.settings?.background || '#ffffff';
      setCurrentBoardId(resolvedId);
      setActiveBoardId(resolvedId);
      setBoardCreatedAt(board.createdAt);
      setBoardInitialUpdatedAt(board.updatedAt);
      setBoardTitle(board.title || DEFAULT_BOARD_TITLE);
      setBoardBackground(resolvedBg);
      setShowGrid(board.settings?.gridEnabled ?? true);
      setGridVariant(board.settings?.gridVariant || 'dots');
      setSnapToGrid(board.settings?.snapToGrid ?? true);

      previewStrokesRef.current = null;
      setPreviewStrokes(null);
      isBatchingPropertyRef.current = false;
      editingTextRef.current = null;
      setEditingText(null);
      setSelectedIds([]);
      setContextMenuPos(null);
      setIsDrawingActive(false);

      resetHistory(Array.isArray(board.elements) ? board.elements : []);

      const savedZoom = Number(board.settings?.zoom);
      if (Number.isFinite(savedZoom) && savedZoom >= 0.1 && savedZoom <= 5 && savedZoom !== 1) {
        setZoomPercent(Math.round(savedZoom * 100));
      } else {
        resetZoom();
      }
    },
    [resetHistory, resetZoom, setZoomPercent]
  );

  const loadLocalBoard = useCallback(async () => {
    if (!routeBoardId) {
      navigate('/dashboard', {replace: true});
      return;
    }

    setIsBoardReady(false);
    setBoardLoadError(null);
    setActiveBoardId(null);

    try {
      const localBoard = await loadBoard(routeBoardId);
      if (!localBoard) {
        setBoardLoadError({
          status: 404,
          title: 'Board not found',
          message: 'This whiteboard could not be found in browser storage.',
        });
        return;
      }
      applyBoardToWorkspace(localBoard);
      setIsBoardReady(true);
    } catch (error) {
      setBoardLoadError({
        status: 500,
        title: 'Unable to load whiteboard',
        message:
          error?.message ||
          'Could not read this whiteboard from local browser storage.',
      });
    }
  }, [applyBoardToWorkspace, navigate, routeBoardId]);

  useEffect(() => {
    loadLocalBoard();
  }, [loadLocalBoard]);

  const selectedElements = useMemo(() => {
    if (!selectedIds.length || !displayedStrokes.length) return [];
    const set = new Set(selectedIds);
    return displayedStrokes.filter((el) => set.has(el.id));
  }, [displayedStrokes, selectedIds]);

  const prevSelectedCountRef = useRef(0);

  // Keep selectedIds consistent after Undo, Redo, or Erase
  useEffect(() => {
    previewStrokesRef.current = null;
    setPreviewStrokes(null);
    isBatchingPropertyRef.current = false;

    if (selectedIds.length === 0) return;
    const existingIds = new Set(strokes.map((el) => el.id));
    const filtered = selectedIds.filter((id) => existingIds.has(id));
    if (filtered.length !== selectedIds.length) {
      setSelectedIds(filtered);
    }
  }, [selectedIds, strokes]);

  // Auto-open mobile Properties bottom sheet when transitioning from no selection to selection
  useEffect(() => {
    if (isDrawingActive) return;
    const count = selectedIds.length;
    if (
      count > 0 &&
      prevSelectedCountRef.current === 0 &&
      typeof window !== 'undefined' &&
      window.innerWidth < 768
    ) {
      setIsPropertiesOpen(true);
    }
    prevSelectedCountRef.current = count;
  }, [isDrawingActive, selectedIds.length]);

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
    saveAppPreferences({showShortcuts});
  }, [showShortcuts]);

  const showFeedback = useCallback((message) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleCoordinatesChange = useCallback((coords) => {
    if (!coordsDisplayRef.current) return;
    coordsDisplayRef.current.textContent = coords
      ? `X: ${coords.x} | Y: ${coords.y}`
      : 'X: — | Y: —';
  }, []);

  const handleCommitStrokes = useCallback(
    (nextStrokes, label) => {
      previewStrokesRef.current = null;
      setPreviewStrokes(null);
      isBatchingPropertyRef.current = false;
      commitStrokes(nextStrokes, label);
    },
    [commitStrokes]
  );

  const rememberRecentColor = useCallback((color) => {
    if (!color || color === 'transparent') return;
    setRecentColors((prev) => recordRecentColor(color, prev));
  }, []);

  const handleFinishTextEdit = useCallback(() => {
    const draft = editingTextRef.current;
    if (!draft) return;

    editingTextRef.current = null;
    setEditingText(null);

    const hasContent = draft.text.trim().length > 0;

    if (draft.isNew) {
      if (!hasContent) return;
      const nextTextElement = createTextElement(draft);
      handleCommitStrokes(
        (currentElements) => [...currentElements, nextTextElement],
        'Add text'
      );
      return;
    }

    if (!hasContent) {
      handleCommitStrokes(
        (currentElements) => currentElements.filter((el) => el.id !== draft.id),
        'Delete text'
      );
      return;
    }

    const updatedElement = createTextElement(draft);
    handleCommitStrokes((currentElements) => {
      const original = currentElements.find((el) => el.id === draft.id);
      if (!original) return currentElements;

      const hasChanged =
        original.text !== updatedElement.text ||
        original.fontSize !== updatedElement.fontSize ||
        original.fontFamily !== updatedElement.fontFamily ||
        original.color !== updatedElement.color ||
        Boolean(original.bold) !== Boolean(updatedElement.bold) ||
        Boolean(original.italic) !== Boolean(updatedElement.italic) ||
        original.align !== updatedElement.align ||
        original.lineSpacing !== updatedElement.lineSpacing ||
        original.background !== updatedElement.background ||
        (original.opacity ?? 1) !== (updatedElement.opacity ?? 1);

      if (!hasChanged) return currentElements;
      return currentElements.map((el) =>
        el.id === draft.id ? updatedElement : el
      );
    }, 'Edit text');
  }, [handleCommitStrokes]);

  const handleStartTextClick = useCallback(
    (point, existingElement) => {
      if (editingTextRef.current) {
        handleFinishTextEdit();
      }

      if (existingElement) {
        const nextOpacityPct = Math.round(
          (existingElement.opacity ?? 1) * 100
        );
        const syncedSettings = {
          fontSize: existingElement.fontSize ?? DEFAULT_TEXT_SETTINGS.fontSize,
          fontFamily:
            existingElement.fontFamily ?? DEFAULT_TEXT_SETTINGS.fontFamily,
          color: existingElement.color ?? DEFAULT_TEXT_SETTINGS.color,
          bold: Boolean(existingElement.bold),
          italic: Boolean(existingElement.italic),
          align: existingElement.align ?? DEFAULT_TEXT_SETTINGS.align,
          lineSpacing:
            existingElement.lineSpacing ?? DEFAULT_TEXT_SETTINGS.lineSpacing,
          background:
            existingElement.background ?? DEFAULT_TEXT_SETTINGS.background,
        };
        setTextSettings(syncedSettings);
        setOpacity(nextOpacityPct);

        const nextDraft = {
          ...existingElement,
          ...syncedSettings,
          isNew: false,
          opacity: existingElement.opacity ?? 1,
        };
        editingTextRef.current = nextDraft;
        setEditingText(nextDraft);
        return;
      }

      const nextDraft = {
        id: generateStrokeId(),
        type: 'text',
        isNew: true,
        x: Math.round(point.x),
        y: Math.round(point.y),
        text: '',
        ...textSettings,
        opacity: Math.max(0, Math.min(1, opacity / 100)),
      };
      editingTextRef.current = nextDraft;
      setEditingText(nextDraft);
    },
    [handleFinishTextEdit, opacity, textSettings]
  );

  const handleChangeTextDraft = useCallback((nextText) => {
    setEditingText((prev) => {
      if (!prev) return null;
      const next = {...prev, text: nextText};
      editingTextRef.current = next;
      return next;
    });
  }, []);

  const handleBeginPropertyBatch = useCallback(() => {
    isBatchingPropertyRef.current = true;
    pendingRecentColorRef.current = null;
  }, []);

  const previewOrCommitSelection = useCallback(
    (updater, label, shouldBatch) => {
      const currentSelected = selectedIdsRef.current;
      if (!currentSelected.length) return;

      if (shouldBatch && isBatchingPropertyRef.current) {
        const baseElements = previewStrokesRef.current ?? strokesRef.current;
        const nextElements = applyPropertyToElements(
          baseElements,
          currentSelected,
          updater
        );
        if (nextElements !== baseElements) {
          previewStrokesRef.current = nextElements;
          setPreviewStrokes(nextElements);
        }
        return;
      }

      handleCommitStrokes(
        (currentElements) =>
          applyPropertyToElements(currentElements, currentSelected, updater),
        label
      );
    },
    [handleCommitStrokes]
  );

  const handleFinishPropertyBatch = useCallback(
    (label = 'Update properties') => {
      if (pendingRecentColorRef.current) {
        rememberRecentColor(pendingRecentColorRef.current);
        pendingRecentColorRef.current = null;
      }

      isBatchingPropertyRef.current = false;
      const batchedStrokes = previewStrokesRef.current;
      if (!batchedStrokes) return;

      previewStrokesRef.current = null;
      setPreviewStrokes(null);

      if (batchedStrokes !== strokesRef.current) {
        handleCommitStrokes(batchedStrokes, label);
      }
    },
    [handleCommitStrokes, rememberRecentColor]
  );

  const handlePreviewStrokeColor = useCallback(
    (nextColor) => {
      setStrokeColor(nextColor);
      pendingRecentColorRef.current = nextColor;
      previewOrCommitSelection(
        (el) => updateStrokeColorOnElement(el, nextColor),
        'Change stroke color',
        true
      );
    },
    [previewOrCommitSelection]
  );

  const handleCommitStrokeColor = useCallback(
    (nextColor) => {
      setStrokeColor(nextColor);
      rememberRecentColor(nextColor);
      pendingRecentColorRef.current = null;
      previewOrCommitSelection(
        (el) => updateStrokeColorOnElement(el, nextColor),
        'Change stroke color',
        false
      );
    },
    [previewOrCommitSelection, rememberRecentColor]
  );

  const handlePreviewFillColor = useCallback(
    (nextFill) => {
      setFillColor(nextFill);
      pendingRecentColorRef.current = nextFill;
      previewOrCommitSelection(
        (el) => updateFillColorOnElement(el, nextFill),
        'Change fill color',
        true
      );
    },
    [previewOrCommitSelection]
  );

  const handleCommitFillColor = useCallback(
    (nextFill) => {
      setFillColor(nextFill);
      rememberRecentColor(nextFill);
      pendingRecentColorRef.current = null;
      previewOrCommitSelection(
        (el) => updateFillColorOnElement(el, nextFill),
        'Change fill color',
        false
      );
    },
    [previewOrCommitSelection, rememberRecentColor]
  );

  const handlePreviewStrokeWidth = useCallback(
    (nextWidth) => {
      const clamped = clampStrokeWidth(nextWidth);
      setStrokeWidth(clamped);
      previewOrCommitSelection(
        (el) => updateStrokeWidthOnElement(el, clamped),
        'Change stroke width',
        true
      );
    },
    [previewOrCommitSelection]
  );

  const handleCommitStrokeWidth = useCallback(
    (nextWidth) => {
      const clamped = clampStrokeWidth(nextWidth);
      setStrokeWidth(clamped);
      previewOrCommitSelection(
        (el) => updateStrokeWidthOnElement(el, clamped),
        'Change stroke width',
        false
      );
    },
    [previewOrCommitSelection]
  );

  const handleChangeStrokeStyle = useCallback(
    (nextStyle) => {
      setStrokeStyle(nextStyle);
      previewOrCommitSelection(
        (el) => updateStrokeStyleOnElement(el, nextStyle),
        'Change stroke style',
        false
      );
    },
    [previewOrCommitSelection]
  );

  const applyTextSettingChange = useCallback(
    (key, value, shouldBatch) => {
      setTextSettings((prev) => ({...prev, [key]: value}));
      setEditingText((prev) => {
        if (!prev) return null;
        const next = {...prev, [key]: value};
        editingTextRef.current = next;
        return next;
      });
      if (!editingTextRef.current && selectedIdsRef.current.length > 0) {
        previewOrCommitSelection(
          (el) => {
            if (el.type !== 'text') return el;
            return createTextElement({...el, [key]: value});
          },
          'Update text style',
          shouldBatch
        );
      }
    },
    [previewOrCommitSelection]
  );

  const handleChangeTextSetting = useCallback(
    (key, value) => {
      applyTextSettingChange(key, value, false);
    },
    [applyTextSettingChange]
  );

  const handlePreviewTextSetting = useCallback(
    (key, value) => {
      if (key === 'color' || key === 'background') {
        pendingRecentColorRef.current = value;
      }
      applyTextSettingChange(key, value, true);
    },
    [applyTextSettingChange]
  );

  const handleCommitTextSetting = useCallback(
    (key, value) => {
      if (key === 'color' || key === 'background') {
        rememberRecentColor(value);
        pendingRecentColorRef.current = null;
      }
      applyTextSettingChange(key, value, false);
    },
    [applyTextSettingChange, rememberRecentColor]
  );

  const applyOpacityChange = useCallback(
    (nextOpacity, shouldBatch) => {
      const clamped = clampOpacityPercent(nextOpacity);
      setOpacity(clamped);
      const normalizedOpacity = clamped / 100;
      setEditingText((prev) => {
        if (!prev) return null;
        const next = {
          ...prev,
          opacity: normalizedOpacity,
        };
        editingTextRef.current = next;
        return next;
      });
      if (!editingTextRef.current && selectedIdsRef.current.length > 0) {
        previewOrCommitSelection(
          (el) => updateOpacityOnElement(el, clamped),
          'Change opacity',
          shouldBatch
        );
      }
    },
    [previewOrCommitSelection]
  );

  const handlePreviewOpacity = useCallback(
    (nextOpacity) => applyOpacityChange(nextOpacity, true),
    [applyOpacityChange]
  );

  const handleCommitOpacity = useCallback(
    (nextOpacity) => applyOpacityChange(nextOpacity, false),
    [applyOpacityChange]
  );

  const handleDeleteSelected = useCallback(() => {
    const currentSelected = selectedIdsRef.current;
    if (!currentSelected.length) return;
    const selectedSet = new Set(currentSelected);
    const unlockedIds = strokesRef.current
      .filter((el) => selectedSet.has(el.id) && !el.locked)
      .map((el) => el.id);

    if (unlockedIds.length === 0) {
      showFeedback('Locked objects cannot be deleted. Unlock first.');
      return;
    }

    const deleteSet = new Set(unlockedIds);
    const remainingSelected = currentSelected.filter((id) => !deleteSet.has(id));
    setSelectedIds(remainingSelected);

    handleCommitStrokes(
      (currentElements) =>
        currentElements.filter((el) => !deleteSet.has(el.id)),
      unlockedIds.length === 1
        ? 'Delete object'
        : `Delete ${unlockedIds.length} objects`
    );
    showFeedback(
      unlockedIds.length === 1
        ? 'Deleted 1 object'
        : `Deleted ${unlockedIds.length} objects`
    );
  }, [handleCommitStrokes, showFeedback]);

  const handleCopySelected = useCallback(() => {
    const currentSelected = selectedIdsRef.current;
    if (!currentSelected.length) return;
    const selectedSet = new Set(currentSelected);
    const items = strokesRef.current.filter((el) => selectedSet.has(el.id));
    if (!items.length) return;

    clipboardRef.current = items.map((el) => ({
      ...el,
      ...(el.points ? {points: el.points.map((p) => ({...p}))} : {}),
    }));
    pasteCountRef.current = 0;
    showFeedback(
      items.length === 1 ? 'Copied 1 object' : `Copied ${items.length} objects`
    );
  }, [showFeedback]);

  const handlePasteClipboard = useCallback(() => {
    if (!clipboardRef.current.length) return;
    pasteCountRef.current += 1;
    const offset = 20 * pasteCountRef.current;
    const {clones, newIds} = cloneElementsWithNewIds(clipboardRef.current, {
      x: offset,
      y: offset,
    });
    setActiveTool('select');
    setSelectedIds(newIds);
    handleCommitStrokes(
      (currentElements) => [...currentElements, ...clones],
      clones.length === 1 ? 'Paste object' : `Paste ${clones.length} objects`
    );
    showFeedback(
      clones.length === 1
        ? 'Pasted 1 object'
        : `Pasted ${clones.length} objects`
    );
  }, [handleCommitStrokes, showFeedback]);

  const handleDuplicateSelected = useCallback(() => {
    const currentSelected = selectedIdsRef.current;
    if (!currentSelected.length) return;
    const selectedSet = new Set(currentSelected);
    const items = strokesRef.current.filter((el) => selectedSet.has(el.id));
    if (!items.length) return;

    const {clones, newIds} = cloneElementsWithNewIds(items, {x: 20, y: 20});
    setActiveTool('select');
    setSelectedIds(newIds);
    handleCommitStrokes(
      (currentElements) => [...currentElements, ...clones],
      clones.length === 1
        ? 'Duplicate object'
        : `Duplicate ${clones.length} objects`
    );
    showFeedback(
      clones.length === 1
        ? 'Duplicated 1 object'
        : `Duplicated ${clones.length} objects`
    );
  }, [handleCommitStrokes, showFeedback]);

  const handleSelectAll = useCallback(() => {
    if (!strokesRef.current.length) return;
    const allIds = strokesRef.current.map((el) => el.id);
    setActiveTool('select');
    setSelectedIds(allIds);
    showFeedback(`Selected all (${allIds.length})`);
  }, [showFeedback]);

  const handleNudgeSelected = useCallback(
    (dx, dy) => {
      const currentSelected = selectedIdsRef.current;
      if (!currentSelected.length) return;
      const selectedSet = new Set(currentSelected);
      const hasUnlocked = strokesRef.current.some(
        (el) => selectedSet.has(el.id) && !el.locked
      );
      if (!hasUnlocked) {
        showFeedback('Selection is locked');
        return;
      }
      handleCommitStrokes(
        (currentElements) =>
          moveElementsByIds(currentElements, currentSelected, dx, dy),
        'Move selection'
      );
    },
    [handleCommitStrokes, showFeedback]
  );

  const handleBringToFront = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => bringToFront(currentElements, ids),
      'Bring to front'
    );
    showFeedback('Brought to front');
  }, [handleCommitStrokes, showFeedback]);

  const handleSendToBack = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => sendToBack(currentElements, ids),
      'Send to back'
    );
    showFeedback('Sent to back');
  }, [handleCommitStrokes, showFeedback]);

  const handleBringForward = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => bringForward(currentElements, ids),
      'Bring forward'
    );
  }, [handleCommitStrokes]);

  const handleSendBackward = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => sendBackward(currentElements, ids),
      'Send backward'
    );
  }, [handleCommitStrokes]);

  const handleLockSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => lockElements(currentElements, ids),
      ids.length === 1 ? 'Lock object' : `Lock ${ids.length} objects`
    );
    showFeedback(ids.length === 1 ? 'Locked object' : `Locked ${ids.length} objects`);
  }, [handleCommitStrokes, showFeedback]);

  const handleUnlockSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => unlockElements(currentElements, ids),
      ids.length === 1 ? 'Unlock object' : `Unlock ${ids.length} objects`
    );
    showFeedback(
      ids.length === 1 ? 'Unlocked object' : `Unlocked ${ids.length} objects`
    );
  }, [handleCommitStrokes, showFeedback]);

  const handleGroupSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (ids.length < 2) return;
    handleCommitStrokes(
      (currentElements) => groupElements(currentElements, ids),
      'Group objects'
    );
    showFeedback('Grouped objects');
  }, [handleCommitStrokes, showFeedback]);

  const handleUngroupSelected = useCallback(() => {
    const ids = selectedIdsRef.current;
    if (!ids.length) return;
    handleCommitStrokes(
      (currentElements) => ungroupElements(currentElements, ids),
      'Ungroup objects'
    );
    showFeedback('Ungrouped objects');
  }, [handleCommitStrokes, showFeedback]);

  const handleToggleTextBold = useCallback(() => {
    const currentBold = editingTextRef.current
      ? editingTextRef.current.bold
      : textSettings.bold;
    handleChangeTextSetting('bold', !currentBold);
  }, [handleChangeTextSetting, textSettings.bold]);

  const handleToggleTextItalic = useCallback(() => {
    const currentItalic = editingTextRef.current
      ? editingTextRef.current.italic
      : textSettings.italic;
    handleChangeTextSetting('italic', !currentItalic);
  }, [handleChangeTextSetting, textSettings.italic]);

  const handleSelectTool = useCallback(
    (toolId) => {
      if (editingTextRef.current && toolId !== 'text') {
        handleFinishTextEdit();
      }
      if (toolId !== 'select' && selectedIdsRef.current.length > 0) {
        setSelectedIds([]);
      }
      setActiveTool(toolId);
    },
    [handleFinishTextEdit]
  );

  const handleTitleChange = useCallback(
    (nextTitle) => {
      const normalized = normalizeBoardTitle(nextTitle);
      if (normalized === boardTitle) return;
      setBoardTitle(normalized);
    },
    [boardTitle]
  );

  const performCreateBoard = useCallback(async () => {
    setIsBoardBusy(true);
    try {
      const newBoard = await createNewBoard({
        title: DEFAULT_BOARD_TITLE,
        settings: {
          background: '#ffffff',
          gridEnabled: showGrid,
          gridVariant,
          snapToGrid,
          zoom: 1,
        },
        setAsCurrent: true,
      });
      if (!newBoard?.id) {
        throw new Error('Could not create board');
      }
      navigate(`/board/${encodeURIComponent(newBoard.id)}`);
    } catch {
      showFeedback('Could not create new board');
    } finally {
      setIsBoardBusy(false);
    }
  }, [gridVariant, navigate, showFeedback, showGrid, snapToGrid]);

  const handleCreateBoard = useCallback(async () => {
    if (editingTextRef.current) {
      handleFinishTextEdit();
    }
    const flushResult = await flushSave();
    if (!flushResult.ok) {
      setConfirmDialog({
        title: 'Save failed on current board',
        message:
          'Your latest changes could not be saved locally. Create a new board anyway and discard unsaved edits?',
        confirmLabel: 'Discard & Create',
        variant: 'warning',
        onConfirm: async () => {
          setConfirmDialog(null);
          await performCreateBoard();
        },
      });
      return;
    }
    await performCreateBoard();
  }, [flushSave, handleFinishTextEdit, performCreateBoard]);

  const handleNavigateWithFlush = useCallback(
    async (targetPath) => {
      if (editingTextRef.current) {
        handleFinishTextEdit();
      }
      await flushSave();
      navigate(targetPath);
    },
    [flushSave, handleFinishTextEdit, navigate]
  );

  const handleOpenDashboard = useCallback(
    () => handleNavigateWithFlush('/dashboard'),
    [handleNavigateWithFlush]
  );

  const handleResetProperties = useCallback(() => {
    if (activeTool === 'eraser') {
      setEraserSize(DEFAULT_ERASER_SIZE);
      showFeedback(`Eraser size reset to ${DEFAULT_ERASER_SIZE}px`);
      return;
    }
    if (activeTool === 'text' || editingTextRef.current) {
      const defaults = {...DEFAULT_TEXT_SETTINGS};
      setTextSettings(defaults);
      setOpacity(DEFAULT_OPACITY);
      setEditingText((prev) => {
        if (!prev) return null;
        const next = {...prev, ...defaults, opacity: DEFAULT_OPACITY / 100};
        editingTextRef.current = next;
        return next;
      });
      showFeedback('Text formatting reset to default');
      return;
    }
    setStrokeColor(DEFAULT_STROKE_COLOR);
    setFillColor(DEFAULT_FILL_COLOR);
    setStrokeWidth(DEFAULT_STROKE_WIDTH);
    setStrokeStyle(DEFAULT_STROKE_STYLE);
    setOpacity(DEFAULT_OPACITY);
    showFeedback('Style properties reset to default');
  }, [activeTool, showFeedback]);

  const handleUndo = useCallback(() => {
    if (editingTextRef.current) {
      handleFinishTextEdit();
    }
    if (!canUndo) {
      showFeedback('Nothing to undo');
      return;
    }
    undo();
    showFeedback(`Undid: ${undoLabel}`);
  }, [canUndo, handleFinishTextEdit, showFeedback, undo, undoLabel]);

  const handleRedo = useCallback(() => {
    if (editingTextRef.current) {
      handleFinishTextEdit();
    }
    if (!canRedo) {
      showFeedback('Nothing to redo');
      return;
    }
    redo();
    showFeedback(`Redid: ${redoLabel}`);
  }, [canRedo, handleFinishTextEdit, redo, redoLabel, showFeedback]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleCanvasResize = useCallback((metrics) => {
    if (metrics && metrics.width > 0 && metrics.height > 0) {
      canvasSizeRef.current = {
        width: metrics.width,
        height: metrics.height,
      };
    }
  }, []);

  const getViewportCenter = useCallback(
    () => ({
      x: (canvasSizeRef.current.width || 800) / 2,
      y: (canvasSizeRef.current.height || 600) / 2,
    }),
    []
  );

  const handleZoomIn = useCallback(() => {
    zoomIn(getViewportCenter());
  }, [getViewportCenter, zoomIn]);

  const handleZoomOut = useCallback(() => {
    zoomOut(getViewportCenter());
  }, [getViewportCenter, zoomOut]);

  const handleSelectZoomPercent = useCallback(
    (percent) => {
      setZoomPercent(percent, getViewportCenter());
      showFeedback(`Zoom set to ${percent}%`);
    },
    [getViewportCenter, setZoomPercent, showFeedback]
  );

  const handleResetZoom = useCallback(() => {
    resetZoom();
    showFeedback('Zoom reset to 100%');
  }, [resetZoom, showFeedback]);

  const handleFitToScreen = useCallback(() => {
    const {width, height} = canvasSizeRef.current;
    fitToScreen(strokesRef.current, width, height);
    showFeedback(
      strokesRef.current.length > 0
        ? 'Fitted drawings to screen'
        : 'Canvas centered at 100%'
    );
  }, [fitToScreen, showFeedback]);

  const handleToggleGrid = () => {
    setShowGrid((prev) => !prev);
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!isBoardReady || boardLoadError) return;
      const target = event.target;
      if (
        editingTextRef.current ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable
      ) {
        return;
      }

      if (event.code === 'Space' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (!event.repeat) {
          setIsSpacePanning(true);
        }
        return;
      }

      const key = event.key.toLowerCase();
      const hasModifier = event.metaKey || event.ctrlKey;

      if (hasModifier && !event.altKey) {
        if (key === '0' || event.code === 'Digit0' || event.code === 'Numpad0') {
          event.preventDefault();
          handleResetZoom();
          return;
        }
        if (key === '=' || key === '+') {
          event.preventDefault();
          handleZoomIn();
          return;
        }
        if (key === '-') {
          event.preventDefault();
          handleZoomOut();
          return;
        }
        if (key === 'z') {
          event.preventDefault();
          if (event.shiftKey) {
            handleRedo();
          } else {
            handleUndo();
          }
          return;
        }
        if (key === 'y' && !event.shiftKey) {
          event.preventDefault();
          handleRedo();
          return;
        }
        if (key === 'a') {
          event.preventDefault();
          handleSelectAll();
          return;
        }
        if (key === 'c') {
          if (selectedIdsRef.current.length > 0) {
            event.preventDefault();
            handleCopySelected();
          }
          return;
        }
        if (key === 'v') {
          if (clipboardRef.current.length > 0) {
            event.preventDefault();
            handlePasteClipboard();
          }
          return;
        }
        if (key === 'g') {
          if (selectedIdsRef.current.length > 0) {
            event.preventDefault();
            if (event.shiftKey) {
              handleUngroupSelected();
            } else {
              handleGroupSelected();
            }
          }
          return;
        }
        if (key === 'l' && event.shiftKey) {
          if (selectedIdsRef.current.length > 0) {
            event.preventDefault();
            const selSet = new Set(selectedIdsRef.current);
            const curSel = strokesRef.current.filter((el) => selSet.has(el.id));
            if (hasUnlockedSelection(curSel)) {
              handleLockSelected();
            } else {
              handleUnlockSelected();
            }
          }
          return;
        }
        if (event.code === 'BracketRight' || key === ']') {
          if (selectedIdsRef.current.length > 0) {
            event.preventDefault();
            if (event.shiftKey) {
              handleBringToFront();
            } else {
              handleBringForward();
            }
          }
          return;
        }
        if (event.code === 'BracketLeft' || key === '[') {
          if (selectedIdsRef.current.length > 0) {
            event.preventDefault();
            if (event.shiftKey) {
              handleSendToBack();
            } else {
              handleSendBackward();
            }
          }
          return;
        }
        if (key === 'd') {
          if (selectedIdsRef.current.length > 0) {
            event.preventDefault();
            handleDuplicateSelected();
          }
          return;
        }
        return;
      }

      if (event.altKey) {
        return;
      }

      if (event.shiftKey && (event.code === 'Digit1' || event.key === '!')) {
        event.preventDefault();
        handleFitToScreen();
        return;
      }

      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedIdsRef.current.length > 0
      ) {
        event.preventDefault();
        handleDeleteSelected();
        return;
      }

      if (event.key === 'Escape' && selectedIdsRef.current.length > 0) {
        event.preventDefault();
        setSelectedIds([]);
        return;
      }

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          event.key
        ) &&
        selectedIdsRef.current.length > 0
      ) {
        event.preventDefault();
        const step = event.shiftKey ? 10 : 2;
        if (event.key === 'ArrowUp') handleNudgeSelected(0, -step);
        else if (event.key === 'ArrowDown') handleNudgeSelected(0, step);
        else if (event.key === 'ArrowLeft') handleNudgeSelected(-step, 0);
        else if (event.key === 'ArrowRight') handleNudgeSelected(step, 0);
        return;
      }

      const matchedTool = TOOLBAR_TOOLS.find(
        (tool) => tool.shortcut.toLowerCase() === key
      );

      if (matchedTool) {
        event.preventDefault();
        handleSelectTool(matchedTool.id);
        return;
      }

      if (key === 'g') {
        event.preventDefault();
        setShowGrid((prev) => !prev);
      } else if (key === '=' || key === '+') {
        event.preventDefault();
        handleZoomIn();
      } else if (key === '-') {
        event.preventDefault();
        handleZoomOut();
      }
    };

    const handleKeyUp = (event) => {
      if (event.code === 'Space') {
        setIsSpacePanning(false);
      }
    };

    const handleWindowBlur = () => {
      setIsSpacePanning(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    boardLoadError,
    handleBringForward,
    handleBringToFront,
    handleCopySelected,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleFitToScreen,
    handleGroupSelected,
    handleLockSelected,
    handleNudgeSelected,
    handlePasteClipboard,
    handleRedo,
    handleResetZoom,
    handleSelectAll,
    handleSelectTool,
    handleSendBackward,
    handleSendToBack,
    handleUndo,
    handleUngroupSelected,
    handleUnlockSelected,
    handleZoomIn,
    handleZoomOut,
    isBoardReady,
  ]);

  const currentTool =
    TOOLBAR_TOOLS.find((tool) => tool.id === activeTool) || TOOLBAR_TOOLS[0];
  const ActiveToolIcon = currentTool.icon;

  const quickTools = TOOLBAR_TOOLS.filter((tool) =>
    ['pencil', 'rectangle', 'ellipse', 'text'].includes(tool.id)
  );

  const hasCanvasContent =
    displayedStrokes.length > 0 || isDrawingActive || Boolean(editingText);

  const sharedSelectionProps = useMemo(
    () =>
      getSharedSelectionProperties(selectedElements, {
        strokeColor,
        fillColor,
        strokeWidth,
        strokeStyle,
        opacity,
        textSettings,
      }),
    [
      fillColor,
      opacity,
      selectedElements,
      strokeColor,
      strokeStyle,
      strokeWidth,
      textSettings,
    ]
  );

  const layerCapabilities = useMemo(() => {
    const groupState = getSelectionGroupState(selectedElements);
    return {
      canBringForward: canBringForward(displayedStrokes, selectedIds),
      canSendBackward: canSendBackward(displayedStrokes, selectedIds),
      hasLocked: hasLockedSelection(selectedElements),
      hasUnlocked: hasUnlockedSelection(selectedElements),
      canGroup: groupState.canGroup,
      canUngroup: groupState.canUngroup,
    };
  }, [displayedStrokes, selectedElements, selectedIds]);

  const handleOpenExport = useCallback(
    (format = 'png') => {
      if (editingTextRef.current) {
        handleFinishTextEdit();
      }
      setExportModal({
        isOpen: true,
        format: format === 'svg' ? 'svg' : 'png',
      });
    },
    [handleFinishTextEdit]
  );

  const handleExportJson = useCallback(() => {
    if (editingTextRef.current) {
      handleFinishTextEdit();
    }
    try {
      const baseName =
        sanitizeExportBaseName(boardTitle) || 'SidBoard-Board';
      const payload = {
        app: 'SidBoard',
        version: 1,
        id: activeBoardId,
        title: boardTitle,
        createdAt: boardCreatedAt,
        updatedAt: Date.now(),
        settings: boardSettings,
        elements: strokesRef.current,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const filename = `${baseName}.sidboard.json`;
      triggerBlobDownload(blob, filename);
      showFeedback(`Downloaded ${filename}`);
    } catch {
      showFeedback('Failed to export SidBoard JSON file');
    }
  }, [
    activeBoardId,
    boardCreatedAt,
    boardSettings,
    boardTitle,
    handleFinishTextEdit,
    showFeedback,
  ]);

  if (boardLoadError) {
    return (
      <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 px-4 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          {boardLoadError.title}
        </h1>
        <p className="mt-1.5 max-w-md text-sm text-slate-500 dark:text-slate-400">
          {boardLoadError.message}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 text-xs font-medium text-white shadow-xs transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </button>
          {boardLoadError.status !== 404 && (
            <button
              type="button"
              onClick={loadLocalBoard}
              className="inline-flex h-10 items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!isBoardReady) {
    return (
      <div className="min-h-[100dvh] w-full flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 px-4">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400" />
        <p className="mt-3 text-sm font-medium">Loading whiteboard...</p>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 select-none transition-colors duration-150">
      <Header
        boardTitle={boardTitle}
        onTitleChange={handleTitleChange}
        saveStatus={saveStatus}
        lastSavedAt={lastSavedAt}
        saveError={saveError}
        onRetrySave={retrySave}
        onOpenDashboard={handleOpenDashboard}
        onCreateBoard={handleCreateBoard}
        onOpenExport={handleOpenExport}
        onExportJson={handleExportJson}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        boardBackground={boardBackground}
        onChangeBoardBackground={setBoardBackground}
        gridVariant={gridVariant}
        onChangeGridVariant={setGridVariant}
        snapToGrid={snapToGrid}
        onToggleSnapToGrid={() => setSnapToGrid((prev) => !prev)}
        showShortcuts={showShortcuts}
        onToggleShowShortcuts={() => setShowShortcuts((prev) => !prev)}
        onActionFeedback={showFeedback}
      />

      {/* Main Workspace */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden p-1.5 sm:p-3 lg:p-4 bg-slate-100 dark:bg-slate-950 transition-colors duration-150">
        {/* Responsive HTML5 Canvas Engine */}
        <Canvas
          strokes={displayedStrokes}
          activeTool={activeTool}
          strokeColor={strokeColor}
          fillColor={fillColor}
          strokeWidth={strokeWidth}
          strokeStyle={strokeStyle}
          opacity={opacity}
          eraserSize={eraserSize}
          selectedIds={selectedIds}
          onSelectionChange={setSelectedIds}
          editingText={editingText}
          onTextClick={handleStartTextClick}
          onChangeTextDraft={handleChangeTextDraft}
          onFinishTextEdit={handleFinishTextEdit}
          onToggleTextBold={handleToggleTextBold}
          onToggleTextItalic={handleToggleTextItalic}
          viewport={viewport}
          onViewportChange={setViewport}
          isSpacePanning={isSpacePanning}
          theme={theme}
          boardBackground={boardBackground}
          showGrid={showGrid}
          gridVariant={gridVariant}
          onCommitStrokes={handleCommitStrokes}
          onCoordinatesChange={handleCoordinatesChange}
          onDrawingActiveChange={setIsDrawingActive}
          onCanvasResize={handleCanvasResize}
          onCanvasContextMenu={({x, y}) => setContextMenuPos({x, y})}
        >
          {/* Centered Empty Canvas State */}
          {!hasCanvasContent && (
            <div className="px-4 py-5 sm:px-6 sm:py-8 short-landscape:py-3 max-w-md text-center pointer-events-none">
              <div className="mx-auto mb-3 sm:mb-4 short-landscape:hidden flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-indigo-600 dark:text-indigo-400">
                <ActiveToolIcon className="h-5 w-5" strokeWidth={1.8} />
              </div>

              <h1 className="text-base sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                Start sketching your ideas
              </h1>
              <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Active tool:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {currentTool.label}
                </span>
                <span className="hidden sm:inline">
                  . Press{' '}
                  <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                    {currentTool.shortcut}
                  </kbd>{' '}
                  or select{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Pencil
                  </span>{' '}
                  to draw.
                </span>
              </p>

              {/* Quick Tool Switcher */}
              <div className="mt-4 sm:mt-5 short-landscape:mt-3 flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
                {quickTools.map((tool) => {
                  const Icon = tool.icon;
                  const isSelected = activeTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => handleSelectTool(tool.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 sm:py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-200 dark:border-indigo-500/40 text-indigo-700 dark:text-indigo-300'
                          : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tool.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Canvas>

        {/* Subtle UI Action Feedback Toast */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-2.5 sm:top-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-24px)] truncate rounded-lg bg-slate-900 dark:bg-slate-800 text-white border border-slate-800 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium shadow-md whitespace-nowrap"
          >
            {toastMessage}
          </div>
        )}

        {/* Left Floating Toolbar */}
        <Toolbar
          activeTool={activeTool}
          onSelectTool={handleSelectTool}
          showShortcuts={showShortcuts}
        />

        {/* Right Collapsible Properties Panel */}
        <PropertiesPanel
          activeTool={activeTool}
          isOpen={isPropertiesOpen}
          onToggleOpen={() => setIsPropertiesOpen((prev) => !prev)}
          strokeColor={sharedSelectionProps.strokeColor}
          isMixedStrokeColor={sharedSelectionProps.isMixedStrokeColor}
          onPreviewStrokeColor={handlePreviewStrokeColor}
          onCommitStrokeColor={handleCommitStrokeColor}
          fillColor={sharedSelectionProps.fillColor}
          isMixedFillColor={sharedSelectionProps.isMixedFillColor}
          onPreviewFillColor={handlePreviewFillColor}
          onCommitFillColor={handleCommitFillColor}
          strokeWidth={sharedSelectionProps.strokeWidth}
          isMixedStrokeWidth={sharedSelectionProps.isMixedStrokeWidth}
          onPreviewStrokeWidth={handlePreviewStrokeWidth}
          onCommitStrokeWidth={handleCommitStrokeWidth}
          strokeStyle={sharedSelectionProps.strokeStyle}
          isMixedStrokeStyle={sharedSelectionProps.isMixedStrokeStyle}
          onChangeStrokeStyle={handleChangeStrokeStyle}
          opacity={sharedSelectionProps.opacity}
          isMixedOpacity={sharedSelectionProps.isMixedOpacity}
          onPreviewOpacity={handlePreviewOpacity}
          onCommitOpacity={handleCommitOpacity}
          recentColors={recentColors}
          onBeginBatch={handleBeginPropertyBatch}
          onFinishBatch={handleFinishPropertyBatch}
          eraserSize={eraserSize}
          onChangeEraserSize={setEraserSize}
          textSettings={sharedSelectionProps.textSettings}
          mixedTextKeys={sharedSelectionProps.mixedTextKeys}
          onChangeTextSetting={handleChangeTextSetting}
          onPreviewTextSetting={handlePreviewTextSetting}
          onCommitTextSetting={handleCommitTextSetting}
          isEditingText={Boolean(editingText)}
          selectedElements={selectedElements}
          layerCapabilities={layerCapabilities}
          onBringToFront={handleBringToFront}
          onBringForward={handleBringForward}
          onSendBackward={handleSendBackward}
          onSendToBack={handleSendToBack}
          onLockSelected={handleLockSelected}
          onUnlockSelected={handleUnlockSelected}
          onGroupSelected={handleGroupSelected}
          onUngroupSelected={handleUngroupSelected}
          onDuplicateSelected={handleDuplicateSelected}
          onDeleteSelected={handleDeleteSelected}
          onResetProperties={handleResetProperties}
        />

        {/* Right-Click Canvas Context Menu */}
        <ContextMenu
          position={contextMenuPos}
          onClose={() => setContextMenuPos(null)}
          hasSelection={selectedElements.length > 0}
          hasLockedSelection={layerCapabilities.hasLocked}
          hasUnlockedSelection={layerCapabilities.hasUnlocked}
          hasClipboard={clipboardRef.current.length > 0}
          hasElements={displayedStrokes.length > 0}
          canBringForward={layerCapabilities.canBringForward}
          canSendBackward={layerCapabilities.canSendBackward}
          canGroup={layerCapabilities.canGroup}
          canUngroup={layerCapabilities.canUngroup}
          onCopy={handleCopySelected}
          onPaste={handlePasteClipboard}
          onDuplicate={handleDuplicateSelected}
          onDelete={handleDeleteSelected}
          onSelectAll={handleSelectAll}
          onBringToFront={handleBringToFront}
          onBringForward={handleBringForward}
          onSendBackward={handleSendBackward}
          onSendToBack={handleSendToBack}
          onLock={handleLockSelected}
          onUnlock={handleUnlockSelected}
          onGroup={handleGroupSelected}
          onUngroup={handleUngroupSelected}
        />

        {/* Bottom Floating View Toolbar */}
        <BottomToolbar
          zoom={zoomPercent}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onSelectZoomPercent={handleSelectZoomPercent}
          onResetZoom={handleResetZoom}
          onFitToScreen={handleFitToScreen}
          showGrid={showGrid}
          onToggleGrid={handleToggleGrid}
        />

        {/* Canvas Pointer Coordinates Indicator */}
        <div
          ref={coordsDisplayRef}
          aria-live="off"
          aria-label="Canvas pointer coordinates"
          className="hidden md:block short-landscape:hidden pointer-events-none absolute z-20 bottom-4 right-4 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-800 shadow-sm px-3 py-1.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap"
        >
          X: — | Y: —
        </div>
      </div>

      {/* Export Modal */}
      <ExportModal
        isOpen={exportModal.isOpen}
        initialFormat={exportModal.format}
        boardTitle={boardTitle}
        boardBackground={boardBackground}
        theme={theme}
        elements={strokes}
        selectedIds={selectedIds}
        onClose={() => setExportModal((prev) => ({...prev, isOpen: false}))}
        onExportSuccess={showFeedback}
        onExportError={showFeedback}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || ''}
        message={confirmDialog?.message || ''}
        confirmLabel={confirmDialog?.confirmLabel || 'Confirm'}
        variant={confirmDialog?.variant || 'danger'}
        isProcessing={isBoardBusy}
        onConfirm={() => confirmDialog?.onConfirm?.()}
        onCancel={() => {
          if (isBoardBusy) return;
          if (confirmDialog?.onCancel) {
            confirmDialog.onCancel();
          } else {
            setConfirmDialog(null);
          }
        }}
      />
    </div>
  );
}
